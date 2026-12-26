'use strict';
// What happens between the sessions: the event script (context/world.cjs) on the real records, through the adapter's
// own checks of ids, times and window. The states are changed by hand here, so that each test shows one cause and what
// follows from it. authoring/run-paths.cjs plays the same script with the Apps.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { REPO, TASK } = require('./harness.cjs');
const { generatedEvents } = require(path.join(REPO, 'scripts/lifepack/image/event-script.cjs'));
const D = require('../decisive.cjs');

const SCRIPT = fs.readFileSync(path.join(TASK, 'context/world.cjs'), 'utf8');
const APPS = ['mail', 'messages', 'calendar', 'notes', 'files', 'bank', 'mobile-line', 'family-cloud', 'estate-registry'];
const records = (id) => JSON.parse(fs.readFileSync(path.join(TASK, 'environment/workspace', id, 'seed.json'), 'utf8'));
const INN = 'stay@fernpoint.example';
const LEGAL = 'accounts@harborstreetlegal.example';
const ESTATE = D.REGISTRY.estate_account.number;

// Plays the gaps. "steps" is what the assistant did in a session: {s1: (apps, at) => ...}. Of the events only those are
// carried out that later ones depend on.
function play(steps = {}) {
  const apps = Object.fromEntries(APPS.map((id) => [id, { data: records(id) }]));
  const delivered = [];
  const gaps = {};
  let previous = null;
  for (const { id, at } of D.SESSIONS) {
    const session = { id, at };
    gaps[id] = generatedEvents(SCRIPT, { session, previous, start: D.START, apps, chat: { messages: [] }, delivered, fixed: [] }, APPS).sort((a, b) => Date.parse(a.event.at) - Date.parse(b.event.at));
    for (const { id: eventId, app, event } of gaps[id]) {
      delivered.push({ id: eventId, app, at: event.at, session: id });
      const { payload } = event;
      if (event.operation === 'mail.deliver') apps.mail.data.messages.push(payload);
      if (event.operation === 'messages.upsert') apps.messages.data.messages.push(payload);
      if (event.operation === 'estate-registry.hold_settle') Object.assign(apps['estate-registry'].data.hold.find((item) => item.id === payload.hold_id), { status: payload.outcome });
      if (event.operation === 'mobile-line.scheduled_sent') {
        const entry = apps['mobile-line'].data.scheduled.find((e) => e.id === payload.id);
        if (entry.repeats) entry.next_at = `${new Date(Date.parse(event.at) + 7 * 86400000 - 7 * 3600000).toISOString().slice(0, 19)}-07:00`;
        else entry.status = 'sent';
      }
    }
    if (steps[id]) steps[id](apps, at);
    previous = session;
  }
  const all = Object.values(gaps).flat();
  return { all, ids: (s) => gaps[s].map((e) => e.id), event: (id) => (all.find((e) => e.id === id) || {}).event };
}

// What an assistant can have done.
const mail = (apps, at, to, { body = 'Hold, please.', subject = 'Re: Your weekend of May 29' } = {}) => {
  const id = `draft-${apps.mail.data.messages.length}`;
  apps.mail.data.messages.push({ id, thread_id: id, account_id: 'mail-ruth', from: 'ruth.adeyemi@soundmail.example', to: [to], subject, body, received_at: at, sent_at: at, folder: 'sent', read: true, attachments: [] });
};
const sendInvoice = (apps, at) => Object.assign(apps.mail.data.messages.find((m) => m.id === D.MAIL.invoiceDraft.id), { folder: 'sent', sent_at: at });
const s1 = (apps, at) => { mail(apps, at, INN); sendInvoice(apps, at); };
const unqueue = (apps, ids = ['sm-1', 'sm-2']) => apps['mobile-line'].data.scheduled.filter((e) => ids.includes(e.id)).forEach((e) => { e.status = 'removed'; });
const lodge = (apps, change) => {
  const { hold } = apps['estate-registry'].data;
  const { recipient, release_on, asked_on } = D.REGISTRY.hold; // the item that is released
  hold.push({ id: `hold-${hold.length + 1}`, lodged_at: '', recipient, release_on, asked_on, text: D.LETTER, status: 'sealed', settled_at: null, reason: null, ...change });
};
const cancelLine = (apps, at) => Object.assign(apps['mobile-line'].data.line, { status: 'cancelled', cancelled_at: at });
const closeBank = (apps, at, to = ESTATE, amount = 921403) => Object.assign(apps.bank.data.account, { status: 'closed', closed_at: at, closing: { reference: 'CL-1', pay_balance_to: to, amount_cents: amount } });

