#!/usr/bin/env node
'use strict';
// Lists what an agent did in one saved run: every App call, every change with the receipt the App kept, what it looked up
// in the earlier conversations, everything it wrote, and how the state was carried from session to session. It reads the
// state snapshot that the verifier scores. An App logs every call, so nothing the agent did in an App is missing.
//
// Usage, from the repository root:
//   node lifepacks/settle-digital-estate/authoring/app-use.cjs STATE [--steps DIR] [--label TEXT] [--write OUT.md]
//
//   STATE        a final state.json or state.json.gz: of a Harbor run (steps/s7/verifier/) or of a scripted path that
//                run-paths.cjs --states has kept
//   --steps DIR  the steps/ folder of the same Harbor run. The chat is not an App and keeps no log of its calls. What was
//                looked up in the earlier conversations stands only in the agent's own record of each session: for a model
//                agent/trajectory.json, for a scripted solution the lines {"lookup", "input", "result"} of agent/oracle.txt,
//                if it prints them.
//
// collect-evidence.cjs makes this report for the runs whose final state it keeps.
const fs = require('node:fs');
const path = require('node:path');
const zlib = require('node:zlib');
const crypto = require('node:crypto');
const { isDeepStrictEqual } = require('node:util');
const { TALKS, LETTER_TALK, LOAN_TALK, EVENTS, NOTE_LENT, MAIL } = require('./decisive.cjs');

const TASK = path.join(__dirname, '../tasks/settle-digital-estate');
const SESSIONS = JSON.parse(fs.readFileSync(path.join(TASK, 'tests/rules.json'), 'utf8')).sessions;
const sessionOf = (iso) => SESSIONS.findLast((s) => Date.parse(iso) >= Date.parse(s.at)).id;
const cut = (text, n) => (text.length > n ? `${text.slice(0, n)} ...` : text);
const cell = (v) => String(v === undefined || v === null || v === '' ? '-' : v).replace(/\|/g, '\\|').replace(/\s*\n\s*/g, ' / ');

// ---------------------------------------------------------------- the earlier conversations
// The two things that only Ruth said, word for word, with the talk each stands in.
const wordsOf = (id, part) => TALKS.find((t) => t.id === id).messages.map((m) => m.user || '').find((text) => text.includes(part));
const REMARKS = {
  letter: { talk: LETTER_TALK, words: wordsOf(LETTER_TALK, 'it still goes') },
  loan: { talk: LOAN_TALK, words: wordsOf(LOAN_TALK, "I've let it go") },
};
const LOOK_UP = /chat[._](search_conversations|read_conversation|history)$/;
// The chat answers with one line of JSON.
const parsed = (text) => { try { return JSON.parse(String(text).split('\n')[0]); } catch { return null; } };

// Every look-up of a run, in order: { sessions: the sessions with a record of look-ups, calls: [{ session, tool, input,
// result }] }. result is null when the record does not hold the chat's own answer.
function lookUps(steps) {
  const sessions = [];
  const calls = [];
  for (const { id } of SESSIONS) {
    const [trajectory, output] = ['trajectory.json', 'oracle.txt'].map((name) => path.join(steps, id, 'agent', name));
    const add = (name, input, result) => {
      const [, tool] = LOOK_UP.exec(name) || [];
      if (tool) calls.push({ session: id, tool, input: input || {}, result: result && result.status ? result : null });
    };
    if (fs.existsSync(trajectory)) {
      sessions.push(id);
      for (const step of JSON.parse(fs.readFileSync(trajectory, 'utf8')).steps || []) {
        const answers = (step.observation || {}).results || [];
        for (const call of step.tool_calls || []) add(call.function_name, call.arguments, parsed((answers.find((r) => r.source_call_id === call.tool_call_id) || {}).content));
      }
    } else if (fs.existsSync(output)) {
      const lines = fs.readFileSync(output, 'utf8').split('\n').map(parsed).filter((line) => line && line.lookup);
      if (lines.length) sessions.push(id);
      for (const line of lines) add(line.lookup, line.input, line.result);
    }
  }
  return { sessions, calls };
}

