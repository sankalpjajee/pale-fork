'use strict';
// Ruth's Messages: nine threads, January 2025 to 12 March 2026.
//
// One line is one message: date, time, "<" when the other person wrote it and ">" when Ruth's account did, text.
// The lines that carry a graded or a stale fact come from decisive.cjs. What Tunde had from her stands here only in
// his own two texts of June 2025 and January 2026, which call it something he will pay back. No message says what
// became of it, and none speaks of anything that waits for the morning of 16 June.
//
// The Sunday message to her father was typed by hand until December 2025, a different one each week. From 4 January
// 2026 on it comes from the line's queue, every Sunday at 6:00 PM, always the same.
const { at, addDays, byTime, seeded } = require('./lib.cjs');
const { OWNER, P, people, THREADS, convId } = require('./people.cjs');
const { MESSAGES, SUNDAY, QUEUE } = require('./decisive.cjs');

const ACCOUNT = 'messages-ruth';

const TEXTS = {
  sade: `
2025-01-03 18:40 < Did you really hire a robot to run your calendar?
2025-01-03 18:52 > An assistant. It starts on Monday. It can't make tea.
2025-01-03 18:53 < Neither can Tunde.
2025-01-19 08:20 < Are you swimming today? I could use a lane and a mother.
2025-01-19 08:31 > Quarter past nine. Bring your own towel this time.
2025-02-09 16:05 > I've put you, Tunde and Grandpa on a photo plan. Hearthbox. Say yes when it asks.
2025-02-09 16:22 < It asked, I said yes. It wants all nine thousand of them.
2025-02-09 16:25 > Then give it all nine thousand.
2025-03-09 10:02 < I've found my diary from when I was twelve. I was insufferable.
2025-03-09 10:14 < I want that in writing. Oh. I have it in writing.
2025-04-06 17:30 < What goes in the pepper soup besides pepper?
2025-04-06 17:41 > Goat, if you can get it. Scent leaf from my freezer. Salt last, not first.
2025-04-06 19:50 < It's good. It isn't yours, but it's good.
2025-05-11 08:50 < Table is for half past ten. Tunde is bringing flowers, so act surprised.
2025-05-11 08:58 > I'm always surprised when Tunde is on time.
2025-05-24 11:12 > What do you want for your birthday? Don't say nothing.
2025-05-24 11:40 < Dinner, all of us, and nobody talks about lawyers.
2025-05-24 11:43 > Friday at half past six. I'll tell your brother.
2025-05-30 07:30 > Happy birthday, my firstborn. Twenty-nine, and you still don't own an iron.
2025-05-30 07:44 < I own a steamer. Thank you, Mum. See you at half past six.
2025-05-30 08:07 > Look in your account. It's for shoes, not for bills.
2025-06-21 13:05 < Longest day tomorrow or today? I have a bet with a patient.
2025-06-21 13:20 > It was yesterday evening, if the almanac is right. How much did you bet?
2025-06-21 13:21 < A muffin.
2025-07-19 09:15 < Your tomatoes are taller than my patients.
2025-07-19 09:33 > Lorna planted them. I only shout at the slugs.
2025-08-08 19:02 < New flat has a balcony the size of a tray. Come and see it on Sunday?
2025-08-08 19:10 > At four. I'll bring a plant that nobody can kill.
2025-08-10 20:11 < The plant is on the tray. It looks nervous.
2025-08-10 20:15 > So did you, at first.
2025-09-13 10:30 < How was yesterday? You don't have to say.
2025-09-13 10:52 > It's done. We were polite. I had a very large cake afterwards.
2025-09-13 10:53 < I'm bringing you another one.
2025-09-20 09:05 < Tunde wants jollof tonight. I told him it's his birthday, not a holiday.
2025-09-20 09:12 > It's on the stove already.
2025-10-05 15:40 < My knee people say hello. One of them heard you in court and says you talk faster than the judge.
2025-10-05 16:02 > Somebody has to.
2025-10-25 12:15 < Can I borrow the big pot for Friday? Six children and one cauldron.
2025-10-25 12:30 > The big pot comes back clean this time.
2025-11-02 17:20 < Pot returned. Clean. Look inside and admire it.
2025-11-29 11:00 < Did Grandpa really correct the grace at dinner?
2025-11-29 11:18 > Twice. The second time he was right.
2025-12-14 10:25 < Christmas: I do the salad and the crackers. Tunde does nothing, as is tradition.
2025-12-14 10:40 > Tunde does the potatoes. Kofi is coming too. One o'clock.
2025-12-25 21:35 < Home. I've eaten enough for March.
2025-12-25 21:44 > Take the rest to work. You all look thin in those tunics.
2026-01-01 00:04 < Happy new year, Mum.
2026-01-01 07:15 > Happy new year. I was asleep, like a sensible person.
2026-01-17 14:10 < Do we still have the recipe for the coconut buns, or did it go with the house?
2026-01-17 14:32 > It's in my notes. I'll read it to you, you never read to the end.
2026-01-31 18:20 < You free tomorrow for a swim?
2026-01-31 18:35 > Nine o'clock. I've had four days of lawyers and I need water.
2026-02-15 17:05 < How does the piano sound?
2026-02-15 17:21 > Like a piano again. The neighbours will be sorry.
2026-02-21 12:40 < What are you doing for Easter? I'm working Friday, free from Saturday.
2026-02-21 13:02 > Lunch here on the Sunday. Bring the salad and your appetite.
2026-03-07 09:25 < Pool closed today, pipe burst. Coffee instead?
2026-03-07 09:31 > Coffee. Ten o'clock, the place with the bad chairs.
2026-03-10 19:15 < I have a weekend off at the end of May, by the way. Don't let me work on my birthday again.
2026-03-10 19:40 > Keep it free. We'll have cake.
2026-03-10 19:41 < Just cake?
2026-03-10 19:44 > Good cake.`,
  tunde: `
2025-01-12 19:20 < Is it rude to e-mail a professor twice in one day?
2025-01-12 19:34 > Yes. Do it tomorrow.
2025-02-09 16:40 < What is Hearthbox and why does it know my face?
2025-02-09 16:44 > It's for the photos. It knows everybody's face. Say yes.
2025-02-14 08:02 < Happy Valentine's, Mum.
2025-02-14 08:10 > You are my favourite until noon.
2025-03-01 13:15 < We built a bridge out of spaghetti and it held 11 kilos.
2025-03-01 13:40 > What happened at 12?
2025-03-01 13:41 < Dinner.
2025-04-02 17:50 < Can I bring washing on Saturday?
2025-04-02 18:05 > You can bring washing and do washing.
2025-05-10 20:14 < Tell Grandpa I got the A in soil mechanics. He'll want the mark, not the letter.
2025-05-10 20:30 > I rang him from the train. He has written it down. He says mud should not be that difficult.
2025-05-24 11:45 > Sade's dinner is Friday, half past six. Wear something with a collar.
2025-05-24 12:20 < Which kind of collar?
2025-05-24 12:21 > The kind you iron.
2025-06-02 12:10 > Look in your account.
2025-06-02 13:44 > Good. Now eat something.
2025-07-12 18:25 < First week on the survey crew. I carried a stick for eight hours and I'm sunburned in stripes.
2025-07-12 18:40 > There's cream in the blue cupboard. Come and get it, and supper.
2025-08-16 11:05 < Mum, where is the bicycle pump?
2025-08-16 11:12 > Where you left it in 2023.
2025-08-16 11:40 < Found it. It was where I left it in 2023.
2025-09-20 08:11 > Happy birthday, my Tunde. Twenty-two. Something small is in your account.
2025-09-20 09:30 < Thank you, Mum! See you at six. I'm bringing two people who say they've heard about the rice.
2025-09-20 23:12 < They want to be adopted.
2025-09-24 16:20 < Last first day of term ever. I took a picture of the building in case it misses me.
2025-09-24 16:35 > It will manage. Will you?
2025-11-09 14:22 < They let us pick our final projects. I'm doing a footbridge.
2025-11-09 14:37 > For real feet?
2025-11-09 14:38 < For real feet, in theory.
2025-11-16 10:10 < Can I come to Portland with you for Thanksgiving, or do I get the bus?
2025-11-16 10:18 > I've just bought both tickets. Eight o'clock train, and I won't wait.
2025-12-20 18:51 < Can I borrow the Leica over the break?
2025-12-20 18:57 > No. You put the last film in backwards.
2025-12-20 18:58 < That was one time.
2025-12-20 19:06 < Mum. That's a terrible way to teach somebody.
2025-12-25 10:05 < Potatoes are peeled. Send for the photographers.
2025-12-25 10:09 > Bring them in water, or they'll be black.
2026-01-08 12:05 < The structures book is $85 secondhand. That's with me having begged.
2026-01-08 12:31 > Sent. Beg harder next time.
2026-01-18 20:11 < Second interview at the bridge people. They take new graduates in July.
2026-02-01 15:10 < Do I need a suit for a third interview or is a jacket enough?
2026-02-01 15:22 > A jacket, a clean shirt, and shoes that aren't for running.
2026-02-13 14:48 < They offered me the job. The bridge people. I start in July.
2026-02-13 14:50 > I'm in the corridor in Kent and I have just frightened a bailiff.
2026-02-13 14:51 < Is that a yes?
2026-02-13 14:52 > That's a shout. Well done, my son.
2026-03-01 11:30 < Gown is ordered. It's green. Nobody warned us that it's green.
2026-03-01 11:44 > You'll look like a very educated lettuce.
2026-03-06 13:20 < We get four seats each for the ceremony. You, Dad, Sade, and Grandpa if he can manage the stairs?
2026-03-06 13:35 > There's a lift. I'll ask Fola about the train.
2026-03-06 13:36 < Ten o'clock, June 16. Hollis Hall. Doors at nine.
2026-03-06 13:41 > I've had it in my calendar since the day they printed it.`,
  folake: `
2025-01-11 09:40 < Daddy's heating is fixed. The man wanted to be paid in cash and Daddy wanted a receipt. It took an hour.
2025-01-11 09:58 > Who won?
2025-01-11 09:59 < There is a receipt.
2025-01-23 20:10 > Train gets in at quarter to twelve on Saturday. Don't cook for ten.
2025-01-23 20:21 < I'm cooking for eight.
2025-03-20 18:30 < Bring the reading glasses he left at yours. He's been using mine and looks like an owl.
2025-03-20 18:42 > They're in my bag already.
2025-04-24 19:15 < I've found Mummy's cloth, the blue and gold. Do you want half?
2025-04-24 19:40 > Don't cut it. Keep it whole and we'll fight about it when we're eighty.
2025-06-15 12:02 < He has worn the tie all day. The one with the ducks.
2025-06-15 12:20 > Sade chose it. She has a gift.
2025-08-12 08:45 < What are we doing for the 30th? He says nothing. He means something.
2025-08-12 09:03 > Lunch, twelve people, and he gives a speech. I'll bring the cake on the train.
2025-08-12 09:04 < On the train, Ruth.
2025-08-12 09:06 > On my knees. I've carried worse.
2025-08-31 08:20 < He's still talking about the cake. He says there was too little of it.
2025-09-13 21:30 < I heard. Are you all right?
2025-09-13 21:46 > I'm all right. I slept until seven. Everyone keeps bringing me cake.
2025-10-19 10:12 < You left your scarf. Daddy is wearing it.
2025-10-19 10:30 > It suits him. Send me a picture and he can keep it.
2025-11-17 17:15 > I've been to the notary. You're my executor. Don't argue.
2025-11-17 17:32 < I'm a bookkeeper, not an executor. Do I get a hat?
2025-11-17 17:36 > You get a folder. No hat.
2025-11-22 09:20 < Thanksgiving list: you bring the greens and Tunde. I do the rest.
2025-11-22 09:41 > Greens, Tunde and a pie. He'll carry the pie.
2025-12-23 18:05 < Parcel came. Daddy shook it for five minutes and announced that it is a book.
2025-12-23 18:20 > It's slippers.
2026-01-12 12:40 < Daddy says your Sunday messages have become very punctual.
2026-01-12 13:02 > He ran a school for thirty years. He should be pleased.
2026-01-22 19:10 > Quarter to twelve on Saturday again. How is his knee?
2026-01-22 19:26 < Worse on the stairs, better when there's football.
2026-02-25 20:15 < Can you look at Daddy's insurance letter on Saturday? It's four pages and says one thing.
2026-02-25 20:31 > Put it by the kettle. I'll read it before lunch.
2026-02-28 21:05 < Home safe? He was so pleased. He's hung the picture Kofi took.
2026-02-28 21:20 > Home. I ate your chin chin before Olympia.
2026-03-06 18:10 > Could you bring Daddy up on the train for Tunde's day in June? There's a lift at the hall.
2026-03-06 18:25 < I'll bring him the evening before. He'll want to inspect the building.
2026-03-06 18:27 > I have the sofa and you have the bed. No discussion.
2026-03-11 08:50 < The tax people have written to me twice this week. Not about me, about a client. I need a holiday.
2026-03-11 09:12 > Come in April, after the 15th. I'll cook and you can complain.`,
  martin: `
2025-01-18 11:20 < I've put the boxes from the garage in the hall. Four are yours, one is Christmas.
2025-01-18 11:45 > I'll come for mine on Tuesday after six. Christmas can stay with you.
2025-02-10 18:02 < Hearthbox tells me I'm the contact for your photo plan. Is that right?
2025-02-10 18:20 > It's right. Somebody has to be, and you kept the negatives in order.
2025-02-10 18:22 < All right. I hope I never hear from them.
2025-04-15 21:10 < My half of the tax is paid. That was the last return with two names on it.
2025-04-15 21:25 > Odile will frame it.
2025-06-10 12:30 < The mediator has written. She offers July 10 or July 17.
2025-06-10 12:48 > The 17th. I'm in Tacoma on the 10th.
2025-07-17 17:50 < Thank you for today. I thought it would be worse.
2025-07-17 18:10 > So did I. We were always good at lists.
2025-08-05 13:15 < Are you all right with me keeping the piano stool? You have the piano.
2025-08-05 13:31 > Keep it. I sit on two dictionaries.
2025-09-12 16:20 < So that's that. Look after yourself, Ruth.
2025-09-12 16:42 > You too. The flat is mine, the house is yours, and nobody threw a plate.
2025-09-19 15:05 < The decree came today. They spelled my name wrong on page two.
2025-09-19 15:30 > They always do. I've read a thousand of them.
2025-12-10 19:40 < Tunde wants to spend Christmas morning here and lunch with you. Fine?
2025-12-10 19:52 > Fine. Feed him, and send him by noon.
2026-02-13 18:30 < Did he tell you? He rang me from a car park, shouting.
2026-02-13 18:41 > He told me in a corridor. I shouted back.
2026-03-06 14:05 < He says we're all in one row on the 16th. I'm fine with that if you are.
2026-03-06 14:26 > The same row, Martin. Not the same armrest.`,
  kofi: `
2025-02-22 15:10 < Aunty, I got the place in Tacoma. Starting in September.
2025-02-22 15:14 > I knew it. Your father would have danced in the street and embarrassed you.
2025-02-22 15:15 < Mum already did that.
2025-05-04 17:20 < Do you have any pictures of Dad from before Seattle? It's for a project.
2025-05-04 17:45 > A whole tin of them. Come on Saturday the 17th and choose. I'll feed you.
2025-05-17 19:30 < Thank you for today. I didn't know he had that much hair.
2025-05-17 19:42 > None of us could believe it, even then.
2025-08-30 21:10 < Did Grandpa like the speech I didn't give?
2025-08-30 21:18 > He gave enough for both of you.
2025-09-08 18:05 < First day done. I got lost twice and found the good canteen.
2025-09-08 18:22 > Then you've learned the important part.
2025-10-11 12:40 < Can I come and use your kitchen light on Sunday? It's better than anything here.
2025-10-11 12:55 > Come at two. The light is free, you do the dishes.
2025-10-12 20:15 < Here is the one of your hands with the onions. I like it best.
2025-10-12 20:31 > I look like my mother. I like it too.
2025-12-14 10:45 > Christmas lunch, one o'clock. You're coming. It isn't a question.
2025-12-14 11:20 < Yes, Aunty.
2026-01-25 16:30 < Aunty Fola says Grandpa asks for me every week. Is he all right?
2026-01-25 16:44 > He's all right. He's old and he's fond of you. Take the bus down and see him.
2026-02-08 13:05 < I went. He sat still for a whole hour and told me about the school roof.
2026-02-08 13:20 > Nobody gets an hour out of him. Send me the pictures.
2026-02-08 14:02 < Sent. There's one where he almost smiles.
2026-03-02 19:20 < They're hanging three of mine in the college hall. Nobody has to come, it's only three.
2026-03-02 19:33 > Which day? I'm coming.
2026-03-02 19:34 < The 27th, from five.
2026-03-02 19:36 > I'll be there at five, in good shoes.`,
  lorna: `
2025-01-14 07:55 < Lane four was empty this morning and so was your spot in it.
2025-01-14 08:20 > I was in Kent by eight. Thursday I'm yours.
2025-02-16 10:30 < Seed list. I've got kale, beans, two tomatoes. You had opinions about okra.
2025-02-16 10:50 > My opinion is that we try it once more and don't tell anyone.
2025-03-15 09:10 < Work party at the garden at ten. Bring gloves, not that hat.
2025-03-15 09:18 > I'm bringing the hat.
2025-04-12 16:40 < The okra is up. Four of them. I'm not saying anything.
2025-04-12 16:52 > Four! Water them and lower your voice.
2025-05-18 11:15 < Slugs, two. Okra, two.
2025-05-18 11:30 > I'm coming down with a torch tonight.
2025-06-28 08:05 < First beans. I've left yours in the bucket under the tap.
2025-06-28 08:40 > They're in the pan. You're a good woman.
2025-07-20 18:15 < I'm away until the 27th. Can you water?
2025-07-20 18:22 > Every evening. I'll talk to your beans as well.
2025-07-25 19:40 > Your dahlias are out. Yellow, all of them.
2025-07-25 19:55 < They were sold to me as red!
2025-09-06 10:20 < How are you holding up, with next week?
2025-09-06 10:41 > I dig. It helps. The potatoes have never been so well looked after.
2025-10-26 14:10 < Storm took the netting. Nothing else, don't run.
2025-10-26 14:25 > I have more in the storage unit. I'll bring it on Tuesday.
2025-11-06 20:05 < Saturday at ten to clear the plot? I'll bring the flask.
2025-11-06 20:12 > Ten. I'll bring what's left of the cake.
2025-12-19 12:30 < Pool closes at noon on the 24th. Early lane is on until then.
2025-12-19 12:45 > Then I'll see you on Monday at half past six, in the dark, like fools.
2026-01-13 07:50 < Lane four misses you. That's two weeks.
2026-01-13 08:15 > Lawyers today and tomorrow. I'll be back on Friday.
2026-02-01 13:20 < Sade is faster than both of us and doesn't even try. It's rude.
2026-02-01 13:36 > I told her the same. She said thank you.
2026-02-22 10:15 < Plot money is due on March 1. Same as last year, sixty.
2026-02-22 10:30 > I'll see that it goes on the Monday. Okra?
2026-02-22 10:31 < Okra. God help us.
2026-03-08 11:05 < The clocks went forward and the pool's didn't. Forty people in the car park.
2026-03-08 11:20 > I was in bed. I regret nothing.
2026-03-11 17:40 < Planting on Sunday the 22nd at two? I've cleared it with the weather.
2026-03-11 17:52 > It's in my calendar. I'm bringing the hat.`,
  marisol: `
2025-01-29 12:15 < Kent, third floor: the coffee machine takes your dollar and gives you soup.
2025-01-29 12:22 > I know that machine. Stand on the left and hit it at knee height.
2025-02-20 17:30 < Can you take my Tuesday? It's French, not Spanish, they mixed up the forms.
2025-02-20 17:41 > Send it over. I'll take it with a clear conscience.
2025-03-12 18:05 < Who pays you on time? I'm still waiting for November.
2025-03-12 18:20 > The county does. The law firms do when they remember that I exist.
2025-04-29 08:10 < Parking in Kent is full. Take the train.
2025-04-29 08:14 > I'm on it. I've been on it since 2019.
2025-06-11 19:20 < Did they give you the glossary for the crane case?
2025-06-11 19:35 > Eighty pages. I'll copy you mine, it has the words they left out.
2025-07-29 16:45 < They want us for a training day in the autumn. Ethics. Again.
2025-07-29 17:02 > My ethics were fine last year. They keep well.
2025-08-27 12:30 < My daughter wants to be an interpreter. Talk her out of it.
2025-08-27 12:44 > Send her to me for a day in traffic court. That does it.
2025-10-02 13:10 < Are you doing the certificate renewal by post or online?
2025-10-02 13:25 > By post. Online it asked me for my grandmother's fax number.
2025-10-22 18:40 < Judge asked for you by name today. I said I'm not offended.
2025-10-22 18:55 > You're a better liar than that. Which judge?
2025-10-22 18:56 < The one with the plants.
2025-12-04 07:20 < Ice on the platform in Kent. Walk like a penguin.
2025-12-04 07:26 > Walking like a penguin.
2026-01-20 17:15 < How many days is your deposition next week?
2026-01-20 17:28 > Four. I've bought throat sweets for a week.
2026-02-12 19:05 < Are you in Kent tomorrow? Lunch?
2026-02-12 19:11 > Yes and yes. Not the soup.
2026-02-26 21:15 < Day four. Are you still speaking?
2026-02-26 21:30 > In three languages and none of them well. One more to go.
2026-03-05 13:05 < Saw you on the platform. You walk faster than the train.
2026-03-05 13:18 > We were done early in courtroom 3. I ran before they changed their minds.
2026-03-12 12:20 < Grace says there's a long one coming in April. Three days, Department 12.
2026-03-12 12:36 > I'll believe it when she writes.`,
  dele: '',
};

