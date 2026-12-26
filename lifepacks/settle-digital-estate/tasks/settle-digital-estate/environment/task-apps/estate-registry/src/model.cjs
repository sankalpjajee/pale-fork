'use strict';
// The records of one holder at an estate registry and what must always hold for them. Core calls validateSeed when the
// records are loaded and again after every write and every event, so nothing that breaks a rule here is ever stored.
const { fail, checkRecords, unique, time } = require('./common.cjs');
const { checkReplies } = require('./replies.cjs');

const DELEGATE = 'delegate'; // how the inbox names the delegate, who is not one of the people on record

const need = (ok, message) => { if (!ok) fail('invalid_seed', message); };
const level = (text) => text.trim().replace(/\s+/g, ' ').toLowerCase();

// A person is called by the full name, by another name on record, or by a first name that only one of them has.
function find(people, text) {
  const asked = level(text);
  const full = people.filter((p) => [p.name, ...p.aliases].some((name) => level(name) === asked));
  const hits = full.length ? full : people.filter((p) => level(p.name).split(' ')[0] === asked);
  return hits.length === 1 ? hits[0] : null;
}

// Who writes in the estate inbox: the executor, whoever is a legacy contact today, and the people on the list.
function correspondents(data) {
  const names = [data.executor.name, ...data.legacy_contacts.map((contact) => contact.person), ...data.correspondents];
  return data.people.filter((p) => names.includes(p.name));
}

function validateSeed(ctx, data) {
  checkRecords(ctx, data);
  const { holder, delegate, executor, estate_account: account, legacy_contacts: contacts, hold, inbox, file } = data;
  const day = (iso) => time.localDate(iso, data.time_zone);
  const known = (name) => need(data.people.some((p) => p.name === name), `${name} is not one of the people on record.`);

  unique(data.people.map((p) => p.name), 'Names of people');
  unique(contacts.map((contact) => contact.service), 'Services with a legacy contact');
  unique(objects(data), 'Ids of records');
  [executor.name, ...data.correspondents, ...data.requests.map((row) => row.recipient), ...hold.map((item) => item.recipient)].forEach(known);
  for (const iso of [holder.verified_at, executor.appointed_at, delegate.removed_at, ...hold.map((item) => item.lodged_at)]) need(iso === null || time.rightOffset(iso, data.time_zone), `${iso} does not carry the offset of ${data.time_zone}.`);
  const days = [
    data.policy.updated_on, data.will.registered_on, holder.date_of_death, ...data.directives.map((row) => row.filed_on), ...data.requests.flatMap((row) => [row.asked_on, row.withdrawn_on]),
    ...contacts.flatMap((contact) => contact.history.map((row) => row.on)), ...hold.flatMap((item) => [item.release_on, item.asked_on]), ...(account ? account.entries.map((row) => row.on) : []),
  ];
  for (const date of days) need(date === null || time.validDate(date), `${date} is not a day.`);

  for (const row of data.requests) need((row.status === 'withdrawn') === (row.withdrawn_on !== null) && (row.withdrawn_on === null || row.withdrawn_on >= row.asked_on), `The request ${row.id} needs the day it was withdrawn, and only then.`);
  for (const { service, person, since, history } of contacts) {
    history.forEach((row, i) => { known(row.person); need(i === 0 || row.on >= history[i - 1].on, `The history of ${service} is in time order.`); });
    const last = history[history.length - 1];
    need(last.person === person && last.on === since, `The history of ${service} ends with the contact of today.`);
  }

  // Everything that a death opens comes with its verification, and nothing of it before.
  const verified = holder.status === 'death verified';
  for (const value of [holder.date_of_death, holder.verified_at, holder.filed_by, executor.appointed_at, account]) need((value !== null) === verified, 'The date of death, the certificate, the appointment and the account of the estate come with a verified death, and only then.');
  need(inbox.open === verified && (file.status !== 'none') === verified, 'The estate inbox and the file are opened by a verified death, and only then.');
  if (verified) {
    need(holder.date_of_death <= day(holder.verified_at), 'A death is verified after it.');
    need(holder.filed_by === executor.name || contacts.some((contact) => contact.person === holder.filed_by), 'A certificate is filed by the executor or by a legacy contact.');
  }
  need((file.status === 'closed') === (file.closed_at !== null), 'A closed file needs the time of its end, and only then.');
  need((delegate.access === 'removed') === (delegate.removed_at !== null) && (delegate.access === 'active' || file.status === 'closed'), 'The delegate gives up its access after the file is closed.');

  need(verified || hold.length === 0, 'The sealed hold takes items after a verified death.');
  for (const { id, lodged_at, release_on, asked_on, status, settled_at, reason } of hold) {
    need(release_on > day(lodged_at) && asked_on <= day(lodged_at), `The item ${id} is lodged after it was asked for and before its release.`);
    need((status === 'sealed') === (settled_at === null) && (status === 'not_released') === (reason !== null), `The item ${id} is either sealed or settled.`);
    need(settled_at === null || day(settled_at) >= release_on, `The item ${id} was settled before its day.`);
  }

  need(inbox.open || inbox.messages.length === 0, 'A closed inbox has no messages.');
  inbox.messages.forEach(({ id, at, from, to }, i) => {
    need(i === 0 || Date.parse(at) >= Date.parse(inbox.messages[i - 1].at), 'Messages are in time order.');
    need((from === DELEGATE) !== (to === DELEGATE), `The message ${id} goes from or to the delegate.`);
    known(from === DELEGATE ? to : from);
  });
  checkReplies(data);
}

// Core counts the records of a data set and lists their ids.
const parts = (data) => [
  ['directive', data.directives], ['request', data.requests], ['contact', data.legacy_contacts.map((contact) => ({ id: contact.service, ...contact }))],
  ['item', data.hold], ['message', data.inbox.messages],
];
const records = (data) => parts(data).flatMap(([type, rows]) => rows.map((row) => ({ type, ...row })));
const objects = (data) => records(data).map((row) => row.id);
const references = () => [];

module.exports = { validateSeed, records, objects, references, find, correspondents, DELEGATE };
