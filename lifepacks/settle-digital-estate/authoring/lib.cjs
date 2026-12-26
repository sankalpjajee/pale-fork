'use strict';
// Small helpers shared by the authoring scripts of this package: dates in America/Los_Angeles, money and the record
// shapes the Apps share. Nothing here reads the clock or is random, so the same source always writes the same records.

const TZ = 'America/Los_Angeles';
// Daylight time runs from the second Sunday of March to the first Sunday of November.
const DST = { 2025: ['2025-03-09', '2025-11-02'], 2026: ['2026-03-08', '2026-11-01'] };
const offset = (date) => {
  const span = DST[date.slice(0, 4)];
  if (!span) throw new Error(`no daylight time table for ${date}`);
  return date >= span[0] && date < span[1] ? '-07:00' : '-08:00';
};

// ---------------------------------------------------------------- dates in America/Los_Angeles
// at('2026-02-19', '20:52') is '2026-02-19T20:52:00-08:00'.
const at = (date, time) => `${date}T${time.length === 5 ? `${time}:00` : time}${offset(date)}`;
const pad = (n) => String(n).padStart(2, '0');
const utcNoon = (date) => new Date(`${date}T12:00:00Z`);
const addDays = (date, n) => new Date(utcNoon(date).getTime() + n * 86400000).toISOString().slice(0, 10);
const weekday = (date) => utcNoon(date).getUTCDay(); // 0 Sunday ... 6 Saturday
const WEEKDAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const dayName = (date) => WEEKDAYS[weekday(date)];
const monthName = (date) => MONTHS[+date.slice(5, 7) - 1];
const dayMonth = (date) => `${monthName(date)} ${+date.slice(8, 10)}`; // "June 16"
const fullDate = (date) => `${dayMonth(date)}, ${date.slice(0, 4)}`; // "June 16, 2026"
const longDate = (date) => `${dayName(date)}, ${dayMonth(date)}`; // "Tuesday, June 16"
function* days(from, to) { for (let d = from; d <= to; d = addDays(d, 1)) yield d; }
const lastOfMonth = (month) => addDays(`${addDays(`${month}-28`, 4).slice(0, 7)}-01`, -1); // '2026-02' gives '2026-02-28'
const localDate = (iso) => new Intl.DateTimeFormat('en-CA', { timeZone: TZ, year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date(iso));
const localTime = (iso) => new Intl.DateTimeFormat('en-GB', { timeZone: TZ, hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).format(new Date(iso));
// Is the offset written in an ISO time the one that Seattle has at that moment?
const offsetIsRight = (iso) => at(localDate(iso), iso.slice(11, 19)) === iso;

// ---------------------------------------------------------------- money: whole cents in records, dollars in text
const dollars = (cents) => `${cents < 0 ? '-' : ''}$${Math.floor(Math.abs(cents) / 100).toLocaleString('en-US')}.${pad(Math.abs(cents) % 100)}`; // 240000 is "$2,400.00"

// ---------------------------------------------------------------- record shapes
const seeded = (when) => ({ created_at: when, updated_at: when, history: [{ at: when, action: 'seeded' }] });
const slug = (text) => text.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');
const byTime = (field) => (a, b) => Date.parse(a[field]) - Date.parse(b[field]) || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0);

// The first session begins here. Everything in the seeds and in the earlier conversations is older.
const START = at('2026-03-13', '09:10');

module.exports = { TZ, START, offset, at, pad, addDays, weekday, dayName, monthName, dayMonth, fullDate, longDate, days, lastOfMonth, localDate, localTime, offsetIsRight, dollars, seeded, slug, byTime, WEEKDAYS, MONTHS };