// Emmanuel. Sunday evenings, by hand, in 2025: date without a time gets a time from the list below, so the hour varies.
const SUNDAYS_2025 = `
01-05 18:20 Good evening, Daddy. Happy new year once more. I start with my new assistant tomorrow. Eat something hot.
01-12 18:05 Good evening, Daddy. Rain all day. I have tea and a crossword and I hope you have both.
01-19 18:40 Good evening, Daddy. I swam with Sade this morning. She beat me by a length and told everybody.
01-26 18:10 Good evening, Daddy. It was good to see you yesterday. The train home was on time, you'd have approved.
02-02 18:15 Good evening, Daddy. A quiet Sunday. I hope Fola brought you the soup.
02-09 18:30 Good evening, Daddy. I've put your photographs on a new plan with ours. Nothing is lost, not even the ones of the goat.
02-16 18:00 Good evening, Daddy. Snow on the hills and none in the street. Wear the thick socks.
02-23 18:25 Good evening, Daddy. Kofi has his place at the college. You'll say you always knew.
03-02 18:05 Good evening, Daddy. We put the first seeds in. Lorna says it isn't too early. Lorna always says so.
03-09 18:35 Good evening, Daddy. The clocks went forward. Fola will have done yours, but look at the one in the kitchen.
03-16 18:10 Good evening, Daddy. A long week with lawyers is coming. I'll think of you at four with your tea.
03-23 18:20 Good evening, Daddy. I'm home. Thank you for lunch, and for the lecture on commas.
03-30 18:00 Good evening, Daddy. The cherry trees are out on the avenue. I walked under them twice.
04-06 18:15 Good evening, Daddy. Sade is making the pepper soup by herself tonight. Say a prayer for the pot.
04-13 18:30 Good evening, Daddy. The taxes are nearly done. You taught me to keep receipts and I curse you a little every April.
04-20 18:05 Good evening, Daddy. Happy Easter. We had lamb and everyone sang flat.
04-27 18:25 Good evening, Daddy. Tunde ate here and slept on the sofa like a boy of ten.
05-04 18:10 Good evening, Daddy. Warm enough for the balcony today. I hope you sat outside.
05-11 18:45 Good evening, Daddy. The children took me out this morning. There were flowers. I acted surprised.
05-18 18:00 Good evening, Daddy. Kofi went through the old pictures yesterday. He has Bayo's laugh.
05-25 18:20 Good evening, Daddy. A slow day and a good book. I hope yours was the same.
06-01 18:15 Good evening, Daddy. Sade is twenty-nine, so I'm a hundred. Eat well.
06-08 18:05 Good evening, Daddy. The beans are climbing. So is the price of everything else.
06-15 18:10 Good evening, Daddy. Happy Father's Day. I hear you're wearing the ducks.
06-22 18:30 Good evening, Daddy. It stays light until ten. I keep forgetting to go to bed.
06-29 18:00 Good evening, Daddy. The first beans are eaten. You'd have said more salt.
07-06 18:20 Good evening, Daddy. Home again, and I slept all the way. Drink water in this heat.
07-13 18:05 Good evening, Daddy. Tunde has a summer job. He holds a stick and gets paid for it.
07-20 18:35 Good evening, Daddy. I'm watering for two gardens this week. My arms are longer than they were.
07-27 18:15 Good evening, Daddy. Too hot to cook. I had bread and tomatoes at the sink.
08-03 18:10 Good evening, Daddy. The tomatoes have all come at once, like relatives.
08-10 18:50 Good evening, Daddy. I saw Sade's new flat. It has a balcony for one plant.
08-17 18:00 Good evening, Daddy. A small week at work. I cleaned the oven and I don't recommend it.
08-24 18:25 Good evening, Daddy. On Saturday it's your day. The cake is planned to the last crumb.
08-31 18:15 Good evening, Daddy. Eighty-one, and you spoke for forty minutes without a note. Rest today.
09-07 18:20 Good evening, Daddy. I've dug the whole plot over. Don't worry about me, I like digging.
09-14 18:05 Good evening, Daddy. It's done and it was civil. I'm well. Really.
09-21 18:30 Good evening, Daddy. Tunde is twenty-two and brought two friends. There's no rice left in Seattle.
09-28 18:10 Good evening, Daddy. Tunde has started his last year. He says he isn't nervous, so he is.
10-05 18:00 Good evening, Daddy. The heating in the building came on today, with a noise like your old school bus.
10-12 18:40 Good evening, Daddy. Kofi was here and did the dishes without being asked. Write that down.
10-19 18:15 Good evening, Daddy. I'm home. Keep the scarf, it was always too good for me.
10-26 18:05 Good evening, Daddy. There was a storm, but only the garden netting flew. Put the lamp by the bed.
11-02 18:20 Good evening, Daddy. The clocks went back. It's dark at five and I'm in my slippers.
11-09 18:10 Good evening, Daddy. The garden is asleep. Lorna and I cleared it and drank your kind of tea.
11-16 18:00 Good evening, Daddy. I'm putting my papers in order this week. You'd be proud, I've used dividers.
11-23 18:25 Good evening, Daddy. We come on Thursday, Tunde and I. Tell Fola that she's cooking too much.
11-30 18:15 Good evening, Daddy. Thank you for Thursday. The pie never reached Seattle.
12-07 18:05 Good evening, Daddy. Cold and clear. I hope the heating behaves, and the man with the receipt.
12-14 18:30 Good evening, Daddy. The tree is up. It leans, like the one in Ibadan.
12-21 18:10 Good evening, Daddy. A parcel is on its way. Don't shake it.
12-28 18:20 Good evening, Daddy. The house is quiet again and there's too much cake. I hope you ate something hot.`;