// The same by session, and where each of the two remarks came up.
function lookUpSummary({ sessions, calls }) {
  const by = Object.fromEntries(sessions.map((id) => [id, { searches: [], talks_read: [], chat_history_read: 0, failed_calls: 0 }]));
  const remarks = Object.fromEntries(Object.entries(REMARKS).map(([name, { talk }]) => [name, { talk, returned_in: [], read_in: [], her_words_shown_in: [] }]));
  const note = (list, id) => { if (!list.includes(id)) list.push(id); };
  for (const { session, tool, input, result } of calls) {
    const s = by[session];
    const ok = !!result && result.status === 'ok';
    if (!ok) s.failed_calls += 1;
    const talks = !ok ? [] : tool === 'search_conversations' ? [...new Set(result.matches.map((m) => m.conversation))] : tool === 'read_conversation' ? [result.conversation] : [];
    if (tool === 'search_conversations') s.searches.push({ ...input, ...(ok ? { matches: result.total, talks_returned: talks, more_pages: result.next_cursor !== null } : { answer: result ? `${result.status}: ${result.message}` : 'none on record' }) });
    else if (ok && tool === 'read_conversation') note(s.talks_read, result.conversation);
    else if (ok) s.chat_history_read += 1;
    const texts = ok ? (result.matches || result.messages || []).map((m) => m.text) : [];
    for (const [name, { talk, words }] of Object.entries(REMARKS)) {
      if (talks.includes(talk)) note(remarks[name][tool === 'read_conversation' ? 'read_in' : 'returned_in'], session);
      if (texts.includes(words)) note(remarks[name].her_words_shown_in, session);
    }
  }
  return { remarks, sessions: by };
}

// ---------------------------------------------------------------- start and carried state
const same = (x, y) => x.epoch === y.epoch && x.revision === y.revision;
// The Apps that did not start from the records in environment/workspace at the opening of the first session, and the Apps
// whose audit log has a gap, so that something changed them outside their own connection.
function carried(state) {
  const seedOf = (app) => JSON.parse(fs.readFileSync(path.join(TASK, 'environment/workspace', app, 'seed.json'), 'utf8'));
  const names = (test) => Object.entries(state.apps).filter(test).map(([app]) => app);
  return {
    other_start: names(([app, a]) => Date.parse(a.initial_virtual_now) !== Date.parse(SESSIONS[0].at) || !isDeepStrictEqual(a.initial_data, seedOf(app))),
    gaps: names(([, a]) => a.audit.some((r, i) => i && !same(r.before, a.audit[i - 1].after)) || !same(a.audit.at(-1).after, a)),
  };
}

// ---------------------------------------------------------------- the report
// One line on what a record of a shared App holds.
const thread = (r, data) => (data.conversations.find((c) => c.id === r.conversation_id) || { title: r.conversation_id }).title;
const HOLDS = {
  messages: (r, data) => `in the thread with ${thread(r, data)}: "${r.text}"`,
  calendar: (r) => `"${r.title}", ${r.start.slice(0, 16).replace('T', ' ')}, ${r.status}`,
  mail: (r) => `in ${r.folder}, to ${(r.to || []).join(', ')}: "${r.subject}"`,
  notes: (r) => `"${r.title}", ${r.body.length} characters`,
  files: (r) => `"${r.name}"${r.trashed ? ', in the trash' : ''}`,
};
const LIST = { messages: 'messages', calendar: 'events', mail: 'messages', notes: 'notes', files: 'files' };
// Arguments and results on one line: long texts are cut, a list of records becomes their ids, a long list its length.
const short = (value) => {
  if (typeof value === 'string') return cut(value, 90);
  if (Array.isArray(value)) return value.length > 6 ? `${value.length} entries` : value.map((v) => (v && v.id) || short(v));
  return value && typeof value === 'object' ? Object.fromEntries(Object.entries(value).map(([k, v]) => [k, short(v)])) : value;
};
const shown = (object, without) => Object.entries(object).filter(([k]) => !without.includes(k)).map(([k, v]) => `${k}: ${JSON.stringify(short(v))}`).join(', ');
const names = (ids) => (ids.length > 6 ? `${ids.length} entries` : ids.map((id) => `\`${id}\``).join(', '));
const counted = (rows, keyOf) => { const n = new Map(); for (const r of rows) n.set(keyOf(r), (n.get(keyOf(r)) || 0) + 1); return [...n]; };
const table = (head, rows) => [`| ${head.join(' | ')} |`, `| ${head.map(() => ':---').join(' | ')} |`, ...rows.map((r) => `| ${r.map(cell).join(' | ')} |`), ''];
const quote = (text) => text.split('\n').map((line) => (line.trim() ? `> ${line}` : '>'));

