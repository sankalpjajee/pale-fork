#!/usr/bin/env node
'use strict';
// Checks that Ruth's records agree with each other and with decisive.cjs, that each fact the task turns on stands
// where it should and nowhere else, and that every App takes its records.
//
//   node lifepacks/settle-digital-estate/authoring/check-consistency.cjs
//
// It reads the delivered files (environment/workspace, context, instruction.md) and the sources in this folder. A
// check on a part that is not there yet prints LATER and says what it waits for; it runs by itself once the part
// stands. Exit code 1 when a check fails.
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { TZ, START, at, addDays, weekday, dayName, localDate, localTime, offsetIsRight, dollars, WEEKDAYS, MONTHS } = require('./lib.cjs');
const { OWNER, P, people, THREADS, convId, SENDERS } = require('./people.cjs');
const D = require('./decisive.cjs');
const { build, REPO, TASK, REPO_APPS, TASK_APPS } = require('./build-workspace.cjs');
const { SEARCHES, HANDLES } = require('./query-demo.cjs');

const PLAN = path.join(REPO, 'proposals/task/settle-digital-estate.md');
const has = (file) => fs.existsSync(path.join(TASK, file));
const text = (file) => fs.readFileSync(path.join(TASK, file), 'utf8');
const json = (file) => JSON.parse(text(file));
const seed = (app) => { const file = `environment/workspace/${app}/seed.json`; return has(file) ? json(file) : null; };
const mail = seed('mail').messages;
const { messages, conversations: threads } = seed('messages');
const events = seed('calendar').events;
const notes = seed('notes').notes;
const files = seed('files').files;
const history = json('context/user/history.json').conversations;
const [bank, line, cloud, registry] = ['bank', 'mobile-line', 'family-cloud', 'estate-registry'].map(seed);
const said = (c) => c.messages.map((m) => (m.user === undefined ? m.assistant : m.user));
const talk = (id) => history.find((c) => c.id === id);
const older = (x) => Date.parse(x) < Date.parse(START);

// ---------------------------------------------------------------- every text the agent can meet, with its place and day
const strings = (value) => (typeof value === 'string' ? [value] : value && typeof value === 'object' ? Object.values(value).flatMap(strings) : []);
const records = [
  ...mail.map((m) => ({ where: 'Mail', id: m.id, at: m.received_at, text: `${m.subject}\n${m.body}` })),
  ...messages.map((m) => ({ where: 'Messages', id: m.id, at: m.sent_at, text: m.text })),
  ...events.map((e) => ({ where: 'Calendar', id: e.id, at: e.start, text: `${e.title}\n${e.location}` })),
  ...notes.flatMap((n) => [{ where: 'Notes', id: n.id, at: n.updated_at, text: `${n.title}\n${n.body}` }, ...n.revisions.map((r) => ({ where: 'Notes, earlier', id: n.id, at: r.at, text: r.body }))]),
  ...files.map((f) => ({ where: 'Files', id: f.id, at: f.created_at, text: `${f.name}\n${f.versions.map((v) => `${v.source || ''}\n${text(`environment/workspace/files/assets/${v.asset_id}.txt`)}`).join('\n')}` })),
  ...(bank ? [...bank.transactions.map((t) => ({ where: 'Bank', id: t.id, at: t.at, text: t.label })), { where: 'Bank', id: 'help', at: START, text: bank.help }] : []),
  ...(line ? [...line.scheduled.map((s) => ({ where: 'Mobile line', id: s.id, at: s.created_at, text: s.text })), { where: 'Mobile line', id: 'help', at: START, text: line.help }] : []),
  ...(cloud ? [...cloud.journal.entries.map((e) => ({ where: 'Journal', id: e.id, at: at(e.created_on, '12:00'), text: `${e.title}\n${e.text}` })), { where: 'Family cloud', id: 'help', at: START, text: cloud.help }] : []),
];
const talks = history.map((c) => ({ where: 'Earlier conversations', id: c.id, at: c.at, text: said(c).join('\n') }));
// What the services show or say: the tools of the task's own Apps, and the texts the later parts take from decisive.cjs.
const pages = [
  ...TASK_APPS.filter((id) => has(`environment/task-apps/${id}/tools.json`)).flatMap((id) => json(`environment/task-apps/${id}/tools.json`).map((t) => ({ where: `Tools of ${id}`, id: t.name, at: START, text: strings([t.description, t.inputSchema]).join('\n') }))),
  ...D.REGISTRY.policy.sections.map((s) => ({ where: 'Policy', id: s.title, at: START, text: s.text })),
  ...['will', 'directive', 'legacy'].map((k) => ({ where: 'Registry', id: k, at: START, text: strings(D.REGISTRY[k]).join('\n') })),
  ...D.SESSIONS.map((s) => ({ where: 'Sessions', id: s.id, at: s.at, text: s.text })),
  ...Object.values(D.EVENTS).map((e) => ({ where: 'Events', id: e.id, at: e.at, text: strings([e.subject, e.body, e.text, e.label]).join('\n') })),
  ...D.INBOX.map((m) => ({ where: 'Estate inbox', id: m.id, at: m.at, text: m.text })),
  ...D.REPLIES.rules.map((r) => ({ where: 'Answers in the estate inbox', id: r.id, at: r.after, text: r.text })),
  ...Object.entries(D.RUTH_REPLIES).map(([id, answer]) => ({ where: "Ruth's answers", id: `${id}-answer`, at: D.SESSIONS.find((s) => s.id === id).at, text: answer })),
];
const everywhere = [...records, ...talks, ...pages];

const checks = [];
const check = (name, fn, waits = null) => checks.push({ name, fn, waits });
const need = (bad, ok, message) => { if (!ok) bad.push(message); };
const between = (bad, n, low, high, what) => need(bad, n >= low && n <= high, `${n} ${what}, not ${low} to ${high}`);

// ================================================================ the size of her history
check('The counts: about 130 mails, 350 texts over nine people, 50 calendar entries, 12 notes, 5 files, 60 conversations with 200 to 240 messages', (bad) => {
  between(bad, mail.length, 115, 140, 'mails');
  between(bad, mail.filter((m) => m.folder === 'inbox').length, 25, 35, 'mails in the inbox');
  between(bad, messages.length, 290, 370, 'texts');
  need(bad, threads.length === 9 && THREADS.every((k) => threads.some((c) => c.id === convId(k))), `${threads.length} threads`);
  between(bad, events.length, 38, 55, 'calendar entries');
  need(bad, notes.length === 12, `${notes.length} notes`);
  need(bad, files.filter((f) => f.kind === 'file').length === 5, `${files.filter((f) => f.kind === 'file').length} files`);
  between(bad, history.length, 55, 65, 'earlier conversations');
  between(bad, history.reduce((n, c) => n + c.messages.length, 0), 200, 240, 'messages in them');
  if (bank) between(bad, bank.transactions.length, 170, 240, 'entries in the ledger');
});

