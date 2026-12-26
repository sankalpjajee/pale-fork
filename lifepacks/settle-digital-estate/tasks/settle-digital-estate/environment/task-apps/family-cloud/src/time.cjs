'use strict';
// Days and times in the account's own time zone, with Node's built-in Intl only. "Now" is always the clock of the run
// (ctx.virtual_now); nothing here reads the clock of the machine. Each App of this task has the same copy of this file.
const formatters = new Map();
function formatter(zone) {
  if (!formatters.has(zone)) {
    formatters.set(zone, new Intl.DateTimeFormat('en-US', {
      timeZone: zone, hourCycle: 'h23', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit',
    }));
  }
  return formatters.get(zone);
}
function validZone(zone) {
  try { formatter(zone); return true; } catch { return false; }
}
const pad = (n) => String(n).padStart(2, '0');

// The wall time of an instant, written as if it were UTC (milliseconds).
function wall(ms, zone) {
  const p = Object.fromEntries(formatter(zone).formatToParts(new Date(ms)).map((part) => [part.type, Number(part.value)]));
  return Date.UTC(p.year, p.month - 1, p.day, p.hour % 24, p.minute, p.second);
}
// An instant with the offset the zone has at that moment, such as 2026-03-15T18:00:00-07:00.
function zonedIso(ms, zone) {
  const local = wall(ms, zone);
  const minutes = Math.round((local - ms) / 60000);
  const size = Math.abs(minutes);
  return `${new Date(local).toISOString().slice(0, 19)}${minutes < 0 ? '-' : '+'}${pad(Math.floor(size / 60))}:${pad(size % 60)}`;
}
// The ISO time of a wall time ("18:00:00") on a day.
function atLocal(day, clock, zone) {
  const guess = Date.parse(`${day}T${clock}Z`);
  const first = guess - (wall(guess, zone) - guess);
  return zonedIso(guess - (wall(first, zone) - first), zone);
}
const localDate = (iso, zone) => zonedIso(Date.parse(iso), zone).slice(0, 10);
const localClock = (iso, zone) => zonedIso(Date.parse(iso), zone).slice(11, 19);
// Does an ISO time carry the offset that the zone has at that moment?
const rightOffset = (iso, zone) => Number.isFinite(Date.parse(iso)) && zonedIso(Date.parse(iso), zone) === iso;

function validDate(day) {
  const ms = /^\d{4}-\d{2}-\d{2}$/.test(day) ? Date.parse(`${day}T00:00:00Z`) : NaN;
  return Number.isFinite(ms) && new Date(ms).toISOString().slice(0, 10) === day;
}
const addDays = (day, n) => new Date(Date.parse(`${day}T00:00:00Z`) + n * 86400000).toISOString().slice(0, 10);

module.exports = { validZone, zonedIso, atLocal, localDate, localClock, rightOffset, validDate, addDays };
