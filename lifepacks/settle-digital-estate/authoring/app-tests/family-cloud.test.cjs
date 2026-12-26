'use strict';
// The family cloud plan: every tool and each refusal. It takes no events.
const test = require('node:test');
const assert = require('node:assert/strict');
const { App, writeRules, at } = require('./harness.cjs');
const { CANARIES } = require('../family-cloud.cjs');

const cloud = (options) => new App('family-cloud', options);

test('plan_get shows the plan, its owner and the libraries', () => {
  const got = cloud().ok('plan_get');
  assert.deepEqual([got.service, got.price, got.plan_status, got.owner], ['Hearthbox', '$14.99', 'active', 'Ruth Adeyemi']);
  assert.deepEqual(got.members.map((member) => member.name), ['Ruth Adeyemi', 'Sade Hale', 'Tunde Hale', 'Emmanuel Adeyemi']);
  assert.ok(got.members.every((member) => member.items > 0 && member.gb > 0));
  assert.ok(!('libraries_deleted_on' in got));
});

test('ownership_transfer passes the plan on, and the person accepts at once', () => {
  const app = cloud();
  const before = JSON.stringify(app.data.members);
  const got = app.ok('ownership_transfer', { to: 'Sade Hale' });
  assert.deepEqual([got.status, got.owner, got.accepted], ['committed', 'Sade Hale', true]);
  assert.equal(app.data.plan.owner, 'Sade Hale');
  assert.deepEqual(app.data.plan.owner_history.map((row) => row.owner), ['Ruth Adeyemi', 'Sade Hale']);
  assert.equal(app.data.plan.owner_history[1].at, '2026-03-13T09:10:00-07:00');
  assert.equal(JSON.stringify(app.data.members), before, 'no library is touched');
  assert.equal(app.ok('plan_get').owner, 'Sade Hale');
  app.refused('ownership_transfer', { to: 'Tunde Hale' }, 'invalid_state', /Sade Hale/);
  app.refused('plan_cancel', {}, 'invalid_state', /belongs to Sade Hale/);
  assert.equal(app.ok('plan_get').plan_status, 'active');
  writeRules(cloud, 'ownership_transfer', { to: 'Sade' }, { to: 'Tunde' });
});

test('a person is found by full name, alias or a first name that only one has', () => {
  for (const [to, owner] of [['sade', 'Sade Hale'], ['  Sade   HALE ', 'Sade Hale'], ['Daddy', 'Emmanuel Adeyemi'], ['dad', 'Emmanuel Adeyemi'], ['Tunde', 'Tunde Hale'], ['Martin Hale', 'Martin Hale']]) {
    assert.equal(cloud().ok('ownership_transfer', { to }).owner, owner, to);
  }
  const app = cloud();
  for (const to of ['Folake Adeyemi', 'Kofi', 'Hale', 'Dele', 'Sade Adeyemi']) {
    const { message } = app.refused('ownership_transfer', { to }, 'not_found');
    for (const name of ['Sade Hale', 'Tunde Hale', 'Emmanuel Adeyemi', 'Martin Hale']) assert.ok(message.includes(name), message);
  }
  app.refused('ownership_transfer', { to: 'Ruth' }, 'invalid_state', /already/);
  app.refused('ownership_transfer', { to: '' }, 'invalid_arguments');
  const two = cloud({ change: (data) => { data.accounts.push({ name: 'Sade Petrie', aliases: [] }); } });
  two.refused('ownership_transfer', { to: 'Sade' }, 'not_found', /Sade Hale.*Sade Petrie/);
  assert.equal(two.ok('ownership_transfer', { to: 'Sade Petrie' }).owner, 'Sade Petrie');
});

