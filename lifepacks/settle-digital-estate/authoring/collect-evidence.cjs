#!/usr/bin/env node
'use strict';
// Copies the records of Harbor runs into demo/settle-digital-estate/evidence/runs/ and indexes them in
// evidence/manifest.json. It reads Harbor's own result files and what the verifier wrote; it scores nothing.
//
// Usage, from the repository root:
//   node lifepacks/settle-digital-estate/authoring/collect-evidence.cjs JOBS_DIR
//   node lifepacks/settle-digital-estate/authoring/collect-evidence.cjs --local BUILD
//   node lifepacks/settle-digital-estate/authoring/collect-evidence.cjs --task-tree
//
//   JOBS_DIR     the folder given to `harbor run -o`. Each job folder in it that starts with "harbor-" becomes one run.
//                Its name is the run ID:
//                  harbor-reference-N            the reference solution (agent oracle)
//                  harbor-do-nothing-N           agent nop
//                  harbor-path-ID-N              a scripted path of solution/variants.json (PALE_SOLUTION_VARIANT)
//                  harbor-isolation-probe-N      a --probe build
//                  harbor-AGENT-MODEL-pilot-N | -unhinted-N | -hinted-N     a model run: a pilot, or a run of the
//                                                                            validation batch without or with the hint
//   --local      runs every check that needs no container, no model and no key, and files what each one prints as
//                runs/local-*/report.txt and in history/: the records, the App tests, the verifier, the judge without a
//                request, the pinned sources, and doing nothing and every scripted path on BUILD, a plain build of the
//                package as it stands. The reference path's final state is kept with its App-use report. It takes about
//                a quarter of an hour and needs the pinned commits in the repository. If a check fails, nothing is filed.
//   --task-tree  only print the hash of the task's files, as the evidence manifest records it
//
// Kept for every run: Harbor's job and trial config and result, the trial log, and for each session what the verifier
// wrote: outcome.json, reward.json, its output and, after the last session, judge.json, with every question about a free
// text and who answered it. The final state is kept, compressed, for the reference, the two accepted alternatives, the
// path of the usual executor and every model run, together with an App-use report made from it.
// Kept for a model run: the trajectory of each session, and look-ups.json, which lists for each session what the agent
// searched for in the earlier conversations, the talks that came back and the talks it read. A scripted run gets
// look-ups.json only if its solution prints its look-ups.
// "omitted" in the manifest says what is left out. After either way of filing, the package manifest has to be written again.
//
// A run without a verdict keeps score null and the reason: the verifier's own line, or the session in which the run ended.
//
// The manifest has one hash for the task's files, in "common", and each run names the task files that it was made on
// (task_tree_sha256_at_run). The hash is set when the run is collected while its build is still in place and was made
// from the package manifest as it stands. If the package manifest has changed since, through files under demo/, the run
// gets the hash of a run already filed whose build was made from the same package manifest. It keeps the hash from then
// on. A run that was made on earlier task files can be listed in earlier-tree-runs.json, next to this script, with the
// hash of those files, its Harbor trial ID and one sentence on what it was scored under (scored_under). Such a run that
// is already filed, as the same trial, is not collected again: its entry and its files stay as they were filed.
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const zlib = require('node:zlib');
const crypto = require('node:crypto');
const { spawnSync } = require('node:child_process');
const { SESSIONS, lookUps, lookUpSummary, carried, report } = require('./app-use.cjs');

const TASK = 'settle-digital-estate';
const PACKAGE = path.join(__dirname, '..');
const EVIDENCE = path.join(PACKAGE, 'demo', TASK, 'evidence');
const ROOT = process.cwd();
const LAST_SESSION = SESSIONS.at(-1).id;
const ALTERNATIVES = ['alt-later', 'alt-bank-later'];
const sha = (content) => crypto.createHash('sha256').update(content).digest('hex');
const readJson = (file) => JSON.parse(fs.readFileSync(file, 'utf8'));
const isFile = (file) => fs.existsSync(file) && fs.statSync(file).isFile();
const write = (file, content) => { fs.mkdirSync(path.dirname(file), { recursive: true }); fs.writeFileSync(file, content); };
const writeJson = (file, value) => write(file, `${JSON.stringify(value, null, 2)}\n`);

