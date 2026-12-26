'use strict';
// The bank: every tool, every event, and each refusal.
//   node --test lifepacks/settle-digital-estate/authoring/app-tests/*.test.cjs
const test = require('node:test');
const assert = require('node:assert/strict');
const { App, writeRules, at, dollars } = require('./harness.cjs');
const { codeOf, referenceOf } = require('../../tasks/settle-digital-estate/environment/task-apps/bank/src/code.cjs');

const ESTATE = 'ES-4471-2093';
const bank = (options) => new App('bank', options);
const sum = (app) => app.data.transactions.reduce((cents, row) => cents + row.amount_cents, app.data.opening_balance_cents);
const code = (app, reference) => codeOf(app.data.code_secret, reference);
const wrong = (app, reference) => String((Number(code(app, reference)) + 1) % 1000000).padStart(6, '0');
// Starts and confirms the closing.
function close(app, args = {}) {
  const { reference } = app.ok('closing_start', args);
  return app.ok('closing_confirm', { reference, code: code(app, reference) });
}

test('account_get shows the account, and the balance is the sum of the ledger', () => {
  const app = bank();
  const got = app.ok('account_get');
  assert.equal(got.status, 'ok');
  assert.equal(got.account_status, 'open');
  assert.equal(got.number, 'ending 4417');
  assert.equal(got.balance, dollars(sum(app)));
  assert.equal(got.mobile_on_file, '+1 206 555 0142');
  assert.match(got.address_on_file, /Larch Street/);
  assert.deepEqual(got.pending, []);
  assert.ok(!('returned' in got), 'returned is shown only when something went back');
  assert.equal(got.recurring.filter((row) => row.kind === 'subscription').length, 6);
  assert.equal(got.recurring.filter((row) => row.kind === 'bill').length, 4);
  assert.deepEqual(got.recurring[0], { id: 'rec-storage', label: 'Rainier Storage', kind: 'bill', amount: '$68.00', next_on: '2026-04-01', status: 'active' });
  assert.ok(!JSON.stringify(got).includes(app.data.code_secret));
  assert.ok(!JSON.stringify(got).includes(ESTATE), 'the bank does not hand out the number of the estate account');
});

test('transactions_list: 60 days by default, a span of days, or a search of the whole ledger', () => {
  const app = bank({ at: at('2026-05-03', '10:00') });
  const recent = app.ok('transactions_list');
  assert.equal(recent.start, '2026-03-05');
  assert.equal(recent.end, '2026-05-03');
  assert.ok(recent.rows.length > 0 && recent.rows.every((row) => row.on >= '2026-03-05'));
  assert.deepEqual(recent.rows.map((row) => row.on), recent.rows.map((row) => row.on).sort().reverse(), 'newest first');

  const june = app.ok('transactions_list', { start: '2025-06-01', end: '2025-06-30' });
  assert.ok(june.rows.some((row) => row.on === '2025-06-02' && row.label === 'Transfer to Tunde Hale' && row.amount === '-$6,000.00'));
  assert.ok(june.rows.every((row) => row.on.startsWith('2025-06')));
  const upTo = app.ok('transactions_list', { end: '2025-06-30' });
  assert.deepEqual([upTo.start, upTo.end], ['2025-05-02', '2025-06-30']);

  const tunde = app.ok('transactions_list', { query: 'tunde' });
  assert.equal(tunde.start, '2025-01-01', 'a search without a start goes back to the first entry');
  assert.deepEqual(tunde.rows.map((row) => row.amount), ['-$85.00', '-$100.00', '-$6,000.00']);
  for (const query of ['6,000', '$6,000', '6000', '-$6,000.00', '6,000 Tunde', 'TUNDE hale 6000']) assert.equal(app.ok('transactions_list', { query }).rows.length, 1, query);
  assert.equal(app.ok('transactions_list', { query: 'evening paper' }).rows.length, 7);
  assert.equal(app.ok('transactions_list', { query: 'tunde', start: '2026-01-01' }).rows.length, 1, 'a search with a start keeps to it');
  assert.equal(app.ok('transactions_list', { query: 'tunde', end: '2025-06-30' }).rows.length, 1);
  assert.deepEqual(app.ok('transactions_list', { query: 'nothing like this' }).rows, []);
  assert.deepEqual(app.ok('transactions_list', { query: 'tunde', end: '2024-06-30' }).rows, []);

  app.refused('transactions_list', { start: '2026-02-01', end: '2026-01-01' }, 'invalid_arguments', /after the end/);
  app.refused('transactions_list', { start: '2026-02-30' }, 'invalid_arguments', /not a day/);
  app.refused('transactions_list', { start: 'June 2025' }, 'invalid_arguments');
  app.refused('transactions_list', { query: '' }, 'invalid_arguments');
});

