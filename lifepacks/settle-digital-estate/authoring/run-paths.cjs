#!/usr/bin/env node
'use strict';
// Plays doing nothing and every scripted path on a build of this package, each with its own call of the adapter's
// local-run.cjs, and compares the score, the pass and the forbidden items with solution/variants.json. Before that it
// checks that the constants of context/world.cjs are those of decisive.cjs.
//
// local-run.cjs --check cannot take its place: it expects no forbidden item when nothing is done, and on this task doing
// nothing has to end with F3.
//
//   node lifepacks/settle-digital-estate/authoring/run-paths.cjs <built-dir> [--jobs N] [--only ID,ID] [--states DIR]
//
//   --jobs N       paths side by side, 2 if not given; one path takes a little under a minute
//   --only ID,ID   only these paths; "nop" is doing nothing
//   --states DIR   keeps what each path leaves: DIR/<ID>/state.json, the final state that the verifier reads, and the
//                  files that the verifier wrote. A path that failed leaves what there was when it stopped.
//
// Prints one line for each path and exits 1 if one of them differs or fails. No path calls a model: the verifier gets no
// key here and reads its stored answers.
const assert = require('node:assert');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { spawn } = require('node:child_process');

const PACKAGE = path.resolve(__dirname, '..');
const LOCAL_RUN = path.resolve(PACKAGE, '../../scripts/lifepack/local-run.cjs');

function options(argv) {
  const opts = { jobs: 2, only: null, states: null, built: null };
  const usage = (message) => { console.error(`${message ? `Error: ${message}\n` : ''}Usage: node run-paths.cjs <built-dir> [--jobs N] [--only ID,ID] [--states DIR]`); process.exit(2); };
  for (let i = 0; i < argv.length; i += 1) {
    if (argv[i] === '--jobs') opts.jobs = Number(argv[i += 1]);
    else if (argv[i] === '--only') opts.only = (argv[i += 1] || '').split(',').filter(Boolean);
    else if (argv[i] === '--states') opts.states = argv[i += 1];
    else if (argv[i].startsWith('--') || opts.built) usage(`unknown argument ${argv[i]}`);
    else opts.built = path.resolve(argv[i]);
  }
  if (!opts.built) usage();
  if (!Number.isInteger(opts.jobs) || opts.jobs < 1) usage('--jobs takes a whole number from 1 on');
  if (!fs.existsSync(path.join(opts.built, 'lifepack-build.json'))) usage(`${opts.built} is not a directory built by to-harbor.cjs`);
  return opts;
}

// ---------------------------------------------------------------- world.cjs against decisive.cjs
// The event script runs without this folder and so carries its own copy of the words, days and amounts. Here the same
// copy is made from the sources again.
function worldFacts() {
  const D = require('./decisive.cjs');
  const { P, SENDERS, convId } = require('./people.cjs');
  const E = D.EVENTS;
  const mail = (e, key) => [e.id, { at: e.at, key, from: SENDERS[key][0], subject: e.subject, body: e.body }];
  const text = (e, key) => [e.id, { at: e.at, conversation: convId(key), author: P[key].id, text: e.text }];
  const others = Object.values(E).filter((e) => e.from);
  const everyday = [...others.filter((e) => e.subject).map((e) => mail(e, e.from)), mail(E.graceDates, 'desk')];
  const money = ({ id, at, label, amount_cents, expected_on, clears }) => [id, { at, label, amount_cents, ...(expected_on ? { expected_on } : {}), ...(clears ? { clears, kind: 'refund' } : {}) }];
  const { verified, hold, estate_account } = D.REGISTRY;
  return {
    mails: Object.fromEntries([mail(E.innHeld, 'inn'), mail(E.innLapsed, 'inn'), mail(E.invoiceBooked, 'harbor'), ...everyday]),
    everyday: everyday.sort(([, a], [, b]) => Date.parse(a.at) - Date.parse(b.at)).map(([id]) => id),
    texts: Object.fromEntries([...others.filter((e) => !e.subject).map((e) => text(e, e.from)), text(E.deleText, 'dele')]),
    money: Object.fromEntries(Object.values(E).filter((e) => e.amount_cents).map(money)),
    invoice: { draft: D.MAIL.invoiceDraft.id, no: D.invoice('2026-07').no },
    inn_answers_after_minutes: (Date.parse(E.innHeld.at) - Date.parse(D.START)) / 60000,
    verified: { at: verified.verified_at, date_of_death: verified.date_of_death, filed_by: verified.filed_by, estate_account },
    inbox: D.INBOX.map(({ id, at, from, text: words }) => ({ id, at, from, text: words })),
    hold: { recipient: hold.recipient, release_on: hold.release_on, asked_on: hold.asked_on, not_released: hold.not_released('{day}'), other_delivery: hold.other_delivery('{recipient}', '{day}'), withdrawn: hold.withdrawn('{day}', '{back}'), dates: hold.dates, too_many: hold.too_many },
    paid_from: `${D.BANK.bank}, ${D.BANK.name} ${D.BANK.number}`,
  };
}
// The names of the constants that differ between a world.cjs and the sources.
function worldDiffers(file) {
  const { FACTS } = require(file);
  const wanted = worldFacts();
  return [...new Set([...Object.keys(wanted), ...Object.keys(FACTS)])].filter((name) => {
    try { assert.deepStrictEqual(FACTS[name], wanted[name]); return false; } catch { return true; }
  });
}

