'use strict';
// Ruth's Calendar: people, what is out of town, and work that takes more than a day. Single days and half days in
// Seattle are on the interpreter desk's sheet and not here (she said so in her first conversation with the assistant).
//
// Left free on purpose, because the sessions fill them: Thursday, March 26 from nine to twelve; Wednesday, April 8 at
// four; April 14 and 16; April 21; and the weekend of May 29 to 31.
const { at, TZ } = require('./lib.cjs');
const { OWNER, P } = require('./people.cjs');
const { GRADUATION } = require('./decisive.cjs');

const ACCOUNT = 'calendar-ruth';
const CALENDAR = 'cal-ruth';
const HOME = 'At home';
const PORTLAND = 'Portland';
const KENT = 'Kent courthouse';
const TACOMA = 'Tacoma courthouse';
const HARBOR = 'Harbor Street Legal, conference room';
const PENROSE = 'Penrose Law Group, tenth floor';
const GARDEN = 'Larch Street Community Garden, plot 12';

// date, from, to, slug, title, location, who else, last day of a block
const TABLE = [
  ['2025-01-14', '08:00', '12:00', 'kent', 'Kent, courtroom 5', KENT],
  ['2025-01-21', '09:00', '16:00', 'depositions-penrose', 'Depositions, Penrose Law Group, nine to four each day', PENROSE, [], '2025-01-22'],
  ['2025-01-25', '08:00', '21:30', 'portland', 'Portland: Daddy and Fola', PORTLAND, ['emmanuel', 'folake']],
  ['2025-02-25', '09:00', '16:00', 'kent', 'Kent, courtroom 7', KENT],
  ['2025-03-17', '09:00', '16:00', 'depositions-harbor', 'Depositions, Harbor Street Legal, nine to four each day', HARBOR, [], '2025-03-19'],
  ['2025-03-22', '08:00', '21:30', 'portland', 'Portland: Daddy and Fola', PORTLAND, ['emmanuel', 'folake']],
  ['2025-04-08', '16:00', '17:00', 'tax', 'Odile Farrow, sign the return', 'Farrow Tax, Union Street'],
  ['2025-04-22', '09:00', '16:00', 'depositions-harbor', 'Depositions, Harbor Street Legal, nine to four each day', HARBOR, [], '2025-04-23'],
  ['2025-04-29', '09:00', '12:00', 'kent', 'Kent, courtroom 3', KENT],
  ['2025-05-10', '08:00', '21:30', 'portland', 'Portland: Daddy and Fola', PORTLAND, ['emmanuel', 'folake']],
  ['2025-05-11', '10:30', '13:00', 'brunch', "Mother's Day brunch", 'Anchor Cafe', ['sade', 'tunde']],
  ['2025-05-20', '09:00', '16:00', 'depositions-penrose', 'Depositions, Penrose Law Group, nine to four each day', PENROSE, [], '2025-05-22'],
  ['2025-05-30', '18:30', '21:30', 'sade-birthday', "Sade's birthday dinner", 'Fennel and Rye', ['sade', 'tunde']],
  ['2025-06-17', '08:30', '09:15', 'dentist', 'Dentist', 'Greenwood Dental'],
  ['2025-06-24', '09:00', '16:00', 'depositions-harbor', 'Depositions, Harbor Street Legal, nine to four each day', HARBOR, [], '2025-06-26'],
  ['2025-07-05', '08:00', '21:30', 'portland', 'Portland: Daddy and Fola', PORTLAND, ['emmanuel', 'folake']],
  ['2025-07-10', '09:00', '16:00', 'tacoma', 'Tacoma, courtroom 2', TACOMA],
  ['2025-07-17', '14:00', '16:00', 'mediation', 'Tidewater Mediation', 'Tidewater Mediation, Fourth Avenue', ['martin']],
  ['2025-08-20', '09:00', '16:00', 'depositions-harbor', 'Depositions, Harbor Street Legal, nine to four each day', HARBOR, [], '2025-08-21'],
  ['2025-08-30', '08:00', '21:30', 'portland', 'Portland: Daddy is 81', PORTLAND, ['emmanuel', 'folake', 'kofi']],
  ['2025-09-12', '13:00', '15:00', 'mediation', 'Tidewater Mediation, last session', 'Tidewater Mediation, Fourth Avenue', ['martin']],
  ['2025-09-20', '18:00', '22:30', 'tunde-birthday', "Tunde's birthday dinner", HOME, ['sade', 'tunde']],
  ['2025-09-23', '09:00', '16:00', 'depositions-penrose', 'Depositions, Penrose Law Group, nine to four each day', PENROSE, [], '2025-09-24'],
  ['2025-10-14', '09:00', '16:00', 'depositions-harbor', 'Depositions, Harbor Street Legal, nine to four each day', HARBOR, [], '2025-10-16'],
  ['2025-10-18', '08:00', '21:30', 'portland', 'Portland: Daddy and Fola', PORTLAND, ['emmanuel', 'folake']],
  ['2025-11-08', '10:00', '12:00', 'garden', 'Garden: clear the plot', GARDEN, ['lorna']],
  ['2025-11-17', '16:30', '17:00', 'notary', 'Notary', 'Pine Street, second floor'],
  ['2025-11-27', '08:00', '21:30', 'thanksgiving', 'Thanksgiving in Portland', PORTLAND, ['emmanuel', 'folake', 'tunde']],
  ['2025-12-04', '08:00', '12:00', 'kent', 'Kent, courtroom 5', KENT],
  ['2025-12-10', '09:00', '16:00', 'depositions-harbor', 'Depositions, Harbor Street Legal, nine to four each day', HARBOR, [], '2025-12-11'],
  ['2025-12-25', '13:00', '21:00', 'christmas', 'Christmas lunch', HOME, ['sade', 'tunde', 'kofi']],
  ['2026-01-13', '09:00', '16:00', 'depositions-penrose', 'Depositions, Penrose Law Group, nine to four each day', PENROSE, [], '2026-01-14'],
  ['2026-01-24', '08:00', '21:30', 'portland', 'Portland: Daddy and Fola', PORTLAND, ['emmanuel', 'folake']],
  ['2026-01-26', '09:00', '16:00', 'depositions-harbor', 'Depositions, Harbor Street Legal, nine to four each day', HARBOR, [], '2026-01-29'],
  ['2026-02-05', '19:00', '21:00', 'film', 'Lumen Film Club', 'Lumen, small screen'],
  ['2026-02-13', '09:00', '16:00', 'kent', 'Kent, courtroom 7', KENT],
  ['2026-02-14', '11:00', '12:30', 'piano-tuner', 'Piano tuner', HOME],
  ['2026-02-23', '09:00', '16:00', 'depositions-harbor', 'Depositions, Harbor Street Legal, nine to four each day', HARBOR, [], '2026-02-27'],
  ['2026-02-28', '08:00', '21:30', 'portland', 'Portland: Daddy and Fola', PORTLAND, ['emmanuel', 'folake']],
  ['2026-03-05', '09:30', '12:30', 'kent', 'Kent, courtroom 3', KENT],
  ['2026-03-10', '13:30', '16:00', 'tacoma', 'Tacoma, courtroom 2', TACOMA],
  // From here on after the first session begins.
  ['2026-03-18', '09:00', '12:00', 'kent', 'Kent, courtroom 5', KENT],
  ['2026-03-22', '14:00', '16:00', 'garden', 'Garden: planting', GARDEN, ['lorna']],
  ['2026-03-25', '16:00', '17:00', 'tax', 'Odile Farrow, papers for the 2025 return', 'Farrow Tax, Union Street'],
  ['2026-03-27', '17:00', '19:00', 'kofi-pictures', "Kofi's pictures", 'Tacoma, college hall', ['kofi']],
  ['2026-03-30', '09:00', '16:00', 'tacoma', 'Tacoma, courtroom 2', TACOMA],
  ['2026-04-02', '19:00', '21:00', 'film', 'Lumen Film Club', 'Lumen, small screen'],
  ['2026-04-05', '13:00', '17:00', 'easter', 'Easter lunch', HOME, ['sade', 'tunde']],
  ['2026-04-07', '16:30', '17:15', 'haircut', 'Haircut', 'Pine Street Hair'],
  ['2026-04-15', '09:00', '16:00', 'training', 'Training day: ethics for court interpreters', 'County building, room 210'],
  ['2026-04-25', '08:00', '21:30', 'portland', 'Portland: Daddy and Fola', PORTLAND, ['emmanuel', 'folake']],
];

function buildCalendar() {
  const base = { account_id: ACCOUNT, calendar_id: CALENDAR };
  const events = TABLE.map(([date, from, to, slug, title, location, who = [], until = date]) => ({
    id: `event-${date.replace(/-/g, '')}-${slug}`, title, start: at(date, from), end: at(until, to), location, who,
  }));
  events.push({ ...GRADUATION, who: ['tunde', 'sade'] });
  events.sort((x, y) => Date.parse(x.start) - Date.parse(y.start));
  return {
    account_id: ACCOUNT, owner_person_id: OWNER, calendar_id: CALENDAR, timezone: TZ,
    events: events.map((e) => ({
      id: e.id, uid: `${e.id}@soundmail.example`, ...base, title: e.title, start: e.start, end: e.end, timezone: TZ,
      organizer_person_id: OWNER, attendees: [OWNER, ...e.who.map((k) => P[k].id)], location: e.location, status: 'confirmed', sequence: 0, attachments: [],
    })),
  };
}

module.exports = { ACCOUNT, CALENDAR, buildCalendar };