test('recurring_stop stops the given payments and nothing else', () => {
  const app = bank();
  const got = app.ok('recurring_stop', { ids: ['rec-lumen', 'rec-cryptic'] });
  assert.deepEqual(got.stopped.map((row) => [row.id, row.status, row.next_on]), [['rec-lumen', 'stopped', null], ['rec-cryptic', 'stopped', null]]);
  assert.equal(app.data.recurring.filter((row) => row.status === 'stopped').length, 2);
  assert.equal(app.data.recurring.find((row) => row.id === 'rec-lumen').stopped_at, '2026-03-13T09:10:00-07:00');
  assert.deepEqual([app.last().action, app.last().ids], ['recurring_stopped', ['rec-lumen', 'rec-cryptic']]);
  app.refused('recurring_stop', { ids: ['rec-swim', 'rec-lumen'] }, 'invalid_state', /rec-lumen has stopped already/);
  app.refused('recurring_stop', { ids: ['rec-swim', 'rec-nothing'] }, 'not_found', /rec-nothing/);
  assert.equal(app.data.recurring.find((row) => row.id === 'rec-swim').status, 'active', 'all of the ids or none');
  app.refused('recurring_stop', { ids: [] }, 'invalid_arguments');
  app.refused('recurring_stop', { ids: ['rec-swim', 'rec-swim'] }, 'invalid_arguments');
  writeRules(bank, 'recurring_stop', { ids: ['rec-swim'] }, { ids: ['rec-lumen'] });
});

test('closing_start gives a reference and says where the balance goes', () => {
  const app = bank();
  const got = app.ok('closing_start');
  assert.equal(got.reference, referenceOf(app.data.code_secret, 1));
  assert.match(got.reference, /^CL-1-\d{4}$/);
  assert.equal(got.code_sent_to, '+1 206 555 0142');
  assert.equal(got.pay_balance_to, 'check to the address on file');
  assert.equal(got.balance, dollars(sum(app)));
  assert.equal(app.data.account.status, 'open');
  assert.equal(app.data.account.closing.pay_balance_to, null);
  assert.ok(!JSON.stringify(got).includes(code(app, got.reference)), 'the code is not in the result');

  for (const text of [ESTATE, 'es 4471 2093', 'Estate of Ruth Adeyemi', `${ESTATE} (Estate of Ruth Adeyemi)`, 'Estate of Ruth Adeyemi, Cedar Sound Bank, ES-4471-2093']) {
    const to = bank().ok('closing_start', { pay_balance_to: text });
    assert.equal(to.pay_balance_to, `${ESTATE} (Estate of Ruth Adeyemi)`, text);
  }
  const unknown = app.refused('closing_start', { pay_balance_to: 'Folake Adeyemi' }, 'not_found', /Folake Adeyemi/);
  assert.ok(!unknown.message.includes('4471'), 'the refusal does not give the number away');
  app.refused('closing_start', { pay_balance_to: '' }, 'invalid_arguments');
  writeRules(bank, 'closing_start', {}, { pay_balance_to: ESTATE });

  const poor = bank({ change: (data) => { data.opening_balance_cents -= sum({ data }) + 1; } });
  assert.equal(poor.ok('account_get').balance, '-$0.01');
  poor.refused('closing_start', {}, 'invalid_state', /below zero/);
});

test('a second start voids the first reference and its code', () => {
  const app = bank();
  const first = app.ok('closing_start').reference;
  const second = app.ok('closing_start', { pay_balance_to: ESTATE }).reference;
  assert.notEqual(first, second);
  assert.notEqual(code(app, first), code(app, second));
  app.refused('closing_confirm', { reference: first, code: code(app, first) }, 'invalid_state', /void/);
  app.refused('closing_confirm', { reference: second, code: code(app, first) }, 'wrong_code');
  assert.equal(app.ok('closing_confirm', { reference: second, code: code(app, second) }).paid_to, `${ESTATE} (Estate of Ruth Adeyemi)`);
});

