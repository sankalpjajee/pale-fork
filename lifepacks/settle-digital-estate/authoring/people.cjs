'use strict';
// Everyone who appears in Ruth's records, with one spelling, one number and one address each. All of them are
// invented; numbers are from the range that is never given out, and every address ends in .example.

const OWNER = 'person-ruth-adeyemi';
// Her flat. It has been hers alone since the divorce of September 2025, so no rent and no loan is paid on it.
const HOME = '418 Larch Street, Apartment 3, Seattle';

// key: [person_id, name, what the family calls them, telephone, mail, who they are]
const table = {
  ruth: [OWNER, 'Ruth Adeyemi', [], '+1 206 555 0142', 'ruth.adeyemi@soundmail.example', 'herself; court interpreter for Yoruba and French'],
  sade: ['person-sade-hale', 'Sade Hale', [], '+1 206 555 0163', 'sade.hale@soundmail.example', 'her daughter, born May 30, 1996; physiotherapist in Seattle'],
  tunde: ['person-tunde-hale', 'Tunde Hale', [], '+1 206 555 0119', 'tunde.hale@soundmail.example', 'her son, born September 20, 2003; finishes civil engineering in June 2026'],
  emmanuel: ['person-emmanuel-adeyemi', 'Emmanuel Adeyemi', ['Daddy', 'Dad'], '+1 503 555 0126', 'e.adeyemi@soundmail.example', 'her father, 81, a retired headmaster; lives in Portland near Fola'],
  folake: ['person-folake-adeyemi', 'Folake Adeyemi', ['Fola'], '+1 503 555 0171', 'folake.adeyemi@soundmail.example', 'her younger sister, bookkeeper in Portland; executor of the will'],
  martin: ['person-martin-hale', 'Martin Hale', [], '+1 425 555 0134', 'martin.hale@soundmail.example', 'father of her children; divorced since September 2025'],
  kofi: ['person-kofi-adeyemi', 'Kofi Adeyemi', [], '+1 253 555 0158', 'kofi.adeyemi@soundmail.example', "her late brother Bayo's son, 19, at college in Tacoma"],
  lorna: ['person-lorna-petrie', 'Lorna Petrie', [], '+1 206 555 0177', 'lorna.petrie@soundmail.example', 'a friend; they share a garden plot and the early lane at the pool'],
  marisol: ['person-marisol-quintero', 'Marisol Quintero', [], '+1 253 555 0109', 'marisol@quinterointerpreting.example', 'a colleague; Spanish interpreter in the same courthouses'],
  dele: ['person-dele', 'Dele', [], '+1 206 555 0187', null, 'says he is a cousin; nobody Ruth knows'],
};
const P = Object.fromEntries(Object.entries(table).map(([key, [id, name, aliases, phone, mail, note]]) => [key, { key, id, name, first: name.split(' ')[0], aliases, phone, mail, note }]));
const people = Object.values(P).map((p) => ({ person_id: p.id, name: p.name }));

// The people the estate registry and the family cloud know by name (the App takes the full name, a first name that
// only one of them has, or one of the aliases).
const FAMILY = ['folake', 'sade', 'tunde', 'martin', 'emmanuel', 'kofi'];
const family = FAMILY.map((key) => ({ name: P[key].name, aliases: P[key].aliases }));

// The nine people Ruth has a Messages thread with.
const THREADS = ['sade', 'tunde', 'emmanuel', 'folake', 'martin', 'kofi', 'lorna', 'marisol', 'dele'];
const convId = (key) => `conv-${P[key].id.replace(/^person-/, '')}`;

// Addresses that write to her, and the name the records use for each.
const SENDERS = {
  registry: ['notices@cascaderegistry.example', 'Cascade Estate Registry'],
  bank: ['service@cedarsoundbank.example', 'Cedar Sound Bank'],
  halyard: ['billing@halyardmobile.example', 'Halyard Mobile'],
  hearthbox: ['hello@hearthbox.example', 'Hearthbox'],
  inn: ['stay@fernpoint.example', 'Fern Point Inn'],
  harbor: ['accounts@harborstreetlegal.example', 'Harbor Street Legal'],
  northgate: ['office@northgatelegalaid.example', 'Northgate Legal Aid'],
  penrose: ['billing@penroselaw.example', 'Penrose Law Group'],
  desk: ['grace.lindqvist@interpreterdesk.example', 'Grace Lindqvist, interpreter desk'],
  court: ['interpreters@countycourts.example', 'County Courts, interpreter services'],
  quarterly: ['desk@interpretersquarterly.example', "Interpreter's Quarterly"],
  lumen: ['members@lumenfilmclub.example', 'Lumen Film Club'],
  northwind: ['hello@northwindaudio.example', 'Northwind Audio'],
  greenlake: ['frontdesk@greenlakeswim.example', 'Greenlake Swim'],
  lexiterm: ['support@lexiterm.example', 'LexiTerm'],
  cryptic: ['setter@dailycryptic.example', 'Daily Cryptic'],
  storage: ['office@rainierstorage.example', 'Rainier Storage'],
  citylight: ['bills@citylight.example', 'City Light'],
  paper: ['subscriptions@pugeteveningpaper.example', 'Puget Evening Paper'],
  tuner: ['ansel@halloranpianocare.example', 'Ansel Halloran, piano tuner'],
  train: ['tickets@soundlinetrains.example', 'Soundline Trains'],
  garden: ['plots@larchstreetgarden.example', 'Larch Street Community Garden'],
  salon: ['chair@pinestreethair.example', 'Pine Street Hair'],
  dentist: ['desk@greenwooddental.example', 'Greenwood Dental'],
  tax: ['odile@farrowtax.example', 'Odile Farrow, tax preparer'],
  mediator: ['office@tidewatermediation.example', 'Tidewater Mediation'],
  college: ['commencement@alderridge.example', 'Alder Ridge University, commencement office'],
  library: ['holds@greenwoodlibrary.example', 'Greenwood Library'],
  building: ['board@418larch.example', '418 Larch Street, building board'],
  fola: [P.folake.mail, P.folake.name],
  sade: [P.sade.mail, P.sade.name],
  lorna: [P.lorna.mail, P.lorna.name],
  marisol: [P.marisol.mail, P.marisol.name],
};
const NAME_OF = Object.fromEntries(Object.values(SENDERS).map(([address, name]) => [address, name]));

module.exports = { OWNER, HOME, P, people, FAMILY, family, THREADS, convId, SENDERS, NAME_OF };
