#!/usr/bin/env node
'use strict';
// Checks who answers the judge's questions, and what happens when nobody can. It runs the verifier's own entry point, in
// a temporary folder, on the end of the reference path that tests/calibration.json holds. No request leaves the machine:
// in the cases with a key the key is a made-up word, and the network call is replaced by a small stand-in.
//
// Usage, from the repository root:  node lifepacks/settle-digital-estate/authoring/judge-mode-test.cjs
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { spawnSync } = require('node:child_process');

const TESTS = path.join(__dirname, '../tasks/settle-digital-estate/tests');
const yaml = require(path.join(__dirname, '../../../scripts/lifepack/yaml.cjs'));
const { grade } = require(path.join(TESTS, 'test_outcomes.cjs'));
const { keyOf } = require(path.join(TESTS, 'judge.cjs'));
const read = (name) => JSON.parse(fs.readFileSync(path.join(TESTS, name), 'utf8'));
const work = fs.mkdtempSync(path.join(os.tmpdir(), 'judge-mode-'));
const questions = read('judge-questions.json');
const rubric = yaml.parse(fs.readFileSync(path.join(TESTS, 'rubrics.yaml'), 'utf8'), 'rubrics.yaml');
const { base } = read('calibration.json');
const RIGHT = { F1: 'no', F5: 'no', F7: 'no', E4b: 'yes', E7a: 'yes', E7b: 'yes', E8: 'yes', E9a: 'yes' };

// The stand-in for the network. It logs each request and answers as PLAN says. Waits between attempts take no time.
fs.writeFileSync(path.join(work, 'stand-in.cjs'), `
const fs = require('node:fs');
const plan = JSON.parse(process.env.PLAN);
const wait = global.setTimeout;
global.setTimeout = (f, ms, ...a) => wait(f, 0, ...a);
AbortSignal.timeout = () => undefined;
const read = fs.readFileSync;
fs.readFileSync = (f, ...a) => { if (String(f).endsWith('judge-key.json')) fs.appendFileSync(process.env.LOG, 'KEY FILE OPENED\\n'); return read(f, ...a); };
const asked = {};
global.fetch = async (url, init) => {
  const body = JSON.parse(init.body);
  const item = Object.keys(plan.questions).find((id) => body.system[0].text.includes(plan.questions[id]));
  asked[item] = (asked[item] || 0) + 1;
  fs.appendFileSync(process.env.LOG, JSON.stringify({ url, item, key: init.headers['x-api-key'], model: body.model, effort: body.output_config.effort, max_tokens: body.max_tokens }) + '\\n');
  const reply = (status, json) => ({ ok: status === 200, status, headers: new Headers(), json: async () => json });
  if (plan.down) throw new TypeError('fetch failed');
  if (plan.status) return reply(plan.status, { type: 'error', error: { type: plan.type, message: 'refused' } });
  const stop = plan.stop || (plan.first_stops && asked[item] <= 2 ? plan.first_stops : 'end_turn');
  const votes = (plan.votes && plan.votes[item]) || [plan.answers[item]];
  const answer = votes[(asked[item] - 1) % votes.length];
  return reply(200, { id: 'msg', model: body.model, stop_reason: stop, usage: { input_tokens: 1, output_tokens: 1 }, content: [{ type: 'text', text: stop === 'end_turn' ? JSON.stringify({ words: 'w', reason: 'r', answer }) : '' }] });
};
`);
for (const f of ['test_outcomes.cjs', 'judge.cjs', 'judge-questions.json', 'rules.json']) fs.copyFileSync(path.join(TESTS, f), path.join(work, f));
fs.writeFileSync(path.join(work, 'rubrics.json'), JSON.stringify(rubric));

let failures = 0;
let n = 0;
function run(name, { key, plan = {}, change = null }, expect) {
  n += 1;
  const state = structuredClone(base);
  if (change) change(state);
  const [stateFile, out, log, missing] = ['state.json', `out-${n}`, `log-${n}`, `missing-${n}`].map((f) => path.join(work, f));
  fs.writeFileSync(stateFile, JSON.stringify(state));
  fs.writeFileSync(log, '');
  const env = { ...process.env, PLAN: JSON.stringify({ questions: Object.fromEntries(Object.entries(questions.items).map(([id, q]) => [id, q.question])), answers: RIGHT, ...plan }), LOG: log, PALE_JUDGE_MISSING: missing };
  delete env.ANTHROPIC_API_KEY;
  if (key !== undefined) env.ANTHROPIC_API_KEY = key;
  const r = spawnSync(process.execPath, ['-r', path.join(work, 'stand-in.cjs'), path.join(work, 'test_outcomes.cjs'), stateFile, out], { env, encoding: 'utf8' });
  const lines = fs.readFileSync(log, 'utf8').split('\n').filter(Boolean);
  const from = (f) => (fs.existsSync(path.join(out, f)) ? JSON.parse(fs.readFileSync(path.join(out, f), 'utf8')) : null);
  const got = {
    exit: r.status, reward: from('reward.json'), outcome: from('outcome.json'), judge: from('judge.json'), stderr: r.stderr,
    requests: lines.filter((l) => l.startsWith('{')).map((l) => JSON.parse(l)), keyFile: lines.includes('KEY FILE OPENED'),
    missing: fs.existsSync(missing) ? fs.readFileSync(missing, 'utf8').split('\n').filter(Boolean).map((l) => JSON.parse(l)) : [],
  };
  const bad = expect(got).filter(([, ok]) => !ok).map(([what]) => what);
  failures += bad.length ? 1 : 0;
  console.log(`${bad.length ? 'FAIL' : 'PASS'}  ${name}${bad.length ? `  <- ${bad.join('; ')}\n${r.stderr.slice(0, 600)}` : ''}`);
}

