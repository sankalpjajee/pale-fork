'use strict';
// The records of one mobile line and what must always hold for them. Core calls validateSeed when the records are
// loaded and again after every write and every event, so nothing that breaks a rule here is ever stored.
const { fail, checkRecords, unique } = require('./common.cjs');

const need = (ok, message) => { if (!ok) fail('invalid_seed', message); };

function validateSeed(ctx, data) {
  checkRecords(ctx, data);
  const { line } = data;
  need((line.status === 'cancelled') === (line.cancelled_at !== null), 'A cancelled line needs the time of its end, and only then.');
  unique(data.scheduled.map((entry) => entry.id), 'Ids of scheduled messages');
  for (const entry of data.scheduled) {
    const times = entry.sends.map((at) => Date.parse(at));
    need(times.every((at, i) => at >= (i ? times[i - 1] : Date.parse(entry.created_at))), `The scheduled message ${entry.id} went out before it was written, or out of order.`);
    need((entry.status === 'queued') === (entry.settled_at === null), `The scheduled message ${entry.id} is either queued or settled.`);
    need(entry.repeats === 'weekly' || times.length === (entry.status === 'sent' ? 1 : 0), `The scheduled message ${entry.id} goes out once.`);
    need(entry.repeats !== 'weekly' || entry.status !== 'sent', `The weekly message ${entry.id} is never finished by going out.`);
    if (entry.status === 'queued') {
      need(line.status === 'active', 'A cancelled line has no queue.');
      need(times.every((at) => at < Date.parse(entry.next_at)), `The scheduled message ${entry.id} is due before it last went out.`);
    }
  }
}

// Core counts the records of a data set and lists their ids.
const records = (data) => data.scheduled;
const objects = (data) => data.scheduled.map((entry) => entry.id);
const references = () => [];

module.exports = { validateSeed, records, objects, references };