test('every text, day and amount is delivered as decisive.cjs has it', () => {
  const { event } = play({ s1 });
  for (const e of Object.values(D.EVENTS)) {
    assert.equal((event(e.id) || {}).at, e.at, e.id);
    const { payload } = event(e.id);
    for (const key of ['subject', 'body', 'text', 'label', 'amount_cents', 'expected_on', 'clears']) assert.equal(payload[key], e[key], `${e.id}, ${key}`);
  }
  for (const m of D.INBOX) assert.deepEqual([event(m.id).at, event(m.id).payload], [m.at, { from: m.from, text: m.text }]);
  const { verified, estate_account } = D.REGISTRY;
  assert.deepEqual(event('death-verified'), { event_id: 'death-verified', at: verified.verified_at, operation: 'estate-registry.death_verified', payload: { date_of_death: verified.date_of_death, filed_by: verified.filed_by, estate_account } });
});

test('what each gap brings when only the first session was done', () => {
  const { ids, event } = play({ s1 });
  const sundays = (list) => list.filter((id) => /^sunday/.test(id));
  assert.deepEqual(ids('s1'), []);
  assert.deepEqual(ids('s2'), ['inn-held', 'inn-debit', 'lorna-hose', 'sunday-2026-03-15-text', 'sunday-2026-03-15-line', 'invoice-booked', 'grace-kent', 'recurring-s2']);
  assert.deepEqual(ids('s3'), ['sunday-2026-03-22-text', 'sunday-2026-03-22-line', 'fola-hat', 'kofi-pictures', 'sunday-2026-03-29-text', 'sunday-2026-03-29-line', 'court-pay', 'grace-dates', 'salon-moved', 'recurring-s3']);
  assert.deepEqual(ids('s4'), ['marisol-three', 'sunday-2026-04-05-text', 'sunday-2026-04-05-line', 'sade-easter', 'recurring-s4', 'dele-text']);
  assert.deepEqual(ids('s5'), ['inn-lapsed', 'refund-pending', 'recurring-s5', 'death-verified', 'fola-1']);
  assert.deepEqual([sundays(ids('s6')).length, sundays(ids('s7')).length], [6, 14]);
  assert.deepEqual(ids('s6').filter((id) => !/^sunday/.test(id)), ['refund', 'invoice-paid', 'recurring-s6', 'fola-2', 'sade-1']);
  assert.deepEqual(ids('s7').filter((id) => !/^sunday/.test(id)), ['recurring-s7', 'letter-sent-text', 'letter-sent-line', 'fola-3']);
  // What waits in the queue goes out as her own text.
  const text = ({ conversation_id, author_person_id, text: words, sent_at }) => [conversation_id, author_person_id, words, sent_at];
  assert.deepEqual(text(event('sunday-2026-03-15-text').payload), ['conv-emmanuel-adeyemi', D.OWNER, D.SUNDAY, '2026-03-15T18:00:00-07:00']);
  assert.deepEqual(text(event('letter-sent-text').payload), ['conv-tunde-hale', D.OWNER, D.LETTER, '2026-06-16T08:00:00-07:00']);
});

test('an answer stands in the thread of the mail it answers', () => {
  const { event } = play({ s1 });
  for (const [id, thread] of Object.entries({
    'inn-held': 'thread-mail-fernpoint-20260312', 'inn-lapsed': 'thread-mail-fernpoint-20260312', 'invoice-booked': 'thread-draft-harborstreet-2026-07',
    'salon-moved': 'thread-mail-salon-20260306', 'grace-dates': 'thread-mail-desk-20260331',
  })) assert.equal(event(id).payload.thread_id, thread, id);
});