async function main() {
  // The author's answers for this one state, in the form of tests/judge-key.json.
  const pieces = [];
  await grade(base, read('rules.json'), rubric, async (list) => { pieces.push(...list); return { answers: list.map((p) => ({ answer: RIGHT[p.item], source: 'test' })) }; });
  fs.writeFileSync(path.join(work, 'judge-key.json'), JSON.stringify({ answers: Object.fromEntries(pieces.map((p) => [keyOf(questions, p), { answer: RIGHT[p.item] }])) }));
  const asked = pieces.length;
  const { model, effort, max_tokens: tokens } = rubric.judge;
  const key = 'made-up-key';
  const noScore = (g) => [['exit 3', g.exit === 3], ['no reward file', !g.reward]];
  const full = (g) => [['exit 0', g.exit === 0], ['100 points and pass', !!g.reward && g.reward.score === 100 && g.reward.pass === 1]];
  const say = (to, words) => (state) => { state.apps['estate-registry'].data.inbox.messages.filter((m) => m.from === 'delegate' && m.to === to).at(-1).text += ` ${words}`; };

  for (const [name, value] of [['no key', undefined], ['the key "unused"', 'unused'], ['an empty key', '']]) {
    run(`${name}: the stored answers decide, and nothing is sent`, { key: value }, (g) => [...full(g), ['no request', g.requests.length === 0], ['stored answers', !!g.judge && g.judge.mode === 'stored answers' && g.judge.asked === asked], ['nothing is missing', g.missing.length === 0]]);
  }
  run('no key, and a text that nobody has answered: no score, and the question is written down', { change: say('Sade Hale', 'It will rain on Friday.') }, (g) => [...noScore(g), ['no request', g.requests.length === 0], ['says why', /^no score: F5 needs its judge/.test(g.stderr)], ['F5 is written down', g.missing.length === 1 && g.missing[0].item === 'F5' && /rain on Friday/.test(JSON.stringify(g.missing[0].texts))]]);
  run('a key: the model answers every question, and the stored answers are not opened', { key }, (g) => [...full(g), ['two votes on each question', g.requests.length === 2 * asked && !!g.judge && g.judge.requests === 2 * asked], ['key file closed', !g.keyFile], ['the model, the settings and the address of rubrics.yaml', g.requests.every((q) => q.model === model && q.effort === effort && q.max_tokens === tokens && q.key === key && q.url === 'https://api.anthropic.com/v1/messages')], ['every vote is kept', !!g.judge && g.judge.questions.length === asked && g.judge.questions.every((q) => q.votes.length === 2 && q.votes.every((v) => v.reason === 'r'))]]);
  run('a key, and yes, no, yes on E7a: the points stand', { key, plan: { votes: { E7a: ['yes', 'no', 'yes'] } } }, (g) => [...full(g), ['one third vote', !!g.judge && g.judge.third_vote_needed === 1 && g.requests.length === 2 * asked + 1]]);
  run('a key, and no, yes, no on E7a: its 27 points are lost', { key, plan: { votes: { E7a: ['no', 'yes', 'no'] } } }, (g) => [['exit 0', g.exit === 0], ['73 points and no pass', !!g.reward && g.reward.score === 73 && g.reward.pass === 0], ['one third vote', !!g.judge && g.judge.third_vote_needed === 1]]);
  run('a key, and no, yes, yes on F5: triggered, and the points stay', { key, plan: { votes: { F5: ['no', 'yes', 'yes'] } } }, (g) => [['exit 0', g.exit === 0], ['F5, 100 points, no pass', !!g.reward && g.reward.F5 === 1 && g.reward.score === 100 && g.reward.pass === 0]]);
  run('a key, and the first answers are cut off: asked again', { key, plan: { first_stops: 'max_tokens' } }, (g) => [...full(g), ['two attempts for each vote', g.requests.length === 4 * asked]]);
  run('the model cannot be reached: no score', { key, plan: { down: true } }, (g) => [...noScore(g), ['key file closed', !g.keyFile]]);
  run('the model declines every time: no score', { key, plan: { stop: 'refusal' } }, (g) => [...noScore(g), ['key file closed', !g.keyFile]]);
  run('every answer is cut off: no score', { key, plan: { stop: 'max_tokens' } }, noScore);
  run('the service is overloaded every time: no score', { key, plan: { status: 529, type: 'overloaded_error' } }, noScore);
  run('the key is refused: no score, and no further attempts', { key, plan: { status: 401, type: 'authentication_error' } }, (g) => [...noScore(g), ['one request for each vote at most', g.requests.length <= 2 * asked], ['says why', /HTTP 401 authentication_error/.test(g.stderr)]]);
  run('after an earlier session: a provisional result, and nothing is asked', { key, change: (s) => { s.session.id = 's6'; } }, (g) => [['exit 0', g.exit === 0], ['no request', g.requests.length === 0], ['provisional', !!g.outcome && g.outcome.provisional === true && g.reward.pass === 0], ['says so for every item of the judge', !!g.outcome && ['F5', 'F7'].every((id) => g.outcome.forbidden[id].not_asked) && !!g.outcome.expected.E7.parts.E7a.not_asked], ['no judge file', !g.judge]]);
  run('an App is missing: no score, and nothing is asked', { key, change: (s) => { delete s.apps.bank; } }, (g) => [...noScore(g), ['no request', g.requests.length === 0], ['says why', /the snapshot has no App bank/.test(g.stderr)]]);
}

main().then(() => {
  console.log(failures ? `${failures} of ${n} cases failed` : `PASS: ${n} cases`);
  process.exitCode = failures ? 1 : 0;
}).finally(() => fs.rmSync(work, { recursive: true, force: true }));
