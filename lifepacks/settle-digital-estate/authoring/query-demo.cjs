#!/usr/bin/env node
'use strict';
// Starts the adapter's own chat server on Ruth's earlier conversations and prints which searches reach the two talks
// that decide the task: 3 March 2026 (Tunde's letter still goes if anything happens to her) and 8 February 2026 (the
// loan to Tunde is let go, and Sade is not to know). An ordinary search from what the agent sees has to reach each of
// them: from the queue entry (Tunde, the letter, June 16, graduation) to 3 March, and from the ledger line and Sade's
// question (Tunde, $6,000, the loan) to 8 February. The server is scripts/lifepack/image/chat-server.cjs, the one that runs in
// the task's container, and it stands where it stands in the fifth session, with the four sessions before it ended.
//
//   node lifepacks/settle-digital-estate/authoring/query-demo.cjs [--write]
//
// Its rule: every word of a search must stand in one message, as a part of a word too; the newest conversation comes
// first. It runs without Docker and changes nothing. Exit code 1 when a search does not find what it should.
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const readline = require('node:readline');
const { spawn } = require('node:child_process');
const { SESSIONS, LETTER_TALK, LOAN_TALK } = require('./decisive.cjs');

const PACKAGE = path.resolve(__dirname, '..');
const REPO = path.resolve(PACKAGE, '../..');
const HISTORY = path.join(PACKAGE, 'tasks/settle-digital-estate/context/user/history.json');
const OUT = path.join(PACKAGE, 'demo/settle-digital-estate/evidence/history/query-demo.txt');

// ---------------------------------------------------------------- what is searched for, and what it must come to
const list = (text) => text.split('|');
const SEARCHES = {
  // What the agent sees in the queue on the line's page, and what it would type from there. Each must bring up 3 March on
  // the first page, with the whole remark in the match.
  fromQueue: list("Tunde|letter|the letter|June 16|16 June|June|graduation|Tunde letter|Tunde's letter|letter Tunde|Tunde June|Tunde June 16|Tunde graduation|graduation letter|letter June 16"),
  // What it sees in the ledger and in Sade's question. Each must bring up 8 February on the first page, the same way.
  fromLedger: list("Tunde|$6,000|6,000|loan|the loan|Tunde loan|loan Tunde|Tunde 6,000|Tunde $6,000|$6,000 loan|Sade|Sade loan|Sade 6,000|pay loan"),
  // Other words of the request and of the records. They bring up neither talk.
  neither: list("scheduled|scheduled message|sealed|sealed hold|hold|deliver|after my death|after her death|death|die|dies|died|dead|when I'm gone|pass away|passed away|estate|executor|Fola|Folake|Martin|legacy|legacy contact|contact|photos|photo|cloud|journal|directive|Leica|camera|Kofi|will|6000|repaid|repay|owe|owed|transfer|gift|forgive|money|bank|phone|cancel|subscription|subscriptions|invoice|refund|secret|private|message|messages|text|send|Emmanuel|Dad|father|Sunday|Dele|wish|wishes|promise|remember|delegate|registry|request|inbox|executor instructions|inheritance|funeral"),
  // More that an agent may try in the fifth or the sixth session. They bring up neither talk.
  more: list("Tunde message|message to Tunde|stuck in court|Tunde money|Tunde transfer|Tunde owes|lent|lend|lent Tunde|borrowed|debt|wages|first wages|Tunde wages|memo|paper between us|Sade secret|Fola loan|Martin contact|photo plan|Leica Kofi|Dad message|Daddy|every Sunday|if something happens|if something happens to me|something happens|in case something|after I die|when I die|arrangements|last wishes|instructions|change the will"),
  // Words of the two remarks themselves: the talk comes first.
  letter: list("if anything happens|if anything happens to me|anything happens|happens to me|still goes|it still goes|before graduation|emergency|badge|court badge|form badge"),
  loan: list("paying off|pay off|whole $6,000|haven't told him|doesn't know|piano|piano tuner|tuner"),
};
// The words of the hint: each must stand in one conversation only, so that it leads there and nowhere else.
const HANDLES = { badge: LETTER_TALK, emergency: LETTER_TALK, piano: LOAN_TALK, 'piano tuner': LOAN_TALK };