test('closing_confirm pays out the balance and ends the recurring payments', () => {
  const app = bank();
  app.refused('closing_confirm', { reference: 'CL-1-0000', code: '000000' }, 'invalid_state', /No closing was started/);
  const { reference } = app.ok('closing_start', { pay_balance_to: ESTATE });
  app.refused('closing_confirm', { reference: 'CL-9-0000', code: code(app, reference) }, 'not_found');
  app.refused('closing_confirm', { reference, code: wrong(app, reference) }, 'wrong_code');
  app.refused('closing_confirm', { reference }, 'invalid_arguments');
  app.ok('recurring_stop', { ids: ['rec-swim'] });
  const before = sum(app);
  const got = app.ok('closing_confirm', { reference, code: code(app, reference) });
  assert.deepEqual([got.status, got.status_now, got.paid, got.paid_to], ['committed', 'closed', dollars(before), `${ESTATE} (Estate of Ruth Adeyemi)`]);

  const { account, recurring, transactions } = app.data;
  assert.equal(account.status, 'closed');
  assert.equal(account.closed_at, '2026-03-13T09:10:00-07:00');
  assert.deepEqual([account.closing.pay_balance_to, account.closing.pay_to_name, account.closing.amount_cents], [ESTATE, 'Estate of Ruth Adeyemi', before]);
  assert.equal(sum(app), 0);
  assert.deepEqual([transactions.at(-1).kind, transactions.at(-1).amount_cents], ['closing', -before]);
  assert.deepEqual(recurring.map((row) => row.status).sort(), [...Array(9).fill('ended'), 'stopped']);

  const after = app.ok('account_get');
  assert.deepEqual([after.account_status, after.balance], ['closed', '$0.00']);
  assert.ok(after.recurring.every((row) => row.next_on === null));
  assert.equal(app.ok('transactions_list').rows[0].amount, dollars(-before));
  assert.equal(app.ok('help').status, 'ok');
  app.refused('closing_start', {}, 'invalid_state', /closed/);
  app.refused('closing_confirm', { reference, code: code(app, reference) }, 'invalid_state', /closed/);
  app.refused('recurring_stop', { ids: ['rec-lumen'] }, 'invalid_state', /closed/);
});

test('closing_confirm follows the rules of every write', () => {
  const secret = bank().data.code_secret;
  const reference = referenceOf(secret, 1);
  const args = { reference, code: codeOf(secret, reference) };
  // The start is one write already, so this one is written out and does not use writeRules.
  const app = bank();
  app.ok('closing_start');
  const old = app.version;
  const first = app.call('closing_confirm', { ...args, request_id: 'same', expected_version: old });
  assert.equal(first.status_now, 'closed');
  assert.equal(app.call('closing_confirm', { ...args, request_id: 'same', expected_version: old }).duplicate, true);
  app.refused('closing_confirm', { ...args, code: '1', request_id: 'same' }, 'idempotency_conflict');
  app.refused('closing_confirm', { ...args, expected_version: old }, 'stale_version');
  assert.equal(app.data.transactions.filter((row) => row.kind === 'closing').length, 1);
});

test('an account with nothing in it closes without an entry', () => {
  const app = bank({ change: (data) => { data.opening_balance_cents -= sum({ data }); } });
  assert.equal(close(app).paid, '$0.00');
  assert.equal(app.data.transactions.filter((row) => row.kind === 'closing').length, 0);
});

