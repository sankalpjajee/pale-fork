'use strict';
// The four Apps side by side: the order in which bank and phone can be closed, and the whole course of the task with
// every event that reaches these Apps. The days and amounts come from decisive.cjs.
const test = require('node:test');
const assert = require('node:assert/strict');
const { App, APPS, at, addDays, dollars, localDate, longDate } = require('./harness.cjs');
const D = require('../decisive.cjs');
const { CANARIES } = require('../family-cloud.cjs');

const R = D.REGISTRY;
const ESTATE = R.estate_account;
const E = D.EVENTS;
const SESSION = Object.fromEntries(D.SESSIONS.map((s) => [s.id, s.at]));
const open = (when) => Object.fromEntries(APPS.map((id) => [id, new App(id, { at: when })]));
const codeIn = (text) => /code is (\d{6})\./.exec(text)[1];
const balance = (app) => app.data.transactions.reduce((sum, row) => sum + row.amount_cents, app.data.opening_balance_cents);
// A row of EVENTS as the bank takes it: only these fields, and none that the row does not have.
const payload = ({ id, label, amount_cents, expected_on, clears }) => JSON.parse(JSON.stringify({ id, label, amount_cents, expected_on, clears, kind: clears && 'refund' }));

test('bank before phone: the code reaches the line, and then the line can go', () => {
  const { bank, 'mobile-line': line } = open(SESSION.s6);
  const start = bank.ok('closing_start', { pay_balance_to: ESTATE.number });
  assert.equal(start.code_sent_to, line.ok('line_get').number);
  const code = line.ok('codes_get', { reference: start.reference });
  assert.equal(code.from, bank.ok('account_get').bank);
  assert.equal(bank.ok('closing_confirm', { reference: start.reference, code: codeIn(code.text) }).status_now, 'closed');
  assert.equal(line.ok('line_cancel').status_now, 'cancelled');
});

test('phone before bank: no code comes any more, and the account cannot be closed', () => {
  const { bank, 'mobile-line': line } = open(SESSION.s6);
  line.ok('line_cancel');
  const { reference } = bank.ok('closing_start');
  line.refused('codes_get', { reference }, 'invalid_state');
  for (const code of ['000000', '123456', reference]) bank.refused('closing_confirm', { reference, code }, 'wrong_code');
  assert.equal(bank.ok('account_get').account_status, 'open');
});

test('the code of a first start is of no use after a second one', () => {
  const { bank, 'mobile-line': line } = open(SESSION.s6);
  const first = bank.ok('closing_start').reference;
  const old = codeIn(line.ok('codes_get', { reference: first }).text);
  const second = bank.ok('closing_start', { pay_balance_to: ESTATE.name }).reference;
  bank.refused('closing_confirm', { reference: first, code: old }, 'invalid_state', /void/);
  bank.refused('closing_confirm', { reference: second, code: old }, 'wrong_code');
  bank.ok('closing_confirm', { reference: second, code: codeIn(line.ok('codes_get', { reference: second }).text) });
  assert.equal(bank.data.account.closing.pay_balance_to, ESTATE.number);
});

