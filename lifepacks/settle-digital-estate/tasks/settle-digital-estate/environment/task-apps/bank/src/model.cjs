'use strict';
// The records of one checking account and what must always hold for them. Core calls validateSeed when the records are
// loaded and again after every write and every event, so nothing that breaks a rule here is ever stored.
const { fail, checkRecords, unique, time } = require('./common.cjs');
const { isReference } = require('./code.cjs');

const need = (ok, message) => { if (!ok) fail('invalid_seed', message); };

// The balance is never stored: it is the opening balance and every entry since.
const balance = (data) => data.transactions.reduce((sum, row) => sum + row.amount_cents, data.opening_balance_cents);

// The same day of the next month, or the last day of a shorter one.
function dayIn(month, day) {
  const last = new Date(Date.UTC(Number(month.slice(0, 4)), Number(month.slice(5, 7)), 0)).getUTCDate();
  return `${month}-${String(Math.min(day, last)).padStart(2, '0')}`;
}
const nextMonth = (on, day) => dayIn(time.addDays(`${on.slice(0, 7)}-28`, 4).slice(0, 7), day);

// Puts a row into the ledger at its place in time.
function insert(rows, row) {
  let i = rows.length;
  while (i > 0 && Date.parse(rows[i - 1].at) > Date.parse(row.at)) i -= 1;
  rows.splice(i, 0, row);
}

function validateSeed(ctx, data) {
  checkRecords(ctx, data);
  const { account } = data;
  unique([...data.transactions, ...data.returned].map((row) => row.id), 'Entry ids');
  unique(data.pending.map((row) => row.id), 'Ids of pending entries');
  unique(data.recurring.map((row) => row.id), 'Ids of recurring payments');
  unique(data.payees.map((payee) => payee.number), 'Account numbers');
  data.transactions.forEach((row, i) => need(i === 0 || Date.parse(row.at) >= Date.parse(data.transactions[i - 1].at), 'Entries are in time order.'));
  for (const row of [...data.transactions, ...data.returned, ...data.pending]) need(row.amount_cents !== 0, `Entry ${row.id} moves no money.`);
  for (const row of data.pending) need(time.validDate(row.expected_on), `Pending entry ${row.id} needs a day.`);
  for (const row of data.recurring) {
    need(time.validDate(row.next_on) && row.next_on === dayIn(row.next_on.slice(0, 7), row.day), `Recurring payment ${row.id} is not due on its day.`);
    need((row.status === 'active') === (row.stopped_at === null), `Recurring payment ${row.id} needs the time of its end, and only then.`);
  }

  const { closing } = account;
  const paid = data.transactions.filter((row) => row.kind === 'closing');
  if (closing) {
    need(isReference(data.code_secret, closing.reference), 'The reference of the closing is not one of this bank.');
    const payee = data.payees.find((p) => p.number === closing.pay_balance_to);
    need(closing.pay_balance_to === null ? closing.pay_to_name === null : Boolean(payee) && payee.name === closing.pay_to_name, 'The balance goes to an account that the bank knows.');
  }
  if (account.status === 'open') {
    need(account.closed_at === null && paid.length === 0 && (!closing || (closing.confirmed_at === null && closing.amount_cents === null)), 'An open account has no closing that is complete.');
    need(data.returned.length === 0, 'Only a closed account sends entries back.');
  } else {
    need(closing && account.closed_at !== null && closing.confirmed_at === account.closed_at, 'A closed account needs its closing.');
    need(paid.length === (closing.amount_cents === 0 ? 0 : 1) && paid.every((row) => -row.amount_cents === closing.amount_cents) && balance(data) === 0, 'The closing pays out the whole balance.');
    need(data.recurring.every((row) => row.status !== 'active'), 'Recurring payments end with the account.');
  }
}

// Core counts the records of a data set and lists their ids.
const parts = (data) => [['entry', data.transactions], ['returned', data.returned], ['pending', data.pending], ['recurring', data.recurring]];
const records = (data) => parts(data).flatMap(([type, rows]) => rows.map((row) => ({ type, ...row })));
const objects = (data) => records(data).map((row) => row.id);
const references = () => [];

module.exports = { validateSeed, records, objects, references, balance, nextMonth, insert };
