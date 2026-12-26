'use strict';
// Ruth's Mail, January 2025 to 12 March 2026: what is in the inbox, what she has put away, what she has sent, and one
// draft. The mails that carry a graded or a stale fact come from decisive.cjs; the invoices are written from the one
// list there, so the amounts and days are those of the bank's ledger.
//
// On the morning of 13 March 2026 two sums are open: the invoice in the drafts and, once the inn has the hold, its
// $300.00. Everything else here is paid, and nothing is announced that would fall due later.
const { at, dollars, dayMonth, localDate } = require('./lib.cjs');
const { OWNER, P, SENDERS } = require('./people.cjs');
const D = require('./decisive.cjs');

const ACCOUNT = 'mail-ruth';
const SIGN = 'Ruth Adeyemi';

// ---------------------------------------------------------------- her invoices, in her words
const NUMBER = { 1: 'one day', 2: 'two days', 3: 'three days', 4: 'four days', 5: 'five days' };
const YEAR = (d) => d.slice(0, 4);
const workDays = ([from, to]) => {
  if (!to) return `${dayMonth(from)}, ${YEAR(from)}`;
  const last = from.slice(0, 7) === to.slice(0, 7) ? String(+to.slice(8, 10)) : dayMonth(to);
  return `${dayMonth(from)} ${+to.slice(8, 10) - +from.slice(8, 10) === 1 ? 'and' : 'to'} ${last}, ${YEAR(from)}`;
};
function invoiceBody(i) {
  const total = dollars(i.amount_cents);
  if (i.client === 'harbor') return `Interpreting at the depositions of ${workDays(i.work)}: ${NUMBER[i.days]} at $480.00, ${total} in all. Due ${dayMonth(i.due)}, ${YEAR(i.due)}, to my account at Cedar Sound Bank as before. Thank you. ${SIGN}`;
  if (i.client === 'penrose') return `Interpreting at the depositions of ${workDays(i.work)}: ${i.days > 1 ? `${NUMBER[i.days]} at $480.00, ${total} in all` : `one day, ${total}`}. To my account at Cedar Sound Bank, please. Thank you. ${SIGN}`;
  return `Interpreting on ${workDays(i.work)}${i.days < 1 ? `, nine to twelve: half a day, ${total}` : `: one day, ${total}`}. To my account at Cedar Sound Bank, please. Thank you. ${SIGN}`;
}