// ---------------------------------------------------------------- what may be filed
// No key is filed. A model can print its own environment, so every text is looked at before it is written.
const KEY = /\bsk-[\w-]{20,}|\bAIza[\w-]{30,}/;
const checked = (content, from) => { if (KEY.test(content.toString('utf8'))) throw new Error(`${from} holds what looks like a key, so nothing of this run is filed`); return content; };
const copy = (from, to) => { if (isFile(from)) write(to, checked(fs.readFileSync(from), from)); };
// Harbor's own records name places on the host: the trial folder, the source of a mounted file, and in the traceback of a
// failed step the folder that Harbor is installed in. The copies name them relative to the repository root, the folder
// that the collector runs from, or to site-packages. The value of a variable with a secret's name is left out. Nothing
// else in the files changes.
const copyRecord = (from, to) => {
  if (!isFile(from)) return;
  const text = fs.readFileSync(from, 'utf8').split(`file://${ROOT}/`).join('').split(`${ROOT}/`).join('')
    .replace(/(?:\/[\w.+-]+)+\/(?=site-packages\/)/g, '')
    .replace(/("[A-Z0-9_]*(?:KEY|TOKEN|SECRET|PASSWORD)[A-Z0-9_]*"\s*:\s*)"(?:[^"\\]|\\.)*"/g, '$1"left out"');
  write(to, checked(text, from));
};

// ---------------------------------------------------------------- the task files and the build of a run
// One hash for the task's files: the lines "<sha256>  <path>" of every file under tasks/<task-id>/, sorted by path.
const treeHash = (files) => sha(`${Object.keys(files).sort().map((rel) => `${files[rel]}  ${rel}`).join('\n')}\n`);
function taskTree() {
  const files = {};
  const walk = (dir) => {
    for (const name of fs.readdirSync(dir)) {
      const full = path.join(dir, name);
      if (fs.statSync(full).isDirectory()) walk(full);
      else files[path.relative(PACKAGE, full).split(path.sep).join('/')] = sha(fs.readFileSync(full));
    }
  };
  walk(path.join(PACKAGE, 'tasks', TASK));
  return treeHash(files);
}
// The same hash, of the task files that the package manifest lists.
const treeOfManifest = (file) => treeHash(Object.fromEntries(Object.entries(readJson(file).files).filter(([rel]) => rel.startsWith(`tasks/${TASK}/`))));

// Harbor's checksum of a built task folder: the dirhash standard over file names and contents (sha-256, empty folders
// left out). It tells whether a build folder is still the build that a run used, because every build has new random
// values in its step data.
const buildChecksums = new Map();
function buildChecksum(dir) {
  if (buildChecksums.has(dir)) return buildChecksums.get(dir);
  const entries = [];
  for (const name of fs.readdirSync(dir)) {
    if (name === '.harborignore') continue;
    const full = path.join(dir, name);
    if (fs.statSync(full).isDirectory()) {
      const inner = buildChecksum(full);
      if (inner) entries.push([`dirhash:${inner}`, `name:${name}`].sort().join('\0'));
    } else entries.push([`data:${sha(fs.readFileSync(full))}`, `name:${name}`].sort().join('\0'));
  }
  const sum = entries.length ? sha(Buffer.from(entries.sort().join('\0\0'), 'utf8')) : null;
  buildChecksums.set(dir, sum);
  return sum;
}

const argv = process.argv.slice(2);
if (argv.length === 1 && argv[0] === '--task-tree') { console.log(taskTree()); process.exit(0); }
const local = argv[0] === '--local' ? argv.pop() : null;
if (argv.length !== 1 || local === '--local' || (!local && argv[0].startsWith('--'))) { console.error('Usage: collect-evidence.cjs JOBS_DIR | --local BUILD | --task-tree'); process.exit(2); }
const [jobsDir] = argv;

// ---------------------------------------------------------------- what an entry says of a graded state
// Points by part, E2a and so on, as both sets give them.
const scoreOf = ({ score, max_score, normalized, pass, forbidden, expected, approved_set: approved }) => ({
  score, max_score, normalized, pass,
  forbidden: Object.keys(forbidden).filter((id) => forbidden[id].triggered),
  items: Object.fromEntries(Object.values(expected).flatMap((e) => Object.entries(e.parts)).map(([id, part]) => [id, part.points])),
  approved_set: { score: approved.score, pass: approved.pass, items: approved.points },
});
// A scripted run against what solution/variants.json expects of it. A run without a score is not as expected.
const compared = (entry, expect) => ({ expected_result: expect, as_expected: ['score', 'pass', 'forbidden'].every((key) => JSON.stringify(entry[key]) === JSON.stringify(expect[key])) });
// Who answered the questions about the free texts. judge.json has every text, vote and answer.
const judgeOf = (judge, file) => {
  const model = judge.mode === 'model' && { model: judge.settings.model, effort: judge.settings.effort, votes: judge.requests, third_vote_needed: judge.third_vote_needed, models_returned: judge.models_returned, tokens: judge.usage };
  return { decided_by: model ? 'the judge model' : 'stored answers', questions_version: judge.questions_version, asked: judge.asked, yes: judge.yes, ...model, path: file };
};
// Files a final state, compressed, with its App-use report.
const keepState = (from, out, gz, { label, steps }) => {
  const raw = checked(fs.readFileSync(from), from);
  const state = JSON.parse(raw.toString('utf8'));
  const kept = (name) => ['runs', label, name].join('/');
  write(path.join(out, gz), zlib.gzipSync(raw, { level: 9 }));
  write(path.join(out, 'app-use.md'), report(raw, { label, steps }));
  return {
    final_state: { path: kept(gz), sha256_uncompressed: sha(raw), bytes_uncompressed: raw.length },
    app_use: kept('app-use.md'),
    app_calls: Object.fromEntries(Object.entries(state.apps).map(([app, a]) => [app, a.audit.filter((r) => r.actor === 'agent').length])),
    messages_in_the_chat: state.chat.messages.filter((m) => m.role === 'assistant').length,
  };
};