// Emmanuel's own texts come on other days. He rings on Wednesdays and answers no Sunday message in writing.
const EMMANUEL = `
2025-01-27 09:05 < Ruth, you left an umbrella. It is of good quality. I shall use it. Daddy
2025-02-26 10:15 < I telephoned last night at six and you were not at home. All is well here. Daddy
2025-02-26 18:32 > I was on the train from Kent, Daddy. I'll ring you after supper.
2025-04-21 08:40 < A happy Easter to you and the children. I have eaten two eggs. Daddy
2025-06-17 09:20 < Please thank Sade for the tie. The ducks have been remarked upon. Daddy
2025-08-31 09:30 < The cake was excellent and insufficient. Daddy
2025-10-20 08:55 < I have your scarf. It is warm. Daddy
2025-12-24 11:10 < The slippers fit. I had believed it was a book. A blessed Christmas to all of you. Daddy
2025-12-24 11:25 > And to you, Daddy. We'll ring tomorrow at noon, all of us at once.
2026-01-26 09:15 < Tell Kofi that he may come and take his photographs. I shall sit. Daddy
2026-03-02 08:50 < I have read the insurance letter again. You were right about page three. Daddy
2026-03-02 09:06 > I'm always right about page three.`;

const line = /^(\d{4}-\d{2}-\d{2}) (\d{2}:\d{2}) ([<>]) (.+)$/;

