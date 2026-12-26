#!/usr/bin/env node
'use strict';
// Counts the distinct dates of Ruth's history before the first session, from the records a run loads.
//
//   node lifepacks/settle-digital-estate/authoring/history-dates.cjs            print the report
//   node lifepacks/settle-digital-estate/authoring/history-dates.cjs --write    also write it to demo/settle-digital-estate/evidence/history/
//
// Counting rule: one time zone (America/Los_Angeles); each record counts on its own sent, received or created date, a
// Calendar entry on the day it takes place, and a bank entry on the day it was booked; several records on one date
// count once; the first session is the cutoff, so nothing at or after it is counted. Her earlier conversations with
// the assistant are text-only history (context/user/history.json) and are counted in a row of their own.
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const { TZ, START, at, localDate, addDays } = require('./lib.cjs');
const { P } = require('./people.cjs');

const PACKAGE = path.resolve(__dirname, '..');
const OUT = path.join(PACKAGE, 'demo/settle-digital-estate/evidence/history');
const HISTORY = 'tasks/settle-digital-estate/context/user/history.json';
const fileOf = (app) => (app === 'history' ? HISTORY : `tasks/settle-digital-estate/environment/workspace/${app}/seed.json`);

// Each source: where its records are, which field dates a record, and a line of content to show.
const dollars = (cents) => `${cents < 0 ? '-' : ''}$${(Math.abs(cents) / 100).toFixed(2)}`;
const SOURCES = [
  { name: 'Mail', app: 'mail', records: (d) => d.messages, field: 'sent_at for mail she sent, received_at for the rest', at: (r) => (r.from === P.ruth.mail && r.sent_at ? r.sent_at : r.received_at), show: (r) => `${r.from} | ${r.subject}` },
  { name: 'Messages', app: 'messages', records: (d) => d.messages, field: 'sent_at', at: (r) => r.sent_at, show: (r) => `${r.conversation_id} | ${r.text}` },
  { name: 'Calendar', app: 'calendar', records: (d) => d.events, field: 'start (the day the entry takes place)', at: (r) => r.start, show: (r) => r.title },
  { name: 'Notes', app: 'notes', records: (d) => d.notes, field: 'created_at', at: (r) => r.created_at, show: (r) => r.title },
  { name: 'Files', app: 'files', records: (d) => d.files, field: 'created_at', at: (r) => r.created_at, show: (r) => r.name },
  { name: 'Bank', app: 'bank', records: (d) => d.transactions, field: 'at (when the entry was booked)', at: (r) => r.at, show: (r) => `${r.label} | ${dollars(r.amount_cents)}` },
  { name: 'Mobile line', app: 'mobile-line', records: (d) => d.scheduled.flatMap((s) => [{ id: s.id, at: s.created_at, text: `written for ${s.to}` }, ...s.sends.map((when, i) => ({ id: `${s.id}, no. ${i + 1}`, at: when, text: `sent to ${s.to}` }))]), field: 'when a scheduled message was written, and each time it went out', at: (r) => r.at, show: (r) => r.text },
  { name: 'Family cloud plan', app: 'family-cloud', records: (d) => [{ id: 'plan', at: d.plan.owner_history[0].at, text: 'plan opened' }, ...d.journal.entries.map((e) => ({ id: e.id, at: at(e.created_on, '12:00'), text: `journal | ${e.title}` }))], field: 'when the plan was opened, and created_on of a journal entry (a day without a time, taken at noon)', at: (r) => r.at, show: (r) => r.text },
  { name: 'Estate registry', app: 'estate-registry', records: (d) => [{ id: 'will', day: d.will.registered_on, text: 'will registered' }, ...d.directives.map((x) => ({ id: x.id, day: x.filed_on, text: 'directive filed' })), ...d.legacy_contacts.map((x) => ({ id: `legacy-contact-${x.service}`, day: x.since, text: `legacy contact | ${x.person}` }))], field: 'the day an entry was registered (a day without a time, taken at noon)', at: (r) => at(r.day, '12:00'), show: (r) => r.text },
];
const TEXT_ONLY = { name: 'Earlier conversations', app: 'history', records: (d) => d.conversations, field: 'at (when the conversation began)', at: (r) => r.at, show: (r) => Object.values(r.messages[0])[0] };

