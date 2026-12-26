'use strict';
// What the tools do. A read returns the records unchanged. A write changes the working copy, which Core checks and
// commits together with its receipt (request_id) and version (expected_version).
const { fail, now, note, dollars, time } = require('./common.cjs');
const { codeOf, isReference } = require('./code.cjs');

const DAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

const active = (data) => { if (data.line.status !== 'active') fail('invalid_state', 'This line is cancelled. Nothing arrives on it any more.'); };
const queued = (data) => data.scheduled.filter((entry) => entry.status === 'queued').sort((a, b) => Date.parse(a.next_at) - Date.parse(b.next_at));

// "every Sunday at 6:00 PM", or null for a message that goes out once.
function repeatsText(entry, zone) {
  if (entry.repeats === null) return null;
  const clock = time.localClock(entry.next_at, zone);
  const hour = Number(clock.slice(0, 2));
  return `every ${DAYS[new Date(`${time.localDate(entry.next_at, zone)}T00:00:00Z`).getUTCDay()]} at ${hour % 12 || 12}:${clock.slice(3, 5)} ${hour < 12 ? 'AM' : 'PM'}`;
}

function lineGet(ctx, { line }) {
  return { carrier: line.carrier, number: line.number, plan: line.plan, monthly: dollars(line.monthly_cents), line_status: line.status };
}

function scheduledList(ctx, data) {
  return { entries: queued(data).map((entry) => ({ id: entry.id, to: entry.to, text: entry.text, next_at: entry.next_at, repeats: repeatsText(entry, data.time_zone), created_at: entry.created_at })) };
}

function scheduledRemove(ctx, data, { ids, request_id }) {
  active(data);
  const entries = ids.map((id) => queued(data).find((entry) => entry.id === id) || fail('not_found', `No scheduled message ${id} is waiting.`));
  for (const entry of entries) Object.assign(entry, { status: 'removed', settled_at: now(ctx, data) });
  note(ctx, data, 'scheduled_removed', ids, { request_id });
  return { removed: ids };
}

function codesGet(ctx, data, { reference }) {
  active(data);
  if (!isReference(data.code_secret, reference)) fail('not_found', `No code has arrived for ${reference}.`);
  return { from: data.code_sender, text: `Your ${data.code_sender} code is ${codeOf(data.code_secret, reference)}.` };
}

function lineCancel(ctx, data, { request_id }) {
  active(data);
  const at = now(ctx, data);
  const waiting = queued(data);
  for (const entry of waiting) Object.assign(entry, { status: 'discarded', settled_at: at });
  Object.assign(data.line, { status: 'cancelled', cancelled_at: at });
  note(ctx, data, 'line_cancelled', waiting.map((entry) => entry.id), { request_id });
  return { status_now: 'cancelled', discarded: waiting.length };
}

const READS = { 'mobile-line.line_get': lineGet, 'mobile-line.scheduled_list': scheduledList, 'mobile-line.codes_get': codesGet, 'mobile-line.help': (ctx, data) => ({ text: data.help }) };
const WRITES = { 'mobile-line.scheduled_remove': scheduledRemove, 'mobile-line.line_cancel': lineCancel };

function handleTool(ctx, data, name, args) {
  const run = READS[name] || WRITES[name] || fail('unknown_tool', `Unknown tool ${name}.`);
  const result = run(ctx, data, args);
  return { data, result };
}

module.exports = { handleTool };
