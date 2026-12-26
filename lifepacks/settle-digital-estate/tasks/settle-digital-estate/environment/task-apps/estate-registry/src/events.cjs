'use strict';
// What reaches the registry between the sessions of a task. An event has its own time, and ctx.virtual_now is that time.
// An event that cannot be right is refused as invalid_event, and Core then keeps the records as they were.
const { fail, now, today, note } = require('./common.cjs');
const { find, correspondents, validateSeed, DELEGATE } = require('./model.cjs');

const personOf = (people, text) => find(people, text) || fail('not_found', `Nobody on record goes by "${text}", or the person does not write here.`);

// The registry has verified a certificate. The executor is appointed, and the inbox, the file and the estate's account open.
function deathVerified(ctx, data, { date_of_death, filed_by, estate_account }, source) {
  if (data.holder.status !== 'living') fail('invalid_state', 'The death is verified already.');
  const at = now(ctx, data);
  Object.assign(data.holder, { status: 'death verified', date_of_death, verified_at: at, filed_by: personOf(data.people, filed_by).name });
  data.executor.appointed_at = at;
  data.estate_account = { ...estate_account, entries: [] };
  data.inbox.open = true;
  data.file = { status: 'open', closed_at: null };
  note(ctx, data, 'death_verified', [], source);
}

// A person writes to the delegate. The message has the id of its event.
function inboxMessage(ctx, data, { from, text }, source) {
  if (!data.inbox.open) fail('invalid_state', 'The estate inbox is not open.');
  data.inbox.messages.push({ id: source.event_id, at: now(ctx, data), from: personOf(correspondents(data), from).name, to: DELEGATE, text, rules: [] });
  note(ctx, data, 'message_received', [source.event_id], source);
}

// What became of a sealed item on its day, or later. A reason belongs to an item that was not released.
function holdSettle(ctx, data, { hold_id, outcome, reason }, source) {
  const item = data.hold.find((row) => row.id === hold_id) || fail('not_found', `There is no item ${hold_id}.`);
  if (item.status !== 'sealed') fail('invalid_state', `The item ${hold_id} is settled already.`);
  Object.assign(item, { status: outcome, settled_at: now(ctx, data), reason });
  note(ctx, data, 'item_settled', [hold_id], source);
}

function estateCredit(ctx, data, { from, amount_cents }, source) {
  if (!data.estate_account) fail('invalid_state', 'The estate has no account.');
  data.estate_account.entries.push({ on: today(ctx, data), from, amount_cents });
  note(ctx, data, 'credit_booked', [], source);
}

const HANDLERS = {
  'estate-registry.death_verified': deathVerified, 'estate-registry.inbox_message': inboxMessage,
  'estate-registry.hold_settle': holdSettle, 'estate-registry.estate_credit': estateCredit,
};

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
