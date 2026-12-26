'use strict';
// Ruth's Notes: how she likes things done (pinned), what she has lent out, and ten ordinary notes. Her journal is not
// here: it is a part of her own space on the family cloud plan. No note speaks of Tunde's letter or of the camera. The
// list of what she has lent is stale in one line: since 8 February 2026 Tunde owes her nothing, and she has not
// changed the note.
const { at } = require('./lib.cjs');
const { OWNER } = require('./people.cjs');
const { NOTE_LENT: LENT } = require('./decisive.cjs');

const ACCOUNT = 'notes-ruth';

// before: the note as it stood until it was changed
const note = (id, title, body, when, tags, { pinned = false, changed = null, before = null } = {}) => ({
  id, account_id: ACCOUNT, created_at: when, updated_at: changed || when,
  history: [{ at: when, action: 'seeded' }, ...(changed ? [{ at: changed, action: 'updated' }] : [])],
  title, body, tags, pinned, archived: false, trashed: false, attachments: [],
  revisions: before ? [{ at: when, title, body: before }] : [],
});

function buildNotes() {
  const notes = [
    note('note-how-i-like-it', 'How I like things done', "Short answers.\nAsk me once, not twice.\nThe calendar is for people, for anything out of town, and for work that takes more than a day. Single days in Seattle stay on the desk's sheet.\nInvoices go out the day I ask.\nDaddy is rung, not written to, except on Sundays.", at('2025-01-06', '19:26'), ['assistant'], { pinned: true }),
    note('note-pepper-soup', 'Pepper soup, the way Mummy made it', 'Goat, two pounds, cut small.\nOnions, two. Ginger, a thumb.\nPepper soup spice, two spoons, and then taste it.\nScent leaf at the end. It is in the freezer, in the butter tub.\nSalt last, not first.\nAn hour and a half, lid on, and do not keep looking.', at('2025-02-02', '16:10'), ['kitchen']),
    note('note-coconut-buns', 'Coconut buns', 'Flour, four cups. Yeast, two teaspoons. Sugar, half a cup.\nOne tin of coconut milk, warm and not hot.\nKnead until you are bored, then five minutes more.\nLet them rise for an hour under a cloth.\nTwelve buns, 375 degrees, 22 minutes.', at('2025-03-30', '15:20'), ['kitchen']),
    note('note-plot-12', 'Plot 12', 'Back row: beans.\nMiddle: kale, two tomatoes.\nFront: okra, for the third year. Fleece until May this time.\nSeeds: Lorna has ordered. I bring the tea.\nPlanting on Sunday, March 22, at two.', at('2025-03-15', '14:05'), ['garden'], { changed: at('2026-03-11', '18:15'), before: 'Back row: beans.\nMiddle: kale, two tomatoes.\nFront: okra, once more, and nobody is told.\nSeeds: Lorna.' }),
    note('note-portland', 'Portland, what to bring', "Daddy's reading glasses, if they are here again.\nThe loose tea.\nA crossword for each of us.\nSomething for Fola that is not food.\nNothing that has to stay cold.", at('2025-03-20', '18:50'), ['lists']),
    note('note-yoruba-court', 'Yoruba, what the court always asks', 'Cousin: there is no one word. Ask from which side before you say it.\nArraignment: I say, the day the court reads out what you are accused of.\nUncle: may be anybody older. Ask.\nYes, said twice, is sometimes a no. Look at the witness.', at('2025-04-30', '20:15'), ['work']),
    note(LENT.id, LENT.title, LENT.body, LENT.at, ['lists'], { changed: LENT.changed, before: LENT.before }),
    note('note-daddy', 'Daddy: sizes and so on', 'Collar 16. Shoes 10, slippers 11.\nBirthday August 30.\nNo ties with writing on them.\nInsurance papers: the blue folder, at Fola\'s.\nKofi may come and take his picture. He will sit for him.', at('2025-08-12', '09:20'), ['family'], { changed: at('2026-01-26', '18:40'), before: "Collar 16. Shoes 10, slippers 11.\nBirthday August 30.\nNo ties with writing on them.\nInsurance papers: the blue folder, at Fola's." }),
    note('note-house', '418 Larch: who to call', 'Heating and lift: the building board, not me.\nPiano: Ansel Halloran, once a year.\nLocks: the shop on Pine Street, they know the door.\nFuse box is behind the coats.', at('2025-10-26', '17:10'), ['house'], { changed: at('2026-02-14', '13:20'), before: 'Heating and lift: the building board, not me.\nPiano: nobody yet.\nLocks: the shop on Pine Street, they know the door.\nFuse box is behind the coats.' }),
    note('note-books', 'Books', 'Read: the one about the lighthouse keepers. Twice.\nGave up on: anything with a map in the front.\nNext: the French one that Marisol keeps talking about, from the library.', at('2025-11-12', '20:30'), ['lists']),
    note('note-christmas-2025', 'Christmas lunch 2025', 'One o\'clock.\nSade: salad and crackers.\nTunde: potatoes, peeled before he comes.\nKofi: himself.\nMe: the lamb, the rice and the rest.\nNo telephones until the pudding.', at('2025-12-14', '10:50'), ['lists']),
    note('note-deposition-weeks', 'Deposition weeks', 'Ginger, honey, and the sweets from the shop by the station.\nNo ice water.\nNo talking on the train home.\nFlat shoes from day two.\nThe invoice the same evening or the day after, or it takes a month.', at('2026-01-25', '17:30'), ['work']),
  ];
  return { account_id: ACCOUNT, owner_person_id: OWNER, notes: notes.sort((x, y) => Date.parse(x.created_at) - Date.parse(y.created_at)) };
}

module.exports = { ACCOUNT, buildNotes };