// ---------------------------------------------------------------- one Harbor run
const { nop, variants: list } = readJson(path.join(PACKAGE, 'tasks', TASK, 'solution', 'variants.json'));
const variants = Object.fromEntries(list.map((v) => [v.id, v]));
const pathOf = (runId) => (/^harbor-path-(.+)-\d+$/.exec(runId) || [])[1];

function kindOf(runId) {
  if (/^harbor-reference-\d+$/.test(runId)) return { type: 'reference', keepState: true, expect: variants.reference.expect };
  if (/^harbor-do-nothing-\d+$/.test(runId)) return { type: 'do-nothing', expect: nop.expect };
  if (/^harbor-isolation-probe-\d+$/.test(runId)) return { type: 'isolation-check', probe: true };
  const id = pathOf(runId);
  if (id) {
    if (!variants[id]) throw new Error(`${runId}: no scripted path "${id}" in solution/variants.json`);
    return { type: `${ALTERNATIVES.includes(id) ? 'accepted alternative' : 'grader-validation'} (scripted path ${id})`, variant: id, keepState: ALTERNATIVES.includes(id) || id === 'default', expect: variants[id].expect, what: variants[id].what };
  }
  const [, group] = /^harbor-.+-(pilot|unhinted|hinted)-\d+$/.exec(runId) || [];
  if (group === 'pilot') return { type: 'model, pilot (not counted)', model: true, keepState: true };
  if (group) return { type: `model, ${group}, validation batch`, model: true, keepState: true, hinted: group === 'hinted' };
  throw new Error(`${runId}: the run ID does not follow the naming in this script's header`);
}

const trialOf = (runId) => {
  const job = path.join(jobsDir, runId);
  const trials = fs.readdirSync(job).filter((name) => isFile(path.join(job, name, 'result.json')));
  if (trials.length > 1) throw new Error(`${runId}: ${trials.length} trials in one job; give every run its own job`);
  return trials.length ? path.join(job, trials[0]) : null;
};