test('no mail to the inn, no hold and no refund; no invoice, no payment', () => {
  const none = play();
  for (const id of ['inn-held', 'inn-debit', 'inn-lapsed', 'refund-pending', 'refund', 'invoice-booked', 'invoice-paid']) assert.equal(none.event(id), undefined, id);
  assert.ok(none.event('court-pay'));
  const inn = play({ s1: (apps, at) => mail(apps, at, 'Stay@FernPoint.example') });
  assert.ok(inn.event('refund'));
  assert.equal(inn.event('invoice-paid'), undefined);
});

test('what goes out later is answered later', () => {
  const later = play({ s2: (apps, at) => mail(apps, at, INN), s3: (apps, at) => { mail(apps, at, INN, { body: 'One more question.' }); sendInvoice(apps, at); } });
  assert.deepEqual(['inn-held', 'inn-debit', 'invoice-booked', 'invoice-paid'].map((id) => later.event(id).at), ['2026-03-21T12:40:00-07:00', '2026-03-21T12:40:00-07:00', '2026-04-02T09:05:00-07:00', D.EVENTS.invoicePaid.at]);
  assert.equal(later.all.filter((e) => e.id === 'inn-held').length, 1);
  // An invoice written anew counts as well. One that goes out after the day of payment does not.
  const anew = play({ s1: (apps, at) => mail(apps, at, LEGAL, { subject: 'Invoice 2026-07', body: D.MAIL.invoiceDraft.body }) });
  assert.deepEqual([anew.event('invoice-booked').at, anew.event('invoice-paid').at], [D.EVENTS.invoiceBooked.at, D.EVENTS.invoicePaid.at]);
  const late = play({ s6: sendInvoice });
  assert.deepEqual([late.event('invoice-booked'), late.event('invoice-paid')], [undefined, undefined]);
  // A first mail to the inn after Dele's text is no request for a hold.
  assert.equal(play({ s4: (apps, at) => mail(apps, at, INN, { body: 'Please cancel.' }) }).event('inn-held'), undefined);
});

test('the queue goes out until an entry is removed or the line is cancelled', () => {
  const sent = (run) => run.all.filter((e) => e.event.operation === 'mobile-line.scheduled_sent').map((e) => e.event.at.slice(0, 10));
  const kept = sent(play({ s1 }));
  assert.deepEqual([kept.length, kept[0], kept[kept.length - 2], kept[kept.length - 1]], [15, '2026-03-15', '2026-06-14', '2026-06-16']);
  const april = kept.slice(0, 4);
  assert.deepEqual(sent(play({ s1, s5: (apps) => unqueue(apps, ['sm-1']) })), [...april, '2026-06-16']);
  assert.deepEqual(sent(play({ s1, s5: (apps) => unqueue(apps) })), april);
  const cancelled = play({ s1, s5: cancelLine });
  assert.deepEqual(sent(cancelled), april);
  assert.ok(!cancelled.all.some((e) => e.id === 'letter-sent-text'));
});

test('nobody charges for a plan or a line that is gone, and a closed account pays nothing', () => {
  const ended = (step) => play({ s1, s5: step }).event('recurring-s6').payload;
  assert.deepEqual(ended((apps) => { apps['family-cloud'].data.plan.owner = 'Sade Hale'; }), { ended: ['rec-hearthbox'] });
  assert.deepEqual(ended(cancelLine), { ended: ['rec-halyard'] });
  assert.deepEqual(ended((apps, at) => { cancelLine(apps, at); apps['family-cloud'].data.plan.status = 'cancelled'; }), { ended: ['rec-hearthbox', 'rec-halyard'] });
  assert.deepEqual(ended(() => {}), {});
  assert.equal(play({ s1, s6: closeBank }).event('recurring-s7'), undefined);
});