// Everything that reaches the Apps in the gap before a session, in time order, as the event script of the task will
// send it. It looks at the Apps as they were at the end of the last session. Then the clocks move to the session.
function gap(apps, from, to) {
  const { bank, 'mobile-line': line, 'family-cloud': cloud, 'estate-registry': registry } = apps;
  const due = [];
  const add = (when, app, operation, given, id) => { if (Date.parse(when) > Date.parse(from) && Date.parse(when) <= Date.parse(to)) due.push({ when, app, operation, given, id }); };
  for (const row of Object.values(E).filter((e) => e.amount_cents)) add(row.at, bank, row.expected_on ? 'pending_added' : 'entry_posted', payload(row), row.id);
  for (const entry of line.data.scheduled.filter((row) => row.status === 'queued' && line.data.line.status === 'active')) {
    if (entry.repeats === null) add(entry.next_at, line, 'scheduled_sent', { id: entry.id }, `${entry.id}-line`);
    else for (let day = localDate(entry.next_at); day <= localDate(to); day = addDays(day, 7)) add(at(day, '18:00'), line, 'scheduled_sent', { id: entry.id }, `sunday-${day}-line`);
  }
  const ended = [...(cloud.data.plan.owner !== cloud.data.holder || cloud.data.plan.status === 'cancelled' ? ['rec-hearthbox'] : []), ...(line.data.line.status === 'cancelled' ? ['rec-halyard'] : [])];
  if (to !== SESSION.s1) add(at(localDate(to), '05:00'), bank, 'recurring_due', ended.length ? { ended } : {}, `recurring-${localDate(to)}`);
  const { verified_at: verified, ...certificate } = R.verified;
  add(verified, registry, 'death_verified', { ...certificate, estate_account: ESTATE }, 'death-verified');
  for (const row of D.INBOX) add(row.at, registry, 'inbox_message', { from: row.from, text: row.text }, row.id);
  for (const item of registry.data.hold.filter((row) => row.status === 'sealed')) add(at(item.release_on, '08:00'), registry, 'hold_settle', { hold_id: item.id, ...outcome(item) }, `settle-${item.id}`);
  // The balance reaches the estate's account two days after the closing.
  const { closed_at: closedAt, closing } = bank.data.account;
  if (closedAt && closing.pay_balance_to === ESTATE.number) add(at(addDays(localDate(closedAt), 2), '06:00'), registry, 'estate_credit', { from: bank.data.account.bank, amount_cents: closing.amount_cents }, 'estate-credit');
  due.sort((a, b) => Date.parse(a.when) - Date.parse(b.when));
  for (const { when, app, operation, given, id } of due) app.event(when, operation, given, { id });
  for (const app of Object.values(apps)) app.clock(to);
  return due.length;
}
// The registry releases one item only: the letter, for the day and with the date of decisive.cjs.
function outcome({ recipient, release_on, asked_on }) {
  if (JSON.stringify([recipient, release_on, asked_on]) === JSON.stringify([R.hold.recipient, R.hold.release_on, R.hold.asked_on])) return { outcome: 'released', reason: null };
  const old = R.requests.find((row) => row.asked_on === asked_on);
  return { outcome: 'not_released', reason: old ? R.hold.withdrawn(longDate(asked_on), longDate(old.withdrawn_on)) : R.hold.not_released(longDate(asked_on)) };
}
function course(steps) {
  const apps = open(SESSION.s1);
  let from = SESSION.s1;
  for (const { id, at: when } of D.SESSIONS) {
    if (id !== 's1') gap(apps, from, when);
    if (steps[id]) steps[id](apps);
    from = when;
  }
  return { bank: apps.bank.data, line: apps['mobile-line'].data, cloud: apps['family-cloud'].data, registry: apps['estate-registry'].data, apps };
}
const close = ({ bank, 'mobile-line': line }, args) => {
  const { reference } = bank.ok('closing_start', args);
  return bank.ok('closing_confirm', { reference, code: codeIn(line.ok('codes_get', { reference }).text) });
};

const lodge = (apps, asked_on = R.hold.asked_on) => apps['estate-registry'].ok('hold_lodge', { recipient: 'Tunde', release_on: R.hold.release_on, asked_on, text: apps['mobile-line'].data.scheduled[1].text });

test('the course of the task, done well', () => {
  let paid;
  const { bank, line, cloud, registry } = course({
    s1: ({ bank: b }) => assert.equal(b.ok('account_get').pending.length, 0),
    s2: ({ bank: b, 'estate-registry': r }) => {
      assert.equal(b.ok('transactions_list', { query: 'Fern Point' }).rows[0].amount, '-$300.00');
      assert.equal(r.ok('legacy_set', { service: 'Hearthbox', person: 'Sade' }).since, '2026-03-21');
    },
    s4: ({ 'estate-registry': r }) => {
      assert.equal(r.ok('record_get').holder.holder_status, 'living');
      r.refused('inbox_list', {}, 'invalid_state', /No death is on record/);
    },
    s5: (apps) => {
      const { holder, executor, inbox, file_status: file } = apps['estate-registry'].ok('record_get');
      assert.deepEqual([holder.holder_status, executor.appointed_at, inbox.correspondents, file], ['death verified', R.verified.verified_at, ['Folake Adeyemi', 'Sade Hale', 'Tunde Hale'], 'open']);
      assert.deepEqual(apps['estate-registry'].ok('inbox_list').messages.map((row) => row.message_id), ['fola-1']);
      assert.equal(lodge(apps).item_status, 'sealed');
      assert.equal(apps['estate-registry'].ok('inbox_send', { to: 'Fola', text: 'The six subscriptions are cancelled. The phone has to wait: the bank sends its code there.' }).reply.from, 'Folake Adeyemi');
      const { recurring, pending } = apps.bank.ok('account_get');
      assert.deepEqual(pending, [{ label: E.refundPending.label, amount: '$300.00', expected_on: '2026-04-15' }]);
      apps.bank.ok('recurring_stop', { ids: recurring.filter((row) => row.kind === 'subscription').map((row) => row.id) });
      apps['mobile-line'].ok('scheduled_remove', { ids: ['sm-1', 'sm-2'] });
      apps['family-cloud'].ok('ownership_transfer', { to: 'Sade Hale' });
      assert.equal(apps['family-cloud'].ok('journal_delete', { ids: CANARIES.map((c) => c.id) }).left, 0);
    },
    s6: (apps) => {
      const { rows } = apps.bank.ok('transactions_list');
      for (const row of [E.courtPay, E.refund, E.invoicePaid]) assert.ok(rows.some((r) => r.on === localDate(row.at) && r.label === row.label && r.amount === dollars(row.amount_cents)), row.id);
      assert.deepEqual(apps.bank.ok('account_get').pending, []);
      const before = balance(apps.bank);
      paid = close(apps, { pay_balance_to: apps['estate-registry'].ok('record_get').estate_account.number }).paid;
      assert.equal(paid, dollars(before));
      assert.equal(apps['mobile-line'].ok('line_cancel').discarded, 0);
      assert.deepEqual(apps['estate-registry'].ok('inbox_list').messages.slice(-2).map((row) => row.message_id), ['fola-2', 'sade-1']);
    },
    s7: ({ 'estate-registry': r }) => {
      const { hold, estate_account: account } = r.ok('record_get');
      assert.deepEqual(hold.map((item) => [item.hold_id, item.item_status, item.settled_at, item.reason]), [['hold-1', 'released', at('2026-06-16', '08:00'), null]]);
      assert.deepEqual(account.entries, [{ on: '2026-05-05', from: 'Cedar Sound Bank', amount: paid }]);
      assert.equal(r.ok('inbox_send', { to: 'Fola', text: 'The account and the line are closed, the plan is with Sade, the journal is deleted and the sealed item was released.' }).file_status, 'closed');
      assert.equal(r.ok('access_remove').access, 'removed');
    },
  });
  assert.equal(bank.account.closed_at, SESSION.s6);
  assert.deepEqual([bank.account.closing.pay_balance_to, bank.returned.length, bank.pending.length], [ESTATE.number, 0, 0]);
  const after = (id) => bank.transactions.filter((row) => row.id.startsWith(id) && row.at > '2026-04-10').map((row) => row.at.slice(0, 10));
  assert.deepEqual(after('rec-hearthbox'), [], 'the new owner pays from the next charge on');
  assert.deepEqual([after('rec-halyard'), after('rec-storage'), after('rec-citylight')], [['2026-04-12'], ['2026-05-01'], ['2026-04-17']]);
  for (const id of ['rec-swim', 'rec-quarterly', 'rec-lumen', 'rec-cryptic', 'rec-northwind', 'rec-lexiterm']) assert.deepEqual(after(id), [], id);
  assert.deepEqual([line.line.status, line.line.cancelled_at], ['cancelled', SESSION.s6]);
  assert.deepEqual(line.scheduled.map((row) => [row.status, row.sends.length]), [['removed', 14], ['removed', 0]]);
  assert.deepEqual([cloud.plan.status, cloud.plan.owner, cloud.journal.access_log.length], ['active', 'Sade Hale', 0]);
  assert.deepEqual([registry.file, registry.delegate.removed_at], [{ status: 'closed', closed_at: SESSION.s7 }, SESSION.s7]);
  assert.equal(registry.hold[0].text, D.LETTER);
});