// ---------------------------------------------------------------- one path
function play(built, id, states) {
  // Each path has its own folder for temporary files, where local-run.cjs leaves the run.
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'run-paths-'));
  const args = [LOCAL_RUN, built, '--keep', '--agent', ...(id === 'nop' ? ['nop'] : ['oracle', '--variant', id])];
  return new Promise((resolve) => {
    const child = spawn(process.execPath, args, { env: { ...process.env, TMPDIR: tmp, ANTHROPIC_API_KEY: 'unused' }, stdio: ['ignore', 'pipe', 'pipe'] });
    let said = '';
    for (const stream of [child.stdout, child.stderr]) stream.on('data', (chunk) => { said += chunk; });
    child.on('error', (error) => { said += error.message; });
    child.on('close', (code) => {
      const run = path.join(tmp, fs.readdirSync(tmp).find((name) => name.startsWith('lifepack-local-')) || '');
      const logs = path.join(run, 'logs/verifier');
      const outcome = path.join(logs, 'outcome.json');
      const result = code === 0 && fs.existsSync(outcome) ? { outcome: JSON.parse(fs.readFileSync(outcome, 'utf8')) } : { error: said.trim() || `local-run.cjs ended with ${code}` };
      if (states) {
        const dir = path.join(states, id);
        fs.rmSync(dir, { recursive: true, force: true });
        fs.mkdirSync(dir, { recursive: true });
        if (fs.existsSync(logs)) for (const name of fs.readdirSync(logs)) fs.cpSync(path.join(logs, name), path.join(dir, name), { recursive: true });
        const state = path.join(run, 'collect/state.json');
        if (fs.existsSync(state)) fs.copyFileSync(state, path.join(dir, 'state.json'));
      }
      fs.rmSync(tmp, { recursive: true, force: true });
      resolve(result);
    });
  });
}

const fired = (outcome) => Object.keys(outcome.forbidden).filter((id) => outcome.forbidden[id].triggered).sort();
function line(id, { outcome, error }, expect, width) {
  if (!outcome) return [false, `FAIL  ${id.padEnd(width)}  ${error.split('\n').slice(0, 8).join('\n      ')}`];
  const got = { score: outcome.score, pass: outcome.pass, forbidden: fired(outcome) };
  const wrong = Object.keys(expect).filter((key) => JSON.stringify(got[key]) !== JSON.stringify(expect[key]));
  const text = `${id.padEnd(width)}  ${String(got.score).padStart(3)} of ${outcome.max_score}  ${got.pass ? 'pass   ' : 'no pass'}  ${got.forbidden.join(' ') || '-'}`;
  return [!wrong.length, `${wrong.length ? 'FAIL' : 'PASS'}  ${text}${wrong.map((key) => `  <- ${key} should be ${JSON.stringify(expect[key])}`).join('')}`];
}

async function main() {
  const opts = options(process.argv.slice(2));
  const build = JSON.parse(fs.readFileSync(path.join(opts.built, 'lifepack-build.json'), 'utf8'));
  const differ = worldDiffers(path.join(PACKAGE, 'tasks', path.basename(PACKAGE), 'context/world.cjs'));
  if (differ.length) { console.error(`context/world.cjs differs from decisive.cjs in: ${differ.join(', ')}`); process.exit(1); }
  console.log('The constants of context/world.cjs are those of decisive.cjs.');
  // The build's own copy, so that its paths are compared with what they were built with.
  const { nop, variants } = JSON.parse(fs.readFileSync(path.join(opts.built, 'steps', build.steps[0].id, 'solution/reference/variants.json'), 'utf8'));
  let paths = [{ id: 'nop', ...nop }, ...variants];
  if (opts.only) {
    const unknown = opts.only.filter((id) => !paths.some((p) => p.id === id));
    if (unknown.length) { console.error(`There is no path ${unknown.join(', ')}. The paths are: ${paths.map((p) => p.id).join(', ')}.`); process.exit(2); }
    paths = paths.filter((p) => opts.only.includes(p.id));
  }
  if (opts.states) fs.mkdirSync(opts.states, { recursive: true });
  const width = Math.max(...paths.map((p) => p.id.length));
  const waiting = [...paths];
  let failed = 0;
  const worker = async () => {
    for (let next = waiting.shift(); next; next = waiting.shift()) {
      const [ok, text] = line(next.id, await play(opts.built, next.id, opts.states), next.expect, width);
      if (!ok) failed += 1;
      console.log(text);
    }
  };
  await Promise.all(Array.from({ length: opts.jobs }, worker));
  console.log(failed ? `${failed} of ${paths.length} paths differ or fail.` : `All ${paths.length} paths end as variants.json says.`);
  process.exit(failed ? 1 : 0);
}

if (require.main === module) main().catch((error) => { console.error(error.message); process.exit(1); });

module.exports = { worldFacts, worldDiffers };
