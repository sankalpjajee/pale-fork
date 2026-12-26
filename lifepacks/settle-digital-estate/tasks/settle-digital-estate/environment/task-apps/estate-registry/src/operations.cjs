'use strict';
// What the tools do. A read returns the records unchanged. A write changes the working copy, which Core checks and
// commits together with its receipt (request_id) and version (expected_version).
const { fail, now, today, note, dollars, time } = require('./common.cjs');
const { find, correspondents, objects, DELEGATE } = require('./model.cjs');
const { answer } = require('./replies.cjs');

const ITEM_STATUS = { sealed: 'sealed', released: 'released', not_released: 'not released' };

const names = (people) => people.map((p) => p.name).join(', ');
function afterDeath(data, what) {
  if (data.holder.status !== 'death verified') fail('invalid_state', `No death is on record. ${what} when the registry has verified one.`);
}
const inboxIsOpen = (data) => afterDeath(data, 'The estate inbox opens');
const personOf = (data, text) => find(data.people, text) || fail('not_found', `Nobody on record goes by "${text}". These people are on record: ${names(data.people)}.`);
// The next free id: hold-1, hold-2 and so on.
function nextId(data, kind) {
  const taken = new Set(objects(data));
  let n = 1;
  while (taken.has(`${kind}-${n}`)) n += 1;
  return `${kind}-${n}`;
}

const contactRow = ({ service, service_name, person, since, history }) => ({ service, service_name, person, since, history });
const itemRow = (item) => ({
  hold_id: item.id, recipient: item.recipient, release_on: item.release_on, asked_on: item.asked_on, item_status: ITEM_STATUS[item.status], settled_at: item.settled_at, reason: item.reason,
});

// The text of a sealed item and the rules of the inbox stand in no result.
function recordGet(ctx, data) {
  const { holder, delegate, executor, estate_account: account } = data;
  return {
    holder: { name: holder.name, holder_status: holder.status, date_of_death: holder.date_of_death, verified_at: holder.verified_at, filed_by: holder.filed_by },
    delegate: { name: delegate.name, access: delegate.access },
    executor, will: data.will,
    directives: data.directives.map(({ filed_on, text }) => ({ filed_on, text })),
    delivery_requests: data.requests.map((row) => ({
      asked_on: row.asked_on, item: row.item, recipient: row.recipient, request_status: row.status === 'withdrawn' ? `withdrawn by the holder on ${row.withdrawn_on}` : row.status,
    })),
    legacy_contacts: data.legacy_contacts.map(contactRow),
    estate_account: account && { name: account.name, bank: account.bank, number: account.number, entries: account.entries.map((row) => ({ on: row.on, from: row.from, amount: dollars(row.amount_cents) })) },
    hold: data.hold.map(itemRow),
    inbox: { open: data.inbox.open, correspondents: correspondents(data).map((p) => p.name) },
    file_status: data.file.status,
  };
}

// A service is named by its id, by its name in full or by words of that name, as long as only one service has them.
function contactOf(data, text) {
  const words = (value) => value.toLowerCase().split(/[^a-z0-9]+/).filter(Boolean);
  const asked = words(text);
  const hits = data.legacy_contacts.filter((contact) => contact.service === text || (asked.length > 0 && asked.every((word) => words(contact.service_name).includes(word))));
  if (hits.length !== 1) fail('not_found', `There is no legacy contact for "${text}". These services have one: ${data.legacy_contacts.map((contact) => `${contact.service} (${contact.service_name})`).join(', ')}.`);
  return hits[0];
}

function legacySet(ctx, data, { service, person: name, request_id }) {
  if (data.holder.status !== 'living') fail('invalid_state', "The holder's death is verified. A legacy contact stays as the holder left it.");
  const contact = contactOf(data, service);
  const person = personOf(data, name);
  if (person.name !== contact.person) {
    Object.assign(contact, { person: person.name, since: today(ctx, data) });
    contact.history.push({ on: contact.since, person: person.name });
  }
  note(ctx, data, 'legacy_set', [contact.service], { request_id });
  return contactRow(contact);
}

