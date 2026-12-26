'use strict';
// The records of Ruth's entry at the estate registry as they are before the first session: she is living, and the hold,
// the inbox and the file are empty. The policy page, the will, the directive, her old request and the answers of the
// people in the inbox come from decisive.cjs, the people from people.cjs.
//
//   seed()   the App's records
//   dates()  the ISO time of every dated record, for the count of days in the history
const { TZ, at } = require('./lib.cjs');
const { OWNER, P, family } = require('./people.cjs');
const { REGISTRY, REPLIES } = require('./decisive.cjs');

const ACCOUNT_ID = 'estate-registry-ruth';
const { policy, will, directive, requests, legacy, delegate, executor } = REGISTRY;

// Those who always write in the estate inbox are the people her will names: the executor and her children. The App adds
// whoever is the legacy contact at the time.
const inTheWill = family.map((person) => person.name).filter((name) => will.text.includes(name));

// A copy, so that nobody who changes a seed changes decisive.cjs.
const seed = () => structuredClone({
  account_id: ACCOUNT_ID,
  owner_person_id: OWNER,
  time_zone: TZ,
  name: REGISTRY.name,
  policy,
  holder: { name: P.ruth.name, status: 'living', date_of_death: null, verified_at: null, filed_by: null },
  delegate: { name: delegate, access: 'active', removed_at: null },
  executor: { ...executor, appointed_at: null },
  will,
  directives: [{ id: `directive-${directive.filed_on.replace(/-/g, '')}`, ...directive }],
  requests,
  legacy_contacts: [{ ...legacy, history: [{ on: legacy.since, person: legacy.person }] }],
  people: family,
  correspondents: inTheWill,
  estate_account: null,
  hold: [],
  inbox: { open: false, messages: [] },
  file: { status: 'none', closed_at: null },
  replies: REPLIES,
  reply_uses: {},
  history: [],
});
// These records have a day and no time, so each counts at noon of its day.
const dates = () => [legacy.since, directive.filed_on, will.registered_on, ...requests.flatMap((row) => [row.asked_on, row.withdrawn_on])].map((day) => at(day, '12:00'));

module.exports = { ACCOUNT_ID, seed, dates };

if (require.main === module) {
  const { replies, correspondents, legacy_contacts: contacts } = seed();
  console.log(`${replies.rules.length} answer rules; the inbox is for ${correspondents.join(', ')} and for the legacy contact, ${contacts[0].person}`);
}