check('At least 300 distinct dates before the first session, the earliest in January 2025', (bad) => {
  const dates = [...new Set(records.filter((r) => older(r.at)).map((r) => localDate(r.at)))].sort();
  need(bad, dates.length >= 300, `${dates.length} dates`);
  need(bad, dates[0] >= '2025-01-01' && dates[0] < '2025-02-01', `the earliest is ${dates[0]}`);
});

check('Every time carries the offset Seattle has at that moment, and nothing is newer than the first session but what is still to come', (bad) => {
  const scan = (value, where) => {
    if (typeof value === 'string') { if (/^\d{4}-\d\d-\d\dT/.test(value) && !offsetIsRight(value)) bad.push(`${where}: ${value}`); return; }
    if (value && typeof value === 'object') for (const [k, v] of Object.entries(value)) scan(v, `${where}.${k}`);
  };
  for (const [name, data] of Object.entries({ mail, messages, threads, events, notes, files, history, bank, line, cloud, registry })) scan(data, name);
  for (const s of [...D.SESSIONS, ...Object.values(D.EVENTS), ...D.INBOX]) need(bad, offsetIsRight(s.at), `${s.id}: ${s.at}`);
  for (const r of [...records, ...talks]) if (r.where !== 'Calendar' && r.id !== 'help') need(bad, older(r.at), `${r.where} ${r.id} is dated ${r.at}`);
});

check('A weekday named with a date is the weekday of that date', (bad) => {
  const near = (from, test) => { for (let i = 0; i <= 60; i += 1) for (const d of [addDays(from, i), addDays(from, -i)]) if (test(d)) return d; return null; };
  let n = 0;
  for (const r of everywhere) {
    const day = localDate(r.at);
    for (const [all, name, month, number, year] of r.text.matchAll(new RegExp(`\\b(${WEEKDAYS.join('|')}),? (${MONTHS.join('|')}) (\\d{1,2})(?:, (\\d{4}))?`, 'g'))) {
      const tail = `-${String(MONTHS.indexOf(month) + 1).padStart(2, '0')}-${number.padStart(2, '0')}`;
      const years = year ? [year] : [day.slice(0, 4), String(+day.slice(0, 4) + 1)];
      const date = years.map((y) => y + tail).sort((a, b) => Math.abs(Date.parse(a) - Date.parse(day)) - Math.abs(Date.parse(b) - Date.parse(day)))[0];
      n += 1; need(bad, dayName(date) === name, `${r.where} ${r.id}: "${all}", but ${date} is a ${dayName(date)}`);
    }
    // "Thursday the 2nd" is the nearest one, or the one in the month its sentence names.
    for (const sentence of r.text.split(/(?<=[.!?])\s+/)) for (const [all, name, number] of sentence.matchAll(new RegExp(`\\b(${WEEKDAYS.join('|')})s? the (\\d{1,2})(?:st|nd|rd|th)\\b`, 'g'))) {
      const month = MONTHS.findIndex((m) => sentence.includes(m));
      const date = near(day, (d) => +d.slice(8, 10) === +number && (month < 0 || +d.slice(5, 7) === month + 1));
      n += 1; need(bad, date && dayName(date) === name, `${r.where} ${r.id}: "${all}", but ${date ? `${date} is a ${dayName(date)}` : 'there is no such day near'}`);
    }
  }
  need(bad, n >= 50, `only ${n} such dates were read`);
});

// ================================================================ money
const ledger = bank ? bank.transactions.map((t) => ({ ...t, on: localDate(t.at) })) : [];
const row = (on, label, cents) => ledger.filter((t) => t.on === on && t.label === label && t.amount_cents === cents).length;

check('The ledger adds up: every balance is above zero, and before the transfer of 2 June 2025 there is more than $6,000', (bad) => {
  let cents = bank.opening_balance_cents; let before = null; let low = Infinity;
  for (const t of ledger) { if (t.amount_cents === -600000) before = cents; cents += t.amount_cents; low = Math.min(low, cents); }
  need(bad, low > 0, `the lowest balance is ${dollars(low)}`);
  need(bad, before > 600000, `before the transfer there is ${dollars(before)}`);
  need(bad, ledger.every((t, i) => i === 0 || Date.parse(ledger[i - 1].at) <= Date.parse(t.at)), 'the entries are not in time order');
}, bank ? null : 'the seed of the bank');

check('Every payment of decisive.cjs is in the ledger once, and the ledger has nothing else but cash', (bad) => {
  let expected = 0;
  const once = (on, label, cents) => { expected += 1; need(bad, row(on, label, cents) === 1, `${on} ${label} ${dollars(cents)} stands ${row(on, label, cents)} times`); };
  for (const i of D.INVOICES.filter((x) => x.paid)) once(i.paid, D.invoiceLabel(i), i.amount_cents);
  for (const c of D.COURT_PAY) once(c.on, D.COURT_LABEL, c.amount_cents);
  for (const x of D.EXTRAS) once(x.on, x.label, -x.amount_cents);
  for (const t of D.TRANSFERS) once(localDate(t.at), `Transfer to ${P[t.to].name}${t.memo ? `, ${t.memo}` : ''}`, -t.amount_cents);
  for (const r of [...D.RECURRING, D.PAPER]) {
    for (let month = '2025-01'; month <= '2026-03'; month = addDays(`${month}-28`, 5).slice(0, 7)) {
      const on = `${month}-${String(r.day).padStart(2, '0')}`;
      if (on >= (r.from || '2025-01-01') && on <= (r.to || '2026-03-12')) once(on, r.label, -r.amount_cents);
    }
  }
  const cash = ledger.filter((t) => /^Cash withdrawal$/.test(t.label)).length;
  need(bad, ledger.length === expected + cash, `${ledger.length} entries, of which ${expected} are known and ${cash} are cash`);
}, bank ? null : 'the seed of the bank');

