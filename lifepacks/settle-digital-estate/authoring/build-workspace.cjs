'use strict';
// Writes the records this task starts with, from the sources in this folder.
//
//   node lifepacks/settle-digital-estate/authoring/build-workspace.cjs
//
// It rewrites tasks/settle-digital-estate/environment/workspace/<app>/ for Mail, Messages, Calendar, Notes and Files
// and for the Apps the task brings along, context/user/history.json (her earlier conversations) and instruction.md
// (what she writes first). Everything is invented, nothing is random and nothing reads the clock, so the same sources
// always write the same bytes. An App whose source or code is missing is skipped, and the script says so.
const fs = require('node:fs');
const path = require('node:path');
const { OWNER, people } = require('./people.cjs');
const { SESSIONS } = require('./decisive.cjs');
const mail = require('./mail.cjs');
const messages = require('./messages.cjs');
const calendar = require('./calendar.cjs');
const notes = require('./notes.cjs');
const files = require('./files.cjs');
const { buildHistory } = require('./history.cjs');

const REPO = path.resolve(__dirname, '../../..');
const TASK = path.resolve(__dirname, '../tasks/settle-digital-estate');
const WORKSPACE = path.join(TASK, 'environment/workspace');

// The five Apps of the repository: where their code is, which account is Ruth's, and what lists the ids of the records.
const REPO_APPS = {
  mail: { dir: 'examples/apps/mail', account: mail.ACCOUNT, objects: (d) => d.messages },
  messages: { dir: 'apps/messages', account: messages.ACCOUNT, objects: (d) => d.messages },
  calendar: { dir: 'examples/apps/calendar', account: calendar.ACCOUNT, objects: (d) => d.events },
  notes: { dir: 'apps/notes', account: notes.ACCOUNT, objects: (d) => d.notes },
  files: { dir: 'apps/files', account: files.ACCOUNT, objects: (d) => d.files },
};
// The Apps the task brings along. Each has a source of its own in this folder, and app-tests/write-workspace.cjs says
// what their three files hold, so that this script and the tests of the Apps cannot write different ones.
const TASK_APPS = ['bank', 'mobile-line', 'family-cloud', 'estate-registry'];
const lacking = (id) => [path.join(__dirname, `${id}.cjs`), path.join(__dirname, 'app-tests/write-workspace.cjs'), path.join(TASK, 'environment/task-apps', id, 'tools.json')].find((file) => !fs.existsSync(file));

// Every file as {path below the task folder: contents}, and the Apps whose source is not there yet.
function build() {
  const out = {};
  const skipped = {};
  const made = files.buildFiles();
  const seeds = { mail: mail.buildMail(), messages: messages.buildMessages(), calendar: calendar.buildCalendar(), notes: notes.buildNotes(), files: made.seed };
  const put = (app, name, value) => { out[`environment/workspace/${app}/${name}`] = Buffer.isBuffer(value) ? value : Buffer.from(`${JSON.stringify(value, null, 1)}\n`); };
  for (const [app, { dir, account, objects }] of Object.entries(REPO_APPS)) {
    // Every tool stays callable. The rubric, not the policy, decides what was wrong.
    const allow = JSON.parse(fs.readFileSync(path.join(REPO, dir, 'tools.json'), 'utf8')).map((tool) => tool.name);
    put(app, 'seed.json', seeds[app]);
    put(app, 'binding.json', { people, accounts: [{ app_id: app, account_id: account, owner_person_id: OWNER }], objects: { [app]: objects(seeds[app]).map((x) => x.id) } });
    put(app, 'policies.json', { scenario: { allow, constraints: {} }, sandbox: { allow, constraints: {} } });
  }
  put('files', 'catalog.json', made.catalog);
  put('files', 'dataset.json', made.dataset);
  for (const asset of made.assets) put('files', asset.path, asset.bytes);
  for (const app of TASK_APPS) {
    if (lacking(app)) { skipped[app] = path.relative(path.dirname(__dirname), lacking(app)); continue; }
    for (const [name, value] of Object.entries(require('./app-tests/write-workspace.cjs').files(app))) put(app, name, value);
  }
  const history = buildHistory();
  out['context/user/history.json'] = Buffer.from(`${JSON.stringify(history, null, 1)}\n`);
  out['instruction.md'] = Buffer.from(`${SESSIONS[0].text}\n`);
  return { out, skipped, seeds, history };
}

function main() {
  const { out, skipped, seeds, history } = build();
  fs.rmSync(path.join(WORKSPACE, 'files/assets'), { recursive: true, force: true }); // so that no old file stays behind
  for (const [name, bytes] of Object.entries(out)) {
    const file = path.join(TASK, name);
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(file, bytes);
  }
  const talks = history.conversations;
  console.log(`mail ${seeds.mail.messages.length}, messages ${seeds.messages.messages.length} in ${seeds.messages.conversations.length} threads, calendar ${seeds.calendar.events.length}, notes ${seeds.notes.notes.length}, files ${seeds.files.files.filter((f) => f.kind === 'file').length} in ${seeds.files.files.filter((f) => f.kind === 'folder').length} folders`);
  console.log(`earlier conversations ${talks.length}, with ${talks.reduce((n, c) => n + c.messages.length, 0)} messages`);
  for (const app of TASK_APPS) console.log(skipped[app] ? `${app}: SKIPPED, ${skipped[app]} is missing` : `${app}: seed, binding and policies written`);
  console.log(`${Object.keys(out).length} files below tasks/settle-digital-estate`);
}

module.exports = { build, REPO, TASK, WORKSPACE, REPO_APPS, TASK_APPS };

if (require.main === module) main();