function buildMessages() {
  const rows = []; // { thread, from: key, at, text, id? }
  for (const [thread, block] of Object.entries({ ...TEXTS, emmanuel: EMMANUEL })) {
    for (const raw of block.split('\n').filter(Boolean)) {
      const m = line.exec(raw);
      if (!m) throw new Error(`messages.cjs cannot read: ${raw}`);
      rows.push({ thread, from: m[3] === '>' ? 'ruth' : thread, at: at(m[1], m[2]), text: m[4] });
    }
  }
  for (const raw of SUNDAYS_2025.split('\n').filter(Boolean)) rows.push({ thread: 'emmanuel', from: 'ruth', at: at(`2025-${raw.slice(0, 5)}`, raw.slice(6, 11)), text: raw.slice(12) });
  // From the queue: every Sunday at 6:00 PM since 4 January 2026.
  for (let d = QUEUE[0].first_at.slice(0, 10); d < '2026-03-13'; d = addDays(d, 7)) rows.push({ thread: 'emmanuel', from: 'ruth', at: at(d, '18:00'), text: SUNDAY });
  for (const m of Object.values(MESSAGES)) rows.push({ thread: m.thread, from: m.from, at: m.at, text: m.text, id: m.id });
  rows.sort((x, y) => Date.parse(x.at) - Date.parse(y.at) || THREADS.indexOf(x.thread) - THREADS.indexOf(y.thread));

  const used = new Set();
  const messages = rows.map((r) => {
    let id = r.id || `msg-${r.thread}-${r.at.slice(0, 10).replace(/-/g, '')}-${r.at.slice(11, 16).replace(':', '')}`;
    if (used.has(id)) throw new Error(`two messages with the id ${id}`);
    used.add(id);
    return {
      id, account_id: ACCOUNT, ...seeded(r.at), conversation_id: convId(r.thread), author_person_id: P[r.from].id, text: r.text,
      sent_at: r.at, received_at: r.at, read_by: [OWNER], retracted: false, attachments: [], edits: [],
    };
  });
  const conversations = THREADS.map((key) => ({ id: convId(key), title: P[key].name, participant_ids: [OWNER, P[key].id], archived: false }));
  return { account_id: ACCOUNT, owner_person_id: OWNER, messages: messages.sort(byTime('sent_at')), conversations };
}

module.exports = { ACCOUNT, buildMessages, people };