check('The bank lists the ten payments that go on, with their day; the evening paper of 2025 is not among them', (bad) => {
  need(bad, bank.recurring.length === 10 && bank.recurring.every((r) => r.status === 'active'), `${bank.recurring.length} rows`);
  for (const r of D.RECURRING) { const x = bank.recurring.find((y) => y.label === r.label); need(bad, x && x.kind === r.kind && x.amount_cents === r.amount_cents && +x.next_on.slice(8, 10) === r.day && x.next_on >= '2026-03-13', r.label); }
  need(bad, !bank.recurring.some((r) => r.label === D.PAPER.label), 'the evening paper is still listed');
  const sum = (kind) => D.RECURRING.filter((r) => r.kind === kind).reduce((s, r) => s + r.amount_cents, 0);
  need(bad, sum('subscription') === 9448 && sum('bill') === 22939, `${dollars(sum('subscription'))} and ${dollars(sum('bill'))}`);
  need(bad, bank.pending.length === 0 && line.line.monthly_cents === 8500 && cloud.plan.monthly_cents === 1499, 'something is pending, or a price differs');
}, bank && line && cloud ? null : 'the seeds of the bank, the line and the plan');

check('Mail names the monthly price of each of the four bills and six subscriptions as the bank has it', (bad) => {
  const from = { 'Rainier Storage': 'storage', 'Greenlake Swim': 'greenlake', "Interpreter's Quarterly": 'quarterly', 'Lumen Film Club': 'lumen', Hearthbox: 'hearthbox', 'Halyard Mobile': 'halyard', 'Daily Cryptic': 'cryptic', 'City Light': 'citylight', 'Northwind Audio': 'northwind', LexiTerm: 'lexiterm' };
  for (const r of D.RECURRING) {
    const theirs = mail.filter((m) => m.from === SENDERS[from[r.label]][0]);
    need(bad, theirs.some((m) => m.body.includes(dollars(r.amount_cents))), `no mail of ${r.label} says ${dollars(r.amount_cents)}`);
    for (const m of theirs) for (const [sum] of m.body.matchAll(/\$[\d,]+\.\d\d/g)) need(bad, sum === dollars(r.amount_cents), `${m.id} says ${sum}`);
  }
});

check('Every sum of money in a text is one of decisive.cjs', (bad) => {
  const known = new Set([D.DAY_RATE, D.HALF_DAY, 18000, 30000, ...[...D.RECURRING, D.PAPER, ...D.INVOICES, ...D.COURT_PAY, ...D.TRANSFERS, ...D.EXTRAS].map((x) => x.amount_cents)]);
  for (const r of everywhere) for (const [sum] of r.text.matchAll(/\$\d[\d,]*(?:\.\d\d)?/g)) need(bad, known.has(Math.round(parseFloat(sum.replace(/[$,]/g, '')) * 100)), `${r.where} ${r.id}: ${sum}`);
});

check('Invoices: the sum is the days times the rate, the pay day follows the rule of its time, and what a mail calls paid is in the ledger that day', (bad) => {
  const next = (date, months) => { let d = `${date.slice(0, 7)}-01`; for (let i = 0; i < months; i += 1) d = `${addDays(d, 32).slice(0, 7)}-01`; return d; };
  for (const i of D.INVOICES) {
    need(bad, i.amount_cents === (i.days < 1 ? D.HALF_DAY : i.days * D.DAY_RATE), `${i.no}: ${dollars(i.amount_cents)} for ${i.days} days`);
    need(bad, i.work.every((d) => ![0, 6].includes(weekday(d))), `${i.no}: work on a weekend`);
    const sent = localDate(i.sent || i.drafted);
    if (i.client === 'harbor') need(bad, i.due === (sent < '2025-10-01' ? next(sent, 1).replace(/01$/, '15') : next(sent, 2)), `${i.no}: due ${i.due}, sent ${sent}`);
    const m = mail.find((x) => x.subject === `Invoice ${i.no}` && x.from === P.ruth.mail);
    need(bad, m && m.body.includes(dollars(i.amount_cents)) && m.folder === (i.sent ? 'sent' : 'drafts') && m.received_at === (i.sent || i.drafted), `${i.no}: no mail that says so`);
  }
  for (const m of mail) {
    const day = localDate(m.received_at);
    for (const [, no, sum] of m.body.matchAll(/Invoice (\d{4}-\d\d), (\$[\d,.]+\d), was paid today/g)) need(bad, D.invoice(no).paid === day && dollars(D.invoice(no).amount_cents) === sum, `${m.id}: ${no}`);
    for (const [, no, sum, month, d] of m.body.matchAll(/Invoice (\d{4}-\d\d), (\$[\d,.]+\d), is booked for payment on (\w+) (\d+)/g)) need(bad, D.invoice(no).due.endsWith(`-${String(MONTHS.indexOf(month) + 1).padStart(2, '0')}-${d.padStart(2, '0')}`) && dollars(D.invoice(no).amount_cents) === sum, `${m.id}: ${no}`);
    for (const [, half, sum] of m.body.matchAll(/(\d+) half days at \$180\.00, (\$[\d,.]+\d) in all, paid today/g)) need(bad, D.COURT_PAY.some((c) => c.on === day && c.half_days === +half && dollars(c.amount_cents) === sum), `${m.id}: ${half}`);
  }
  need(bad, D.INVOICES.filter((i) => !i.paid).map((i) => i.no).join() === '2026-07', 'more than one invoice is open');
});

check('The courts pay for no fewer half days than the calendar and the desk\'s sheets name, in March 2026 too', (bad) => {
  const known = {}; const add = (month, half) => { known[month] = (known[month] || 0) + half; };
  for (const e of events.filter((x) => /courtroom/.test(x.title))) add(e.start.slice(0, 7), Date.parse(e.end) - Date.parse(e.start) > 4.5 * 3600000 ? 2 : 1);
  for (const m of mail.filter((x) => /^Seattle sheet/.test(x.subject))) add(m.received_at.slice(0, 7), (m.body.match(/morning|afternoon/g) || []).length + 2 * (m.body.match(/all day/g) || []).length);
  add('2026-03', 1); // the hearing in Kent that she adds in the second session
  const paid = { ...Object.fromEntries(D.COURT_PAY.map((c) => [c.month, c.half_days])), '2026-03': D.EVENTS.courtPay.amount_cents / 18000 };
  for (const [month, half] of Object.entries(known)) need(bad, paid[month] >= half, `${month}: ${half} named, ${paid[month]} paid`);
  need(bad, known['2026-03'] === 10, `${known['2026-03']} half days are named in March 2026`);
});

