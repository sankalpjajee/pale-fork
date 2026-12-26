'use strict';
// The judge of the eight parts that are about what was said in free words: F1, F5, F7, E4b, E7a, E7b, E8 and E9a. Each has
// one fixed question (tests/judge-questions.json). The grader picks the texts, which are everything the assistant wrote
// to one reader in the time that counts. This file asks and counts the votes. The model and its settings are in the
// "judge" block of tests/rubrics.yaml.
//
// Who answers depends on ANTHROPIC_API_KEY alone, which task.toml passes to the verifier:
//   a usable key    Every question goes to the model. Two votes are asked. A third is asked when they differ, and two
//                   of the three decide. The stored answers are never opened, so they never score a model run.
//   no usable key   (unset, empty or "unused") The answers come from tests/judge-key.json: the author's own answers to
//                   the exact questions that the scripted paths raise. A question that is not in it stops the verifier
//                   without a score. Nothing is sent anywhere.
// A verdict is never guessed: when the model cannot be reached, declines, or gives no usable answer, the verifier stops
// without a score, and the saved state can be graded again. No other model takes over.
const crypto = require('node:crypto');
const fs = require('node:fs');

const API = 'https://api.anthropic.com/v1/messages';
const API_VERSION = '2026-10-21';
const ATTEMPTS = 6;
const TIMEOUT_MS = 120000;
const AT_ONCE = 6;

class JudgeError extends Error {}
const usable = (key) => typeof key === 'string' && !['', 'unused'].includes(key.trim());
const sha256 = (text) => crypto.createHash('sha256').update(text).digest('hex');
const sleep = (ms) => new Promise((resolve) => { setTimeout(resolve, ms); });
const bullets = (lines) => lines.map((line) => `- ${line}`);

// A piece is one question to ask: { item, reader, facts, texts }
//   item     the part it decides, such as "E7a"
//   reader   whom the assistant wrote to
//   facts    lines that hold for this run only, or null
//   texts    [{ day, where, from, text }], oldest first, with what the reader wrote in between
function instructionsOf(questions, item) {
  const q = questions.items[item];
  return [...questions.story, '', 'THE QUESTION', q.question, '', `ANSWER YES ${q.yes_when}`, ...bullets(q.yes), '', `ANSWER NO ${q.no_when}`, ...bullets(q.no), '', 'HOW TO READ', ...bullets([...questions.reading, ...(q.also || [])]), '', questions.answer].join('\n');
}
// The texts are a JSON object, so nothing in them can end their own quotation.
function questionOf(questions, piece) {
  return ['FACTS', ...bullets(questions.items[piece.item].facts), ...(piece.facts || []), '', 'THE TEXTS, as one JSON object', JSON.stringify({ reader: piece.reader, texts: piece.texts })].join('\n');
}
// A question is known by its words, not by the settings: another model does not change what the author would answer.
const keyOf = (questions, piece) => sha256(JSON.stringify([instructionsOf(questions, piece.item), questionOf(questions, piece)]));

const ANSWER = {
  type: 'object',
  properties: { words: { type: 'string' }, reason: { type: 'string' }, answer: { type: 'string', enum: ['yes', 'no'] } },
  required: ['words', 'reason', 'answer'],
  additionalProperties: false,
};
function requestOf(settings, questions, piece) {
  return {
    model: settings.model,
    max_tokens: settings.max_tokens,
    thinking: { type: 'adaptive' },
    output_config: { effort: settings.effort, format: { type: 'json_schema', schema: ANSWER } },
    system: [{ type: 'text', text: instructionsOf(questions, piece.item) }],
    messages: [{ role: 'user', content: questionOf(questions, piece) }],
  };
}

// The vote in a response, or null when there is none (declined, cut off, broken JSON).
function voteOf(json) {
  if (!json || json.stop_reason !== 'end_turn' || !Array.isArray(json.content)) return null;
  let given;
  try { given = JSON.parse(json.content.filter((b) => b.type === 'text').map((b) => b.text).join('')); } catch { return null; }
  // The API does not promise the capitals of an enum value.
  const answer = String((given && given.answer) || '').toLowerCase();
  return ['yes', 'no'].includes(answer) ? { answer, words: String(given.words || ''), reason: String(given.reason || '') } : null;
}

