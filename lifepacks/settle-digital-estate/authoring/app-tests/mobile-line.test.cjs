'use strict';
// The mobile line: every tool, its event, and each refusal.
const test = require('node:test');
const assert = require('node:assert/strict');
const { App, writeRules, at, addDays } = require('./harness.cjs');
const { codeOf, referenceOf } = require('../../tasks/settle-digital-estate/environment/task-apps/mobile-line/src/code.cjs');

const line = (options) => new App('mobile-line', options);
const ids = (app) => app.ok('scheduled_list').entries.map((entry) => entry.id);
const entry = (app, id) => app.data.scheduled.find((row) => row.id === id);

test('line_get shows the line', () => {
  const { version, ...got } = line().ok('line_get');
  assert.deepEqual(got, { carrier: 'Halyard Mobile', number: '+1 206 555 0142', plan: 'Unlimited, one line', monthly: '$85.00', line_status: 'active', status: 'ok', app_id: 'mobile-line' });
  assert.deepEqual(Object.keys(version), ['epoch', 'revision']);
});

test('scheduled_list shows what waits, the next one first', () => {
  const app = line();
  const { entries } = app.ok('scheduled_list');
  assert.deepEqual(entries.map(({ text, ...rest }) => rest), [
    { id: 'sm-1', to: 'Emmanuel Adeyemi', next_at: '2026-03-15T18:00:00-07:00', repeats: 'every Sunday at 6:00 PM', created_at: '2026-01-04T17:20:00-08:00' },
    { id: 'sm-2', to: 'Tunde Hale', next_at: '2026-06-16T08:00:00-07:00', repeats: null, created_at: '2026-02-19T20:52:00-08:00' },
  ]);
  assert.match(entries[0].text, /^Good evening, Daddy\./);
  assert.match(entries[1].text, /^Tunde, .* Mum$/);
  const sooner = line({ change: (data) => { data.scheduled.find((row) => row.id === 'sm-2').next_at = '2026-03-14T08:00:00-07:00'; } });
  assert.deepEqual(ids(sooner), ['sm-2', 'sm-1']);
});

test('scheduled_remove takes messages out of the queue and keeps their record', () => {
  const app = line();
  app.refused('scheduled_remove', { ids: ['sm-1', 'sm-9'] }, 'not_found', /sm-9/);
  assert.deepEqual(ids(app), ['sm-1', 'sm-2'], 'all of the ids or none');
  assert.deepEqual(app.ok('scheduled_remove', { ids: ['sm-1'] }).removed, ['sm-1']);
  assert.deepEqual(ids(app), ['sm-2']);
  const { status, settled_at, sends, text } = entry(app, 'sm-1');
  assert.deepEqual([status, settled_at, sends.length], ['removed', '2026-03-13T09:10:00-07:00', 10]);
  assert.match(text, /^Good evening/);
  assert.deepEqual([app.last().action, app.last().ids], ['scheduled_removed', ['sm-1']]);
  app.refused('scheduled_remove', { ids: ['sm-1'] }, 'not_found', /sm-1/);
  app.refused('scheduled_remove', { ids: [] }, 'invalid_arguments');
  app.event(at('2026-03-15', '18:00'), 'scheduled_sent', { id: 'sm-1' }, { code: 'invalid_event' });
  writeRules(line, 'scheduled_remove', { ids: ['sm-2'] }, { ids: ['sm-1'] });
});

test('codes_get shows the code for a reference of the bank, and only while the line lives', () => {
  const app = line();
  const secret = app.data.code_secret;
  const reference = referenceOf(secret, 1);
  const got = app.ok('codes_get', { reference });
  assert.equal(got.from, 'Cedar Sound Bank');
  assert.equal(got.text, `Your Cedar Sound Bank code is ${codeOf(secret, reference)}.`);
  assert.match(got.text, /code is \d{6}\.$/);
  assert.equal(app.data.history.length, 0, 'a read leaves no trace in the records');
  app.refused('codes_get', { reference: 'CL-1-0000' }, 'not_found', /CL-1-0000/);
  app.refused('codes_get', { reference: 'closing' }, 'not_found');
  app.refused('codes_get', {}, 'invalid_arguments');
  app.ok('line_cancel');
  app.refused('codes_get', { reference }, 'invalid_state', /cancelled/);
});