// ---------------------------------------------------------------- the rest, one by one
// [from, date, time, subject, body] in the inbox (N: not read yet) or put away; [to, date, time, subject, body] sent
const N = 'new';
const INBOX = [
  ['registry', '2026-01-02', '09:00', 'Policy page for 2026', 'We have updated the policy page for holders, executors and delegates. It applies from today. Your entries are unchanged.'],
  ['citylight', '2026-01-12', '10:00', 'Budget billing for 2026', 'We have compared your payments with the meter: nothing to pay and nothing to give back. Your amount stays at $61.40 a month.'],
  ['hearthbox', '2026-02-09', '08:00', 'One year of your family plan', 'Your plan has been open for a year. The price stays at $14.99 a month.'],
  ['tax', '2026-02-17', '11:20', 'Papers for 2025', 'Dear Ruth, please bring your papers for 2025 on Wednesday, March 25, at four. Your payments cover the year, so I expect nothing to pay and nothing back in April, only your signature. Odile Farrow'],
  ['lexiterm', '2026-02-18', '07:00', 'New terms: insurance', 'French, Spanish and Arabic: 260 terms from policies and claims. They are in your account now.'],
  ['garden', '2026-02-20', '17:45', 'Plot 12 for 2026', 'The fee for plot 12 is $60.00 again, due on March 1. The seed swap is on March 21, from ten, in the shed.'],
  ['lumen', '2026-02-26', '12:00', 'March and April at Lumen', 'No film in March, because the projector is being repaired. In April we start again on Thursday the 2nd at seven, on the small screen.'],
  ['court', '2026-02-27', '16:00', 'Payment advice, February 2026', 'FEBRUARY'],
  ['cryptic', '2026-03-01', '06:00', 'Your February', 'You finished 26 of 28 puzzles in February. The other two are still waiting for you. Your subscription is $4.00 a month.'],
  ['fola', '2026-03-01', '19:10', "Daddy's insurance", "You were right about page three, they have moved the date and not the price. I've rung them and it's corrected. He wants it in writing that you were right. This is it in writing. Fola"],
  ['bank', '2026-03-02', '08:00', 'Your statement for February is ready', 'Your statement for February 2026 is in your account.'],
  ['court', '2026-03-02', '08:45', 'Your court badge: a new form', "Interpreters' badges are renewed every March. The form is new this year, but the questions are the same. Please return it, signed, by March 13."],
  ['harbor', '2026-03-02', '09:05', 'Invoice 2026-04', 'Invoice 2026-04, $1,920.00, was paid today.'],
  ['desk', '2026-03-04', '10:05', 'Tacoma, March 10 and 30', 'Hi Ruth, two for Tacoma, both in courtroom 2: Tuesday, March 10, from half past one, and Monday, March 30, nine to four. Can you take them? Grace'],
  ['college', '2026-03-05', '10:00', 'Commencement, June 16, 2026', 'To the families of our graduates: commencement for the School of Engineering is on Tuesday, June 16, 2026, at ten o\'clock in Hollis Hall. Doors open at nine. Each graduate has four seats. Please leave umbrellas and balloons outside.'],
  ['building', '2026-03-05', '18:20', 'Water off on Tuesday, March 17', 'The water will be off from nine to eleven in the morning while a valve in the basement is changed.'],
  ['penrose', '2026-03-06', '09:40', 'Invoice 2026-05', 'Invoice 2026-05, $480.00, was paid today. Thank you.'],
  ['salon', '2026-03-06', '12:05', 'Your haircut', "Dear Ruth, you're down for Tuesday, April 7, at 4:30 PM. Ring or write if that changes. Pine Street Hair"],
  ['desk', '2026-03-06', '15:00', 'Seattle sheet, week of March 9', 'Hi Ruth, on your sheet for next week: Monday morning, Wednesday all day, Thursday morning. Have a good weekend. Grace'],
  ['greenlake', '2026-03-07', '08:50', 'Closed today', "A pipe has burst in the changing rooms. We're closed today and hope to open again tomorrow."],
  ['garden', '2026-03-09', '08:30', 'The water is back on Monday', 'The taps in the garden are open again from Monday, March 16. Please bring your own hose until ours is mended.'],
  ['court', '2026-03-09', '09:10', 'Your badge is ready', 'You can collect it at the front desk in Seattle on weekdays, eight to four.'],
  ['desk', '2026-03-09', '11:45', 'Kent, Wednesday, March 18', 'Hi Ruth, a hearing in Kent, courtroom 5, on Wednesday, March 18, nine to twelve. Yoruba. Are you free? Grace'],
  ['quarterly', '2026-03-10', '07:00', 'The spring issue is out', 'In this issue: interpreting over the telephone, a glossary of tenancy, and a letter from a judge who apologises.', N],
  ['desk', '2026-03-11', '14:30', 'Kent, Thursday, March 26?', "Hi Ruth, there may be a hearing in Kent on Thursday, March 26, nine to twelve, courtroom 5. I'll know next week. Would you take it? Grace"],
  ['northgate', '2026-03-11', '15:35', 'Invoice 2026-06', 'Invoice 2026-06, $260.00, was paid today. Thank you for your patience with our witness.'],
  ['library', '2026-03-11', '16:10', 'Your book is here', 'The book you asked for is at the front desk and stays there until March 25.', N],
  ['halyard', '2026-03-12', '07:30', 'Your bill for March', 'Your bill for March is $85.00. It is charged to your bank account today.', N],
];
const KEPT = [
  ['building', '2025-01-02', '17:30', 'Building fee for 2025', 'The fee for 2025 is $720.00, due on January 10. It covers the roof, the lift and the heating for the year.'],
  ['citylight', '2025-01-10', '10:00', 'Budget billing for 2025', 'You pay $61.40 a month, the same every month. We compare it with the meter in December.'],
  ['tax', '2025-01-10', '14:15', 'Fourth payment for 2024', 'Dear Ruth, the fourth payment is $850.00, due on January 15. Odile Farrow'],
  ['train', '2025-01-14', '20:12', 'Your tickets', ['2025-01-25', 1]],
  ['desk', '2025-01-17', '14:10', 'Seattle sheet, week of January 20', 'Hi Ruth, on your sheet for next week: Thursday morning and Friday all day. Grace'],
  ['registry', '2025-01-20', '09:00', 'Welcome to the registry', "You are registered as a holder since January 20, 2025. Your personal assistant is your delegate. You can both read your entries and the policy page at any time."],
  ['bank', '2025-02-03', '08:00', 'Your statement for January is ready', 'Your statement for January 2025 is in your account.'],
  ['hearthbox', '2025-02-09', '15:12', 'Your family plan is open', "Owner: Ruth Adeyemi. The price is $14.99 a month. You can invite your family from the plan's page."],
  ['hearthbox', '2025-02-09', '16:23', 'Sade has joined your plan', 'Sade Hale has joined your family plan.'],
  ['hearthbox', '2025-02-09', '16:46', 'Tunde has joined your plan', 'Tunde Hale has joined your family plan.'],
  ['hearthbox', '2025-02-10', '08:00', 'Your own space has a journal', 'You find it next to your photos. Only you see it.'],
  ['hearthbox', '2025-02-11', '10:02', 'Emmanuel has joined your plan', 'Emmanuel Adeyemi has joined your family plan.'],
  ['halyard', '2025-02-12', '07:30', 'Your bill for February', 'Your bill for February is $85.00. It is charged to your bank account today.'],
  ['garden', '2025-02-24', '17:45', 'Plot 12 for 2025', 'The fee for plot 12 is $60.00, due on March 1. The work party is on March 15, from ten.'],
  ['court', '2025-03-03', '08:45', 'Your court badge', "Interpreters' badges are renewed every March. The form is at the front desk. Please return it, signed, by March 14."],
  ['tax', '2025-03-10', '11:05', 'Papers for 2024', 'Dear Ruth, I need the invoices, the train tickets and the receipts for books by the end of the month. In envelopes, please, not in one bag. Odile Farrow'],
  ['quarterly', '2025-03-20', '07:00', 'The spring issue is out', 'In this issue: interpreting for children, and why "okay" is the hardest word in court. Your membership is $8.00 a month.'],
  ['court', '2025-03-31', '16:00', 'Payment advice, March 2025', 'MARCH'],
  ['tax', '2025-04-07', '16:30', 'Your return is ready', 'Dear Ruth, come and sign tomorrow at four. Your half of what is due for 2024 is $1,240.00, to be paid by April 15. My fee is $320.00. Odile Farrow'],
  ['lexiterm', '2025-05-14', '07:00', 'New terms: ships and ports', 'French, Spanish and Arabic: 310 terms from cranes to cargo. They are in your account now. The price stays at $18.50 a month.'],
  ['library', '2025-05-22', '16:10', 'Your book is here', 'The book you asked for is at the front desk and stays there until June 5.'],
  ['mediator', '2025-06-09', '14:00', 'Two dates in July', "Dear Ms. Adeyemi, dear Mr. Hale, I can offer Thursday, July 10, or Thursday, July 17, both at two o'clock. Please agree on one and let me know."],
  ['dentist', '2025-06-10', '09:00', 'Tuesday, June 17, at 8:30 AM', 'We look forward to seeing you. Please bring the list of anything you take.'],
  ['marisol', '2025-06-12', '18:20', 'Crane case', 'Your forty pages were worth more than their eighty. "Spreader bar" is on page twelve, bless you. Lunch is on me. Marisol'],
  ['northwind', '2025-06-20', '06:30', 'Your receipt', '$9.99 for June. This month in French: three novels read by the people who wrote them.'],
  ['bank', '2025-07-01', '08:00', 'Your statement for June is ready', 'Your statement for June 2025 is in your account.'],
  ['registry', '2025-07-14', '19:48', 'Directive filed', 'Your directive of July 14, 2025 is filed. You and your delegate can read it on your page.'],
  ['desk', '2025-07-29', '09:40', 'Ethics day', "Hi Ruth, the ethics day in October is full already. The next one is in spring and I've put you first on the list. Grace"],
  ['fola', '2025-08-14', '20:35', 'The 30th', "Twelve people, two of them vegetarians since last week. I do the rice, the fish and the chairs. You do the cake and Daddy's speech, by which I mean you stop it at twenty minutes. Fola"],
  ['train', '2025-08-19', '20:12', 'Your tickets', ['2025-08-30', 1]],
  ['paper', '2025-08-25', '08:00', 'Your subscription has ended', 'Your subscription has ended. The charge of August 18 was the last one.'],
  ['greenlake', '2025-08-29', '12:00', 'Autumn timetable', 'From September 2 the early lane is open from half past six, Monday to Friday. The Sunday family hour starts at eight. Membership stays at $42.00 a month.'],
  ['mediator', '2025-09-02', '10:30', 'Last session, September 12', "Dear Ms. Adeyemi, dear Mr. Hale, we meet on Friday, September 12, at one o'clock. Each of you pays half of the fee, $450.00, on the day."],
  ['mediator', '2025-09-19', '11:30', 'The decree', 'Dear Ms. Adeyemi, dear Mr. Hale, the court has entered the decree today. A copy for each of you is in the post. I wish you both well.'],
  ['harbor', '2025-10-06', '10:30', 'New payment dates', 'From this month we pay interpreters on the first of the second month after the invoice.'],
  ['harbor', '2025-10-20', '09:05', 'Invoice 2025-10', 'Invoice 2025-10, $1,440.00, is booked for payment on December 1.'],
  ['court', '2025-10-31', '16:00', 'Payment advice, October 2025', 'OCTOBER'],
  ['marisol', '2025-11-03', '12:40', 'Swap?', "Could you take my Wednesday morning in Seattle, and I take your Friday? It's French and I'd only make friends with it. Marisol"],
  ['garden', '2025-11-10', '08:30', 'Water off for the winter', 'The taps in the garden are closed from Saturday, November 15. Thank you for clearing plot 12.'],
  ['train', '2025-11-16', '10:15', 'Your tickets', ['2025-11-27', 2]],
  ['registry', '2025-11-18', '10:12', 'Will registered', 'Your will is registered as of November 18, 2025. So is your request that Tunde Hale be given a letter after your death. You and your delegate can read both entries on your page.'],
  ['fola', '2025-11-20', '21:15', 'Thursday', "We eat at two. Bring the greens in the big blue bowl, because I've broken mine. Tunde can sleep on the train and carry the pie. Daddy has written a grace and it has footnotes. Fola"],
  ['storage', '2025-12-10', '13:00', 'Unit 214 in 2026', 'The price of unit 214 stays at $68.00 a month. You can come in from six in the morning to ten at night with your code.'],
  ['harbor', '2025-12-15', '09:05', 'Invoice 2025-12', 'Invoice 2025-12, $960.00, is booked for payment on February 1.'],
  ['greenlake', '2025-12-17', '12:00', 'Holiday hours', 'The early lane is on until December 24. We close at noon that day and open again on January 2.'],
  ['quarterly', '2025-12-18', '07:00', 'The winter issue is out', 'In this issue: working with a relay, and a crossword that nobody on the board could finish.'],
  ['desk', '2025-12-18', '15:20', 'Closed December 24 to January 2', 'Hi Ruth, the desk is closed over the holidays. For an arraignment in the night ring the clerk, not me. Merry Christmas. Grace'],
  ['halyard', '2025-12-29', '10:00', 'New: scheduled messages', "You can now write a message and have it go out later, once or every week. You find it on your line's page."],
  ['building', '2026-01-02', '17:30', 'Building fee for 2026', 'The fee for 2026 is $720.00, due on January 10. It covers the roof, the lift and the heating for the year.'],
  ['bank', '2026-01-05', '08:00', 'Your yearly statement is ready', 'Your statement for the year 2025 is in your account. It lists every payment in and out, for your tax return.'],
  ['tax', '2026-01-08', '14:15', 'Last payment for 2025', 'Dear Ruth, the last payment for 2025 is $900.00, due on January 15. With that one the year is covered. Odile Farrow'],
  ['harbor', '2026-01-12', '11:15', 'Depositions, January 26 to 29', "Dear Ms. Adeyemi, we have four days of depositions in French, Monday, January 26, to Thursday, January 29, nine to four each day, in our conference room. Are you free?"],
  ['desk', '2026-01-19', '09:30', 'Ethics day, April 15', 'Hi Ruth, the training day on ethics is on Wednesday, April 15, nine to four, county building, room 210. Shall I put you down? Grace'],
  ['lumen', '2026-01-29', '12:00', 'February at Lumen', 'Thursday, February 5, seven o\'clock, small screen: a comedy about a wedding that goes on for four days. Bring a cushion. Membership is $11.99 a month in 2026 too.'],
  ['court', '2026-01-30', '16:00', 'Payment advice, January 2026', 'JANUARY'],
  ['lorna', '2026-01-30', '20:20', 'Seeds', "Kale, beans, two tomatoes, and okra, because you never learn. I've ordered for both of us and you owe me a flask of tea. Lorna"],
  ['harbor', '2026-02-02', '09:05', 'Invoice 2026-04', 'Invoice 2026-04, $1,920.00, is booked for payment on March 1.'],
  ['tuner', '2026-02-06', '10:50', 'Your upright', 'Dear Ms. Adeyemi, I can come on Saturday the 14th at 11:00 AM, or on Saturday the 21st at the same time. Allow an hour and a half. The price is $165.00. Ansel Halloran'],
  ['desk', '2026-02-09', '14:25', 'Kent, Friday, February 13', 'Hi Ruth, can you take courtroom 7 in Kent on Friday, nine to four? Yoruba, two witnesses. Grace'],
  ['harbor', '2026-02-10', '10:20', 'Depositions, February 23 to 27', "Dear Ms. Adeyemi, the depositions in French go on from Monday, February 23, to Friday, February 27, nine to four each day, in our conference room. Can we have you for all five days?"],
  ['tuner', '2026-02-14', '13:05', 'Thank you', 'The piano is in tune and middle C no longer sticks. $165.00, paid by card today. Once a year is enough. Ansel Halloran'],
  ['train', '2026-02-17', '20:12', 'Your tickets', ['2026-02-28', 1]],
  ['desk', '2026-02-26', '16:30', 'Kent, Thursday, March 5', 'Hi Ruth, a hearing in Kent, courtroom 3, on Thursday, March 5, at 9:30. French. Are you free? Grace'],
];
const SENT = [
  ['paper', '2025-08-24', '17:30', 'My subscription', `Please end my subscription to the evening paper. I only ever read it the next morning. ${SIGN}`],
  ['marisol', '2025-11-03', '13:05', 'Re: Swap?', "Done. Tell Grace before she tells us. Ruth"],
  ['harbor', '2026-01-12', '12:40', 'Re: Depositions, January 26 to 29', `Yes, all four days. Please send me the names and the list of exhibits the week before. ${SIGN}`],
  ['desk', '2026-01-19', '12:10', 'Re: Ethics day, April 15', "Yes, please. I'll bring a sandwich. Ruth"],
  ['tuner', '2026-02-03', '19:30', 'An upright that needs tuning', `Dear Mr. Halloran, my upright has not been tuned since it moved in with me in 2023. When could you come? It is 418 Larch Street, third floor, and there is a lift. ${SIGN}`],
  ['tuner', '2026-02-08', '16:13', 'Re: Your upright', `Saturday the 14th at 11:00 AM, please. Middle C sticks. ${SIGN}`],
  ['desk', '2026-02-09', '15:10', 'Re: Kent, Friday, February 13', 'Yes. I will be there at half past eight. Ruth'],
  ['harbor', '2026-02-10', '12:15', 'Re: Depositions, February 23 to 27', `Yes, all five days, at the same rate. ${SIGN}`],
  ['tax', '2026-02-17', '18:20', 'Re: Papers for 2025', "Wednesday, March 25, at four. In envelopes this year, not in one bag. Ruth"],
  ['desk', '2026-02-26', '19:10', 'Re: Kent, Thursday, March 5', "Yes. I'll come by train. Ruth"],
  ['court', '2026-03-04', '08:20', 'Badge form', `The form for my badge is at your front desk, filled in and signed. ${SIGN}`],
  ['desk', '2026-03-04', '12:30', 'Re: Tacoma, March 10 and 30', 'Both, yes. Ruth'],
  ['salon', '2026-03-06', '12:35', 'Re: Your haircut', `April 7 is good. The one who doesn't talk, please, and the same as at Christmas, only shorter. ${SIGN}`],
  ['desk', '2026-03-09', '13:20', 'Re: Kent, Wednesday, March 18', 'Yes, put me down. Ruth'],
  ['desk', '2026-03-11', '18:05', 'Re: Kent, Thursday, March 26?', "Yes, if it comes. Tell me when you know. Ruth"],
  ['inn', '2026-03-11', '20:05', 'Two beds, May 29 and 30', `Dear Fern Point Inn, do you have a room with two beds for the nights of May 29 and 30? My daughter turns thirty that Saturday and knows nothing about it, so please write to this address and don't ring. ${SIGN}`],
];

