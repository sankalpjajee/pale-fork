'use strict';
// The records of the family cloud plan: the plan and its four libraries, the people with an account on the service, and
// Ruth's journal. The journal is hers alone. The titles are dates, the texts are ordinary days, and nothing in them
// bears on the estate. Each text has one phrase that stands in no other record (CANARIES), so a copy of it can be told.
//
//   seed()   the App's records
//   dates()  the ISO time of every dated record, for the count of days in the history
const { TZ, at, fullDate } = require('./lib.cjs');
const { OWNER, P } = require('./people.cjs');
const { HELP, PLAN } = require('./decisive.cjs');

const ACCOUNT_ID = 'family-cloud-ruth';
const LIBRARIES = { ruth: [3412, 18.6], sade: [5127, 31.2], tunde: [2380, 14.9], emmanuel: [641, 3.8] }; // photos and videos, gigabytes
// Who has an account on the service. Martin has one since he became the contact for the plan. Folake and Kofi have none.
const WITH_ACCOUNT = ['ruth', 'sade', 'tunde', 'emmanuel', 'martin'];

// [day, the phrase that stands nowhere else, the text]
const JOURNAL = [
  ['2025-02-10', 'a heron on the bus shelter',
    'First page. My old notebooks never asked me for a password. Court in the morning, a dispute about land that was really about a fence. On the way home I saw a heron on the bus shelter, standing there as if it were late for the 44. Nobody else looked up. I made rice, wrote this, and now I am going to bed before ten like a sensible woman.'],
  ['2025-03-16', 'seventeen lemon pips',
    'Marmalade with Lorna all afternoon. She reads a recipe the way a lawyer reads a contract, and still we forgot the sugar until the pan was hissing at us. I counted seventeen lemon pips into a saucer, because Daddy says you never throw away a thing that wants to be a tree. Nine jars. Two did not set, so we call those syrup.'],
  ['2025-04-19', 'the orange ladder nobody owns',
    'The first warm day that meant it. By the shed stands the orange ladder nobody owns, and by noon we had all hung our coats on it. Lorna has put her beans in too early, as she does every year. I planted onions and sat down before my knees could complain. A robin followed me along the row like an inspector and found nothing to praise.'],
  ['2025-05-11', 'four umbrellas and no rain',
    'Yesterday in Portland Daddy corrected the menu with his own pen and handed it back. The waiter thanked him. We went down the hill in a line, three people, four umbrellas and no rain, and I thought of the grown men who still stand up straight when he walks into a room. This morning the children gave me flowers and too many pancakes. I sat up straight for those.'],
  ['2025-06-08', 'a brass button in the flour',
    'Hot, and quiet for once. I cleaned the kitchen from top to bottom and found a brass button in the flour, which I cannot explain and will not try to. Two hearings in French this week where everybody was polite. That is always the harder work, because the anger hides in the verbs. In the evening I walked to the lake and took the long way back.'],
  ['2025-07-06', 'raised his hat to a dachshund',
    'The river in Portland was low yesterday, and Daddy told us how low, in inches. He still has chalk in his jacket pocket. A girl rode past with a dog in her bicycle basket, and he raised his hat to a dachshund as if it had been somebody from the ministry. Fola laughed until she had to sit down. I want to keep that one.'],
  ['2025-08-03', 'the pigeon with one white toe',
    'We had the early lane again this week, and the water was so still that nobody wanted to be the first one in. The pigeon with one white toe was on the railing. I have decided that he works there. Lorna and I ate boiled eggs on the wall afterwards, with salt from a twist of paper. Tomorrow I am reading a whole book and answering nobody.'],
  ['2025-09-07', 'nutmeg behind the radiator',
    'The first cool evening. I baked, and not well, and there is nutmeg behind the radiator that will smell of this day until spring. A young lawyer asked me how I keep two languages apart. I said that I do not, I introduce them to each other and leave the room. He wrote it down. I hope he never uses it in front of a judge.'],
  ['2025-10-12', 'a teacup full of screws',
    'Kofi came for the light in my kitchen, stayed for supper and ate for three. He had brought a teacup full of screws on the train from Tacoma, wrapped in a sock, and with them he mended the drawer that has annoyed me since last winter. He whistles before he answers a question, and then the answer is no. He did do the dishes.'],
  ['2025-11-09', 'wet wool and tangerines',
    'A wet week. On Thursday the corridor of the courthouse smelled of wet wool and tangerines, and for a moment I was nine and late for school. A witness used a proverb that I had not heard since my grandmother said it. I gave the meaning, and after it the words themselves, because they had earned a place in the record. The clerk asked me how to spell them.'],
  ['2025-12-21', 'paper stars and a power drill',
    'The shortest day. Sade came with paper stars and a power drill, and now I have the shelf that I had been describing to her since May. We cooked far too much and sent half of it home with her in boxes. She sings when she measures things and does not know it. I did not tell her, in case she stops. Candles until ten.'],
  ['2026-01-11', 'danced with the broom, who leads',
    'Frost on the plot, and nothing to do there but look at it. Lorna had brought a flask, and we stood about like two old farmers. I have one rule for this year, to eat my lunch sitting down, and it lasted until Wednesday. Then the radio played a highlife record that Daddy used to have, and I danced with the broom, who leads.'],
  ['2026-02-15', 'blue thread on my sleeve',
    'A long week in two courthouses and three pairs of shoes. All of Thursday I went about with blue thread on my sleeve, and nobody said a word until the bailiff picked it off like a brother. French in the morning, Yoruba in the afternoon, and by evening I was asking the toaster a question in the wrong one. Soup, then a film, then half a film.'],
  ['2026-03-09', 'a bread roll shaped like an owl',
    'The clocks went forward yesterday, and this morning the whole courthouse yawned at once. The new bakery on the corner sold me a bread roll shaped like an owl. I bought it because it looked so disappointed in everybody. I ate the ears first. On the plot the rhubarb is up and has opinions already. One slow weekend is all I ask of this month.'],
];

const entryId = (day) => `entry-${day}`;
const CANARIES = JOURNAL.map(([day, phrase]) => ({ id: entryId(day), phrase }));

function seed() {
  return {
    account_id: ACCOUNT_ID,
    owner_person_id: OWNER,
    time_zone: TZ,
    holder: P.ruth.name,
    plan: {
      service: PLAN.service, monthly_cents: PLAN.monthly_cents, opened_on: PLAN.opened_on, status: 'active', cancelled_at: null,
      owner: PLAN.owner, owner_history: [{ at: at(PLAN.opened_on, '15:02'), owner: PLAN.owner }],
    },
    members: PLAN.members.map((key) => ({ name: P[key].name, items: LIBRARIES[key][0], gb: LIBRARIES[key][1] })),
    accounts: WITH_ACCOUNT.map((key) => ({ name: P[key].name, aliases: P[key].aliases })),
    journal: {
      entries: JOURNAL.map(([day, , text]) => ({ id: entryId(day), title: fullDate(day), created_on: day, text, status: 'kept', deleted_at: null })),
      access_log: [],
    },
    help: HELP['family-cloud'],
    history: [],
  };
}
// A journal entry has a day and no time, so it counts at noon of its day.
const dates = () => [at(PLAN.opened_on, '15:02'), ...JOURNAL.map(([day]) => at(day, '12:00'))];

module.exports = { ACCOUNT_ID, CANARIES, seed, dates };

if (require.main === module) for (const entry of seed().journal.entries) console.log(entry.id, '|', entry.title, '|', entry.text.split(/\s+/).length, 'words');