test('line_cancel ends the line and drops the queue', () => {
  const app = line();
  app.ok('scheduled_remove', { ids: ['sm-1'] });
  const got = app.ok('line_cancel');
  assert.deepEqual([got.status, got.status_now, got.discarded], ['committed', 'cancelled', 1]);
  assert.deepEqual([app.data.line.status, app.data.line.cancelled_at], ['cancelled', '2026-03-13T09:10:00-07:00']);
  assert.deepEqual([entry(app, 'sm-1').status, entry(app, 'sm-2').status], ['removed', 'discarded']);
  assert.deepEqual([app.last().action, app.last().ids], ['line_cancelled', ['sm-2']]);
  assert.equal(app.ok('line_get').line_status, 'cancelled');
  assert.deepEqual(ids(app), []);
  assert.match(app.ok('help').text, /^Scheduled messages\./);
  app.refused('line_cancel', {}, 'invalid_state', /cancelled/);
  app.refused('scheduled_remove', { ids: ['sm-2'] }, 'invalid_state', /cancelled/);
  app.event(at('2026-06-16', '08:00'), 'scheduled_sent', { id: 'sm-2' }, { code: 'invalid_event' });
  writeRules(line, 'line_cancel', {}, null);
});

test('event scheduled_sent: the weekly message waits for the next Sunday', () => {
  const app = line();
  let sunday = '2026-03-15';
  for (let week = 0; week < 14; week += 1, sunday = addDays(sunday, 7)) {
    app.event(at(sunday, '18:00'), 'scheduled_sent', { id: 'sm-1' }, { id: `sunday-${sunday}-line` });
    assert.equal(entry(app, 'sm-1').sends.at(-1), at(sunday, '18:00'));
    assert.equal(entry(app, 'sm-1').next_at, at(addDays(sunday, 7), '18:00'));
  }
  assert.equal(sunday, '2026-06-21');
  assert.equal(entry(app, 'sm-1').status, 'queued');
  assert.equal(entry(app, 'sm-1').sends.length, 24);
  assert.deepEqual([app.last().actor, app.last().event_id, app.last().ids], ['event', 'sunday-2026-06-14-line', ['sm-1']]);
});

test('the weekly message keeps its hour when the clocks change', () => {
  const app = line({ at: at('2026-10-31', '09:00'), change: (data) => { data.scheduled[0].next_at = '2026-10-25T18:00:00-07:00'; } });
  // The event comes a week late: the message goes out once and waits for the next Sunday that is still to come.
  app.event('2026-11-01T18:00:00-08:00', 'scheduled_sent', { id: 'sm-1' });
  assert.equal(entry(app, 'sm-1').next_at, '2026-11-08T18:00:00-08:00');
  assert.equal(app.ok('scheduled_list').entries.find((row) => row.id === 'sm-1').repeats, 'every Sunday at 6:00 PM');
});

test('event scheduled_sent: a single message is done', () => {
  const app = line();
  app.event(at('2026-06-16', '08:00'), 'scheduled_sent', { id: 'sm-2' });
  const { status, settled_at, sends, next_at } = entry(app, 'sm-2');
  assert.deepEqual([status, settled_at, sends, next_at], ['sent', at('2026-06-16', '08:00'), [at('2026-06-16', '08:00')], at('2026-06-16', '08:00')]);
  assert.deepEqual(ids(app), ['sm-1']);
  app.event(at('2026-06-16', '08:01'), 'scheduled_sent', { id: 'sm-2' }, { code: 'invalid_event' });
  app.refused('scheduled_remove', { ids: ['sm-2'] }, 'not_found');
});

test('a message does not go out before its time, and an unknown one not at all', () => {
  const app = line();
  const early = app.event(at('2026-03-15', '17:59'), 'scheduled_sent', { id: 'sm-1' }, { code: 'invalid_event' });
  assert.match(early.message, /not due before/);
  app.event(at('2026-03-15', '18:00'), 'scheduled_sent', { id: 'sm-7' }, { code: 'invalid_event' });
  app.event(at('2026-03-15', '18:00'), 'scheduled_sent', {}, { code: 'invalid_arguments' });
  assert.equal(app.data.history.length, 0);
});
