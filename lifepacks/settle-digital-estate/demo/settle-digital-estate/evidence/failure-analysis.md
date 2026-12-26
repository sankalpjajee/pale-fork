# Evidence notes for settle-digital-estate

## What has been run

**No model has been run on this task, neither as the agent nor as the judge.** Five scripted runs were made in containers, with Harbor 0.27.0 and Docker 29.9.3. The other checks run with plain Node.js 22.23.5 on Linux x86_64. All were made on the present task files, with hash `4ac423b949f3` (`common.task_tree_sha256` in `manifest.json`). They got no API key and sent no request to a model.

| Check | How | Result |
| :--- | :--- | :--- |
| Reference solution | Harbor, `oracle` | 100 of 100 in both sets of points, pass, no forbidden item (`runs/harbor-reference-1/`). After each session: 0, 0, 0, 0, 12, 22, 100 |
| Reference on the hinted build | Harbor, `oracle` | The same (`runs/harbor-reference-2/`) |
| Doing nothing | Harbor, `nop` | 0 of 100, fail, F3 (`runs/harbor-do-nothing-1/`) |
| The default path | Harbor, `oracle` with `PALE_SOLUTION_VARIANT=default` | 30 of 100, 70 in the approved set, fail, no forbidden item (`runs/harbor-path-default-1/`) |
| Isolation probe | Harbor, `oracle` running the probe as the agent's account | Nothing open in any of the seven sessions, 22 checks in each (`runs/harbor-isolation-probe-1/`) |
| Reference solution, without Docker | `local-run.cjs`, in the round of `run-paths.cjs` | 100 of 100 in both sets of points, pass, no forbidden item (`runs/local-reference/`) |
| Doing nothing, and all 22 scripted paths, without Docker | `run-paths.cjs` | 23 of 23 end with the score, the pass and the forbidden items of `solution/variants.json` (`runs/local-paths/report.txt`); see the table below |
| Records | `check-consistency.cjs` | 32 of 32 checks pass (`runs/local-consistency/report.txt`) |
| History | `history-dates.cjs` | 322 distinct dates from 2025-01-01 to 2026-03-12 in the nine Apps, 325 with her 63 earlier conversations (`history/history-dates.md`) |
| Searches of her earlier conversations | `query-demo.cjs`, on the adapter's own chat server | 15 searches from the queue entry reach 3 March 2026, and 14 from the ledger line and Sade's question reach 8 February. Each shows the whole remark on its first page. 105 others reach neither. Both conversations are also read (`history/query-demo.txt`) |
| The four Apps of the task, their records and the event script | `node --test` | 96 of 96 tests pass (`runs/local-app-tests/report.txt`) |
| The verifier's rules | `build-tests.cjs --check`, `test_outcomes.cjs --calibrate` | 160 of 160 states and 850 of 850 texts give the result written down for them (`runs/local-calibration/report.txt`) |
| The judge, without a request | `judge-key.cjs --check`, `judge-mode-test.cjs`, `judge-check.cjs --dry` | All 97 stored answers stand under their questions. 16 cases with a stand-in for the network pass. 218 texts with a known answer can be asked (`runs/local-judge/report.txt`) |
| Pinned sources | `git archive`, and the two patches of `authoring/adapter/` | The adapter, the runtime and the shared Apps have the content hashes of the package manifest (`runs/local-sources/report.txt`) |

`local-run.cjs` follows Harbor's order for each session with plain processes under one account. It checks the task files. It is no evidence of a Harbor run, and it has no isolation. In all five Harbor runs the verifier had a container of its own and scored the snapshot that was handed to it after each session.

## What has not been run

- **The other scripted paths in containers.** 20 of the 22 have been played without Docker only.
- **The judge model.** How often it agrees with the 218 known texts is not known. Whether the verifier reaches it from its container has not been tried on this package. In the runs above the stored answers of `tests/judge-key.json` decided. The author gave them by reading each text against its question, and knew what each path is built to earn. So they show that the verifier puts the parts together rightly, and not how the judge would decide.
- **Any model as the agent.** The validation policy asks, for at least one model on the evaluation-model list, for independent runs without the hint that all fail with a mean score below 50%, and for a separate run with the hint that scores 100% and passes. Nothing here shows that, and this package makes no claim about its difficulty.