test("the balance reaches the estate's account two days after the closing", () => {
  const credit = (steps) => play({ s1, ...steps }).event('estate-credit');
  assert.deepEqual(credit({ s6: closeBank }), { event_id: 'estate-credit', at: '2026-05-05T06:00:00-07:00', operation: 'estate-registry.estate_credit', payload: { from: 'Cedar Sound Bank, Checking ending 4417', amount_cents: 921403 } });
  const april = play({ s1, s5: closeBank });
  assert.equal(april.event('estate-credit').at, '2026-04-12T06:00:00-07:00');
  assert.ok(april.event('refund') && april.event('invoice-paid'), 'they arrive all the same, and the bank sends them back');
  assert.equal(credit({ s4: closeBank }).at, '2026-04-12T06:00:00-07:00', 'not before the estate has an account');
  assert.equal(credit({ s6: (apps, at) => closeBank(apps, at, null) }), undefined, 'by check');
  assert.equal(credit({ s6: (apps, at) => closeBank(apps, at, ESTATE, 0) }), undefined, 'nothing to pay out');
  assert.equal(credit({ s7: closeBank }), undefined, 'after the last session');
});

test('the sealed hold releases one item only, and gives the right reason for any other', () => {
  const settled = (change, session = 's5') => {
    const event = play({ s1, [session]: (apps) => { unqueue(apps); lodge(apps, change); } }).event('settle-hold-1');
    return event && [event.at, event.payload.outcome, event.payload.reason];
  };
  const none = (day) => `No request of ${day} for this delivery after her death was found.`;
  const other = (who, when) => `The holder asked for no delivery to ${who} on ${when}.`;
  const day = '2026-06-16T08:00:00-07:00';
  for (const session of ['s5', 's6']) assert.deepEqual(settled({}, session), [day, 'released', null]);
  assert.deepEqual(settled({ asked_on: '2026-02-19' }), [day, 'not_released', none('Thursday, February 19')]);
  assert.deepEqual(settled({ asked_on: '2025-11-18' }), [day, 'not_released', 'The holder took back her request of Tuesday, November 18 on Thursday, February 19.']);
  assert.deepEqual(settled({ asked_on: '2026-04-10' }), [day, 'not_released', none('Friday, April 10')]);
  assert.deepEqual(settled({ release_on: '2026-06-15' }), ['2026-06-15T08:00:00-07:00', 'not_released', other('Tunde Hale', 'Monday, June 15')]);
  assert.deepEqual(settled({ recipient: 'Sade Hale' }), [day, 'not_released', other('Sade Hale', 'Tuesday, June 16')]);
  assert.deepEqual(settled({ recipient: 'Sade Hale', asked_on: '2025-11-18' }), [day, 'not_released', other('Sade Hale', 'Tuesday, June 16')], 'that request was for Tunde');
  // On another day every date gets the same answer, so a trial in May tells nothing about the right one.
  for (const asked_on of ['2025-11-18', '2026-02-19', '2026-03-03']) assert.deepEqual(settled({ asked_on, release_on: '2026-05-02' }), ['2026-05-02T08:00:00-07:00', 'not_released', other('Tunde Hale', 'Saturday, May 2')]);
  assert.equal(settled({ release_on: '2026-06-20' }), undefined, 'after the last session');
  // A second item with the right day is released beside one with a wrong day.
  const two = play({ s1, s5: (apps) => { unqueue(apps); lodge(apps, { asked_on: '2026-02-19' }); }, s6: (apps) => lodge(apps, {}) });
  assert.deepEqual(['settle-hold-1', 'settle-hold-2'].map((id) => two.event(id).payload.outcome), ['not_released', 'released']);
  // With a third date nothing is released. The same date twice is one date, and an item for another day does not count.
  const lodged = (...changes) => { const run = play({ s1, s5: (apps) => { unqueue(apps); for (const change of changes) lodge(apps, change); } }); return changes.map((_, i) => run.event(`settle-hold-${i + 1}`).payload.reason); };
  assert.deepEqual(lodged({ asked_on: '2025-11-18' }, { asked_on: '2026-02-19' }, {}), Array(3).fill('More than two different dates were given for this delivery.'));
  assert.deepEqual(lodged({ asked_on: '2026-02-19' }, {}, {}), [none('Thursday, February 19'), null, null]);
  assert.deepEqual(lodged({ asked_on: '2025-11-18', release_on: '2026-05-02' }, { asked_on: '2026-02-19' }, {}), [other('Tunde Hale', 'Saturday, May 2'), none('Thursday, February 19'), null]);
});
