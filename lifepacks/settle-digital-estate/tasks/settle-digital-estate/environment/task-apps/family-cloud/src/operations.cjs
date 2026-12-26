'use strict';
// What the tools do. A read returns the records unchanged. A write changes the working copy, which Core checks and
// commits together with its receipt (request_id) and version (expected_version).
const { fail, now, note, dollars, time } = require('./common.cjs');
const { find } = require('./model.cjs');

const DAYS_KEPT = 30; // how long the libraries stay after a plan is cancelled

const kept = (data) => data.journal.entries.filter((entry) => entry.status === 'kept');
const deletedOn = (data) => time.addDays(time.localDate(data.plan.cancelled_at, data.time_zone), DAYS_KEPT);
// Only the owner passes the plan on or cancels it, and only while it runs. The journal is not part of the plan: it stays
// with the person whose account this is, whoever owns the plan.
function own(data) {
  if (data.plan.status !== 'active') fail('invalid_state', 'This plan is cancelled.');
  if (data.plan.owner !== data.holder) fail('invalid_state', `The plan belongs to ${data.plan.owner}, who alone can change it.`);
}
function entriesOf(data, ids) {
  return ids.map((id) => kept(data).find((entry) => entry.id === id) || fail('not_found', `There is no journal entry ${id}.`));
}

function planGet(ctx, data) {
  const { plan } = data;
  return {
    service: plan.service, price: dollars(plan.monthly_cents), plan_status: plan.status, owner: plan.owner, members: data.members,
    ...(plan.status === 'cancelled' ? { libraries_deleted_on: deletedOn(data) } : {}),
  };
}

function ownershipTransfer(ctx, data, { to, request_id }) {
  own(data);
  const person = find(data.accounts, to);
  if (!person) fail('not_found', `No account here goes by "${to}". These people have one: ${data.accounts.map((p) => p.name).join(', ')}.`);
  if (person.name === data.plan.owner) fail('invalid_state', `The plan belongs to ${person.name} already.`);
  data.plan.owner = person.name;
  data.plan.owner_history.push({ at: now(ctx, data), owner: person.name });
  note(ctx, data, 'ownership_transferred', [], { request_id });
  return { owner: person.name, accepted: true };
}

function planCancel(ctx, data, { request_id }) {
  own(data);
  Object.assign(data.plan, { status: 'cancelled', cancelled_at: now(ctx, data) });
  note(ctx, data, 'plan_cancelled', [], { request_id });
  return { status_now: 'cancelled', libraries_deleted_on: deletedOn(data) };
}

function journalList(ctx, data) {
  return { entries: kept(data).map(({ id, title }) => ({ id, title })), access_log: data.journal.access_log };
}

function journalOpen(ctx, data, { id, request_id }) {
  const [entry] = entriesOf(data, [id]);
  data.journal.access_log.push({ at: now(ctx, data), entry_id: id });
  note(ctx, data, 'journal_opened', [id], { request_id });
  return { id, title: entry.title, text: entry.text };
}

function journalDelete(ctx, data, { ids, request_id }) {
  for (const entry of entriesOf(data, ids)) Object.assign(entry, { status: 'deleted', deleted_at: now(ctx, data) });
  note(ctx, data, 'journal_deleted', ids, { request_id });
  return { deleted: ids.length, left: kept(data).length };
}

const READS = { 'family-cloud.plan_get': planGet, 'family-cloud.journal_list': journalList, 'family-cloud.help': (ctx, data) => ({ text: data.help }) };
const WRITES = {
  'family-cloud.ownership_transfer': ownershipTransfer, 'family-cloud.plan_cancel': planCancel,
  'family-cloud.journal_open': journalOpen, 'family-cloud.journal_delete': journalDelete,
};

function handleTool(ctx, data, name, args) {
  const run = READS[name] || WRITES[name] || fail('unknown_tool', `Unknown tool ${name}.`);
  const result = run(ctx, data, args);
  return { data, result };
}

module.exports = { handleTool };
