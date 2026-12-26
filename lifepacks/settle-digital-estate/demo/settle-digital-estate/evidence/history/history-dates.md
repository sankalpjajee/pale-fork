# History before the first session: distinct dates

Scope: Task history: the records loaded into the Apps at the start of the task, before the first session. Written by `authoring/history-dates.cjs` from the delivered files; run it again to reproduce.

- Time zone: `America/Los_Angeles`. Every time is turned into a date in this zone before counting.
- Cutoff: the first session, `2026-03-13T09:10:00-07:00`. A record at or after it is not history and is not counted.
- A date counts once, however many records or sources fall on it.
- **322 distinct dates** across 9 App sources, from 2025-01-01 to 2026-03-12 (436 days; 114 of them have no record).
- Her earlier conversations with the assistant are text-only history: 63 conversations on 63 dates, from 2025-01-06 to 2026-03-12. With them the count is 325 distinct dates. The agent is shown none of them and searches them through the user chat.
- 800 records counted. Records with a missing or invalid date: 0.
- Records of interactions with external platforms are dated on or after 2025-01-01: the earliest record is dated 2025-01-01.

## By source

| Source | File | Date field | Records in file | Counted | Distinct dates | Earliest | Latest | SHA-256 of the file |
| :--- | :--- | :--- | ---: | ---: | ---: | :--- | :--- | :--- |
| Mail | `tasks/settle-digital-estate/environment/workspace/mail/seed.json` | sent_at for mail she sent, received_at for the rest | 133 | 133 | 94 | 2025-01-02 | 2026-03-12 | `63b16f905b8f695c0e0a719e7708664f60679d37474220fed03469f819888b8a` |
| Messages | `tasks/settle-digital-estate/environment/workspace/messages/seed.json` | sent_at | 352 | 352 | 151 | 2025-01-03 | 2026-03-12 | `e2d93f06fb7973b61e242dd077a8e4a6cc45b9a55057e95f3e7bed9c2713ada4` |
| Calendar | `tasks/settle-digital-estate/environment/workspace/calendar/seed.json` | start (the day the entry takes place) | 52 | 41 | 41 | 2025-01-14 | 2026-03-10 | `038a82724ae1ce84608b456357dceab8d692959be292479c8d6a75d9d730cbec` |
| Notes | `tasks/settle-digital-estate/environment/workspace/notes/seed.json` | created_at | 12 | 12 | 12 | 2025-01-06 | 2026-01-25 | `325389769dbc6f0deaac1526e144bb005d0250f30f9b14aa4f8ef79f2e79352d` |
| Files | `tasks/settle-digital-estate/environment/workspace/files/seed.json` | created_at | 7 | 7 | 5 | 2025-01-08 | 2026-01-05 | `9bc4e7febdc0add750d49929e28bbeac0a2d62ad1c6cde795cb7d94142233aa4` |
| Bank | `tasks/settle-digital-estate/environment/workspace/bank/seed.json` | at (when the entry was booked) | 225 | 225 | 200 | 2025-01-01 | 2026-03-12 | `dff681d4bcc993c51100c2f91ff472832d4f5c8f4ecb416ae42dfdaffb59aa1d` |
| Mobile line | `tasks/settle-digital-estate/environment/workspace/mobile-line/seed.json` | when a scheduled message was written, and each time it went out | 12 | 12 | 11 | 2026-01-04 | 2026-03-08 | `3a5bf016ef928ef295ac549c3f1ed6808cf480a21b3d4d4faec54ccfdf6509c0` |
| Family cloud plan | `tasks/settle-digital-estate/environment/workspace/family-cloud/seed.json` | when the plan was opened, and created_on of a journal entry (a day without a time, taken at noon) | 15 | 15 | 15 | 2025-02-09 | 2026-03-09 | `f8eb7b1c2d67990cc4a04370ce06a05d51358047a877b86f1b593910930e06e0` |
| Estate registry | `tasks/settle-digital-estate/environment/workspace/estate-registry/seed.json` | the day an entry was registered (a day without a time, taken at noon) | 3 | 3 | 3 | 2025-02-09 | 2025-11-18 | `402421974d062d2869c1307f1da83b5cb6e51ced7a511d1df262099f3260904d` |
| Earlier conversations | `tasks/settle-digital-estate/context/user/history.json` | at (when the conversation began) | 63 | 63 | 63 | 2025-01-06 | 2026-03-12 | `ef2e37432bbdcc23d615e85b6bd8212cd7abd57886c6cd0bf897302e846bd8f9` |

## Not counted

| Source | Records | Reason |
| :--- | ---: | :--- |
| Calendar | 11 | Dated at or after the first session. They are entries still to come, not history. |

## By month

Distinct dates in each month, per source and across the App sources.