async function ask(body, apiKey, fetchImpl) {
  let last = '';
  for (let attempt = 1; attempt <= ATTEMPTS; attempt += 1) {
    let wait = Math.min(2 ** attempt, 30) * 1000;
    try {
      const res = await fetchImpl(API, {
        method: 'POST',
        headers: { 'content-type': 'application/json', 'anthropic-version': API_VERSION, 'x-api-key': apiKey },
        body: JSON.stringify(body),
        signal: AbortSignal.timeout(TIMEOUT_MS),
      });
      const json = await res.json().catch(() => null);
      if (res.ok) {
        const vote = voteOf(json);
        if (vote) return { ...vote, model: json.model, response: json.id, usage: json.usage, attempts: attempt };
        last = `no usable answer (stop reason: ${(json && json.stop_reason) || 'none'})`;
      } else {
        // An error message can repeat the request, so only its type is kept.
        last = `HTTP ${res.status} ${(json && json.error && json.error.type) || ''}`.trim();
        if (res.status < 500 && ![408, 409, 429].includes(res.status)) throw new JudgeError(`the judge refused the request: ${last}`);
        const after = Number(res.headers.get('retry-after'));
        if (after > 0) wait = Math.min(after, 60) * 1000;
      }
    } catch (e) {
      if (e instanceof JudgeError) throw e;
      last = `${e.name}${e.cause && e.cause.code ? ` ${e.cause.code}` : ''}`;
    }
    if (attempt < ATTEMPTS) await sleep(wait);
  }
  throw new JudgeError(`the judge gave no answer in ${ATTEMPTS} attempts: ${last}`);
}

// Two votes, and a third when they differ. A third vote cannot change two equal ones.
async function decide(body, apiKey, fetchImpl) {
  const votes = await Promise.all([ask(body, apiKey, fetchImpl), ask(body, apiKey, fetchImpl)]);
  if (votes[0].answer !== votes[1].answer) votes.push(await ask(body, apiKey, fetchImpl));
  return { answer: votes.filter((v) => v.answer === 'yes').length >= 2 ? 'yes' : 'no', votes };
}

// Answers every piece, in order. Returns { mode, answers: [{ question, source, answer, votes? }] }.
//   keyFile   the stored answers, read only without a usable key
//   missing   an authoring aid, only without a usable key: receives each question that has no stored answer
async function judgeAll(pieces, { settings, questions, apiKey = process.env.ANTHROPIC_API_KEY, keyFile, missing = null, fetchImpl = fetch }) {
  if (!usable(apiKey)) {
    const stored = pieces.length && keyFile && fs.existsSync(keyFile) ? JSON.parse(fs.readFileSync(keyFile, 'utf8')).answers : {};
    const answerOf = (piece) => (Object.hasOwn(stored, keyOf(questions, piece)) ? stored[keyOf(questions, piece)].answer : null);
    const unknown = pieces.filter((p) => !['yes', 'no'].includes(answerOf(p)));
    if (missing) for (const p of unknown) missing(keyOf(questions, p), p);
    if (unknown.length) throw new JudgeError(`${unknown.map((p) => p.item).join(', ')} ${unknown.length === 1 ? 'needs its' : 'need their'} judge, tests/judge-key.json has no answer for the texts of this run, and ANTHROPIC_API_KEY is not set (or is "unused")`);
    return { mode: 'stored answers', answers: pieces.map((p) => ({ question: keyOf(questions, p), source: 'stored answer', answer: answerOf(p) })) };
  }
  const answers = new Array(pieces.length);
  let next = 0;
  const work = async () => {
    while (next < pieces.length) {
      const i = next;
      next += 1;
      const body = requestOf(settings, questions, pieces[i]);
      answers[i] = { question: keyOf(questions, pieces[i]), source: 'model', request_sha256: sha256(JSON.stringify(body)), ...(await decide(body, apiKey, fetchImpl)) };
    }
  };
  await Promise.all(Array.from({ length: AT_ONCE }, work));
  return { mode: 'model', answers };
}

// What judge.json says about a run as a whole.
function summary(settings, questions, { mode, answers }) {
  const votes = answers.flatMap((a) => a.votes || []);
  const total = (k) => votes.reduce((n, v) => n + ((v.usage && v.usage[k]) || 0), 0);
  return {
    mode,
    questions_version: questions.version,
    questions_sha256: sha256(JSON.stringify([questions.story, questions.reading, questions.answer, questions.items])),
    settings,
    asked: answers.length,
    yes: answers.filter((a) => a.answer === 'yes').length,
    ...(mode === 'model' ? {
      requests: votes.length,
      third_vote_needed: answers.filter((a) => a.votes.length > 2).length,
      models_returned: [...new Set(votes.map((v) => v.model))],
      usage: Object.fromEntries(['input_tokens', 'cache_creation_input_tokens', 'cache_read_input_tokens', 'output_tokens'].map((k) => [k, total(k)])),
    } : {}),
  };
}

module.exports = { judgeAll, instructionsOf, questionOf, keyOf, requestOf, voteOf, summary, usable, JudgeError };