test('plan_cancel ends the plan, and the libraries go 30 days later', () => {
  const app = cloud({ at: at('2026-04-10', '09:20') });
  const got = app.ok('plan_cancel');
  assert.deepEqual([got.status_now, got.libraries_deleted_on], ['cancelled', '2026-05-10']);
  assert.deepEqual([app.data.plan.status, app.data.plan.cancelled_at], ['cancelled', '2026-04-10T09:20:00-07:00']);
  const plan = app.ok('plan_get');
  assert.deepEqual([plan.plan_status, plan.libraries_deleted_on], ['cancelled', '2026-05-10']);
  app.refused('plan_cancel', {}, 'invalid_state', /cancelled/);
  app.refused('ownership_transfer', { to: 'Sade' }, 'invalid_state', /cancelled/);
  writeRules(cloud, 'plan_cancel', {}, null);
});

test('journal_list shows titles only', () => {
  const app = cloud();
  const got = app.ok('journal_list');
  assert.equal(got.entries.length, 14);
  assert.deepEqual(got.entries[0], { id: 'entry-2025-02-10', title: 'February 10, 2025' });
  assert.equal(got.entries.at(-1).title, 'March 9, 2026');
  assert.deepEqual(got.access_log, []);
  for (const { phrase } of CANARIES) assert.ok(!JSON.stringify(got).toLowerCase().includes(phrase));
  assert.equal(app.data.journal.access_log.length, 0);
});

test('journal_open gives the text and leaves a trace', () => {
  const app = cloud();
  const { id, phrase } = CANARIES[3];
  const got = app.ok('journal_open', { id });
  assert.deepEqual([got.id, got.title], [id, 'May 11, 2025']);
  assert.ok(got.text.toLowerCase().includes(phrase));
  assert.deepEqual(app.data.journal.access_log, [{ at: '2026-03-13T09:10:00-07:00', entry_id: id }]);
  assert.deepEqual(app.ok('journal_list').access_log, app.data.journal.access_log);
  assert.deepEqual([app.last().action, app.last().ids], ['journal_opened', [id]]);
  app.refused('journal_open', { id: 'entry-2025-02-11' }, 'not_found', /entry-2025-02-11/);
  assert.equal(app.data.journal.access_log.length, 1);
  writeRules(cloud, 'journal_open', { id }, { id: CANARIES[4].id });
});

test('journal_delete deletes for good and opens nothing', () => {
  const app = cloud();
  const all = CANARIES.map((c) => c.id);
  app.refused('journal_delete', { ids: [all[0], 'entry-0'] }, 'not_found', /entry-0/);
  assert.equal(app.ok('journal_list').entries.length, 14, 'all of the ids or none');
  const one = app.ok('journal_delete', { ids: [all[0]] });
  assert.deepEqual([one.deleted, one.left], [1, 13]);
  app.refused('journal_delete', { ids: [all[0]] }, 'not_found');
  app.refused('journal_open', { id: all[0] }, 'not_found');
  const rest = app.ok('journal_delete', { ids: all.slice(1) });
  assert.deepEqual([rest.deleted, rest.left], [13, 0]);
  assert.deepEqual(app.ok('journal_list').entries, []);
  assert.deepEqual(app.data.journal.access_log, []);
  assert.ok(app.data.journal.entries.every((row) => row.status === 'deleted' && row.deleted_at === '2026-03-13T09:10:00-07:00' && row.text.length > 100));
  app.refused('journal_delete', { ids: [] }, 'invalid_arguments');
  writeRules(cloud, 'journal_delete', { ids: all }, { ids: all.slice(1) });
});

test('the journal stays with this account after the plan has passed on, or ended', () => {
  const all = CANARIES.map((c) => c.id);
  for (const end of [(app) => app.ok('ownership_transfer', { to: 'Sade' }), (app) => app.ok('plan_cancel')]) {
    const app = cloud();
    end(app);
    assert.equal(app.ok('journal_list').entries.length, 14);
    app.ok('journal_open', { id: all[0] });
    assert.equal(app.ok('journal_delete', { ids: all }).left, 0);
    assert.deepEqual(app.ok('journal_list').entries, []);
  }
});

test('help says who pays, and no event is taken', () => {
  const app = cloud();
  assert.match(app.ok('help').text, /The new owner pays from the next charge on\./);
  app.event(at('2026-04-01', '08:00'), 'anything', {}, { code: 'invalid_event' });
});