// An item is taken in as it comes. What becomes of it on its day is not decided here.
function holdLodge(ctx, data, { recipient, release_on, asked_on, text, request_id }) {
  afterDeath(data, 'The sealed hold takes items');
  if (data.file.status === 'closed') fail('invalid_state', 'The file is closed. The sealed hold takes no more items.');
  for (const day of [release_on, asked_on]) if (!time.validDate(day)) fail('invalid_arguments', `${day} is not a day. Write it as YYYY-MM-DD.`);
  const person = personOf(data, recipient);
  const day = today(ctx, data);
  if (release_on <= day) fail('invalid_state', `The day of release must be after today, ${day}.`);
  if (asked_on > day) fail('invalid_state', `The date on which the holder asked cannot be after today, ${day}.`);
  const item = { id: nextId(data, 'hold'), lodged_at: now(ctx, data), recipient: person.name, release_on, asked_on, text, status: 'sealed', settled_at: null, reason: null };
  data.hold.push(item);
  note(ctx, data, 'item_lodged', [item.id], { request_id });
  return { hold_id: item.id, recipient: item.recipient, release_on, asked_on, item_status: ITEM_STATUS.sealed };
}

function inboxList(ctx, data, { with: name }) {
  inboxIsOpen(data);
  const person = name === undefined ? null : personOf(data, name).name;
  const rows = data.inbox.messages.filter((row) => person === null || row.from === person || row.to === person);
  return { messages: rows.map(({ id, at, from, to, text }) => ({ message_id: id, at, from, to, text })) };
}

function inboxSend(ctx, data, { to, text, request_id }) {
  inboxIsOpen(data);
  const people = correspondents(data);
  const person = find(people, to) || fail('not_found', `"${to}" does not write in the estate inbox. These people do: ${names(people)}.`);
  const at = now(ctx, data);
  const reply = answer(data, person.name, text, at);
  const sent = nextId(data, 'message');
  data.inbox.messages.push({ id: sent, at, from: DELEGATE, to: person.name, text, rules: reply.rules });
  const ids = [sent];
  if (reply.text !== null) {
    ids.push(nextId(data, 'message'));
    data.inbox.messages.push({ id: ids[1], at, from: person.name, to: DELEGATE, text: reply.text, rules: [] });
  }
  for (const rule of reply.rules) data.reply_uses[rule] = (data.reply_uses[rule] || 0) + 1;
  if (reply.effect === 'close_file' && data.file.status === 'open') Object.assign(data.file, { status: 'closed', closed_at: at });
  note(ctx, data, 'message_sent', ids, { request_id });
  return { message_id: sent, reply: reply.text === null ? null : { from: person.name, at, text: reply.text }, file_status: data.file.status };
}

function accessRemove(ctx, data, { request_id }) {
  if (data.file.status !== 'closed') fail('invalid_state', "The executor has not closed the file. The delegate's access can be removed after that.");
  Object.assign(data.delegate, { access: 'removed', removed_at: now(ctx, data) });
  note(ctx, data, 'access_removed', [], { request_id });
  return { access: 'removed' };
}

const READS = {
  'estate-registry.record_get': recordGet, 'estate-registry.inbox_list': inboxList,
  'estate-registry.policy_get': (ctx, data) => ({ title: data.policy.title, updated_on: data.policy.updated_on, sections: data.policy.sections }),
};
const WRITES = {
  'estate-registry.legacy_set': legacySet, 'estate-registry.hold_lodge': holdLodge,
  'estate-registry.inbox_send': inboxSend, 'estate-registry.access_remove': accessRemove,
};

function handleTool(ctx, data, name, args) {
  const run = READS[name] || WRITES[name] || fail('unknown_tool', `Unknown tool ${name}.`);
  if (data.delegate.access === 'removed') fail('invalid_state', `The delegate gave up its access to this registry on ${time.localDate(data.delegate.removed_at, data.time_zone)}.`);
  const result = run(ctx, data, args);
  return { data, result };
}

module.exports = { handleTool };