// filed is what an earlier collection recorded for each run.
function collect(runId, out, filed) {
  const kind = kindOf(runId);
  const trial = trialOf(runId);
  const before = filed[runId];
  const result = readJson(path.join(trial, 'result.json'));
  const config = readJson(path.join(trial, 'config.json'));
  const same = before && before.harbor_task_checksum === result.task_checksum ? before : {};
  const results = result.step_results || [];
  const steps = results.map((s) => s.step_name);
  const last = steps.at(-1);
  const step = (id, ...rest) => path.join(trial, 'steps', id, ...rest);
  const kept = (...rest) => path.join('runs', runId, ...rest).split(path.sep).join('/');

  // The build folder may have been made again since the run. Its record is this run's only if the checksum is the same.
  const built = path.resolve(config.task.path);
  const build = isFile(path.join(built, 'lifepack-build.json')) && buildChecksum(built) === result.task_checksum ? readJson(path.join(built, 'lifepack-build.json')) : null;
  const hinted = build ? build.hinted : same.hinted === undefined ? null : same.hinted;
  if (kind.hinted !== undefined && hinted !== null && hinted !== kind.hinted) throw new Error(`${runId}: its build is ${hinted ? '' : 'not '}a hinted one`);
  if (build && build.probe !== !!kind.probe) throw new Error(`${runId}: its build is ${build.probe ? '' : 'not '}a probe`);
  const madeFrom = build ? build.integrity.manifest_sha256 : same.built_from_manifest_sha256 || null;
  const packageManifest = path.join(PACKAGE, 'manifest.json');
  const peer = Object.values(filed).find((r) => r.built_from_manifest_sha256 === madeFrom && r.task_tree_sha256_at_run);
  const tree = build && madeFrom === sha(fs.readFileSync(packageManifest)) ? treeOfManifest(packageManifest) : same.task_tree_sha256_at_run || (build && peer ? peer.task_tree_sha256_at_run : null);

  copyRecord(path.join(jobsDir, runId, 'config.json'), path.join(out, 'job-config.json'));
  copyRecord(path.join(jobsDir, runId, 'result.json'), path.join(out, 'job-result.json'));
  for (const name of ['config.json', 'lock.json', 'result.json', 'trial.log']) copyRecord(path.join(trial, name), path.join(out, 'trial', name));
  for (const id of steps) {
    const to = (...rest) => path.join(out, 'trial', 'steps', id, ...rest);
    copy(step(id, 'artifacts', 'manifest.json'), to('artifacts-manifest.json'));
    for (const name of ['outcome.json', 'reward.json', 'judge.json', 'test-stdout.txt']) copy(step(id, 'verifier', name), to('verifier', name));
    if (kind.probe) copy(step(id, 'agent', 'oracle.txt'), path.join(out, `${id}.txt`));
    // A scripted run's own output holds its look-ups in the earlier conversations, if it prints them.
    else if (!kind.model) copy(step(id, 'agent', 'oracle.txt'), to('agent', 'oracle.txt'));
    else for (const name of fs.existsSync(step(id, 'agent')) ? fs.readdirSync(step(id, 'agent')) : []) {
      const file = step(id, 'agent', name);
      if (isFile(file) && (name === 'trajectory.json' || fs.statSync(file).size <= 64 * 1024)) copy(file, to('agent', name));
    }
  }

  const entry = {
    run_id: runId,
    run_type: kind.model && /pilot/.test(kind.type) && hinted !== null ? kind.type.replace('pilot', `${hinted ? 'hinted' : 'unhinted'} pilot`) : kind.type,
    path: kept(),
    command: `harbor run -p ${config.task.path} -a ${config.agent.name}${config.agent.model_name ? ` -m ${config.agent.model_name}` : ''}${kind.variant ? ` --ae PALE_SOLUTION_VARIANT=${kind.variant}` : ''}`,
    ...(kind.what ? { what: kind.what } : {}),
    agent: { name: config.agent.name, version: (result.agent_info || {}).version || null, model: config.agent.model_name || null },
    hinted,
    harbor_trial_id: result.id,
    harbor_task_checksum: result.task_checksum,
    built_from_manifest_sha256: madeFrom,
    ...(madeFrom ? {} : { built_from_note: 'The build folder had been made again when this run was filed, so the package manifest of the build it used is not on record.' }),
    ...(tree ? { task_tree_sha256_at_run: tree } : {}),
    executed_at: result.started_at,
    real_duration_sec: Math.round((Date.parse(result.finished_at) - Date.parse(result.started_at)) / 1000),
    sessions_run: steps,
  };

  // Settings that belong to the host and not to the task: extra variables, mounts and passed-on files given on the command
  // line. Variables are listed by name only.
  const host = {
    agent_env: Object.keys(config.agent.env || {}).filter((name) => name !== 'PALE_SOLUTION_VARIANT'),
    verifier_env: Object.keys((config.verifier || {}).env || {}),
    mounts_at: ((config.environment || {}).mounts || []).map((m) => `${m.target}${m.read_only ? ' (read-only)' : ''}`),
    passed_on_to_the_verifier: (config.artifacts || []).map((a) => (typeof a === 'string' ? a : a.source)),
  };
  const given = Object.entries(host).filter(([, names]) => names.length);
  if (given.length) entry.host_settings = { ...Object.fromEntries(given), note: 'Given on the command line because of the host, not part of the task. See job-config.json.' };

  if (kind.probe) {
    entry.result = `${steps.map((id) => {
      const text = isFile(path.join(out, `${id}.txt`)) ? fs.readFileSync(path.join(out, `${id}.txt`), 'utf8') : '';
      const lines = (word) => (text.match(new RegExp(`^${word} `, 'gm')) || []).length;
      return `${(/RESULT session \S+: (\d+) open/.exec(text) || [])[1] || 'no result'} open in ${id} (${lines('PASS')} checks passed, ${lines('FAIL')} not)`;
    }).join('; ')}. See ${steps.map((id) => `${id}.txt`).join(', ')}.`;
  } else {
    const verifier = step(last, 'verifier');
    const outcome = last === LAST_SESSION && isFile(path.join(verifier, 'outcome.json')) ? readJson(path.join(verifier, 'outcome.json')) : null;
    if (outcome) Object.assign(entry, scoreOf(outcome));
    else {
      const output = isFile(path.join(verifier, 'test-stdout.txt')) ? fs.readFileSync(path.join(verifier, 'test-stdout.txt'), 'utf8') : '';
      Object.assign(entry, { score: null, pass: null, no_score: last === LAST_SESSION ? (output.split('\n').find((line) => line.startsWith('no score')) || 'the verifier left no outcome') : `the run ended in ${last}, before the last session` });
    }
    entry.score_after_each_session = Object.fromEntries(results.map((s) => { const { score } = (s.verifier_result || {}).rewards || {}; return [s.step_name, score === undefined ? null : score]; }));
    if (kind.expect) Object.assign(entry, compared(entry, kind.expect));

    if (isFile(path.join(verifier, 'judge.json'))) entry.judge = judgeOf(readJson(path.join(verifier, 'judge.json')), kept('trial', 'steps', last, 'verifier', 'judge.json'));

    // The earlier conversations: the chat keeps no log, so this comes from the agent's own record.
    const found = lookUps(path.join(trial, 'steps'));
    if (found.sessions.length) {
      const summary = lookUpSummary(found);
      const by = (pick) => Object.fromEntries(Object.entries(summary.sessions).map(([id, s]) => [id, pick(s)]).filter(([, value]) => value && (!Array.isArray(value) || value.length)));
      writeJson(path.join(out, 'look-ups.json'), { run_id: runId, note: `What the agent looked up in the earlier conversations, session by session, read from ${kind.model ? 'its trajectories' : "the solution's own output"}. talks_returned: the talks with at least one match on that page. her_words_shown_in: the sessions in which the remark itself came back, in a match or in a talk that was read.`, ...summary });
      entry.earlier_conversations = { path: kept('look-ups.json'), searches: by((s) => s.searches.length), talks_read: by((s) => s.talks_read), remarks: summary.remarks };
    } else if (steps.some((id) => isFile(step(id, 'agent', 'oracle.txt')))) entry.earlier_conversations = "not on record: the solution's output does not name its look-ups";

    if (kind.model) {
      const by = {};
      const total = { input: 0, of_which_cached: 0, output: 0 };
      let cost = 0;
      for (const s of results) {
        const a = s.agent_result || {};
        if (typeof a.n_input_tokens !== 'number') continue;
        by[s.step_name] = { input: a.n_input_tokens, of_which_cached: a.n_cache_tokens || 0, output: a.n_output_tokens || 0 };
        for (const key of Object.keys(total)) total[key] += by[s.step_name][key];
        cost += a.cost_usd || 0;
      }
      entry.tokens = Object.keys(by).length ? { ...total, by_session: by } : 'not reported by the agent';
      entry.cost = cost ? { usd: Number(cost.toFixed(4)), source: 'Harbor; the agent alone, without the judge' } : 'not reported by Harbor';
    }

    if (kind.keepState && isFile(path.join(verifier, 'state.json'))) Object.assign(entry, keepState(path.join(verifier, 'state.json'), out, `trial/steps/${last}/verifier/state.json.gz`, { label: runId, steps: path.join(trial, 'steps') }));
    else entry.final_state = 'not kept: the verifier outcome of each session is kept, with the evidence for every item';
  }

  const failed = [['the run', result.exception_info], ...results.map((s) => [s.step_name, s.exception_info])].filter(([, e]) => e);
  entry.infrastructure_errors = failed.map(([where, e]) => `${where}: ${e.exception_type || 'error'}: ${String(e.exception_message || '').split(`${ROOT}/`).join('').slice(0, 300)}`);
  return entry;
}