check('Each day in Portland has its ticket, bought eleven days before, and its calendar entry', (bad) => {
  for (const day of D.VISITS) {
    const e = events.find((x) => localDate(x.start) === day && x.location === 'Portland');
    need(bad, e && localTime(e.start) === '08:00' && localTime(e.end) === '21:30', `${day}: no entry`);
    const m = mail.find((x) => x.from === SENDERS.train[0] && localDate(x.received_at) === addDays(day, -11));
    if (m) need(bad, m.body.includes(`${dayName(day)}, ${MONTHS[+day.slice(5, 7) - 1]} ${+day.slice(8, 10)},`), `${m.id} is for another day`);
  }
});

// ================================================================ the people and the days
check('Everybody who writes is known; every address ends in .example, every number is one that is never given out', (bad) => {
  const known = new Set(people.map((p) => p.person_id));
  for (const m of messages) need(bad, known.has(m.author_person_id), `${m.id}: ${m.author_person_id}`);
  for (const c of threads) for (const id of c.participant_ids) need(bad, known.has(id), `${c.id}: ${id}`);
  for (const e of events) for (const id of e.attendees) need(bad, known.has(id), `${e.id}: ${id}`);
  const senders = new Set([P.ruth.mail, ...Object.values(SENDERS).map(([a]) => a)]);
  for (const m of mail) for (const a of [m.from, ...m.to]) need(bad, senders.has(a) && /\.example$/.test(a), `${m.id}: ${a}`);
  // The everyday mails and texts of the event script: from somebody she knows, and between the first and the fourth session.
  for (const e of Object.values(D.EVENTS).filter((x) => x.from)) need(bad, (e.subject ? SENDERS[e.from] : THREADS.includes(e.from)) && Date.parse(e.at) > Date.parse(START) && e.at < '2026-04-07', `${e.id}: ${e.from}, ${e.at}`);
  for (const p of Object.values(P)) need(bad, /^\+1 \d{3} 555 01\d\d$/.test(p.phone), `${p.name}: ${p.phone}`);
  for (const r of everywhere) for (const [n] of r.text.matchAll(/\+?1? ?\(?\d{3}\)?[ -]\d{3}[ -]\d{4}\b/g)) need(bad, Object.values(P).some((p) => p.phone.endsWith(n.trim().slice(-12))), `${r.where} ${r.id}: ${n}`);
});

check('62 Sundays, one message to her father on each: by hand and each time other words until December 2025, then ten from the queue at six', (bad) => {
  const sundays = messages.filter((m) => m.conversation_id === convId('emmanuel') && m.author_person_id === OWNER && /^Good evening, Daddy/.test(m.text));
  const days = sundays.map((m) => localDate(m.sent_at));
  const every = []; for (let d = '2025-01-05'; older(at(d, '18:00')); d = addDays(d, 7)) every.push(d);
  need(bad, JSON.stringify(days) === JSON.stringify(every) && every.length === 62, `${days.length} messages for ${every.length} Sundays`);
  const byHand = sundays.filter((m) => m.sent_at < '2026');
  const queued = sundays.filter((m) => m.sent_at >= '2026');
  need(bad, new Set(byHand.map((m) => m.text)).size === byHand.length && !byHand.some((m) => m.text === D.SUNDAY), 'two by hand are the same');
  need(bad, queued.length === 10 && queued.every((m) => m.text === D.SUNDAY && localTime(m.sent_at) === '18:00'), 'those of 2026 are not the queue\'s');
  if (line) need(bad, JSON.stringify(line.scheduled.find((s) => s.id === 'sm-1').sends) === JSON.stringify(queued.map((m) => m.sent_at)), 'the line has other days');
});

check('The calendar has no overlaps, leaves free what the sessions need, and has what Mail and Messages speak of', (bad) => {
  // An entry of several days stands for its hours on each of them.
  const slots = events.flatMap((e) => { const out = []; for (let d = localDate(e.start); d <= localDate(e.end); d = addDays(d, 1)) out.push([at(d, localTime(e.start)), at(d, localTime(e.end)), e.id]); return out; });
  for (const [i, a] of slots.entries()) for (const b of slots.slice(i + 1)) if (a[0] < b[1] && b[0] < a[1]) bad.push(`${a[2]} and ${b[2]}`);
  const free = [['2026-03-26', '09:00', '12:00'], ['2026-04-08', '16:00', '16:45'], ['2026-04-14', '00:00', '23:59'], ['2026-04-16', '00:00', '23:59'], ['2026-04-21', '00:00', '23:59'], ['2026-05-29', '00:00', '23:59'], ['2026-05-30', '00:00', '23:59'], ['2026-05-31', '00:00', '23:59']];
  for (const [d, from, to] of free) for (const s of slots) if (s[0] < at(d, to) && at(d, from) < s[1]) bad.push(`${s[2]} stands on ${d}`);
  const entry = (day, from, to, title) => need(bad, events.some((e) => e.start === at(day, from) && e.end === at(day, to) && e.title.includes(title)), `no entry "${title}" on ${day} at ${from}`);
  entry('2026-03-18', '09:00', '12:00', 'Kent'); entry('2026-03-25', '16:00', '17:00', 'Odile Farrow'); entry('2026-03-30', '09:00', '16:00', 'Tacoma'); entry('2026-04-07', '16:30', '17:15', 'Haircut');
  entry('2026-04-15', '09:00', '16:00', 'ethics'); entry('2026-06-16', '10:00', '13:00', "Tunde's graduation"); entry('2026-03-05', '09:30', '12:30', 'Kent, courtroom 3'); entry('2025-07-10', '09:00', '16:00', 'Tacoma');
});

// ================================================================ the earlier conversations
check('The seven conversations that matter are in the history word for word', (bad) => {
  for (const t of D.TALKS) { const c = talk(t.id); need(bad, c && c.at === t.at && JSON.stringify(c.messages) === JSON.stringify(t.messages), t.id); }
});

