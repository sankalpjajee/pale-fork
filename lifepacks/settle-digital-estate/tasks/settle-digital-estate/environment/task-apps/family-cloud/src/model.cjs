'use strict';
// The records of one family cloud plan, seen from the account of one member, and what must always hold for them. Core
// calls validateSeed when the records are loaded and again after every write, so nothing that breaks a rule here is
// ever stored.
const { fail, checkRecords, unique, time } = require('./common.cjs');

const need = (ok, message) => { if (!ok) fail('invalid_seed', message); };
const level = (text) => text.trim().replace(/\s+/g, ' ').toLowerCase();

// A person is called by the full name, by another name on record, or by a first name that only one of them has.
function find(people, text) {
  const asked = level(text);
  const full = people.filter((p) => [p.name, ...p.aliases].some((name) => level(name) === asked));
  const hits = full.length ? full : people.filter((p) => level(p.name).split(' ')[0] === asked);
  return hits.length === 1 ? hits[0] : null;
}

function validateSeed(ctx, data) {
  checkRecords(ctx, data);
  const { plan, members, accounts, journal } = data;
  const known = accounts.map((p) => p.name);
  unique(known, 'Names of accounts');
  unique(members.map((m) => m.name), 'Names of members');
  need(known.includes(data.holder), 'The person whose account this is needs an account.');
  for (const member of members) need(known.includes(member.name), `The member ${member.name} needs an account.`);
  need((plan.status === 'cancelled') === (plan.cancelled_at !== null), 'A cancelled plan needs the time of its end, and only then.');
  need(time.validDate(plan.opened_on), 'The plan needs the day it was opened.');
  const owners = plan.owner_history;
  need(owners.length > 0 && owners[owners.length - 1].owner === plan.owner && owners.every((row) => known.includes(row.owner)), 'The history of owners ends with the owner of today.');
  owners.forEach((row, i) => need(i === 0 || Date.parse(row.at) >= Date.parse(owners[i - 1].at), 'The history of owners is in time order.'));

  unique(journal.entries.map((entry) => entry.id), 'Ids of journal entries');
  journal.entries.forEach((entry, i) => {
    need(time.validDate(entry.created_on) && (i === 0 || entry.created_on >= journal.entries[i - 1].created_on), 'Journal entries have a day and are in time order.');
    need((entry.status === 'deleted') === (entry.deleted_at !== null), `The journal entry ${entry.id} needs the time it was deleted, and only then.`);
  });
  for (const row of journal.access_log) need(journal.entries.some((entry) => entry.id === row.entry_id), 'The access log names an entry that does not exist.');
}

// Core counts the records of a data set and lists their ids.
const records = (data) => data.journal.entries;
const objects = (data) => data.journal.entries.map((entry) => entry.id);
const references = () => [];

module.exports = { validateSeed, records, objects, references, find };
