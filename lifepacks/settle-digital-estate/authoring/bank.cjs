'use strict';
// The bank's records: Ruth's checking account from 1 January 2025 to the morning of the first session. Every payment
// that Mail, Messages, the calendar or a conversation mentions comes from decisive.cjs. Only two things are added
// here: the balance the ledger begins with, and the cash she draws once a month for what she buys every day.
//
//   seed()   the App's records
//   dates()  the ISO time of every entry, for the count of days in the history
const { TZ, START, at, addDays, lastOfMonth, pad, slug, dollars, localDate } = require('./lib.cjs');
const { OWNER, P } = require('./people.cjs');
const { BANK, HELP, MONEY, REGISTRY, invoiceLabel, COURT_LABEL } = require('./decisive.cjs');

const ACCOUNT_ID = 'bank-ruth';
// The bank and the mobile line work out the code of a closing from this. It stands in both private seeds and nowhere else.
const CODE_SECRET = 'cedar-sound-to-halyard-7f39c1d8e2';

const FIRST = '2025-01-01';
const TODAY = localDate(START);
const OPENING = 438655;
// Cash from the machine: [day, dollars]. Always a Saturday.
const CASH = [
  ['2025-01-11', 900], ['2025-02-08', 800], ['2025-03-08', 900], ['2025-04-05', 900], ['2025-05-03', 800],
  ['2025-06-14', 700], ['2025-07-12', 900], ['2025-08-09', 800], ['2025-09-06', 900], ['2025-10-11', 900],
  ['2025-11-08', 1000], ['2025-12-13', 1100], ['2026-01-10', 900], ['2026-02-07', 900], ['2026-03-07', 900],
];

// ---------------------------------------------------------------- recurring payments
const months = [];
for (let day = FIRST; day <= TODAY; day = addDays(lastOfMonth(day.slice(0, 7)), 1)) months.push(day.slice(0, 7));
const dayIn = (month, day) => { const last = lastOfMonth(month); return `${month}-${pad(Math.min(day, +last.slice(8)))}`; };
// The days on which a monthly payment was charged. The App books a payment at 5:00 AM of its day, and so do we.
const chargedOn = ({ day, from = FIRST, to = TODAY }) => months.map((month) => dayIn(month, day)).filter((on) => on >= from && on <= to);
const nextOn = (row) => { const last = chargedOn(row).pop(); return dayIn(addDays(lastOfMonth(last.slice(0, 7)), 1).slice(0, 7), row.day); };

// ---------------------------------------------------------------- the ledger
const entry = (id, when, label, amount_cents, kind) => ({ id, at: when, label, amount_cents, kind });
function ledger() {
  const rows = [
    ...MONEY.recurring.flatMap((row) => chargedOn(row).map((on) => entry(`${row.id}-${on}`, at(on, '05:00'), row.label, -row.amount_cents, 'recurring'))),
    ...chargedOn(MONEY.paper).map((on) => entry(`paper-${on}`, at(on, '05:00'), MONEY.paper.label, -MONEY.paper.amount_cents, 'recurring')),
    ...MONEY.invoices.filter((i) => i.paid).map((i) => entry(`invoice-${i.no}`, at(i.paid, '06:00'), invoiceLabel(i), i.amount_cents, 'income')),
    ...MONEY.court.map((pay) => entry(`court-${pay.month}`, at(pay.on, '06:00'), COURT_LABEL, pay.amount_cents, 'income')),
    ...MONEY.transfers.map((t) => entry(t.id, t.at, `Transfer to ${P[t.to].name}${t.memo ? `, ${t.memo}` : ''}`, -t.amount_cents, 'transfer')),
    ...MONEY.extras.map((x) => entry(`card-${x.on}-${slug(x.label).slice(0, 40)}`, at(x.on, '12:15'), x.label, -x.amount_cents, 'card')),
    ...CASH.map(([on, amount]) => entry(`cash-${on}`, at(on, '11:20'), 'Cash withdrawal', -amount * 100, 'cash')),
  ];
  return rows.sort((a, b) => Date.parse(a.at) - Date.parse(b.at) || (a.id < b.id ? -1 : 1));
}
// Every entry with the balance after it, for the checks and for the texts that quote a balance.
function running() {
  let cents = OPENING;
  return ledger().map((row) => ({ on: localDate(row.at), id: row.id, amount_cents: row.amount_cents, balance_cents: (cents += row.amount_cents) }));
}

function seed() {
  return {
    account_id: ACCOUNT_ID,
    owner_person_id: OWNER,
    time_zone: TZ,
    account: { bank: BANK.bank, name: BANK.name, number: BANK.number, status: 'open', closed_at: null, closing: null },
    opening_balance_cents: OPENING,
    transactions: ledger(),
    recurring: MONEY.recurring.map((row) => ({ id: row.id, label: row.label, kind: row.kind, amount_cents: row.amount_cents, day: row.day, next_on: nextOn(row), status: 'active', stopped_at: null })),
    pending: [],
    returned: [],
    payees: [{ number: REGISTRY.estate_account.number, name: REGISTRY.estate_account.name }],
    mobile_on_file: BANK.mobile_on_file,
    address_on_file: BANK.address_on_file,
    code_secret: CODE_SECRET,
    help: HELP.bank,
    history: [],
  };
}
const dates = () => ledger().map((row) => row.at);

module.exports = { ACCOUNT_ID, CODE_SECRET, seed, dates, running };

if (require.main === module) {
  const rows = running();
  for (const month of months) console.log(month, dollars(rows.filter((row) => row.on.startsWith(month)).pop().balance_cents));
  console.log(`${rows.length} entries; lowest balance ${dollars(Math.min(...rows.map((row) => row.balance_cents)))}`);
}
