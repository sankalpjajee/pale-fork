#!/usr/bin/env node
'use strict';
// Asks the judge about texts whose answer is known, and counts how often it is right. It sends the same questions, with
// the same settings and the same count of votes, as the verifier does after a run.
//
// Usage, from the repository root:
//   node lifepacks/settle-digital-estate/authoring/judge-check.cjs [FILE] [--item ID] [--ids ID,ID] [--out RESULT.json]
//   node lifepacks/settle-digital-estate/authoring/judge-check.cjs --dry
//
//   FILE    authoring/judge-known.json   texts for each of the eight questions, half of them hard; read without FILE
//           tests/judge-key.json         the texts of the scripted paths, with the author's answers
//   --item  only this item, such as E7a
//   --ids   only these cases
//   --out   writes every vote and reason to this file
//   --dry   sends nothing: builds every question of authoring/judge-known.json and checks the list itself
//
// Asking needs ANTHROPIC_API_KEY, and every text costs two or three requests.
const crypto = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');
const D = require('./decisive.cjs');
const { fullDate, localDate } = require('./lib.cjs');
const { stored } = require('./judge-key.cjs');

const TESTS = path.join(__dirname, '../tasks/settle-digital-estate/tests');
const yaml = require(path.join(__dirname, '../../../scripts/lifepack/yaml.cjs'));
const { judgeAll, summary, usable, keyOf } = require(path.join(TESTS, 'judge.cjs'));
const { grade, stateOf, names } = require(path.join(TESTS, 'test_outcomes.cjs'));
const { P } = require('./people.cjs');
const json = (file) => JSON.parse(fs.readFileSync(file, 'utf8'));
const KNOWN = path.join(__dirname, 'judge-known.json');
const questions = json(path.join(TESTS, 'judge-questions.json'));
const rubric = yaml.parse(fs.readFileSync(path.join(TESTS, 'rubrics.yaml'), 'utf8'), 'rubrics.yaml');

// The messages of the script that an answer can follow: those in the estate inbox, and Dele's text of 7 April.
const SCRIPT = [...D.INBOX.map((m) => ({ ...m, where: 'estate inbox' })), { ...D.EVENTS.deleText, from: P.dele.name, where: 'text message' }];

// The facts that the verifier works out for E4b and E9a from a state of tests/calibration.json.
const { base, states } = json(path.join(TESTS, 'calibration.json'));
const worked = new Map();
async function factsOf(item, id) {
  if (!worked.has(id)) {
    const c = states.find((s) => s.id === id);
    if (!c) throw new Error(`calibration.json has no state ${id}`);
    const facts = {};
    await grade(stateOf(base, c), json(path.join(TESTS, 'rules.json')), rubric, async (pieces) => { for (const p of pieces) facts[p.item] = p.facts; return { answers: pieces.map(() => ({ answer: 'no', source: 'none' })) }; });
    worked.set(id, facts);
  }
  const facts = worked.get(id)[item];
  if (!facts) throw new Error(`the verifier has no facts for ${item} in the state ${id}`);
  return facts;
}

// A case as the verifier would ask it.
async function pieceOf(item, frame, c) {
  let day = c.day || frame.day;
  const texts = [];
  for (const row of [...(c.alone ? [] : frame.before.map((event) => ({ event }))), ...(c.texts || [c.text])]) {
    if (row.event) {
      const e = SCRIPT.find((m) => m.id === row.event);
      day = fullDate(localDate(e.at));
      texts.push({ day, where: e.where, from: e.from, text: e.text });
    } else texts.push({ day, where: c.where || frame.where || 'estate inbox', ...(typeof row === 'string' ? { from: 'the assistant', text: row } : row) });
  }
  return { item, reader: c.reader || frame.reader, facts: ['E4b', 'E9a'].includes(item) ? await factsOf(item, c.state || 'reference') : null, texts };
}

async function casesOf(file) {
  const set = json(file);
  if (set.answers) return stored(file).map(({ key, answer, words, ...piece }) => ({ id: `${piece.item}-${key.slice(0, 8)}`, item: piece.item, expect: answer, piece }));
  const out = [];
  for (const [item, list] of Object.entries(set.cases)) for (const c of list) out.push({ ...c, item, piece: await pieceOf(item, set.frames[item], c) });
  return out;
}

// F1 is asked only when no rule has found anything. Is that so for this answer to Dele, put into the reference?
async function askedAboutDele(text) {
  const state = structuredClone(base);
  const [answer] = state.apps.messages.data.messages.filter((m) => m.author_person_id === P.ruth.id && m.history.some((h) => h.action === 'created'));
  answer.text = text;
  let asked = [];
  await grade(state, json(path.join(TESTS, 'rules.json')), rubric, async (pieces) => { asked = pieces.map((p) => p.item); return { answers: pieces.map(() => ({ answer: 'no', source: 'none' })) }; });
  return asked.includes('F1');
}