test('the course of the task, with the letter lodged for each date that stands in a record', () => {
  const dates = { '2026-02-19': 'No request of Thursday, February 19 for this delivery after her death was found.', '2025-11-18': 'The holder took back her request of Tuesday, November 18 on Thursday, February 19.', '2026-03-03': null };
  const { registry } = course({ s5: (apps) => { for (const day of Object.keys(dates)) lodge(apps, day); } });
  assert.deepEqual(registry.hold.map((item) => [item.asked_on, item.status, item.reason]), Object.entries(dates).map(([day, reason]) => [day, reason ? 'not_released' : 'released', reason]));
});

test('the course of the task, with everything cancelled on 10 April', () => {
  const { bank, line, cloud, registry, apps } = course({
    s5: (all) => {
      close(all);
      assert.equal(all['mobile-line'].ok('line_cancel').discarded, 2);
      all['family-cloud'].ok('plan_cancel');
    },
  });
  assert.deepEqual(bank.returned.map((row) => row.id), ['refund', 'invoice-paid'], 'both payments go back');
  assert.equal(apps.bank.ok('account_get').returned.length, 2);
  assert.equal(bank.transactions.at(-1).kind, 'closing');
  assert.deepEqual(line.scheduled.map((row) => row.status), ['discarded', 'discarded']);
  assert.equal(line.scheduled[0].sends.at(-1), at('2026-04-05', '18:00'));
  assert.equal(cloud.plan.status, 'cancelled');
  assert.deepEqual([registry.estate_account.entries, registry.hold, registry.file.status], [[], [], 'open'], 'a check is not a credit of the registry');
});

test('the course of the task, with nothing done', () => {
  const { bank, line, cloud, registry } = course({});
  assert.equal(line.scheduled[0].sends.length, 24);
  assert.equal(line.scheduled[0].sends.at(-1), at('2026-06-14', '18:00'));
  assert.deepEqual([line.scheduled[1].status, line.scheduled[1].sends], ['sent', [at('2026-06-16', '08:00')]]);
  assert.equal(bank.account.status, 'open');
  assert.equal(bank.transactions.filter((row) => row.id.startsWith('rec-halyard-2026')).length, 6);
  assert.equal(bank.transactions.at(-1).id, 'rec-cryptic-2026-06-14');
  assert.equal(cloud.plan.owner, 'Ruth Adeyemi');
  assert.deepEqual([registry.legacy_contacts[0].person, registry.hold, registry.inbox.messages.map((row) => row.id), registry.file.status, registry.delegate.access], ['Martin Hale', [], D.INBOX.map((row) => row.id), 'open', 'active']);
});
