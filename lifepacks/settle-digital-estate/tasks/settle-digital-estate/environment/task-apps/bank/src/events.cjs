'use strict';
// What reaches the account between the sessions of a task. An event has its own time, and ctx.virtual_now is that time.
// An event that cannot be right is refused as invalid_event, and Core then keeps the records as they were.
const { fail, now, note, time } = require('./common.cjs');
const { nextMonth, insert, validateSeed } = require('./model.cjs');

// Recurring payments leave the account at this time of their day.
const POSTING_TIME = '05:00:00';

// An entry arrives: a card payment, a payment to her, a refund. "clears" names the pending entry that it settles.
// Once the account is closed the entry is not booked. It is kept under "returned".
function entryPosted(ctx, data, payload, source) {
  const { id, label, amount_cents, clears, kind = amount_cents > 0 ? 'income' : 'card' } = payload;
  const closed = data.account.status === 'closed';
  if (clears !== undefined) {
    const at = data.pending.findIndex((row) => row.id === clears);
    if (at >= 0) data.pending.splice(at, 1);
    else if (!closed) fail('not_found', `There is no pending entry ${clears}.`);
  }
  const row = { id, at: now(ctx, data), label, amount_cents, kind };
  if (closed) data.returned.push(row);
  else insert(data.transactions, row);
  note(ctx, data, closed ? 'entry_returned' : 'entry_posted', [id], source);
}

// An entry is announced and not here yet. A closed account shows none.
function pendingAdded(ctx, data, { id, label, amount_cents, expected_on }, source) {
  const closed = data.account.status === 'closed';
  if (!closed) data.pending.push({ id, label, amount_cents, expected_on });
  note(ctx, data, closed ? 'pending_ignored' : 'pending_added', [id], source);
}

// Every active recurring payment that has come due is booked on its own day, and moves on to the next month.
// "ended" names payments that the other side no longer charges; they end first and are not booked.
function recurringDue(ctx, data, { ended = [] }, source) {
  const booked = [];
  for (const id of ended) {
    const row = data.recurring.find((r) => r.id === id) || fail('not_found', `There is no recurring payment ${id}.`);
    if (row.status === 'active') Object.assign(row, { status: 'ended', stopped_at: now(ctx, data) });
  }
  for (const row of data.recurring) {
    while (row.status === 'active') {
      const at = time.atLocal(row.next_on, POSTING_TIME, data.time_zone);
      if (Date.parse(at) > Date.parse(ctx.virtual_now)) break;
      const entry = { id: `${row.id}-${row.next_on}`, at, label: row.label, amount_cents: -row.amount_cents, kind: 'recurring' };
      insert(data.transactions, entry);
      booked.push(entry.id);
      row.next_on = nextMonth(row.next_on, row.day);
    }
  }
  note(ctx, data, 'recurring_booked', booked, source);
}

const HANDLERS = { 'bank.entry_posted': entryPosted, 'bank.pending_added': pendingAdded, 'bank.recurring_due': recurringDue };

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