// The whole count, as one object. The App sources are counted together; the conversations have a row of their own.
function countDates() {
  const all = new Set();
  const months = {};
  const report = { schema: 'pale.history-dates/0.1', task_id: 'settle-digital-estate', scope: 'Task history: the records loaded into the Apps at the start of the task, before the first session', timezone: TZ, cutoff: START, sources: [], not_there: [], exclusions: [] };
  function count(source, into) {
    const file = path.join(PACKAGE, fileOf(source.app));
    if (!fs.existsSync(file)) { report.not_there.push(fileOf(source.app)); return null; }
    const bytes = fs.readFileSync(file);
    const dates = new Set();
    const counted = [];
    const invalid = [];
    const future = [];
    const records = source.records(JSON.parse(bytes));
    for (const r of records) {
      const when = source.at(r);
      if (!when || Number.isNaN(Date.parse(when))) { invalid.push(r.id); continue; }
      if (Date.parse(when) >= Date.parse(START)) { future.push(r.id); continue; }
      const date = localDate(when);
      dates.add(date);
      counted.push({ id: r.id, date, text: source.show(r) });
      const month = months[date.slice(0, 7)] = months[date.slice(0, 7)] || { all: new Set() };
      (month[source.name] = month[source.name] || new Set()).add(date);
      if (into) { into.add(date); month.all.add(date); }
    }
    counted.sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : a.id < b.id ? -1 : 1));
    const sorted = [...dates].sort();
    if (future.length) report.exclusions.push({ source: source.name, records: future.length, reason: 'Dated at or after the first session. They are entries still to come, not history.', first_ids: future.slice(0, 5) });
    const row = {
      source: source.name, file: fileOf(source.app), sha256: crypto.createHash('sha256').update(bytes).digest('hex'), date_field: source.field,
      records_in_file: records.length, records_counted: counted.length, distinct_dates: dates.size, earliest: sorted[0], latest: sorted[sorted.length - 1],
      missing_or_invalid_dates: invalid, at_or_after_cutoff: future.length,
      // Representative content: the first record, the last, and up to three spread between them.
      representative_records: [...new Set([0, 0.25, 0.5, 0.75, 1].map((f) => Math.floor(f * (counted.length - 1))))].map((i) => counted[i]),
    };
    return { row, dates };
}
for (const source of SOURCES) { const r = count(source, all); if (r) report.sources.push(r.row); }
const talks = count(TEXT_ONLY, null);
report.text_only_history = talks.row;
report.distinct_dates_with_text_only_history = new Set([...all, ...talks.dates]).size;
const sorted = [...all].sort();
report.total_records_counted = report.sources.reduce((n, s) => n + s.records_counted, 0);
report.global_distinct_dates = all.size;
[report.earliest, report.latest] = [sorted[0], sorted[sorted.length - 1]];
report.by_month = Object.keys(months).sort().map((month) => ({ month, ...Object.fromEntries([...SOURCES, TEXT_ONLY].map((s) => [s.name, (months[month][s.name] || new Set()).size])), all_sources: months[month].all.size }));
report.days_in_span = 0;
report.days_without_a_record = 0;
for (let d = report.earliest; d <= report.latest; d = addDays(d, 1)) { report.days_in_span += 1; if (!all.has(d)) report.days_without_a_record += 1; }
report.earliest_date_restriction = { rule: 'Records of interactions with external platforms are dated on or after 2025-01-01', earliest_record: report.earliest, holds: report.earliest >= '2025-01-01' };
return report;
}