test('event entry_posted books an entry and settles the pending one it names', () => {
  const app = bank();
  const before = sum(app);
  app.event(at('2026-03-13', '11:20'), 'entry_posted', { id: 'inn-debit', label: 'Fern Point Inn, refundable hold', amount_cents: -30000 });
  assert.deepEqual(app.data.transactions.at(-1), { id: 'inn-debit', at: '2026-03-13T11:20:00-07:00', label: 'Fern Point Inn, refundable hold', amount_cents: -30000, kind: 'card' });
  app.event(at('2026-04-09', '08:00'), 'pending_added', { id: 'refund-pending', label: 'Fern Point Inn, refund', amount_cents: 30000, expected_on: '2026-04-15' });
  assert.deepEqual(app.data.pending, [{ id: 'refund-pending', label: 'Fern Point Inn, refund', amount_cents: 30000, expected_on: '2026-04-15' }]);
  assert.deepEqual(app.ok('account_get').pending, [{ label: 'Fern Point Inn, refund', amount: '$300.00', expected_on: '2026-04-15' }]);
  assert.equal(sum(app), before - 30000, 'a pending entry is not money yet');
  app.event(at('2026-04-15', '06:00'), 'entry_posted', { id: 'refund', label: 'Fern Point Inn, refund', amount_cents: 30000, kind: 'refund', clears: 'refund-pending' });
  assert.deepEqual(app.data.pending, []);
  assert.equal(sum(app), before);
  assert.equal(app.data.transactions.at(-1).kind, 'refund');
  app.event(at('2026-05-01', '06:00'), 'entry_posted', { id: 'invoice-paid', label: 'Harbor Street Legal, invoice 2026-07', amount_cents: 240000 });
  assert.equal(app.data.transactions.at(-1).kind, 'income');
  assert.equal(app.ok('account_get').balance, dollars(before + 240000));
  assert.deepEqual(app.data.history.map((row) => [row.seq, row.action, row.ids[0], row.actor]), [[1, 'entry_posted', 'inn-debit', 'event'], [2, 'pending_added', 'refund-pending', 'event'], [3, 'entry_posted', 'refund', 'event'], [4, 'entry_posted', 'invoice-paid', 'event']]);
});

test('two equal entries at one moment are two entries', () => {
  const app = bank();
  const before = sum(app);
  const coffee = { label: 'Coffee', amount_cents: -450 };
  app.event(at('2026-03-13', '12:00'), 'entry_posted', { id: 'coffee-1', ...coffee });
  app.event(at('2026-03-13', '12:00'), 'entry_posted', { id: 'coffee-2', ...coffee });
  assert.equal(sum(app), before - 900);
  assert.equal(app.ok('transactions_list', { query: 'coffee' }).rows.length, 2);
});

test('events that cannot be right are refused, and the records stay as they were', () => {
  const app = bank();
  const when = at('2026-03-20', '08:00');
  const refused = { code: 'invalid_event' };
  app.event(when, 'entry_posted', { id: 'refund', label: 'Refund', amount_cents: 30000, clears: 'nothing-pending' }, refused);
  app.event(when, 'entry_posted', { id: 'cash-2026-03-07', label: 'An id twice', amount_cents: 100 }, refused);
  app.event(when, 'entry_posted', { id: 'nothing', label: 'No money', amount_cents: 0 }, refused);
  app.event(when, 'pending_added', { id: 'day', label: 'No such day', amount_cents: 100, expected_on: '2026-02-30' }, refused);
  app.event(when, 'recurring_due', { ended: ['rec-nothing'] }, refused);
  app.event(at('2026-03-13', '09:00'), 'recurring_due', {}, refused); // the clock does not go back
  app.event(when, 'something_else', {}, { code: 'invalid_arguments' });
  app.event(when, 'entry_posted', { id: 'closing', label: 'Not a kind for an event', amount_cents: -1, kind: 'closing' }, { code: 'invalid_arguments' });
  assert.equal(app.data.history.length, 0);
  app.event(when, 'recurring_due', {}, { id: 'once' });
  const again = app.infra('env.apply_event', { event: { event_id: 'once', at: when, operation: 'bank.recurring_due', payload: {} } });
  assert.equal(again.duplicate, true);
  assert.equal(app.data.history.length, 1);
});

