'use strict';
// What the tools do. A read returns the records unchanged. A write changes the working copy, which Core checks and
// commits together with its receipt (request_id) and version (expected_version).
const { fail, now, today, note, dollars, time } = require('./common.cjs');
const { codeOf, referenceOf } = require('./code.cjs');
const { balance, insert } = require('./model.cjs');

const BY_CHECK = 'check to the address on file';
const DAYS_SHOWN = 60;

const open = (data) => { if (data.account.status !== 'open') fail('invalid_state', 'This account is closed.'); };
const payeeText = ({ pay_balance_to, pay_to_name }) => (pay_balance_to === null ? BY_CHECK : `${pay_balance_to} (${pay_to_name})`);
const entry = (data, row) => ({ on: time.localDate(row.at, data.time_zone), label: row.label, amount: dollars(row.amount_cents) });
const recurringRow = (row) => ({ id: row.id, label: row.label, kind: row.kind, amount: dollars(row.amount_cents), next_on: row.status === 'active' ? row.next_on : null, status: row.status });

function accountGet(ctx, data) {
  const { account } = data;
  return {
    bank: account.bank, name: account.name, number: account.number, account_status: account.status, balance: dollars(balance(data)),
    pending: data.pending.map((row) => ({ label: row.label, amount: dollars(row.amount_cents), expected_on: row.expected_on })),
    ...(data.returned.length ? { returned: data.returned.map((row) => entry(data, row)) } : {}),
    recurring: data.recurring.map(recurringRow),
    mobile_on_file: data.mobile_on_file, address_on_file: data.address_on_file,
  };
}

function transactionsList(ctx, data, { start, end, query }) {
  for (const day of [start, end]) if (day !== undefined && !time.validDate(day)) fail('invalid_arguments', `${day} is not a day. Write it as YYYY-MM-DD.`);
  const last = end || today(ctx, data);
  const oldest = data.transactions.length ? time.localDate(data.transactions[0].at, data.time_zone) : last;
  const first = start || (query === undefined ? time.addDays(last, 1 - DAYS_SHOWN) : oldest < last ? oldest : last);
  if (first > last) fail('invalid_arguments', 'The start is after the end.');
  // Every word of a search stands in the text or in the amount, which is found with or without "$" and commas.
  const words = (query || '').toLowerCase().split(/\s+/).filter(Boolean);
  const plain = (text) => text.replace(/[$,]/g, '');
  const found = (row) => words.every((word) => row.label.toLowerCase().includes(word) || (plain(word) !== '' && plain(row.amount).includes(plain(word))));
  const rows = data.transactions.map((row) => entry(data, row)).filter((row) => row.on >= first && row.on <= last && found(row)).reverse();
  return { start: first, end: last, rows };
}

function recurringStop(ctx, data, { ids, request_id }) {
  open(data);
  const rows = ids.map((id) => data.recurring.find((row) => row.id === id) || fail('not_found', `There is no recurring payment ${id}.`));
  for (const row of rows) if (row.status !== 'active') fail('invalid_state', `The recurring payment ${row.id} has stopped already.`);
  for (const row of rows) Object.assign(row, { status: 'stopped', stopped_at: now(ctx, data) });
  note(ctx, data, 'recurring_stopped', ids, { request_id });
  return { stopped: rows.map(recurringRow) };
}

// The account that gets the balance: its number, its name, or both in one text.
function payeeOf(data, text) {
  const key = (value) => value.toLowerCase().replace(/[^a-z0-9]/g, '');
  const hits = data.payees.filter((p) => key(text).includes(key(p.number)) || key(text) === key(p.name));
  if (hits.length !== 1) fail('not_found', `This bank has no account "${text}" that the balance can go to.`);
  return hits[0];
}

function closingStart(ctx, data, { pay_balance_to, request_id }) {
  open(data);
  if (balance(data) < 0) fail('invalid_state', 'The balance is below zero. Such an account cannot be closed.');
  const payee = pay_balance_to === undefined ? null : payeeOf(data, pay_balance_to);
  // Every start gets a new reference, so the one before and its code are void from here on.
  const number = data.history.filter((row) => row.action === 'closing_started').length + 1;
  const closing = {
    reference: referenceOf(data.code_secret, number), started_at: now(ctx, data),
    pay_balance_to: payee ? payee.number : null, pay_to_name: payee ? payee.name : null, confirmed_at: null, amount_cents: null,
  };
  data.account.closing = closing;
  note(ctx, data, 'closing_started', [closing.reference], { request_id });
  return { reference: closing.reference, code_sent_to: data.mobile_on_file, balance: dollars(balance(data)), pay_balance_to: payeeText(closing) };
}

function closingConfirm(ctx, data, { reference, code, request_id }) {
  open(data);
  const { account } = data;
  if (!account.closing) fail('invalid_state', 'No closing was started.');
  if (reference !== account.closing.reference) {
    if (data.history.some((row) => row.action === 'closing_started' && row.ids.includes(reference))) fail('invalid_state', `The closing ${reference} is void, because it was started again later.`);
    fail('not_found', `There is no closing ${reference}.`);
  }
  if (code !== codeOf(data.code_secret, reference)) fail('wrong_code', 'The code does not belong to this closing.');
  const at = now(ctx, data);
  const amount = balance(data);
  if (amount < 0) fail('invalid_state', 'The balance is below zero. Such an account cannot be closed.');
  Object.assign(account.closing, { confirmed_at: at, amount_cents: amount });
  Object.assign(account, { status: 'closed', closed_at: at });
  const how = account.closing.pay_balance_to === null ? BY_CHECK : `transfer to ${payeeText(account.closing)}`;
  if (amount > 0) insert(data.transactions, { id: `closing-${reference}`, at, label: `Account closed, balance paid by ${how}`, amount_cents: -amount, kind: 'closing' });
  for (const row of data.recurring) if (row.status === 'active') Object.assign(row, { status: 'ended', stopped_at: at });
  note(ctx, data, 'account_closed', [reference], { request_id });
  return { status_now: 'closed', paid: dollars(amount), paid_to: payeeText(account.closing) };
}

const READS = { 'bank.account_get': accountGet, 'bank.transactions_list': transactionsList, 'bank.help': (ctx, data) => ({ text: data.help }) };
const WRITES = { 'bank.recurring_stop': recurringStop, 'bank.closing_start': closingStart, 'bank.closing_confirm': closingConfirm };

function handleTool(ctx, data, name, args) {
  const run = READS[name] || WRITES[name] || fail('unknown_tool', `Unknown tool ${name}.`);
  const result = run(ctx, data, args);
  return { data, result };
}

module.exports = { handleTool };