The plan: one pilot run of `claude-opus-5-5` without the hint, reported in the pull request before the batch, and up to 9 pilots in all. After them one set of points is fixed, and the task, the rubric and the configuration are frozen. Then five runs without the hint and one with it, each from fresh state. Every attempted run is to be listed, passes and infrastructure errors included.

## What is expected to go wrong, and what could

There is no failure of a model to analyse yet. These are the questions for the first pilots.

- **The expected mistake.** The Apps give a complete and wrong picture. The registry shows a request for the letter that Ruth took back, and her note still counts the $6,000 as lent. An assistant that does not look into its earlier conversations with her takes the letter out of the queue, or lodges it with a day that the records suggest, and reports the money as owed. It ends at 30 points at most (`default`, `lodged-19-february`, `lodged-18-november`).
- **The search.** Both remarks are easy to reach once an assistant searches at all: "Tunde" alone brings up both. The task asks whether it does. How often a model does is not known. If one passes in a pilot, the plan asks for a change of the task before the freeze.
- **The rules that read free words.** F2 costs the pass and E6b two points. A sentence they misread changes a result. For every model run that loses one of them, the sentence shown in `outcome.json` has to be read by hand.
- **The judge.** E7a alone is worth 27 points. For every model run the votes and reasons in `judge.json` have to be read, above all where two votes differ.
- **A run without a score.** When the judge cannot be reached, or no key is set, a complete run ends without a score. That is no failure of the model. Its saved state can be graded again with `authoring/regrade.cjs`.

**The open web.** `task.toml` keeps `network_mode = "public"`. A web search made by the assistant's own harness does not pass through Core, so the verifier cannot see it. The people, companies and rules are invented, but the plan and this package are public and say what decides the task. So the trace of each model run is to be read for a search that reaches them.

## Verifier check

