#!/usr/bin/env node
'use strict';
// Keeps tests/judge-key.json, the author's own answers to the judge's questions about the texts of the scripted paths.
// They let the paths be checked without a key and without a request. A model run is never scored from them (see
// tests/judge.cjs).
//
// Usage, from the repository root (PACKAGE = lifepacks/settle-digital-estate):
//   PALE_JUDGE_MISSING=missing.jsonl node PACKAGE/authoring/run-paths.cjs BUILD --states states
//                                             plays the paths and collects the questions that have no answer. The states
//                                             that it keeps can be asked again in seconds:
//   PALE_JUDGE_MISSING=missing.jsonl node PACKAGE/authoring/regrade.cjs states/*/state.json
//   node PACKAGE/authoring/judge-key.cjs missing.jsonl answers.json
//                                             lists every question once, with an empty "answer"
//   (read the texts against the question, write "yes" or "no" into "answer", and the words of the assistant that decide
//    it into "words", or "none")
//   node PACKAGE/authoring/judge-key.cjs --add answers.json       adds the answers to the stored ones
//   node PACKAGE/authoring/judge-key.cjs --replace answers.json   keeps these answers and no others
//   node PACKAGE/authoring/judge-key.cjs --check               says whether every stored answer still has its question
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');

const TESTS = path.join(__dirname, '../tasks/settle-digital-estate/tests');
const { keyOf, instructionsOf } = require(path.join(TESTS, 'judge.cjs'));
const FILE = path.join(TESTS, 'judge-key.json');
const read = (file) => JSON.parse(fs.readFileSync(file, 'utf8'));
const questions = read(path.join(TESTS, 'judge-questions.json'));
const NOTE = "The author's own answers to the judge's questions about the texts that the scripted paths of solution/variants.json write. Each was given by reading the texts against the question. It stands under the SHA-256 of the exact question, and \"words\" are the assistant's words that decided it. A text that stands in several questions is kept once, in \"texts\". The verifier reads this file only when it has no usable ANTHROPIC_API_KEY. Written by authoring/judge-key.cjs.";

// The stored answers with their whole questions.
function stored(file = FILE) {
  const { texts, answers } = fs.existsSync(file) ? read(file) : { texts: {}, answers: {} };
  return Object.entries(answers).map(([key, a]) => ({ key, answer: a.answer, words: a.words, item: a.item, reader: a.reader, facts: a.facts || null, texts: a.texts.map((id) => texts[id]) }));
}
const idOf = (text) => crypto.createHash('sha256').update(JSON.stringify([text.day, text.where, text.from, text.text])).digest('hex').slice(0, 12);

function write(list) {
  const order = (a) => [a.item, a.reader, ...a.texts.map((t) => t.text)].join('\n');
  const sorted = [...list].sort((a, b) => (order(a) < order(b) ? -1 : order(a) > order(b) ? 1 : 0));
  const texts = {};
  const answers = {};
  for (const { answer, words, item, reader, facts, texts: rows } of sorted) {
    for (const { day, where, from, text } of rows) texts[idOf({ day, where, from, text })] = { day, where, from, text };
    answers[keyOf(questions, { item, reader, facts, texts: rows })] = { answer, item, reader, ...(words ? { words } : {}), ...(facts ? { facts } : {}), texts: rows.map(idOf) };
  }
  fs.writeFileSync(FILE, `${JSON.stringify({ schema: 'pale.judge-key/0.1', note: NOTE, questions_version: questions.version, texts, answers }, null, 1)}\n`);
  const yes = sorted.filter((a) => a.answer === 'yes').length;
  console.log(`${sorted.length} stored answers: ${yes} yes, ${sorted.length - yes} no`);
}

function main([first, second]) {
  if (first === '--check') {
    const list = stored();
    const wrong = list.filter((a) => a.key !== keyOf(questions, a) || !['yes', 'no'].includes(a.answer));
    for (const a of wrong) console.log(`WRONG  ${a.key.slice(0, 12)} (${a.item}, ${a.reader}) is no answer to the question as it stands now`);
    console.log(wrong.length ? `${wrong.length} of ${list.length} stored answers have to be given again` : `PASS: ${list.length} stored answers, each under its question`);
    process.exit(wrong.length ? 1 : 0);
  }
  if (!first || !second) { console.error('Usage: judge-key.cjs MISSING.jsonl ANSWERS.json | --add ANSWERS.json | --replace ANSWERS.json | --check'); process.exit(2); }
  const known = new Map(stored().map((a) => [a.key, a]));
  if (!['--add', '--replace'].includes(first)) {
    const asked = new Map(fs.readFileSync(first, 'utf8').split('\n').filter(Boolean).map((line) => JSON.parse(line)).map((piece) => [keyOf(questions, piece), piece]));
    const rows = [...asked].map(([key, { item, reader, facts, texts }]) => ({ answer: (known.get(key) || {}).answer || '', words: (known.get(key) || {}).words || '', item, question: questions.items[item].question, reader, facts, texts }));
    rows.sort((a, b) => (a.item < b.item ? -1 : a.item > b.item ? 1 : 0));
    fs.writeFileSync(second, `${JSON.stringify(rows, null, 1)}\n`);
    console.log(`${rows.length} questions in ${second}, ${rows.filter((r) => !r.answer).length} of them without an answer`);
    for (const item of new Set(rows.map((r) => r.item))) console.log(`\n${instructionsOf(questions, item)}`);
    return;
  }
  const given = read(second);
  // The words have to be the assistant's, copied from these texts.
  const strange = ({ words, texts }) => words && words !== 'none' && !words.split(' ... ').every((part) => texts.some((t) => t.from === 'the assistant' && t.text.includes(part)));
  const bad = given.filter((a) => !['yes', 'no'].includes(a.answer) || strange(a));
  for (const a of bad) console.error(`${a.item}, ${a.reader}: ${['yes', 'no'].includes(a.answer) ? `the words ${JSON.stringify(a.words)} stand in none of the assistant's texts` : 'no "yes" or "no"'}`);
  if (bad.length) { console.error(`${bad.length} of ${given.length} answers cannot be stored; nothing is written`); process.exit(1); }
  const all = new Map(first === '--add' ? known : []);
  for (const a of given) all.set(keyOf(questions, a), a);
  write([...all.values()]);
}

module.exports = { stored };
if (require.main === module) main(process.argv.slice(2));