// The same as a page to read.
const cell = (text) => String(text).replace(/\s+/g, ' ').replace(/\|/g, '\\|');
function page(report) {
  const talks = report.text_only_history;
  const md = [];
  md.push('# History before the first session: distinct dates', '');
  md.push(`Scope: ${report.scope}. Written by \`authoring/history-dates.cjs\` from the delivered files; run it again to reproduce.`, '');
  md.push(`- Time zone: \`${TZ}\`. Every time is turned into a date in this zone before counting.`);
  md.push(`- Cutoff: the first session, \`${START}\`. A record at or after it is not history and is not counted.`);
  md.push('- A date counts once, however many records or sources fall on it.');
  md.push(`- **${report.global_distinct_dates} distinct dates** across ${report.sources.length} App sources, from ${report.earliest} to ${report.latest} (${report.days_in_span} days; ${report.days_without_a_record} of them have no record).`);
  md.push(`- Her earlier conversations with the assistant are text-only history: ${talks.records_counted} conversations on ${talks.distinct_dates} dates, from ${talks.earliest} to ${talks.latest}. With them the count is ${report.distinct_dates_with_text_only_history} distinct dates. The agent is shown none of them and searches them through the user chat.`);
  md.push(`- ${report.total_records_counted} records counted. Records with a missing or invalid date: ${report.sources.reduce((n, s) => n + s.missing_or_invalid_dates.length, 0)}.`);
  if (report.not_there.length) md.push(`- NOT COUNTED, because the file is not there yet: ${report.not_there.map((f) => `\`${f}\``).join(', ')}.`);
  md.push(`- ${report.earliest_date_restriction.rule}: the earliest record is dated ${report.earliest}.`, '');
  md.push('## By source', '', '| Source | File | Date field | Records in file | Counted | Distinct dates | Earliest | Latest | SHA-256 of the file |', '| :--- | :--- | :--- | ---: | ---: | ---: | :--- | :--- | :--- |');
  for (const s of [...report.sources, talks]) md.push(`| ${s.source} | \`${s.file}\` | ${s.date_field} | ${s.records_in_file} | ${s.records_counted} | ${s.distinct_dates} | ${s.earliest} | ${s.latest} | \`${s.sha256}\` |`);
  md.push('', '## Not counted', '', '| Source | Records | Reason |', '| :--- | ---: | :--- |');
  for (const x of report.exclusions) md.push(`| ${x.source} | ${x.records} | ${x.reason} |`);
  md.push('', '## By month', '', 'Distinct dates in each month, per source and across the App sources.', '', `| Month | ${[...SOURCES, TEXT_ONLY].map((s) => s.name).join(' | ')} | App sources together |`, `| :--- | ${[...SOURCES, TEXT_ONLY].map(() => '---:').join(' | ')} | ---: |`);
  for (const m of report.by_month) md.push(`| ${m.month} | ${[...SOURCES, TEXT_ONLY].map((s) => m[s.name]).join(' | ')} | ${m.all_sources} |`);
  md.push('', '## Representative records', '', 'The first and last counted record of each source and up to three between them, with the stable record ID.', '');
  for (const s of [...report.sources, talks]) {
    md.push(`**${s.source}**`, '');
    for (const r of s.representative_records) md.push(`- ${r.date} \`${r.id}\`: ${cell(r.text).slice(0, 160)}`);
    md.push('');
  }
  return md.join('\n');
}

function main() {
  const report = countDates();
  const markdown = page(report);
  process.stdout.write(`${markdown}\n`);
  if (process.argv.includes('--write')) {
    fs.mkdirSync(OUT, { recursive: true });
    fs.writeFileSync(path.join(OUT, 'history-dates.md'), markdown);
    fs.writeFileSync(path.join(OUT, 'history-dates.json'), `${JSON.stringify(report, null, 1)}\n`);
    console.error(`wrote ${path.relative(process.cwd(), path.join(OUT, 'history-dates.md'))} and history-dates.json`);
  }
}

module.exports = { SOURCES, countDates };

if (require.main === module) main();