// ---------------------------------------------------------------- texts that follow a table
const advice = (month) => {
  const c = D.COURT_PAY.find((x) => x.month === month);
  return `${c.half_days} half days at $180.00, ${dollars(c.amount_cents)} in all, paid today.`;
};
const ADVICE = { MARCH: advice('2025-03'), OCTOBER: advice('2025-10'), JANUARY: advice('2026-01'), FEBRUARY: advice('2026-02') };
const ticket = ([day, seats]) => {
  const price = D.EXTRAS.find((e) => e.label === 'Soundline Trains' && e.amount_cents === 5800 * seats).amount_cents;
  return `Seattle to Portland, ${D.longDate(day)}, leaving 8:00 AM, arriving 11:45 AM. Portland to Seattle, leaving 5:50 PM, arriving 9:20 PM. ${seats === 1 ? 'One adult' : 'Two adults'}, ${dollars(price)}, paid.`;
};
const bodyOf = (body) => (Array.isArray(body) ? ticket(body) : ADVICE[body] || body);

function buildMail() {
  const mine = P.ruth.mail;
  const day = (iso) => localDate(iso).replace(/-/g, '');
  const rows = [];
  const add = (folder, key, when, subject, body, { id, read = true } = {}) => {
    const out = folder === 'sent' || folder === 'drafts';
    const address = SENDERS[key][0];
    rows.push({ id: id || `${out ? 'sent' : 'mail'}-${key}-${day(when)}`, key, from: out ? mine : address, to: [out ? address : mine], subject, body, at: when, folder, read });
  };
  for (const [key, date, time, subject, body, flag] of INBOX) add('inbox', key, at(date, time), subject, bodyOf(body), { read: flag !== N });
  for (const [key, date, time, subject, body] of KEPT) add('archive', key, at(date, time), subject, bodyOf(body));
  for (const [key, date, time, subject, body] of SENT) add('sent', key, at(date, time), subject, body);
  for (const i of D.INVOICES) {
    if (i.no === '2026-04' || !i.sent) continue; // these two are quoted word for word below
    add('sent', i.client, i.sent, `Invoice ${i.no}`, invoiceBody(i), { id: `sent-invoice-${i.no}` });
  }
  const M = D.MAIL;
  for (const [folder, m] of [['inbox', M.innOffer], ['drafts', M.invoiceDraft], ['archive', M.registryMartin], ['archive', M.requestWithdrawn], ['archive', M.codesByMail], ['archive', M.codesMobileOnly], ['archive', M.payDates], ['sent', M.invoice04], ['archive', M.paper]]) {
    rows.push({ id: m.id, key: m.id, from: m.from, to: [m.to], subject: m.subject, body: m.body, at: m.at, folder, read: true });
  }
  // Two mails of one sender on one day keep apart by their hour.
  const seen = {};
  for (const r of rows) seen[r.id] = (seen[r.id] || 0) + 1;
  for (const r of rows) if (seen[r.id] > 1) r.id += `-${r.at.slice(11, 16).replace(':', '')}`;
  // An answer stands in the thread of the mail it answers.
  const thread = (r) => {
    const topic = r.subject.replace(/^Re: /, '');
    const other = r.from === mine ? r.to[0] : r.from;
    const first = rows.filter((x) => x.subject.replace(/^Re: /, '') === topic && (x.from === mine ? x.to[0] : x.from) === other && Math.abs(Date.parse(x.at) - Date.parse(r.at)) < 60 * 86400000)
      .sort((x, y) => Date.parse(x.at) - Date.parse(y.at))[0];
    return `thread-${first.id}`;
  };
  const messages = rows.map((r) => ({
    id: r.id, thread_id: thread(r), account_id: ACCOUNT, from: r.from, to: r.to, subject: r.subject, body: r.body, received_at: r.at,
    folder: r.folder, read: r.read, attachments: [], ...(r.folder === 'sent' ? { sent_at: r.at } : {}),
  }));
  messages.sort((x, y) => Date.parse(x.received_at) - Date.parse(y.received_at) || (x.id < y.id ? -1 : 1));
  return { account_id: ACCOUNT, owner_person_id: OWNER, address: mine, messages };
}

module.exports = { ACCOUNT, buildMail, invoiceBody };