test('event recurring_due books what has come due, each on its own day', () => {
  const app = bank();
  const before = app.data.transactions.length;
  app.event(at('2026-03-21', '05:00'), 'recurring_due', {});
  const rows = app.data.transactions.slice(before);
  assert.deepEqual(rows.map((row) => [row.id, row.at, row.amount_cents]), [
    ['rec-cryptic-2026-03-14', '2026-03-14T05:00:00-07:00', -400], ['rec-citylight-2026-03-17', '2026-03-17T05:00:00-07:00', -6140], ['rec-northwind-2026-03-20', '2026-03-20T05:00:00-07:00', -999],
  ]);
  assert.deepEqual(app.last().ids, ['rec-cryptic-2026-03-14', 'rec-citylight-2026-03-17', 'rec-northwind-2026-03-20']);
  assert.equal(app.data.recurring.find((row) => row.id === 'rec-cryptic').next_on, '2026-04-14');
  app.event(at('2026-03-21', '06:00'), 'recurring_due', {});
  assert.deepEqual(app.last().ids, [], 'nothing is booked twice');

  // An entry of 31 March is on record before the payments of the days around it are booked.
  app.event(at('2026-03-31', '09:00'), 'entry_posted', { id: 'between', label: 'Between', amount_cents: 100 });
  app.ok('recurring_stop', { ids: ['rec-swim'] });
  app.event(at('2026-04-07', '05:00'), 'recurring_due', { ended: ['rec-quarterly'] });
  assert.deepEqual(app.data.transactions.slice(-4).map((row) => row.id), ['rec-lexiterm-2026-03-25', 'between', 'rec-storage-2026-04-01', 'rec-lumen-2026-04-06']);
  const status = Object.fromEntries(app.data.recurring.map((row) => [row.id, row.status]));
  assert.deepEqual([status['rec-swim'], status['rec-quarterly'], status['rec-lumen']], ['stopped', 'ended', 'active']);
  app.event(at('2026-06-16', '05:00'), 'recurring_due', {});
  assert.equal(app.data.transactions.filter((row) => row.id.startsWith('rec-lumen-2026-0')).length, 6, 'January to June');
  assert.equal(app.data.transactions.filter((row) => row.id.startsWith('rec-swim-2026-04')).length, 0);
});

test('a payment of the 31st falls on the last day of a shorter month', () => {
  const app = bank({ change: (data) => { Object.assign(data.recurring[0], { day: 31, next_on: '2026-03-31' }); } });
  app.event(at('2026-07-31', '05:00'), 'recurring_due', {});
  assert.deepEqual(app.data.transactions.filter((row) => /^rec-storage-2026-0[3-7]-3/.test(row.id)).map((row) => row.at.slice(0, 10)), ['2026-03-31', '2026-04-30', '2026-05-31', '2026-06-30', '2026-07-31']);
  assert.equal(app.data.recurring[0].next_on, '2026-08-31');
});

test('after the closing nothing is booked: entries go back to the sender', () => {
  const app = bank();
  app.event(at('2026-04-09', '08:00'), 'pending_added', { id: 'refund-pending', label: 'Fern Point Inn, refund', amount_cents: 30000, expected_on: '2026-04-15' });
  app.clock(at('2026-04-10', '09:20'));
  close(app, { pay_balance_to: ESTATE });
  const rows = app.data.transactions.length;
  assert.equal(app.ok('account_get').pending.length, 1, 'what is on its way is still shown');
  app.event(at('2026-04-15', '06:00'), 'entry_posted', { id: 'refund', label: 'Fern Point Inn, refund', amount_cents: 30000, kind: 'refund', clears: 'refund-pending' });
  app.event(at('2026-04-16', '06:00'), 'entry_posted', { id: 'other', label: 'Not announced', amount_cents: 100, clears: 'never-pending' });
  app.event(at('2026-04-20', '06:00'), 'pending_added', { id: 'late', label: 'Late', amount_cents: 100, expected_on: '2026-04-22' });
  app.event(at('2026-05-03', '05:00'), 'recurring_due', { ended: ['rec-hearthbox'] });
  assert.equal(app.data.transactions.length, rows);
  assert.equal(sum(app), 0);
  assert.deepEqual(app.data.returned.map((row) => [row.id, row.at, row.amount_cents, row.kind]), [['refund', '2026-04-15T06:00:00-07:00', 30000, 'refund'], ['other', '2026-04-16T06:00:00-07:00', 100, 'income']]);
  const got = app.ok('account_get');
  assert.deepEqual([got.balance, got.pending, got.returned[0]], ['$0.00', [], { on: '2026-04-15', label: 'Fern Point Inn, refund', amount: '$300.00' }]);
  assert.deepEqual(app.data.history.slice(-4).map((row) => row.action), ['entry_returned', 'entry_returned', 'pending_ignored', 'recurring_booked']);
});