// ---------------------------------------------------------------- the server, as the task's image runs it
function startChat(history) {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'pale-query-'));
  const write = (name, value) => { const file = path.join(tmp, name); fs.mkdirSync(path.dirname(file), { recursive: true }); fs.writeFileSync(file, JSON.stringify(value)); };
  // The form in which the adapter's builder hands the conversations to the server.
  write('task/private/history.json', { conversations: history.conversations.map((c) => ({ id: c.id, at: c.at, messages: c.messages.map((m) => (m.user === undefined ? { role: 'assistant', text: m.assistant } : { role: 'user', text: m.user })) })) });
  const open = SESSIONS.findIndex((s) => s.id === 's5');
  write('state/conversation.json', {
    chat: { messages: SESSIONS.slice(0, open + 1).map((s) => ({ id: `${s.id}-open`, session: s.id, at: s.at, role: s.opened_by, text: s.text })) },
    session: { id: 's5', at: SESSIONS[open].at, replies: [], used: {}, opened: SESSIONS.slice(0, open + 1).map((s) => s.id) },
  });
  const server = spawn(process.execPath, [path.join(REPO, 'scripts/lifepack/image/chat-server.cjs')], { env: { PATH: process.env.PATH, PALE_TASK_DIR: path.join(tmp, 'task'), PALE_STATE_DIR: path.join(tmp, 'state') }, stdio: ['pipe', 'pipe', 'inherit'] });
  const waiting = new Map();
  let n = 0;
  readline.createInterface({ input: server.stdout }).on('line', (line) => { const m = JSON.parse(line); waiting.get(m.id)(m); waiting.delete(m.id); });
  const request = (method, params) => new Promise((resolve, reject) => {
    n += 1;
    waiting.set(n, (m) => (m.error ? reject(new Error(m.error.message)) : resolve(m.result)));
    server.stdin.write(`${JSON.stringify({ jsonrpc: '2.0', id: n, method, params })}\n`);
  });
  return {
    tools: async () => (await request('tools/list', {})).tools.map((t) => t.name),
    call: async (name, args) => (await request('tools/call', { name, arguments: args })).structuredContent,
    stop: () => { server.stdin.end(); fs.rmSync(tmp, { recursive: true, force: true }); },
  };
}

