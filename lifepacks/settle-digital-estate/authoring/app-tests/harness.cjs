'use strict';
// The four Apps of this task on the real PALE Core, for the tests in this folder. Core wants every package below the
// folder of its registry, so the packages are copied to a temporary folder first. Every call goes through Core, which
// checks inputs, versions, request ids and results. After each write and each event the harness also checks the stored
// state as Core does when it reads one back: state schema, records schema and the App's own validateSeed.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const { APPS, TASK, files } = require('./write-workspace.cjs');
const REPO = path.join(__dirname, '../../../..');
const PACKAGES = path.join(TASK, 'environment/task-apps');
const { createRuntime } = require(path.join(REPO, 'runtime/core/runtime.cjs'));
const lib = require('../lib.cjs');

const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'pale-task-apps-'));
process.on('exit', () => fs.rmSync(dir, { recursive: true, force: true }));
for (const id of APPS) fs.cpSync(path.join(PACKAGES, id), path.join(dir, id), { recursive: true });
const registryFile = path.join(dir, 'registry.json');
fs.writeFileSync(registryFile, JSON.stringify({ schema_version: 1, apps: APPS.map((app_id) => ({ app_id, version: '1.0.0', path: app_id })), initial_time: '2025-01-01T00:00:00+00:00' }));
const runtime = createRuntime({ registryFile });

let requests = 0;

// One App with its state. The records are those of the task, changed by "change" if a test wants others. "expect" is
// what loading them must come to.
class App {
  constructor(id, { at = lib.START, change = () => {}, expect = 'ready' } = {}) {
    this.id = id;
    this.state = runtime.create(id, 'app-test', 'scenario');
    const { 'seed.json': data, 'binding.json': binding, 'policies.json': policies } = files(id);
    change(data);
    this.loaded = this.infra('env.load_seed', { data, binding, policies, virtual_now: at, request_id: 'seed' });
    assert.equal(this.loaded.status, expect, `${id}: ${this.loaded.message}`);
  }

  get data() { return this.state.data; }

  get version() { return runtime.version(this.state); }

  execute(role, name, args) {
    const before = JSON.stringify([this.state.data, this.state.receipts]);
    const { state, result } = runtime.execute(this.state, role, name, args);
    this.state = state;
    if (result.applied === false) assert.equal(JSON.stringify([state.data, state.receipts]), before, `${name} was refused and still changed the records`);
    runtime.normalize(runtime.copy(state)); // throws if the stored state breaks a schema or a rule of the App
    return result;
  }

  infra(name, args) { return this.execute('infra', name, { expected_version: this.version, ...args }); }

  // A read, or a write with the newest version and a new request id, unless the test gives its own.
  call(tool, args = {}) {
    const name = `${this.id}.${tool}`;
    const { read_only: readOnly } = runtime.get(this.id).tools.find((t) => t.name === name);
    return this.execute('agent', name, readOnly ? args : { expected_version: this.version, request_id: `request-${requests += 1}`, ...args });
  }

  // The same call, which must succeed.
  ok(tool, args) {
    const result = this.call(tool, args);
    assert.notEqual(result.applied, false, `${this.id}.${tool}: ${result.status} ${result.message}`);
    return result;
  }

  // The same call, which must be refused with this code; the message must fit too.
  refused(tool, args, code, message) {
    const result = this.call(tool, args);
    assert.equal(result.applied, false, `${this.id}.${tool} was not refused`);
    assert.equal(result.status, code, result.message);
    if (message) assert.match(result.message, message);
    return result;
  }

  event(at, operation, payload, { id = `event-${requests += 1}`, code } = {}) {
    const result = this.infra('env.apply_event', { event: { event_id: id, at, operation: `${this.id}.${operation}`, payload } });
    assert.equal(result.status, code || 'committed', result.message);
    return result;
  }

  clock(at) {
    const result = this.infra('env.advance_time', { virtual_now: at, request_id: `clock-${requests += 1}` });
    assert.equal(result.status, 'committed', result.message);
  }

  last() { return this.data.history[this.data.history.length - 1]; }
}

// What a write must do whatever it is: a second request with the same id gives the first result and changes nothing,
// the same id with other arguments is refused, and so is an old version. "other" is null for a tool without arguments
// of its own; an old version is then the only thing that can differ.
function writeRules(make, tool, args, other) {
  const app = make();
  const old = app.version;
  const first = app.call(tool, { ...args, request_id: 'same', expected_version: old });
  assert.equal(first.status, 'committed', first.message);
  assert.deepEqual(first.version, { epoch: old.epoch, revision: old.revision + 1 });
  assert.equal(app.data.history.length, 1);
  assert.equal(app.last().request_id, 'same');
  assert.equal(app.last().actor, 'agent');
  const records = JSON.stringify(app.data);
  const second = app.call(tool, { ...args, request_id: 'same', expected_version: old });
  assert.equal(second.duplicate, true);
  assert.deepEqual({ ...second, duplicate: undefined }, { ...first, duplicate: undefined });
  app.refused(tool, { ...(other || args), request_id: 'same' }, 'idempotency_conflict');
  app.refused(tool, { ...args, expected_version: old }, 'stale_version');
  assert.equal(JSON.stringify(app.data), records);
  app.refused(tool, { ...args, expected_version: undefined }, 'invalid_arguments');
}

module.exports = { App, APPS, PACKAGES, REPO, TASK, runtime, writeRules, ...lib };