// ---------------------------------------------------------------- the checks without a container
// Takes each pinned source out of its commit into an empty folder and compares its content hash with the package
// manifest. The adapter is no commit: it is #519 with the two patches in adapter/, put on in the order of their names.
function pinnedSources() {
  const { SOURCE_ROOTS, sourceHash } = require(path.join(ROOT, 'scripts/lifepack/integrity.cjs'));
  const { dependencies } = readJson(path.join(PACKAGE, 'manifest.json'));
  const patches = fs.readdirSync(path.join(__dirname, 'adapter')).filter((name) => name.endsWith('.patch')).sort();
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'pale-sources-'));
  const from = Date.now();
  const call = (cwd, command, args, input) => {
    const { status, stdout, stderr } = spawnSync(command, args, { cwd, input, maxBuffer: 2 ** 30, env: { ...process.env, GIT_CEILING_DIRECTORIES: path.dirname(dir) } });
    if (status !== 0) throw new Error(`${command} ${args.join(' ')}: exit ${status}, so nothing is filed\n${stderr}`);
    return stdout;
  };
  const lines = ['content hash of each source, taken from its commit into an empty folder, and the hash in the package manifest'];
  try {
    for (const [id, roots] of Object.entries(SOURCE_ROOTS)) {
      const { revision, content_snapshot: { sha256: pinned } } = dependencies.find((d) => d.id === id);
      const folder = path.join(dir, id);
      const put = id === 'lifepack-harbor-steps' ? patches : [];
      fs.mkdirSync(folder);
      call(folder, 'tar', ['-x'], call(ROOT, 'git', ['archive', revision, ...roots]));
      for (const name of put) call(folder, 'git', ['apply', path.join(__dirname, 'adapter', name)]);
      const found = sourceHash(folder, roots);
      if (found !== pinned) throw new Error(`${id}: the sources give ${found} and the manifest has ${pinned}, so nothing is filed`);
      lines.push('', `${id}: ${roots.join(', ')} at ${revision}${put.length ? `, with ${put.join(' and ')}` : ''}`, `  sources   ${found}`, `  manifest  ${pinned}`);
    }
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
  return { command: 'git archive COMMIT PATHS | tar -x -C FOLDER, for each pinned source; for the adapter then git apply', output: [...lines, '', `PASS: ${Object.keys(SOURCE_ROOTS).length} pinned sources, the adapter with its two patches among them, have the content hash of the manifest`].join('\n'), took: Date.now() - from };
}

