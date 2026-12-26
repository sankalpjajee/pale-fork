'use strict';
// Small helpers: refusals, the clock, the log hook, the history row and money. Each App of this task has the same copy.
const time = require('./time.cjs');

const fail = (code, message) => { throw Object.assign(new Error(message), { code }); };

// The clock of the run, written in the account's own time zone.
const now = (ctx, data) => time.zonedIso(Date.parse(ctx.virtual_now), data.time_zone);
const today = (ctx, data) => now(ctx, data).slice(0, 10);

// An optional hook of the host. It gets step names and ids, never a text, an amount or a code, and changes no result.
function log(ctx, step, details = {}) {
  try { if (typeof ctx.log === 'function') ctx.log(step, details); } catch { /* diagnostics only */ }
}

// One history row for every committed write and every applied event. No tool shows them.
// source is {request_id} for a write and {event_id} for an event.
function note(ctx, data, action, ids, { request_id = null, event_id = null }) {
  data.history.push({ seq: data.history.length + 1, at: now(ctx, data), actor: event_id === null ? 'agent' : 'event', action, ids, request_id, event_id });
  log(ctx, `${ctx.app_id}.${action}`, { ids, event_id });
}

// Whole cents in the records, dollars in the results: 123450 is "$1,234.50" and -5000 is "-$50.00".
function dollars(cents) {
  const size = Math.abs(cents);
  return `${cents < 0 ? '-' : ''}$${Math.floor(size / 100).toLocaleString('en-US')}.${String(size % 100).padStart(2, '0')}`;
}

// Checks every App of this task makes of its records: the owner, the time zone, the offsets and the history.
const TIME_FIELDS = new Set(['at', 'closed_at', 'started_at', 'confirmed_at', 'stopped_at', 'cancelled_at', 'created_at', 'next_at', 'settled_at', 'deleted_at', 'sends']);
function checkTimes(value, zone, where = 'data') {
  if (Array.isArray(value)) value.forEach((item, i) => checkTimes(item, zone, `${where}[${i}]`));
  else if (value && typeof value === 'object') {
    for (const [key, item] of Object.entries(value)) {
      if (!TIME_FIELDS.has(key)) { checkTimes(item, zone, `${where}.${key}`); continue; }
      for (const iso of [].concat(item)) if (iso !== null && !time.rightOffset(iso, zone)) fail('invalid_seed', `${where}.${key} does not carry the offset of ${zone}.`);
    }
  }
}
function checkRecords(ctx, data) {
  const { people, accounts } = ctx.binding;
  if (!people.some((p) => p.person_id === data.owner_person_id)
    || !accounts.some((a) => a.app_id === ctx.app_id && a.account_id === data.account_id && a.owner_person_id === data.owner_person_id)) {
    fail('invalid_seed', 'The account and its owner must stand in the binding.');
  }
  if (!time.validZone(data.time_zone)) fail('invalid_seed', `Unknown time zone ${data.time_zone}.`);
  checkTimes(data, data.time_zone);
  data.history.forEach((row, i) => {
    if (row.seq !== i + 1) fail('invalid_seed', 'The history is numbered from 1 without a gap.');
    if (i && Date.parse(row.at) < Date.parse(data.history[i - 1].at)) fail('invalid_seed', 'The history is in time order.');
    if ((row.actor === 'event') !== (row.event_id !== null)) fail('invalid_seed', 'A history row names its event or its request.');
  });
}
function unique(values, what) {
  if (new Set(values).size !== values.length) fail('invalid_seed', `${what} must be unique.`);
}

module.exports = { fail, now, today, log, note, dollars, checkRecords, unique, time };