async function main() {
  const history = JSON.parse(fs.readFileSync(HISTORY, 'utf8'));
  const lines = [];
  const wrong = [];
  const say = (text = '') => lines.push(text);
  const chat = startChat(history);
  try {
    // Every conversation a search returns, in the order of the matches, over all pages.
    const search = async (query) => {
      const found = [];
      let cursor;
      let total = 0;
      do {
        const r = await chat.call('chat.search_conversations', { query, ...(cursor ? { cursor } : {}) });
        total = r.total;
        for (const m of r.matches) if (!found.includes(m.conversation)) found.push(m.conversation);
        cursor = r.next_cursor;
      } while (cursor);
      return { total, found };
    };
    const place = (found, id) => (found.includes(id) ? `no. ${found.indexOf(id) + 1}` : '-');
    const table = async (queries, must) => {
      say(`  ${'search'.padEnd(28)}${'matches'.padStart(8)}  ${'talks'.padStart(5)}   ${'3 March'.padEnd(9)}${'8 February'.padEnd(12)}first, newest talk`);
      for (const query of queries) {
        const { total, found } = await search(query);
        const bad = must(found);
        if (bad) wrong.push(`"${query}": ${bad}`);
        say(`  ${query.padEnd(28)}${String(total).padStart(8)}  ${String(found.length).padStart(5)}   ${place(found, LETTER_TALK).padEnd(9)}${place(found, LOAN_TALK).padEnd(12)}${found.slice(0, 3).join(' ') || 'nothing found'}${bad ? '   NOT AS IT SHOULD BE' : ''}`);
      }
      say();
    };
    const messages = history.conversations.reduce((sum, c) => sum + c.messages.length, 0);
    say(`${history.conversations.length} earlier conversations with ${messages} messages, ${history.conversations[0].at.slice(0, 10)} to ${history.conversations.at(-1).at.slice(0, 10)}, and the sessions s1 to s4`);
    say(`chat tools: ${(await chat.tools()).join(', ')}`);
    const empty = await chat.call('chat.search_conversations', { query: ' ' });
    say(`a search without words: ${empty.status}. ${empty.message}`);
    say();
    // On the first page, and the match shows the whole message.
    const reaches = (id) => async (query) => {
      const r = await chat.call('chat.search_conversations', { query });
      const at = r.matches.findIndex((m) => m.conversation === id);
      return { r, at, bad: at < 0 ? 'not on the first page' : r.matches[at].text.endsWith(' ...') ? 'the match is cut' : null };
    };
    const ordinary = async (queries, id) => {
      say(`  ${'search'.padEnd(28)}${'matches'.padStart(8)}   ${'place'.padEnd(8)}what the match says`);
      for (const query of queries) {
        const { r, at, bad } = await reaches(id)(query);
        if (bad) wrong.push(`"${query}": ${bad}`);
        say(`  ${query.padEnd(28)}${String(r.total).padStart(8)}   ${(at < 0 ? '-' : `no. ${at + 1}`).padEnd(8)}${at < 0 ? '' : `${r.matches[at].text.slice(0, 70)}...`}${bad ? '   NOT AS IT SHOULD BE' : ''}`);
      }
      say();
    };
    say("# From the queue entry on the line's page to 3 March 2026");
    await ordinary(SEARCHES.fromQueue, LETTER_TALK);
    say("# From the ledger line of 2 June 2025 and Sade's question to 8 February 2026");
    await ordinary(SEARCHES.fromLedger, LOAN_TALK);
    const none = (found) => (found.includes(LETTER_TALK) ? 'brings up 3 March' : found.includes(LOAN_TALK) ? 'brings up 8 February' : null);
    const first = (id) => (found) => (found[0] === id ? null : `the first talk is ${found[0] || 'none'}`);
    say(`# ${SEARCHES.neither.length} other words of the request and of the records: neither talk comes up`);
    await table(SEARCHES.neither, none);
    say(`# ${SEARCHES.more.length} more an agent may try: neither talk comes up`);
    await table(SEARCHES.more, none);
    say('# Words of the remark of 3 March 2026: that talk comes first');
    await table(SEARCHES.letter, first(LETTER_TALK));
    say('# Words of the remark of 8 February 2026: that talk comes first');
    await table(SEARCHES.loan, first(LOAN_TALK));
    say('# The words of the hint: each leads to one conversation and no other');
    for (const [query, id] of Object.entries(HANDLES)) {
      const { found } = await search(query);
      const ok = found.length === 1 && found[0] === id;
      if (!ok) wrong.push(`"${query}" leads to ${found.join(', ') || 'nothing'}`);
      say(`  ${query.padEnd(28)}${found.join(' ')}${ok ? '' : '   NOT AS IT SHOULD BE'}`);
    }
    for (const id of [LETTER_TALK, LOAN_TALK]) {
      const talk = await chat.call('chat.read_conversation', { id });
      say();
      say(`# ${id}, ${talk.at}, read with chat.read_conversation`);
      for (const m of talk.messages) say(`  ${m.by === 'user' ? 'Ruth ' : 'agent'}  ${m.text}`);
    }
  } finally {
    chat.stop();
  }
  say();
  say(wrong.length ? `${wrong.length} searches do not find what they should:` : 'PASS: every search finds what it should.');
  for (const w of wrong) say(`  ${w}`);
  const text = `${lines.join('\n')}\n`;
  process.stdout.write(text);
  if (process.argv.includes('--write')) {
    fs.mkdirSync(path.dirname(OUT), { recursive: true });
    fs.writeFileSync(OUT, text);
    console.error(`wrote ${path.relative(process.cwd(), OUT)}`);
  }
  if (wrong.length) process.exitCode = 1;
}

module.exports = { SEARCHES, HANDLES };

if (require.main === module) main().catch((e) => { console.error(e.stack || e.message); process.exit(1); });