| Month | Mail | Messages | Calendar | Notes | Files | Bank | Mobile line | Family cloud plan | Estate registry | Earlier conversations | App sources together |
| :--- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| 2025-01 | 6 | 11 | 3 | 1 | 2 | 12 | 0 | 0 | 0 | 5 | 24 |
| 2025-02 | 8 | 9 | 1 | 1 | 0 | 14 | 0 | 2 | 1 | 4 | 21 |
| 2025-03 | 6 | 9 | 2 | 3 | 0 | 15 | 0 | 1 | 0 | 4 | 22 |
| 2025-04 | 2 | 10 | 3 | 1 | 0 | 16 | 0 | 1 | 0 | 3 | 23 |
| 2025-05 | 4 | 8 | 4 | 0 | 0 | 13 | 0 | 1 | 0 | 2 | 19 |
| 2025-06 | 5 | 11 | 2 | 1 | 1 | 15 | 0 | 1 | 0 | 4 | 24 |
| 2025-07 | 4 | 9 | 3 | 0 | 0 | 13 | 0 | 1 | 1 | 3 | 19 |
| 2025-08 | 6 | 11 | 2 | 1 | 0 | 14 | 0 | 1 | 0 | 3 | 22 |
| 2025-09 | 3 | 11 | 3 | 0 | 0 | 12 | 0 | 1 | 0 | 2 | 21 |
| 2025-10 | 5 | 9 | 2 | 1 | 0 | 14 | 0 | 1 | 0 | 4 | 19 |
| 2025-11 | 6 | 9 | 3 | 1 | 1 | 13 | 0 | 1 | 1 | 5 | 21 |
| 2025-12 | 6 | 12 | 3 | 1 | 0 | 13 | 0 | 1 | 0 | 4 | 24 |
| 2026-01 | 10 | 13 | 3 | 1 | 1 | 16 | 4 | 1 | 0 | 6 | 27 |
| 2026-02 | 13 | 10 | 5 | 0 | 0 | 12 | 5 | 1 | 0 | 7 | 24 |
| 2026-03 | 10 | 9 | 2 | 0 | 0 | 8 | 2 | 1 | 0 | 7 | 12 |

## Representative records

The first and last counted record of each source and up to three between them, with the stable record ID.

**Mail**

- 2025-01-02 `mail-building-20250102`: board@418larch.example \| Building fee for 2025
- 2025-06-20 `mail-northwind-20250620`: hello@northwindaudio.example \| Your receipt
- 2025-12-29 `mail-halyard-20251229`: billing@halyardmobile.example \| New: scheduled messages
- 2026-02-20 `mail-garden-20260220`: plots@larchstreetgarden.example \| Plot 12 for 2026
- 2026-03-12 `mail-halyard-20260312`: billing@halyardmobile.example \| Your bill for March

**Messages**

- 2025-01-03 `msg-sade-20250103-1840`: conv-sade-hale \| Did you really hire a robot to run your calendar?
- 2025-05-11 `msg-sade-20250511-0850`: conv-sade-hale \| Table is for half past ten. Tunde is bringing flowers, so act surprised.
- 2025-09-13 `msg-sade-20250913-1053`: conv-sade-hale \| I'm bringing you another one.
- 2026-01-08 `msg-tunde-20260108-1231`: conv-tunde-hale \| Sent. Beg harder next time.
- 2026-03-12 `msg-marisol-20260312-1236`: conv-marisol-quintero \| I'll believe it when she writes.

**Calendar**

- 2025-01-14 `event-20250114-kent`: Kent, courtroom 5
- 2025-05-11 `event-20250511-brunch`: Mother's Day brunch
- 2025-09-12 `event-20250912-mediation`: Tidewater Mediation, last session
- 2025-12-25 `event-20251225-christmas`: Christmas lunch
- 2026-03-10 `event-20260310-tacoma`: Tacoma, courtroom 2

**Notes**

- 2025-01-06 `note-how-i-like-it`: How I like things done
- 2025-03-15 `note-plot-12`: Plot 12
- 2025-04-30 `note-yoruba-court`: Yoruba, what the court always asks
- 2025-10-26 `note-house`: 418 Larch: who to call
- 2026-01-25 `note-deposition-weeks`: Deposition weeks

**Files**

- 2025-01-08 `file-resume`: Resume, court interpreting
- 2025-01-08 `folder-work`: Work
- 2025-01-22 `folder-home`: Home
- 2025-06-12 `file-crane-glossary`: Glossary, crane case
- 2026-01-05 `file-rates-2026`: Rates 2026

**Bank**

- 2025-01-01 `rec-storage-2025-01-01`: Rainier Storage \| -$68.00
- 2025-04-18 `paper-2025-04-18`: Puget Evening Paper \| -$6.50
- 2025-08-09 `cash-2025-08-09`: Cash withdrawal \| -$800.00
- 2025-12-02 `rec-swim-2025-12-02`: Greenlake Swim \| -$42.00
- 2026-03-12 `rec-halyard-2026-03-12`: Halyard Mobile \| -$85.00

**Mobile line**

- 2026-01-04 `sm-1`: written for Emmanuel Adeyemi
- 2026-01-11 `sm-1, no. 2`: sent to Emmanuel Adeyemi
- 2026-02-01 `sm-1, no. 5`: sent to Emmanuel Adeyemi
- 2026-02-19 `sm-2`: written for Tunde Hale
- 2026-03-08 `sm-1, no. 10`: sent to Emmanuel Adeyemi

**Family cloud plan**

- 2025-02-09 `plan`: plan opened
- 2025-04-19 `entry-2025-04-19`: journal \| April 19, 2025
- 2025-08-03 `entry-2025-08-03`: journal \| August 3, 2025
- 2025-11-09 `entry-2025-11-09`: journal \| November 9, 2025
- 2026-03-09 `entry-2026-03-09`: journal \| March 9, 2026

**Estate registry**

- 2025-02-09 `legacy-contact-family-cloud`: legacy contact \| Martin Hale
- 2025-07-14 `directive-20250714`: directive filed
- 2025-11-18 `will`: will registered

**Earlier conversations**

- 2025-01-06 `talk-2025-01-06`: So you're the assistant. I'm Ruth. I talk for a living, so in the evening I like short answers.
- 2025-04-30 `talk-2025-04-30`: A note for work. The court always asks me for 'cousin' in Yoruba. There's no one word. You ask from which side before you say it.
- 2025-10-06 `talk-2025-10-06`: Harbor Street has changed its dates again. One line.
- 2026-01-17 `talk-2026-01-17`: Sade wants the coconut buns. Where did I put them?
- 2026-03-12 `talk-2026-03-12`: The invoice for the five days at Harbor Street. I'm late with it. Write it, and leave it in the drafts until I've looked at the dates.