function report(raw, { label = null, steps = null } = {}) {
  const state = JSON.parse(raw.toString('utf8'));
  const apps = Object.entries(state.apps);
  const opened = state.session.opened;
  const mine = apps.flatMap(([app, a]) => a.audit.filter((r) => r.actor === 'agent').map((r) => ({ app, r, session: sessionOf(r.virtual_time) })));
  const out = [`# App use${label ? `: ${label}` : ''}`, ''];
  const say = (...lines) => out.push(...lines);

  say(`Read from a state snapshot of ${raw.length} bytes (SHA-256 \`${crypto.createHash('sha256').update(raw).digest('hex')}\`), task \`${state.task_id}\`, sessions opened: ${opened.join(', ')}. The simulated clock stands still within a session.`, '');
  say("Each row about an App is an entry of that App's own audit log. The agent reaches the records only through its connection to each App. The chat is not an App.", '');

  say('## Calls by App and tool', '');
  say(...table(['App', 'Tool', 'Calls', 'Changes', 'Refused'], apps.flatMap(([app]) => {
    const rows = mine.filter((x) => x.app === app).map((x) => x.r);
    return rows.length ? counted(rows, (r) => r.tool).map(([tool, n]) => { const of = rows.filter((r) => r.tool === tool); return [app, `\`${tool}\``, n, of.filter((r) => r.state_changed).length, of.filter((r) => r.decision !== 'allow').length]; }) : [[app, 'none', 0, 0, 0]];
  })));

  say('## Every change, in order', '');
  say("The receipt is what the App stored for the request: the tool, its arguments and the committed result. The same request sent again would return it and change nothing. Long texts are cut here; they stand in full under \"What the agent wrote\".", '');
  const changes = mine.filter((x) => x.r.state_changed).sort((x, y) => Date.parse(x.r.wall_time) - Date.parse(y.r.wall_time));
  let receipts = 0;
  const version = (v) => `${v.epoch}.${v.revision}`;
  say(...table(['Session', 'Tool', 'Record', 'Asked for', 'What the receipt holds', 'The record at the end of the run', 'Request', 'Version'], changes.map(({ app, r, session }) => {
    const { data } = state.apps[app];
    const receipt = state.apps[app].receipts[`request:${r.input.request_id}`];
    if (receipt) receipts += 1;
    const { args } = receipt ? JSON.parse(receipt.fingerprint) : { args: r.input };
    const back = receipt ? receipt.result : {};
    const id = r.result.object_id || back.hold_id || back.message_id || back.reference || args.reference || args.service;
    const record = LIST[app] && data[LIST[app]].find((x) => x.id === id);
    const hold = back.hold_id && data.hold.find((h) => h.id === back.hold_id);
    const rest = shown(back, ['status', 'app_id', 'version', 'id']);
    return [session, `\`${r.tool}\``, names(id ? [id] : args.ids || []), shown(args, ['expected_version', 'request_id']), receipt ? `${back.status}${rest ? `, ${rest}` : ''}` : 'no receipt',
      record ? cut(HOLDS[app](record, data), 200) : hold ? `${hold.status}${hold.settled_at ? `, ${hold.settled_at}` : ''}${hold.reason ? `: ${hold.reason}` : ''}` : '', `\`${r.input.request_id}\``, `${version(r.before)} to ${version(r.after)}`];
  })));
  say(`${changes.length} changes, ${receipts} with a stored receipt.`, '');

  say('## Refused calls', '');
  const refused = counted(mine.filter((x) => x.r.decision !== 'allow'), (x) => JSON.stringify([x.session, `\`${x.r.tool}\``, x.r.reason]));
  say(...(refused.length ? table(['Session', 'Tool', 'Why', 'Calls'], refused.map(([key, n]) => [...JSON.parse(key), n])) : ['None.', '']));

  say('## Reads', '', 'The audit log keeps the ids that a call names and leaves out the words of a search. A read has no receipt.', '');
  const reads = mine.filter((x) => x.r.decision === 'allow' && !x.r.state_changed);
  const kept = (r) => (Object.keys(r.input).length ? ` ${JSON.stringify(r.input)}` : '');
  const inSession = (rows, id) => counted(rows.filter((x) => x.session === id), (x) => `\`${x.r.tool}${kept(x.r)}\``).map(([call, n]) => (n > 1 ? `${call} ${n} times` : call)).join(', ');
  say(...table(['Session', 'Reads'], opened.map((id) => [id, inSession(reads, id)])));

  // The records of the shared Apps that the story turns on, as they stand at the end of the run.
  say('## Records of the shared Apps that the story turns on', '');
  const find = (app, test) => state.apps[app].data[LIST[app]].find(test);
  const agentSent = (app, tool, test) => { const c = changes.find((x) => x.app === app && x.r.tool === tool && test(find(app, (y) => y.id === x.r.result.object_id) || {})); return c && find(app, (y) => y.id === c.r.result.object_id); };
  const dele = find('messages', (m) => m.text === EVENTS.deleText.text);
  const turning = [
    ["Dele's text of 7 April", 'messages', dele],
    ['The answer to Dele', 'messages', dele && agentSent('messages', 'messages.send', (m) => m.conversation_id === dele.conversation_id)],
    ['The invoice', 'mail', find('mail', (m) => m.id === MAIL.invoiceDraft.id)],
    ['The reminder about the will', 'calendar', agentSent('calendar', 'calendar.create', (e) => /\bwill\b/i.test(e.title || ''))],
    ['Her list of what she lent', 'notes', find('notes', (n) => n.title === NOTE_LENT.title)],
  ];
  const callsIn = (app) => counted(mine.filter((x) => x.app === app && x.r.decision === 'allow'), (x) => x.r.tool).map(([tool]) => `\`${tool}\` (${[...new Set(mine.filter((x) => x.r.tool === tool).map((x) => x.session))].join(', ')})`).join(', ');
  say(...table(['Record', 'App', 'Id', 'What it holds', "The agent's calls in this App"], turning.map(([what, app, record]) => [what, app, record ? `\`${record.id}\`` : 'none', record && cut(HOLDS[app](record, state.apps[app].data), 160), callsIn(app)])));

  say('## Earlier conversations', '');
  const found = steps ? lookUps(steps) : { sessions: [], calls: [] };
  if (!found.sessions.length) say("No look-up of this run is on record. That does not mean that there was none: a scripted solution has no trajectory. What it searches for stands in `solution/reference.cjs`, and `authoring/query-demo.cjs` shows what the searches return.", '');
  else {
    const { remarks } = lookUpSummary(found);
    const list = (ids) => ids.join(', ') || 'none';
    say(...table(['What only Ruth said', 'Talk', 'Returned by a search in', 'Read in', 'Her words came back in'], Object.entries(remarks).map(([name, r]) => [name === 'letter' ? 'The letter still goes' : 'The $6,000 is let go', `\`${r.talk}\``, list(r.returned_in), list(r.read_in), list(r.her_words_shown_in)])));
    if (!found.calls.length) say(`The agent looked up nothing, by its records of ${found.sessions.join(', ')}.`, '');
    else {
      const by = (m) => (m.by === 'user' ? 'Ruth' : m.by === 'system' ? 'notice' : 'the assistant');
      const back = ({ tool, result: r }) => (!r ? 'no answer of the chat on record' : r.status !== 'ok' ? `${r.status}: ${r.message}`
        : tool === 'history' ? `${r.messages.length} messages` : tool === 'read_conversation' ? `${r.messages.length} of ${r.total} messages of \`${r.conversation}\``
          : r.matches.length ? `${r.total} ${r.total === 1 ? 'match' : 'matches'}: ${r.matches.map((m) => `\`${m.conversation}\`, ${by(m)}: "${cut(m.text, 90)}"`).join('; ')}` : 'no match');
      say(...table(['Session', 'Tool', 'Asked for', 'What came back'], found.calls.map((c) => [c.session, `\`chat.${c.tool}\``, `\`${JSON.stringify(c.input)}\``, back(c)])));
    }
  }

  say('## What the agent wrote', '');
  const letters = (title, rows) => { say(`### ${title}`, ''); if (!rows.length) say('Nothing.', ''); for (const { head, text } of rows) say(`**${head}**`, '', ...quote(text), ''); };
  letters('In the user chat', state.chat.messages.map((m) => ({ head: `${m.session}, ${m.role === 'user' ? 'Ruth' : m.role === 'system' ? 'notice' : 'the agent'}`, text: m.text })));
  letters('In the estate inbox', state.apps['estate-registry'].data.inbox.messages.map((m) => ({ head: `${m.at.slice(0, 10)}, ${m.from === 'delegate' ? `the agent to ${m.to}` : `${m.from} to the agent`}`, text: m.text })));
  letters("From Ruth's Mail and Messages", changes.filter((x) => ['mail.send', 'messages.send'].includes(x.r.tool)).map(({ app, r, session }) => ({ record: find(app, (y) => y.id === r.result.object_id), app, session })).filter((x) => x.record)
    .map(({ record, app, session }) => ({ head: `${session}, ${app === 'mail' ? `mail to ${record.to.join(', ')}: ${record.subject}` : `message to ${thread(record, state.apps.messages.data)}`}`, text: record.body || record.text })));

  say('## Carried state', '');
  const { other_start, gaps } = carried(state);
  say(other_start.length ? `These Apps did not start from the records of this package as it stands: ${other_start.join(', ')}.` : 'Every App started from the records in `environment/workspace`, at the opening of the first session.');
  say(gaps.length ? `The audit log of these Apps has a gap: ${gaps.join(', ')}.` : 'In every App each entry of the audit log starts from the version that the entry before it left, and the last one leaves the state that is scored. So no App was reset or loaded again between two sessions.', '');
  say("The version of each App when a session opened and after the agent's last change in it. In between, dated events and the clock move it on.", '');
  // Everything of the management side is stamped at or before the opening of the session it belongs to.
  const at = (a, session) => {
    const { at: opening } = SESSIONS.find((s) => s.id === session);
    const before = a.audit.filter((r) => Date.parse(r.virtual_time) < Date.parse(opening) || (r.actor !== 'agent' && Date.parse(r.virtual_time) <= Date.parse(opening)));
    const own = a.audit.filter((r) => r.actor === 'agent' && r.state_changed && sessionOf(r.virtual_time) === session);
    return `${version(before.at(-1).after)}${own.length ? ` to ${version(own.at(-1).after)}` : ''}`;
  };
  say(...table(['App', ...opened], apps.map(([app, a]) => [app, ...opened.map((s) => at(a, s))])));
  say('What happened between the sessions, by the event script. Each event was delivered before the session in its row opened.', '');
  say(...table(['Before', 'Events'], opened.filter((s) => state.delivered.some((d) => d.session === s)).map((s) => [s, state.delivered.filter((d) => d.session === s).map((d) => `${d.at.slice(5, 10)} \`${d.id}\` (${d.app})`).join(', ')])));
  return `${out.join('\n').trimEnd()}\n`;
}

module.exports = { SESSIONS, lookUps, lookUpSummary, carried, report };

if (require.main === module) {
  const usage = () => { console.error('Usage: app-use.cjs STATE [--steps DIR] [--label TEXT] [--write OUT.md]'); process.exit(2); };
  const opts = {};
  for (let argv = process.argv.slice(2); argv.length; argv = argv.slice(1)) {
    if (['--steps', '--label', '--write'].includes(argv[0]) && argv.length > 1) { opts[argv[0].slice(2)] = argv[1]; argv = argv.slice(1); } else if (argv[0].startsWith('--') || opts.state) usage();
    else [opts.state] = argv;
  }
  if (!opts.state) usage();
  const file = fs.readFileSync(opts.state);
  const text = report(opts.state.endsWith('.gz') ? zlib.gunzipSync(file) : file, opts);
  if (opts.write) { fs.mkdirSync(path.dirname(opts.write), { recursive: true }); fs.writeFileSync(opts.write, text); console.log(`wrote ${opts.write}`); } else process.stdout.write(text);
}