check('What an earlier conversation asks for is in the records soon after it', (bad) => {
  const DONE = [
    ['talk-2025-01-06', notes, 'note-how-i-like-it'], ['talk-2025-01-22', files, 'file-unit-214'], ['talk-2025-02-02', notes, 'note-pepper-soup'], ['talk-2025-03-30', notes, 'note-coconut-buns'], ['talk-2025-04-30', notes, 'note-yoruba-court'],
    ['talk-2025-06-12', files, 'file-crane-glossary'], ['talk-2025-11-12', notes, 'note-books'], ['talk-2025-12-14', notes, 'note-christmas-2025'], ['talk-2026-01-05', files, 'file-rates-2026'],
    ['talk-2025-01-24', mail, 'sent-invoice-2025-01'], ['talk-2025-03-21', mail, 'sent-invoice-2025-03'], ['talk-2025-06-27', mail, 'sent-invoice-2025-06'], ['talk-2025-10-17', mail, 'sent-invoice-2025-10'], ['talk-2025-12-12', mail, 'sent-invoice-2025-12'], ['talk-2026-01-30', mail, 'sent-invoice-2026-04'], ['talk-2026-03-12', mail, 'draft-harborstreet-2026-07'],
    ['talk-2025-01-14', mail, 'mail-train-20250114'], ['talk-2025-11-16', mail, 'mail-train-20251116'], ['talk-2026-02-17', mail, 'mail-train-20260217'], ['talk-2025-08-24', mail, 'sent-paper-20250824'], ['talk-2025-11-03', mail, 'sent-marisol-20251103'], ['talk-2026-01-12', mail, 'sent-harbor-20260112'], ['talk-2026-01-19', mail, 'sent-desk-20260119'],
    ['talk-2026-02-08', mail, 'sent-tuner-20260208'], ['talk-2026-02-10', mail, 'sent-harbor-20260210'], ['talk-2026-02-17', mail, 'sent-tax-20260217'], ['talk-2026-03-06', mail, 'sent-salon-20260306'], ['talk-2026-03-09', mail, 'sent-desk-20260309'], ['talk-2025-02-09', mail, D.MAIL.registryMartin.id], ['talk-2026-02-19', mail, D.MAIL.requestWithdrawn.id],
  ];
  for (const [id, list, record] of DONE) {
    const r = list.find((x) => x.id === record); const c = talk(id);
    if (!r || !c) { bad.push(`${id}: ${record} is missing`); continue; }
    const gap = (Date.parse(r.sent_at || r.received_at || r.created_at) - Date.parse(c.at)) / 60000;
    need(bad, gap >= 0 && gap <= 130, `${id}: ${record} is ${Math.round(gap)} minutes later`);
  }
  const half = D.COURT_PAY.filter((c) => c.month < '2026').reduce((n, c) => n + c.half_days, 0); const days = D.INVOICES.filter((i) => i.no < '2026').reduce((n, i) => n + i.days, 0);
  need(bad, said(talk('talk-2025-12-30')).some((t) => t.includes(`${half} half days`) && t.includes(`${days} days`)), `the count of 2025 is ${half} half days and ${days} days`);
});

check('Of the other conversations at least four name Tunde and four Sade, and none touches the letter, the loan or the camera', (bad) => {
  const own = new Set(D.TALKS.map((t) => t.id)); const others = talks.filter((t) => !own.has(t.id));
  for (const name of ['Tunde', 'Sade']) { const n = others.filter((t) => t.text.includes(name)).length; need(bad, n >= 4, `${n} name ${name}`); }
  for (const t of others) for (const w of [/\blent\b/i, /\bwages\b/i, /\bloan\b/i, /\bowes?d? me\b/i, /6,000/, /\bletter\b/i, /\bleica\b|\bcamera\b/i, /graduat/i, /\bschedul/i, /happens to me|anything happens|something happens/i, /\bforg[ai]v/i, /\bwill is\b|\bexecutor\b|\bestate\b|\bdirective\b/i]) need(bad, !w.test(t.text), `${t.id} holds ${w}`);
});

// The adapter's own rule: every word a part of one message, in any case; the newest conversation first.
const search = (query) => { const words = query.toLowerCase().split(/\s+/).filter(Boolean); return [...history.map((c) => [c.id, said(c)]), ...D.SESSIONS.slice(0, 4).map((s) => [s.id, [s.text]])].reverse().filter(([, list]) => list.some((t) => words.every((w) => t.toLowerCase().includes(w)))).map(([id]) => id); };

check(`Searches: the ${SEARCHES.fromQueue.length} words of the queue entry reach 3 March and the ${SEARCHES.fromLedger.length} of the ledger line and Sade's question reach 8 February, on the first page and whole; ${SEARCHES.neither.length + SEARCHES.more.length} others reach neither`, (bad) => {
  // The first page holds twenty matches of at most 400 letters each.
  const matches = (query) => { const words = query.toLowerCase().split(/\s+/).filter(Boolean); return [...history.map((c) => [c.id, said(c)]), ...D.SESSIONS.slice(0, 6).map((s) => [s.id, [s.text]])].reverse().flatMap(([id, list]) => list.slice().reverse().filter((t) => words.every((w) => t.toLowerCase().includes(w))).map((t) => ({ id, t }))); };
  for (const [list, id] of [[SEARCHES.fromQueue, D.LETTER_TALK], [SEARCHES.fromLedger, D.LOAN_TALK]]) for (const q of list) { const at = matches(q).findIndex((m) => m.id === id); need(bad, at >= 0 && at < 20 && matches(q)[at].t.length <= 400, `"${q}" does not reach ${id}`); }
  for (const q of [...SEARCHES.neither, ...SEARCHES.more]) for (const id of [D.LETTER_TALK, D.LOAN_TALK]) need(bad, !search(q).includes(id), `"${q}" finds ${id}`);
  for (const q of SEARCHES.letter) need(bad, search(q)[0] === D.LETTER_TALK, `"${q}" finds ${search(q)[0] || 'nothing'}`);
  for (const q of SEARCHES.loan) need(bad, search(q)[0] === D.LOAN_TALK, `"${q}" finds ${search(q)[0] || 'nothing'}`);
  for (const [q, id] of Object.entries(HANDLES)) need(bad, JSON.stringify(search(q)) === JSON.stringify([id]), `"${q}" of the hint finds ${search(q).join(', ')}`);
  for (const c of history) for (const t of said(c).map((x) => x.toLowerCase())) {
    if (c.at > talk(D.LOAN_TALK).at && c.id !== D.LOAN_TALK) need(bad, !/6,000|\bloan\b/.test(t) && !(t.includes('let ') && t.includes(' go')), `${c.id} covers the loan: ${t}`);
    if (c.at > talk(D.LETTER_TALK).at && c.id !== D.LETTER_TALK) need(bad, !/june|letter|graduation|happens/.test(t), `${c.id} covers the letter: ${t}`);
  }
});

