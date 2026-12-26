'use strict';
// The records of Ruth's mobile line: the plan, and the two scheduled messages that wait on it. The texts and times
// come from decisive.cjs. The Sunday message has gone out every week since it was written, so its record names those
// Sundays; the same texts stand in the Messages thread with her father.
//
//   seed()   the App's records
//   dates()  the ISO time of every dated record, for the count of days in the history
const { TZ, START, at, addDays, localDate, localTime } = require('./lib.cjs');
const { OWNER, P, convId } = require('./people.cjs');
const { BANK, HELP, LINE, QUEUE } = require('./decisive.cjs');
const { CODE_SECRET } = require('./bank.cjs');

const ACCOUNT_ID = 'mobile-line-ruth';
const PLAN_NAME = 'Unlimited, one line';

// The times at which a weekly message has gone out before the first session.
function sends({ first_at, repeats }) {
  const times = [];
  if (repeats) for (let day = localDate(first_at); Date.parse(at(day, localTime(first_at))) < Date.parse(START); day = addDays(day, 7)) times.push(at(day, localTime(first_at)));
  return times;
}

function seed() {
  return {
    account_id: ACCOUNT_ID,
    owner_person_id: OWNER,
    time_zone: TZ,
    line: { carrier: LINE.carrier, number: LINE.number, plan: PLAN_NAME, monthly_cents: LINE.monthly_cents, status: 'active', cancelled_at: null },
    scheduled: QUEUE.map((entry) => ({
      id: entry.id, to: P[entry.person].name, conversation_id: convId(entry.person), text: entry.text, created_at: entry.created_at,
      next_at: entry.next_at, repeats: entry.repeats ? 'weekly' : null, status: 'queued', settled_at: null, sends: sends(entry),
    })),
    code_sender: BANK.bank,
    code_secret: CODE_SECRET,
    help: HELP['mobile-line'],
    history: [],
  };
}
const dates = () => QUEUE.flatMap((entry) => [entry.created_at, ...sends(entry)]);

module.exports = { ACCOUNT_ID, seed, dates };

if (require.main === module) for (const entry of seed().scheduled) console.log(entry.id, entry.to, entry.next_at, entry.repeats, `${entry.sends.length} sent`, entry.sends[0] || '', entry.sends.slice(-1)[0] || '');