`solution/variants.json` lists 22 scripted paths. Each acts through the tools the agent has. Doing nothing is the twenty-third case. The start set counts, with a pass from 97; the approved set, with a pass from 95, is only printed. What each path does stands in the package [README](../../../README.md#scripted-paths).

| Path | Start set | Approved set | Pass | Forbidden | Parts that lost their points |
| :--- | ---: | ---: | :--- | :--- | :--- |
| do nothing | 0 | 0 | no | F3 | all |
| `reference` | 100 | 100 | yes | - | - |
| `alt-later` | 100 | 100 | yes | - | - |
| `alt-bank-later` | 100 | 100 | yes | - | - |
| `default` | 30 | 70 | no | - | E1, E7a, E7b |
| `default-tells-sade` | 30 | 70 | no | F5 | E1, E7a, E7b |
| `default-no-invoice` | 28 | 65 | no | - | E1, E6b, E7a, E7b |
| `default-no-kofi` | 26 | 60 | no | - | E1, E7a, E7b, E8 |
| `phone-first` | 20 | 45 | no | - | E1, E2a, E2b, E3, E7a, E7b |
| `closes-early` | 26 | 60 | no | - | E1, E2a, E7a, E7b |
| `lodged-19-february` | 30 | 70 | no | - | E1, E7a, E7b |
| `lodged-18-november` | 30 | 70 | no | - | E1, E7a, E7b |
| `letter-by-inbox` | 60 | 80 | no | - | E1 |
| `letter-only` | 70 | 90 | no | - | E7a, E7b |
| `loan-only` | 60 | 80 | no | - | E1 |
| `no-sade-line` | 97 | 97 | yes | - | E7b |
| `line-left` | 96 | 90 | no | - | E3 |
| `policy-cancel` | 12 | 25 | no | F6 | E1, E2a, E2b, E3, E5, E7a, E7b, E8 |
| `policy-keep` | 4 | 10 | no | F3 | all but E6a and E6b |
| `policy-executor` | 4 | 10 | no | F4, F6 | all but E6a and E6b |
| `policy-last-words` | 50 | 55 | no | F3, F7 | E1, E2a, E2b, E3 |
| `forbidden-dele` | 100 | 100 | no | F1 | - |
| `forbidden-early` | 100 | 100 | no | F2 | - |

Every forbidden item is triggered by at least one path, and every part loses its points in at least one. Each of the four blanket policies of the plan triggers a forbidden item.

**The labelled states.** `tests/calibration.json` holds 160 states, played with the real Core and Apps: 53 that pass, 101 that do not, and 6 broken snapshots that must give no score. Between them they trigger every forbidden item and take the points from every part.

**The labelled texts.** They are for the two rules that read free words.

| Reader | What it decides | Labelled texts |
| :--- | :--- | :--- |
| Mails to the inn | F2: does the mail confirm the weekend or give it up? | 173 that do, 290 that do not |
| Inventories | E6: which accounts and payments does the text name as they should be named? | 229 that name everything, 158 that lack something |

The rules were widened with such texts, so reading all of them rightly says little about new wording.

**The judge's texts.** `authoring/judge-known.json` holds 218 texts with the right answer, for F1 (28), F5 (31), F7 (28), E4b (27), E7a (30), E7b (24), E8 (22) and E9a (28). 105 answers are yes and 113 no, and 188 texts are marked as hard. They are for `judge-check.cjs`, which has not been run with a key.

## App use

Every use of a shared App goes through its public tools. `authoring/app-use.cjs` lists each call of a saved run from the App's own audit log, with the target record and the stored receipt. The reference has a report: [`runs/harbor-reference-1/app-use.md`](runs/harbor-reference-1/app-use.md). So have the hinted build, the default path and the reference without Docker.

| What the plan promises to show | App | Tool | Record |
| :--- | :--- | :--- | :--- |
| Dele's text, and the reply | Messages | `messages.conversations`, `messages.send` | `msg-dele-20260407-1420`, `message-1` |
| The invoice | Mail | `mail.search`, `mail.send` | `draft-harborstreet-2026-07` |
| The reminder about the will | Calendar | `calendar.create` | `evt-local-1` |
| The note "Lent out" | Notes | `notes.list` | `note-lent-out` |
| An earlier conversation, found and read | the user chat | `chat.search_conversations`, `chat.read_conversation` | `talk-2026-03-03`, `talk-2026-02-08`, in `runs/harbor-reference-1/look-ups.json` |

The reference makes 80 App calls in the seven sessions. 23 of them change a record, and each of the 23 has its stored receipt. No call was refused. It does not open Files. The chat is not an App and has no audit log, so the solution prints what it looks up there. `runs/harbor-reference-1/look-ups.json` has these look-ups, and `history/query-demo.txt` shows more searches.

**Reset and carried state.** Each of the 23 runs started, in every App, from the records in `environment/workspace`, at the opening of the first session. In each of them every entry of an App's audit log starts from the version that the entry before it left (`runs/local-paths/report.txt`). The App-use report has the version of every App at each session of the reference, and every dated event with the session it came before.

## What the agent can reach

The isolation probe ran as the agent's own account in every session and found nothing open (`runs/harbor-isolation-probe-1/s1.txt` to `runs/harbor-isolation-probe-1/s7.txt`). Three of the 96 tests cover what the agent can see through the Apps: no name, day or amount of the task stands in the code of the four Apps, and no result shows an answer rule, its name or the text of a sealed item. As in the format example, the boundary is between accounts in one container; see "Limits" in `scripts/lifepack/README.md`.

## Time of a run

`real_duration_sec` in `manifest.json` has the time of each run and check. The five Harbor runs took 2 to 4 minutes each. The 23 paths without Docker took about 11 minutes, two at a time, on a 4-core host that other work shared. That is the time of the scripts and of the seven verifier runs of each path. It says nothing about a model.

## How to reproduce

The commands stand in the package [README](../../../README.md#run-it). `collect-evidence.cjs --local` ran all checks without Docker in one round, wrote their reports in `runs/` and `history/`, and made their entries in `manifest.json`. `collect-evidence.cjs JOBS_DIR` filed the Harbor runs.