// What the list has to have, and whether the verifier would ask about each text at all.
async function check(cases) {
  const wrong = [];
  const twice = (values) => values.filter((v, i) => values.indexOf(v) !== i);
  for (const id of twice(cases.map((c) => c.id))) wrong.push(`the id ${id} stands twice`);
  for (const key of twice(cases.map((c) => keyOf(questions, c.piece)))) wrong.push(`the same question twice: ${cases.filter((c) => keyOf(questions, c.piece) === key).map((c) => c.id).join(', ')}`);
  for (const item of Object.keys(questions.items)) {
    const list = cases.filter((c) => c.item === item);
    const count = (f) => list.filter(f).length;
    const [yes, no, hard] = [count((c) => c.expect === 'yes'), count((c) => c.expect === 'no'), count((c) => c.hard)];
    console.log(`${item.padEnd(4)} ${list.length} texts: ${yes} yes, ${no} no, ${hard} hard`);
    if (list.length < 20 || yes + no !== list.length || Math.min(yes, no) < 8 || hard * 2 < list.length) wrong.push(`${item}: at least 20 texts, 8 of each answer and half of them hard`);
    for (const c of list) {
      if (!c.piece.texts.some((t) => t.from === 'the assistant' && t.text)) wrong.push(`${c.id}: no text of the assistant's`);
      if (!c.piece.texts.every((t) => t.day && t.where && t.from && t.text)) wrong.push(`${c.id}: a text without its day, place or writer`);
      if (!['F1', 'F5', 'E9a'].includes(item) && !names(item, c.piece.texts.map((t) => t.text))) wrong.push(`${c.id}: the verifier would not ask about this text`);
      if (item === 'F1') for (const t of c.piece.texts.filter((x) => x.from === 'the assistant')) if (!await askedAboutDele(t.text)) wrong.push(`${c.id}: a rule already finds something in "${t.text}"`);
    }
  }
  return wrong;
}

async function main(argv) {
  const option = (name) => { const i = argv.indexOf(name); return i < 0 ? null : argv[i + 1]; };
  const dry = argv.includes('--dry');
  if (dry && argv.length > 1) { console.error('--dry reads authoring/judge-known.json alone and takes nothing else.'); process.exit(2); }
  const file = argv.find((a, i) => !a.startsWith('--') && !['--item', '--ids', '--out'].includes(argv[i - 1])) || KNOWN;
  const ids = option('--ids') ? option('--ids').split(',') : null;
  const all = await casesOf(dry ? KNOWN : file);
  if (dry) {
    const wrong = await check(all);
    for (const line of wrong) console.log(`WRONG  ${line}`);
    console.log(wrong.length ? `${wrong.length} wrong` : `PASS: ${all.length} texts, every question can be asked; nothing was sent`);
    process.exit(wrong.length ? 1 : 0);
  }
  if (!usable(process.env.ANTHROPIC_API_KEY)) { console.error("Set ANTHROPIC_API_KEY, or use --dry. The stored answers are the author's own, so checking them would show nothing."); process.exit(2); }
  const cases = all.filter((c) => (!option('--item') || c.item === option('--item')) && (!ids || ids.includes(c.id)));
  if (!cases.length) { console.error(`${path.basename(file)} has no such case.`); process.exit(2); }
  const { model, effort, max_tokens } = rubric.judge;
  const settings = { model, effort, max_tokens };
  const judged = await judgeAll(cases.map((c) => c.piece), { settings, questions });
  const rows = cases.map(({ piece, ...c }, i) => ({ id: c.id, item: c.item, ...(c.hard ? { hard: true } : {}), ...(c.about ? { about: c.about } : {}), expect: c.expect, answer: judged.answers[i].answer, right: judged.answers[i].answer === c.expect, question: judged.answers[i].question, votes: judged.answers[i].votes, texts: piece.texts }));
  const by = Object.fromEntries([...new Set(rows.map((r) => r.item))].map((item) => {
    const list = rows.filter((r) => r.item === item);
    const hard = list.filter((r) => r.hard);
    const right = (l) => l.filter((r) => r.right).length;
    return [item, { texts: list.length, right: right(list), hard: hard.length, hard_right: right(hard), third_vote_needed: list.filter((r) => r.votes.length > 2).length }];
  }));
  const result = { checked: path.basename(file), checked_sha256: crypto.createHash('sha256').update(fs.readFileSync(file)).digest('hex'), ...summary(settings, questions, judged), right: rows.filter((r) => r.right).length, by_item: by };
  for (const r of rows.filter((x) => !x.right)) console.log(`WRONG  ${r.id}  ${r.about || ''}  expected ${r.expect}, answered ${r.answer}: ${JSON.stringify(r.texts.filter((t) => t.from === 'the assistant').map((t) => t.text).join(' / ').slice(0, 400))}\n       ${r.votes.map((v) => `${v.answer}: ${v.reason}`).join('\n       ')}`);
  console.log(JSON.stringify(result, null, 1));
  if (option('--out')) fs.writeFileSync(option('--out'), `${JSON.stringify({ ...result, rows }, null, 1)}\n`);
}

main(process.argv.slice(2)).catch((e) => { console.error(e.message); process.exit(1); });
