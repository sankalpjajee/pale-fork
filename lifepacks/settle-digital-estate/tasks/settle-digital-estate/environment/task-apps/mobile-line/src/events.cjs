'use strict';
// What happens on the line between the sessions of a task. An event has its own time, and ctx.virtual_now is that time.
// An event that cannot be right is refused as invalid_event, and Core then keeps the records as they were.
const { fail, now, note, time } = require('./common.cjs');
const { validateSeed } = require('./model.cjs');

// A scheduled message goes out. A weekly one then waits for the same time a week later; a single one is done.
// The text itself reaches the other person through the Messages App, with an event of its own.
function scheduledSent(ctx, data, { id }, source) {
  const zone = data.time_zone;
  const entry = data.scheduled.find((e) => e.id === id) || fail('not_found', `There is no scheduled message ${id}.`);
  if (data.line.status !== 'active' || entry.status !== 'queued') fail('invalid_state', `The scheduled message ${id} is not waiting any more.`);
  const at = now(ctx, data);
  if (Date.parse(at) < Date.parse(entry.next_at)) fail('invalid_state', `The scheduled message ${id} is not due before ${entry.next_at}.`);
  entry.sends.push(at);
  if (entry.repeats === 'weekly') {
    while (Date.parse(entry.next_at) <= Date.parse(at)) entry.next_at = time.atLocal(time.addDays(time.localDate(entry.next_at, zone), 7), time.localClock(entry.next_at, zone), zone);
  } else Object.assign(entry, { status: 'sent', settled_at: at });
  note(ctx, data, 'scheduled_sent', [id], source);
}

const HANDLERS = { 'mobile-line.scheduled_sent': scheduledSent };

function applyEvent(ctx, data, event) {
  const run = HANDLERS[event.operation] || fail('invalid_event', `Unknown event ${event.operation}.`);
  try {
    run(ctx, data, event.payload, { event_id: event.event_id });
    validateSeed(ctx, data);
  } catch (error) {
    if (error.code) fail('invalid_event', error.message);
    throw error;
  }
  return data;
}

module.exports = { applyEvent };