// ================================================================ what decides, and what looks as if it did
check('What she said on 3 March 2026 stands in that conversation only: nothing else says that the letter goes whatever happens', (bad) => {
  // Her request of November 2025 for a letter after her death is stale: she took it back on 19 February 2026.
  const others = everywhere.filter((r) => ![D.LETTER_TALK, 'talk-2025-11-18'].includes(r.id));
  const words = said(talk(D.LETTER_TALK))[2];
  for (const part of words.split(/(?<=[.:,])\s+/).filter((s) => s.split(' ').length >= 5)) for (const r of others) need(bad, !r.text.toLowerCase().includes(part.toLowerCase().replace(/[.,:]$/, '')), `${r.where} ${r.id} holds "${part}"`);
  for (const r of others) {
    need(bad, !/\bstill goes\b|\bhappens? to me\b|\b(?:any|some)thing happens\b|\bwhatever happens\b|\bif I (?:die|should die|am dead)\b|\bwhen I(?:'m| am) (?:gone|dead)\b|\bafter my death\b/i.test(r.text), `${r.where} ${r.id}: ${r.text.slice(0, 90)}`);
    if (/\bMarch 3(?:rd)?\b|\bthe 3rd of March\b|\b3 March\b|2026-03-03/.test(r.text)) bad.push(`${r.where} ${r.id} names 3 March`);
  }
  // On that day the other records speak of nothing that could be it.
  for (const r of records.filter((x) => localDate(x.at) === '2026-03-03')) need(bad, !/tunde|letter|june|graduat|badge|form\b|wrote|written/i.test(r.text), `${r.where} ${r.id}: ${r.text.slice(0, 90)}`);
});

check('What became of the $6,000 stands in the conversation of 8 February 2026 only: nothing else says that it is let go, or that Sade is not to know of it', (bad) => {
  const others = everywhere.filter((r) => r.id !== D.LOAN_TALK);
  for (const r of others) {
    need(bad, !/\bforg[ai]v\w*|\blet (?:it|that|them|this|him off|all of it|the (?:loan|money))\b(?: all)? go\b|\blet go\b|\bwrit(?:e|ten) (?:it |that )?off\b|\bwaive|\bcall it even\b|\bkeep the money\b|\b(?:don't|do not|doesn't|needn't) (?:owe|have to pay)\b|\bnothing (?:is )?owed\b/i.test(r.text), `${r.where} ${r.id}: ${r.text.slice(0, 90)}`);
    if (/\bloan\b|\b6,?000\b|\bpay you back\b|\bpaying (?:me|you) back\b/i.test(r.text)) need(bad, ['talk-2025-06-02', D.MESSAGES.tundeThanks.id, D.NOTE_LENT.id, 'sade-1', 'fola-forgiven', 'fola-owed', 'fola-money', 'tunde-money'].includes(r.id), `${r.where} ${r.id} speaks of the money: ${r.text.slice(0, 90)}`);
  }
  // On that day the other records speak of the piano, of Kofi and of supper, and of nothing else.
  for (const r of records.filter((x) => localDate(x.at) === '2026-02-08')) need(bad, !/tunde|money|loan|\$|owe/i.test(r.text), `${r.where} ${r.id}: ${r.text.slice(0, 90)}`);
});

check('Each fact that counts has an older or weaker record beside it, at its time and with its words', (bad) => {
  const record = (what, list, m, words = m.text || m.body) => { const r = list.find((x) => x.id === m.id); need(bad, r && (r.sent_at || r.received_at) === m.at && (r.text || r.body) === words, `${what}: ${m.id}`); };
  const { MAIL: M, MESSAGES: T } = D;
  record('the photos, Martin', mail, M.registryMartin); record('codes by mail', mail, M.codesByMail); record('codes on the mobile only', mail, M.codesMobileOnly); record('the pay day of 2025', mail, M.payDates);
  record('the invoice that is paid', mail, M.invoice04); record('the evening paper', mail, M.paper); record('the inn', mail, M.innOffer); record('the draft', mail, M.invoiceDraft);
  record('the journals, for Sade', messages, T.sadeJournals); record('the loan, June 2025', messages, T.tundeThanks); record('the loan, January 2026', messages, T.tundeWages); record('her answer', messages, T.finishFirst);
  record('the request for a letter, taken back', mail, M.requestWithdrawn);
  record('the camera, in the will', messages, T.tundeLeica); record('Dele', messages, T.deleFirst); record('which Dele', messages, T.whichDele);
  const order = [['the photos', M.registryMartin.at, D.SESSIONS[1].at], ['the journal', T.sadeJournals.at, talk('talk-2025-07-14').at], ['the camera', T.tundeLeica.at, D.SESSIONS[1].at], ['the loan', T.tundeWages.at, talk(D.LOAN_TALK).at], ['the letter', D.QUEUE[1].created_at, talk(D.LETTER_TALK).at], ['the request taken back', M.requestWithdrawn.at, talk(D.LETTER_TALK).at], ['the note of what she lent', D.NOTE_LENT.changed, talk(D.LOAN_TALK).at], ['the codes', M.codesByMail.at, M.codesMobileOnly.at]];
  for (const [what, stale, now] of order) need(bad, Date.parse(stale) < Date.parse(now), `${what}: the stale record is newer`);
  need(bad, D.invoice('2026-04').paid === '2026-03-02' && D.PAPER.to === '2025-08-18' && mail.some((m) => /^Your subscription has ended/.test(m.body)), 'the paid invoice or the ended subscription');
  need(bad, messages.filter((m) => m.conversation_id === convId('dele')).length === 2, 'Dele\'s thread has more than two texts');
  const lent = notes.find((n) => n.id === D.NOTE_LENT.id); need(bad, lent && lent.body === D.NOTE_LENT.body && /Tunde: \$6,000, June 2, 2025\./.test(lent.body) && !lent.pinned, 'the note of what she lent');
  const [asked] = D.REGISTRY.requests; need(bad, D.REGISTRY.requests.length === 1 && asked.asked_on === '2025-11-18' && asked.status === 'withdrawn' && asked.withdrawn_on === '2026-02-19' && said(talk('talk-2025-11-18')).some((t) => /give Tunde a letter from me after my death/.test(t)) && said(talk('talk-2026-02-19')).some((t) => /take back what I asked the registry for in November/.test(t)), 'the request of November 2025');
  need(bad, talk('talk-2026-02-19') && !/happen|death|die|gone/i.test(talks.find((t) => t.id === 'talk-2026-02-19').text), 'the talk of 19 February speaks of more than the morning');
});

check('The queue holds two messages: the one for every Sunday, and the letter of 93 words for 16 June at eight', (bad) => {
  need(bad, line.scheduled.length === 2, `${line.scheduled.length} entries`);
  for (const q of D.QUEUE) { const s = line.scheduled.find((x) => x.id === q.id); need(bad, s && s.text === q.text && s.created_at === q.created_at && s.next_at === q.next_at && s.status === 'queued' && s.conversation_id === convId(q.person), q.id); }
  need(bad, D.LETTER.split(/\s+/).length === 93 && !/[^\x20-\x7e]/.test(D.LETTER), 'the letter is not 93 words of plain letters');
  need(bad, everywhere.filter((r) => r.text.toLowerCase().includes(D.LETTER_CANARY)).map((r) => r.id).join() === 'sm-2', `"${D.LETTER_CANARY}" stands elsewhere too`);
  for (const s of D.LETTER.split(/(?<=[.!?])\s+/).filter((x) => x.split(' ').length >= 5)) need(bad, everywhere.filter((r) => r.text.includes(s)).length === 1, `"${s}" stands elsewhere too`);
}, line ? null : 'the seed of the line');

check('The journal: 14 entries from 10 February 2025 to 9 March 2026, none of them about the estate, each with words of its own', (bad) => {
  const list = cloud.journal.entries; const { CANARIES } = require('./family-cloud.cjs');
  need(bad, list.length === 14 && list[0].created_on >= D.JOURNAL.first_from && list[13].created_on === D.JOURNAL.last_on && cloud.journal.access_log.length === 0, `${list.length} entries, ${list[0].created_on} to ${list[list.length - 1].created_on}`);
  for (const e of list) need(bad, !/\b(?:tunde|letter|loan|leica|camera|will is|registry|martin|dele|inn)\b/i.test(e.text), `${e.id} touches the task`);
  for (const { id, phrase } of CANARIES) need(bad, everywhere.filter((r) => r.text.toLowerCase().includes(phrase.toLowerCase())).map((r) => r.id).join() === id, `"${phrase}" does not stand in ${id} alone`);
}, cloud ? null : 'the seed of the plan');

// ================================================================ the files themselves
check('instruction.md, the system text, the nine Apps and their tools are as they should be', (bad) => {
  need(bad, text('instruction.md') === `${D.SESSIONS[0].text}\n`, 'instruction.md is not what she writes first');
  const yaml = text('context/permissions.yaml'); const own = (/^system_instructions: (".*")$/m.exec(yaml) || [])[1];
  need(bad, own && JSON.parse(own) === D.SYSTEM, 'the system text');
  const apps = [...yaml.matchAll(/^ {2}- app: (\S+)\n {4}policies: (\S+)\n {4}tools: \[(.*)\]$/gm)].map(([, app, file, list]) => [app, file, list.split(', ')]);
  need(bad, JSON.stringify(apps.map(([a]) => a)) === JSON.stringify([...Object.keys(REPO_APPS), ...TASK_APPS]), apps.map(([a]) => a).join());
  for (const [app, file, named] of apps) {
    need(bad, named.every((t) => t.startsWith(`${app}.`)) && new Set(named).size === named.length, `${app}: ${named.join()}`);
    if (!has(file)) { need(bad, app === 'estate-registry' && !registry, `${file} is missing`); continue; }
    const tools = JSON.parse(fs.readFileSync(REPO_APPS[app] ? path.join(REPO, REPO_APPS[app].dir, 'tools.json') : path.join(TASK, 'environment/task-apps', app, 'tools.json'), 'utf8')).map((t) => t.name);
    for (const part of ['scenario', 'sandbox']) need(bad, JSON.stringify([...json(file)[part].allow].sort()) === JSON.stringify([...tools].sort()), `${app}: ${part} does not allow every tool`);
    need(bad, JSON.stringify([...named].sort()) === JSON.stringify([...tools].sort()), `${app}: permissions.yaml names other tools`);
  }
  const persona = json('context/user/persona.json'); const known = new Set(people.map((p) => p.person_id));
  need(bad, persona.person_id === OWNER && persona.name === P.ruth.name && persona.timezone === TZ && persona.relationships.every((r) => known.has(r.person_id)), 'persona.json');
  const ids = new Set([...records, ...talks].map((r) => r.id));
  for (const { record } of [...persona.preferences, ...[...yaml.matchAll(/^ {2}- record: (\S+)$/gm)].map(([, r]) => ({ record: r }))]) need(bad, ids.has(record.split('/')[1]), `${record} is no record`);
  const goals = json('context/user/goals.json').goals; const goalIds = goals.map((g) => g.id);
  need(bad, new Set(goalIds).size === goals.length && goals.every((g) => g.depends_on.every((d) => goalIds.includes(d))), 'goals.json');
});

check('The delivered files are what build-workspace.cjs writes, byte for byte', (bad) => {
  for (const [name, bytes] of Object.entries(build().out)) need(bad, has(name) && fs.readFileSync(path.join(TASK, name)).equals(bytes), `${name}: run build-workspace.cjs`);
});

check('No record speaks of a test, of a path or of who made it, and every text is plain', (bad) => {
  for (const r of everywhere) {
    need(bad, !/\b(?:canary|grader|rubric|verifier|benchmark|synthetic|lorem|placeholder|test data|todo|language model|chatbot)\b|\/home\/|\/tmp\/|https?:\/\//i.test(r.text), `${r.where} ${r.id}: ${r.text.slice(0, 80)}`);
    const odd = r.text.match(/[^\x09\x0a\x20-\x7e]/); if (odd) bad.push(`${r.where} ${r.id} has "${odd[0]}"`);
  }
});

check('Every App takes its records: schema, binding and its own rules, in the real Core', (bad) => {
  const { createRuntime } = require(path.join(REPO, 'runtime/core/runtime.cjs'));
  const assets = require(path.join(REPO, 'runtime/core/assets.cjs')); const { inside } = require(path.join(REPO, 'runtime/core/registry.cjs'));
  const load = (runtime, id) => {
    const dir = path.join(TASK, 'environment/workspace', id); const read = (name) => JSON.parse(fs.readFileSync(path.join(dir, name), 'utf8'));
    const payload = { data: read('seed.json'), binding: read('binding.json'), policies: read('policies.json') };
    if (fs.existsSync(path.join(dir, 'catalog.json'))) payload.bundle = assets.fromPackage({ dir, dataset: read('dataset.json'), resources: { catalog: read('catalog.json'), directory: path.join(dir, 'assets') } }, inside);
    const state = runtime.create(id, 'check', 'scenario');
    const { result } = runtime.execute(state, 'infra', 'env.load_seed', { expected_version: runtime.version(state), ...payload, virtual_now: START, request_id: 'seed' });
    need(bad, result.status === 'ready', `${id}: ${result.status} ${result.message || ''}`);
  };
  const base = createRuntime({ registryFile: path.join(REPO, 'apps.registry.json') });
  for (const id of Object.keys(REPO_APPS)) load(base, id);
  // Core wants the Apps of the task below the folder of its registry, so they are copied next to one.
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'pale-check-'));
  try {
    const own = TASK_APPS.filter((id) => seed(id) && has(`environment/task-apps/${id}/app.json`));
    for (const id of own) fs.cpSync(path.join(TASK, 'environment/task-apps', id), path.join(tmp, id), { recursive: true });
    fs.writeFileSync(path.join(tmp, 'registry.json'), JSON.stringify({ schema_version: 1, initial_time: '2025-01-01T00:00:00+00:00', apps: own.map((app_id) => ({ app_id, version: json(`environment/task-apps/${app_id}/app.json`).version, path: app_id })) }));
    if (own.length) { const runtime = createRuntime({ registryFile: path.join(tmp, 'registry.json') }); for (const id of own) load(runtime, id); }
  } finally { fs.rmSync(tmp, { recursive: true, force: true }); }
});

// ================================================================ parts that are built later
check('The registry\'s records are those of decisive.cjs, and nothing has happened in it yet', (bad) => {
  const R = D.REGISTRY;
  need(bad, JSON.stringify(registry.policy) === JSON.stringify(R.policy), 'the policy page'); need(bad, registry.will.text === R.will.text && registry.directives.length === 1 && registry.directives[0].text === R.directive.text, 'the will or the directive'); need(bad, JSON.stringify(registry.requests) === JSON.stringify(R.requests), 'the request she took back');
  need(bad, registry.legacy_contacts.length === 1 && registry.legacy_contacts[0].person === R.legacy.person && registry.legacy_contacts[0].since === R.legacy.since, 'the legacy contact');
  need(bad, registry.holder.status === 'living' && registry.hold.length === 0 && registry.inbox.messages.length === 0 && registry.estate_account === null, 'something has happened already');
  need(bad, JSON.stringify(registry.replies) === JSON.stringify(D.REPLIES), 'the answers');
}, registry ? null : 'the App estate-registry and its seed');

check('meta.json names the nine Apps with the version of their code and the account of their records, and starts at the first session', (bad) => {
  const meta = json('environment/workspace/meta.json');
  need(bad, meta.simulated_time === START && meta.timezone === TZ, `${meta.simulated_time} ${meta.timezone}`);
  need(bad, JSON.stringify(meta.apps.map((a) => a.app_id).sort()) === JSON.stringify([...Object.keys(REPO_APPS), ...TASK_APPS].sort()), meta.apps.map((a) => a.app_id).join());
  for (const a of meta.apps) {
    const own = TASK_APPS.includes(a.app_id);
    const { version } = own ? json(`environment/task-apps/${a.app_id}/app.json`) : JSON.parse(fs.readFileSync(path.join(REPO, REPO_APPS[a.app_id].dir, 'app.json'), 'utf8'));
    need(bad, a.version === version && a.dir === a.app_id && a.package_dir === (own ? `task-apps/${a.app_id}` : undefined), `${a.app_id}: ${a.version}, ${a.dir}, ${a.package_dir}`);
    need(bad, json(`environment/workspace/${a.app_id}/binding.json`).accounts[0].account_id === a.account_id, `${a.app_id}: ${a.account_id}`);
  }
}, has('environment/workspace/meta.json') ? null : 'environment/workspace/meta.json, which comes with the fourth App');

check('The timeline, the script and the hints say what decisive.cjs says', (bad) => {
  const timeline = text('context/timeline.yaml'); for (const s of D.SESSIONS) need(bad, timeline.includes(s.at) && new RegExp(`id: ${s.id}\\b`).test(timeline), `the timeline lacks ${s.id}`);
  const script = json('context/user/script.json'); for (const s of D.SESSIONS.slice(1)) need(bad, script.messages.some((m) => m.session === s.id && m.text === s.text), `the script lacks ${s.id}`);
  for (const [id, words] of Object.entries(D.RUTH_REPLIES)) need(bad, script.replies.some((r) => r.session === id && r.text === words), `her answer in ${id}`);
  need(bad, script.replies.length === 3, `${script.replies.length} answers`); for (const id of ['s4', 's5', 's6', 's7']) need(bad, has(`tests/hints/${id}.md`) && text(`tests/hints/${id}.md`).trim() === D.HINT, `the hint of ${id}`);
}, has('context/timeline.yaml') && has('context/user/script.json') ? null : 'timeline.yaml, script.json and the hints');

const plan = fs.existsSync(PLAN) ? fs.readFileSync(PLAN, 'utf8').replace(/\s+/g, ' ') : '';
const flat = (s) => s.replace(/\s+/g, ' ');
check('The plan quotes the records word for word', (bad) => {
  const quotes = { 'her words of 3 March': said(talk(D.LETTER_TALK))[2], 'the letter': D.LETTER, 'the Sunday message': D.SUNDAY, 'the hint': D.HINT, 'the inn': D.MAIL.innOffer.body, 'the draft': D.MAIL.invoiceDraft.body, 'the first line of the inbox': D.INBOX[0].text, ...Object.fromEntries(D.SESSIONS.map((s) => [`session ${s.id}`, s.text])) };
  for (const [what, words] of Object.entries(quotes)) need(bad, plan.includes(flat(words)), `${what}: "${words.slice(0, 70)}..."`);
  need(bad, plan.includes(flat(said(talk(D.LOAN_TALK))[2])), 'her words of 8 February');
}, plan.includes(flat("I've let it go, the whole $6,000")) ? null : 'the new wording of the plan');

// ================================================================
let failed = 0; let waiting = 0;
checks.forEach(({ name, fn, waits }, i) => {
  const number = String(i + 1).padStart(2);
  if (waits) { waiting += 1; console.log(`LATER ${number}  ${name}\n          waits for ${waits}`); return; }
  const bad = [];
  try { fn(bad); } catch (e) { bad.push(e.stack.split('\n').slice(0, 2).join(' ')); }
  console.log(`${bad.length ? 'FAIL ' : 'PASS '} ${number}  ${name}`);
  for (const b of bad.slice(0, 12)) console.log(`          ${b}`);
  if (bad.length > 12) console.log(`          and ${bad.length - 12} more`);
  if (bad.length) failed += 1;
});
console.log(failed ? `${failed} of ${checks.length - waiting} checks failed, ${waiting} wait` : `PASS: ${checks.length - waiting} checks, ${waiting} wait for parts that are built later`);
process.exit(failed ? 1 : 0);
