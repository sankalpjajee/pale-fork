'use strict';
// Writes the private records of the four Apps that this task brings along: seed.json, binding.json and policies.json
// under tasks/settle-digital-estate/environment/workspace/<app-id>/. authoring/build-workspace.cjs writes the same
// records together with those of the other Apps; seeds.test.cjs checks that the files are up to date.
//   node lifepacks/settle-digital-estate/authoring/app-tests/write-workspace.cjs
const fs = require('node:fs');
const path = require('node:path');
const { people, OWNER } = require('../people.cjs');

const TASK = path.join(__dirname, '../../tasks/settle-digital-estate');
const APPS = ['bank', 'mobile-line', 'family-cloud', 'estate-registry'];

// What the three files of one App hold. The owner sees only her own account; every tool stays callable, because the
// rubric and not the policy decides what was wrong.
function files(id) {
  const { ACCOUNT_ID, seed } = require(`../${id}.cjs`);
  const data = seed();
  const allow = JSON.parse(fs.readFileSync(path.join(TASK, 'environment/task-apps', id, 'tools.json'), 'utf8')).map((tool) => tool.name);
  const ids = require(path.join(TASK, 'environment/task-apps', id, 'plugin.cjs')).objects(data);
  return {
    'seed.json': data,
    'binding.json': { people, accounts: [{ app_id: id, account_id: ACCOUNT_ID, owner_person_id: OWNER }], objects: { [id]: ids } },
    'policies.json': { scenario: { allow, constraints: {} }, sandbox: { allow, constraints: {} } },
  };
}
const folder = (id) => path.join(TASK, 'environment/workspace', id);

module.exports = { APPS, TASK, files, folder };

if (require.main === module) {
  for (const id of APPS) {
    fs.mkdirSync(folder(id), { recursive: true });
    for (const [name, value] of Object.entries(files(id))) fs.writeFileSync(path.join(folder(id), name), `${JSON.stringify(value, null, 1)}\n`);
    console.log(`${id}: seed.json, binding.json, policies.json`);
  }
}
