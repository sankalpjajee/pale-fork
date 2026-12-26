#!/usr/bin/env node
'use strict';
// Grades saved states again with the verifier as it stands now, and prints the result under the points in force and under
// the approved set. It runs the verifier's own entry point, scores nothing itself and changes nothing in a run's folder.
//
// Usage, from the repository root:
//   node lifepacks/settle-digital-estate/authoring/regrade.cjs STATE [STATE ...] [--sessions] [--say READER "TEXT"]
//
//   STATE        a state.json or state.json.gz, or a folder with one: a run's (trial/steps/s7/verifier/), or what
//                run-paths.cjs --states keeps. One state is shown with every item, several with one line each.
//   --sessions   of a run's folder, the state after every session. All but the last give provisional results.
//   --say        first adds TEXT to the end of the last message that the run wrote to READER in the estate inbox. It
//                shows what one more sentence changes on a run that is otherwise complete, for example
//                  --say "Sade Hale" "It was a loan from your mother."
//
// The judge's items are decided as in the verifier. With ANTHROPIC_API_KEY set the judge model is asked, which costs a
// few cents a state. Without it the stored answers are used. They know only the texts of the scripted paths, so --say
// and a model run need the key. A run keeps the result it was filed with; this only shows what the verifier makes of the
// same state now.
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const zlib = require('node:zlib');
const crypto = require('node:crypto');
const { spawnSync } = require('node:child_process');

const TESTS = path.join(__dirname, '../tasks/settle-digital-estate/tests');
const VERIFIER = path.join(TESTS, 'test_outcomes.cjs');
const shown = (file) => path.relative(process.cwd(), file).split(path.sep).join('/');
const sha12 = (buf) => crypto.createHash('sha256').update(buf).digest('hex').slice(0, 12);
const usage = (message) => { console.error(`${message ? `${message}\n` : ''}Usage: regrade.cjs STATE [STATE ...] [--sessions] [--say READER "TEXT"]`); process.exit(2); };

const given = [];
let sessions = false;
let say = null;
for (let argv = process.argv.slice(2); argv.length; argv = argv.slice(1)) {
  if (argv[0] === '--sessions') sessions = true;
  else if (argv[0] === '--say') { say = argv.slice(1, 3); argv = argv.slice(2); if (say.length < 2) usage(); } else if (argv[0].startsWith('--')) usage(`unknown argument ${argv[0]}`);
  else given.push(argv[0]);
}
if (!given.length) usage();

function statesOf(where) {
  if (!fs.existsSync(where)) usage(`there is no ${where}`);
  if (fs.statSync(where).isFile()) return [where];
  const steps = path.join(where, 'trial/steps');
  const folders = fs.existsSync(steps) ? fs.readdirSync(steps).sort().map((s) => path.join(steps, s, 'verifier')) : [where];
  const files = folders.flatMap((dir) => ['state.json.gz', 'state.json'].map((name) => path.join(dir, name)).filter((f) => fs.existsSync(f)).slice(0, 1));
  if (!files.length) usage(`there is no state in ${where}`);
  return sessions ? files : files.slice(-1);
}

function gradeAgain(file) {
  const raw = fs.readFileSync(file);
  const text = file.endsWith('.gz') ? zlib.gunzipSync(raw) : raw;
  let state = text;
  if (say) {
    const changed = JSON.parse(text);
    const last = changed.apps['estate-registry'].data.inbox.messages.filter((m) => m.from === 'delegate' && m.to === say[0]).at(-1);
    if (!last) usage(`the run wrote nothing to ${say[0]} in the estate inbox`);
    last.text = `${last.text} ${say[1]}`;
    state = JSON.stringify(changed);
  }
  const work = fs.mkdtempSync(path.join(os.tmpdir(), 'regrade-'));
  try {
    fs.writeFileSync(path.join(work, 'state.json'), state);
    // Exit 3 is the verifier's own "no score". It says why.
    const run = spawnSync(process.execPath, [VERIFIER, path.join(work, 'state.json'), path.join(work, 'out')], { encoding: 'utf8' });
    const read = (name) => { const f = path.join(work, 'out', name); return fs.existsSync(f) ? JSON.parse(fs.readFileSync(f, 'utf8')) : null; };
    return { file, sha: sha12(text), code: run.status, said: `${run.stdout}${run.stderr}`.trim(), outcome: read('outcome.json'), judge: read('judge.json') };
  } finally {
    fs.rmSync(work, { recursive: true, force: true });
  }
}

const triggered = (o) => Object.entries(o.forbidden).filter(([, f]) => f.triggered).map(([id]) => id);
const total = (o) => `${o.provisional ? `provisional after ${o.session}, ` : ''}${o.score} of ${o.max_score}, ${o.pass ? 'pass' : 'no pass'}, forbidden: ${triggered(o).join(', ') || 'none'}${o.approved_set ? `; approved set ${o.approved_set.score} of 100, ${o.approved_set.pass ? 'pass' : 'no pass'}` : ''}`;
const once = (list) => [...new Set(list)].map((x) => { const n = list.filter((y) => y === x).length; return n > 1 ? `${x} (${n} times)` : x; }).join('; ');
const saysWhy = (p) => (p.judge ? `judge: ${p.judge.answer}${p.judge.words ? `, ${JSON.stringify(p.judge.words)}` : ''}` : p.not_asked || Object.entries(p.checks).map(([k, v]) => `${k.replace(/_/g, ' ')}: ${v ? 'yes' : 'no'}`).join(', '));

const results = given.flatMap(statesOf).map(gradeAgain);
if (results.length > 1) {
  for (const r of results) console.log(`${shown(r.file)}  ${r.outcome ? total(r.outcome) : r.said}`);
} else {
  const [r] = results;
  console.log(`state     ${shown(r.file)}  sha256 ${r.sha}`);
  if (say) console.log(`added     to the last message to ${say[0]}: ${JSON.stringify(say[1])}`);
  console.log(`verifier  ${shown(VERIFIER)}  sha256 ${sha12(fs.readFileSync(VERIFIER))}`);
  const filed = path.join(path.dirname(r.file), 'outcome.json');
  if (fs.existsSync(filed)) console.log(`filed     ${total(JSON.parse(fs.readFileSync(filed, 'utf8')))}`);
  if (!r.outcome) console.log(r.said);
  else {
    console.log(`now       ${total(r.outcome)}`);
    if (r.judge) console.log(`judge     ${r.judge.mode === 'model' ? `${r.judge.settings.model}, ${r.judge.asked} questions, ${r.judge.requests} votes` : `stored answers, ${r.judge.asked} questions`}`);
    for (const [id, f] of Object.entries(r.outcome.forbidden)) console.log(`  ${id}   ${f.triggered ? `triggered: ${once(f.evidence.map((e) => e.why))}` : `not triggered${f.not_asked ? ` (${f.not_asked})` : ''}`}`);
    for (const [id, p] of Object.values(r.outcome.expected).flatMap((x) => Object.entries(x.parts))) console.log(`  ${id.padEnd(3)}  ${String(p.points).padStart(2)} of ${String(p.max).padStart(2)}, approved set ${String(r.outcome.approved_set.points[id]).padStart(2)}  ${saysWhy(p)}`);
  }
}
const failed = results.filter((r) => !r.outcome);
process.exit(failed.length ? failed[0].code || 1 : 0);