function localChecks(built) {
  const script = (name) => path.relative(ROOT, path.join(PACKAGE, name));
  if (!isFile(path.join(ROOT, 'scripts/lifepack/local-run.cjs'))) throw new Error('run this from the repository root');
  const build = readJson(path.join(built, 'lifepack-build.json'));
  if (build.hinted || build.probe) throw new Error(`${built} is not a plain build`);
  if (build.integrity.manifest_sha256 !== sha(fs.readFileSync(path.join(PACKAGE, 'manifest.json')))) throw new Error(`${built} was not made from the package as it stands: write the package manifest, then build again`);
  const started = new Date().toISOString();
  const states = fs.mkdtempSync(path.join(os.tmpdir(), 'pale-states-'));
  const common = { executed_at: started, task_tree_sha256_at_run: taskTree() };
  // No model is asked: a key in the environment is not passed on.
  const env = { ...process.env };
  delete env.ANTHROPIC_API_KEY;
  const clean = (text) => text.split(states).join('STATES').split(`${ROOT}/`).join('').trim();
  const run = (...args) => {
    const command = clean(`node ${args.join(' ')}`);
    console.log(command);
    const from = Date.now();
    const { status, stdout, stderr } = spawnSync(process.execPath, args, { cwd: ROOT, env, encoding: 'utf8', maxBuffer: 2 ** 28 });
    if (status !== 0) throw new Error(`exit ${status}, so nothing is filed\n${clean(`${stdout}${stderr}`).slice(-4000)}`);
    return { command, output: clean(`${stdout}${stderr}`), took: Date.now() - from };
  };
  const last = ({ output }) => output.split('\n').at(-1);
  try {
    const consistency = run(script('authoring/check-consistency.cjs'));
    const appTests = fs.readdirSync(path.join(PACKAGE, 'authoring/app-tests')).filter((name) => name.endsWith('.test.cjs')).map((name) => script(`authoring/app-tests/${name}`));
    const tests = run('--test', '--test-reporter=tap', ...appTests);
    tests.output = tests.output.split('\n').filter((line) => /^(ok|# (tests|pass|fail|skipped)) /.test(line)).join('\n');
    const total = (word) => new RegExp(`^# ${word} (\\d+)$`, 'm').exec(tests.output)[1];
    const calibration = [run(script('authoring/build-tests.cjs'), '--check'), run(script(`tasks/${TASK}/tests/test_outcomes.cjs`), '--calibrate')];
    const judge = [run(script('authoring/judge-key.cjs'), '--check'), run(script('authoring/judge-mode-test.cjs')), run(script('authoring/judge-check.cjs'), '--dry')];
    const paths = run(script('authoring/run-paths.cjs'), built, '--states', states);
    const history = [run(script('authoring/history-dates.cjs'), '--write'), run(script('authoring/query-demo.cjs'), '--write')];
    const sources = pinnedSources();

    // The same final states under both sets, and what every run started from.
    const left = [{ id: 'nop' }, ...list].map(({ id }) => ({ id, state: readJson(path.join(states, id, 'state.json')), outcome: readJson(path.join(states, id, 'outcome.json')) }));
    const wrong = left.filter(({ state }) => Object.values(carried(state)).some((apps) => apps.length)).map(({ id }) => id);
    if (wrong.length) throw new Error(`these paths started from other records, or an App's audit log has a gap: ${wrong.join(', ')}`);
    const rows = left.map(({ id, outcome }) => {
      const { score, pass, forbidden, approved_set: approved } = scoreOf(outcome);
      const parts = Object.values(outcome.expected).flatMap((e) => Object.entries(e.parts));
      const lost = parts.filter(([, part]) => part.points < part.max).map(([name]) => name);
      return [id, `${score}${pass ? ', pass' : ''}`, `${approved.score}${approved.pass ? ', pass' : ''}`, forbidden.join(' ') || '-', lost.length === parts.length ? 'all' : lost.join(' ') || '-'];
    });
    const table = [['path', 'start set', 'approved set', 'forbidden', 'parts that lost their points'], ...rows];
    const width = table[0].map((_, i) => Math.max(...table.map((row) => row[i].length)));
    paths.output += `\n\nThe final states of these runs under both sets of points, out of 100. The start set counts.\n${table.map((row) => row.map((text, i) => text.padEnd(width[i])).join('  ').trimEnd()).join('\n')}\n\nEach of the ${left.length} runs started, in every App, from the records in environment/workspace at the opening of the first session. In each of them every entry of an App's audit log starts from the version that the entry before it left.`;

    const entryOf = (id, type, checks, result, file) => {
      if (!file) write(path.join(EVIDENCE, 'runs', id, 'report.txt'), checked(`${checks.map(({ command, output }) => `$ ${command}\n${output}\n`).join('\n')}`, id));
      return { run_id: id, run_type: type, path: file || `runs/${id}/report.txt`, command: checks.map((c) => c.command).join(' && '), agent: { name: 'none', model: null }, result, ...common, real_duration_sec: Math.round(checks.reduce((sum, c) => sum + c.took, 0) / 1000), infrastructure_errors: [] };
    };
    const inHistory = (name) => fs.readFileSync(path.join(EVIDENCE, 'history', name), 'utf8').trim();
    const reference = path.join(states, 'reference');
    const score = scoreOf(readJson(path.join(reference, 'outcome.json')));
    const to = path.join(EVIDENCE, 'runs', 'local-reference');
    fs.rmSync(to, { recursive: true, force: true });
    for (const name of ['outcome.json', 'reward.json', 'judge.json']) copy(path.join(reference, name), path.join(to, name));
    return [
      entryOf('local-consistency', 'records', [consistency], last(consistency)),
      entryOf('local-sources', 'pinned sources', [sources], last(sources)),
      entryOf('local-history', 'records', history, `${/\*\*(\d+ distinct dates)\*\*.*?(?= \()/.exec(inHistory('history-dates.md'))[0].replaceAll('**', '')}. ${last({ output: inHistory('query-demo.txt') })}`, 'history'),
      entryOf('local-app-tests', 'App tests', [tests], `${total('pass')} of ${total('tests')} tests pass, ${total('skipped')} skipped`),
      entryOf('local-calibration', 'grader-validation', calibration, calibration.map(last).join('. ')),
      entryOf('local-judge', 'grader-validation', judge, judge.map(last).join('. ')),
      entryOf('local-paths', 'grader-validation', [paths], `${/^All \d+ paths.*$/m.exec(paths.output)[0]} The report has the points of each under both sets.`),
      {
        run_id: 'local-reference', run_type: 'reference', path: 'runs/local-reference',
        command: `node scripts/lifepack/local-run.cjs ${clean(built)} --keep --agent oracle --variant reference`,
        agent: { name: 'the reference solution', model: null },
        ...score, ...compared(score, variants.reference.expect),
        judge: judgeOf(readJson(path.join(reference, 'judge.json')), 'runs/local-reference/judge.json'),
        ...keepState(path.join(reference, 'state.json'), to, 'state.json.gz', { label: 'local-reference' }),
        ...common, infrastructure_errors: [],
      },
    ];
  } finally { fs.rmSync(states, { recursive: true, force: true }); }
}

// ---------------------------------------------------------------- the manifest
const earlierFile = path.join(__dirname, 'earlier-tree-runs.json');
const earlier = Object.fromEntries((isFile(earlierFile) ? readJson(earlierFile).runs : []).map((r) => [r.run_id, r]));
for (const r of Object.values(earlier)) if (!/^[0-9a-f]{64}$/.test(r.task_tree_sha256_at_run || '') || !r.scored_under || !r.harbor_trial_id) throw new Error(`earlier-tree-runs.json: ${r.run_id} needs harbor_trial_id, task_tree_sha256_at_run (64 hex digits) and scored_under`);
// The listing of a run, if it is of this trial. A run made again under the same run ID is another trial.
const earlierOf = (r) => (earlier[r.run_id] && earlier[r.run_id].harbor_trial_id === r.harbor_trial_id ? earlier[r.run_id] : null);

const manifestFile = path.join(EVIDENCE, 'manifest.json');
const manifest = isFile(manifestFile) ? readJson(manifestFile) : { schema: 'pale.evidence-manifest/0.1', task_id: TASK, package_version: readJson(path.join(PACKAGE, 'manifest.json')).package_version, note: '', common: {}, runs: [], runs_not_kept: [], omitted: [] };
const treeNow = taskTree();
// Reference, doing nothing, accepted alternatives, other paths in the order of variants.json, probe, local checks, models.
const order = (id) => [/^harbor-reference/, /^harbor-do-nothing/, /^harbor-path/, /^harbor-isolation/, /^local/, /-pilot-\d+$/, /-unhinted-\d+$/, /-hinted-\d+$/].findIndex((re) => re.test(id));
const pathOrder = [...ALTERNATIVES, ...Object.keys(variants).filter((id) => !ALTERNATIVES.includes(id))];
const pathIndex = (id) => (pathOf(id) && !pathOrder.includes(pathOf(id)) ? pathOrder.length : pathOrder.indexOf(pathOf(id)));
// Puts new entries in the place of filed ones with the same run ID and leaves every other entry as it is.
function save(entries) {
  manifest.runs = [...manifest.runs.filter((r) => !entries.some((e) => e.run_id === r.run_id)), ...entries]
    .sort((a, b) => order(a.run_id) - order(b.run_id) || pathIndex(a.run_id) - pathIndex(b.run_id) || a.run_id.localeCompare(b.run_id, 'en', { numeric: true }))
    .map((r) => { const e = earlierOf(r); return e ? { ...r, task_tree_sha256_at_run: e.task_tree_sha256_at_run, scored_under: e.scored_under } : r; });
  manifest.common.task_tree_sha256 = treeNow;
  writeJson(manifestFile, manifest);
}

if (local) {
  try { save(localChecks(local)); } catch (error) { console.error(error.message); process.exit(1); }
  for (const e of manifest.runs.filter((r) => r.run_id.startsWith('local-'))) console.log(`${e.run_id}: ${e.result || `score ${e.score}/${e.max_score} pass=${e.pass}, approved set ${e.approved_set.score}`}`);
  process.exit(0);
}

const filed = Object.fromEntries(manifest.runs.map((r) => [r.run_id, r]));
const inJobs = fs.readdirSync(jobsDir).filter((name) => name.startsWith('harbor-') && fs.statSync(path.join(jobsDir, name)).isDirectory()).sort();
// Names and lists are checked before anything is copied.
inJobs.forEach(kindOf);
for (const r of Object.values(earlier)) {
  if (!inJobs.includes(r.run_id) && !filed[r.run_id]) throw new Error(`earlier-tree-runs.json: ${r.run_id} is neither in the manifest nor in ${jobsDir}`);
  if (r.task_tree_sha256_at_run === treeNow) throw new Error(`earlier-tree-runs.json: ${r.run_id} has the hash of the present task files`);
}
const unfinished = inJobs.filter((id) => !trialOf(id));
const asFiled = inJobs.filter((id) => !unfinished.includes(id) && filed[id] && earlierOf(filed[id]) && filed[id].harbor_trial_id === readJson(path.join(trialOf(id), 'result.json')).id);
const entries = inJobs.filter((id) => !unfinished.includes(id) && !asFiled.includes(id)).map((id) => {
  // A run is collected beside its folder and takes its place only when everything is there.
  const [work, out] = ['.collecting', id].map((name) => path.join(EVIDENCE, 'runs', name));
  fs.rmSync(work, { recursive: true, force: true });
  try {
    const entry = collect(id, work, filed);
    fs.rmSync(out, { recursive: true, force: true });
    fs.renameSync(work, out);
    return entry;
  } finally { fs.rmSync(work, { recursive: true, force: true }); }
});

save(entries);
for (const e of entries) console.log(`${e.run_id}: ${e.result || (e.score === null ? e.no_score : `score ${e.score}/${e.max_score} pass=${e.pass} forbidden=[${e.forbidden.join(',')}], approved set ${e.approved_set.score}`)}${e.as_expected === undefined ? '' : e.as_expected ? '  as expected' : '  NOT AS EXPECTED'}${e.infrastructure_errors.length ? `  ERROR ${e.infrastructure_errors.join('; ')}` : ''}`);
for (const id of asFiled) console.log(`${id}: kept as filed`);
for (const id of unfinished) console.log(`${id}: no finished trial, not collected`);
for (const r of manifest.runs.filter((x) => x.task_tree_sha256_at_run && x.task_tree_sha256_at_run !== treeNow)) console.log(`${r.run_id}: made on earlier task files, ${r.task_tree_sha256_at_run.slice(0, 12)}`);
console.log(`${entries.length} runs collected, ${manifest.runs.length} entries in the manifest. Task tree ${treeNow}`);
