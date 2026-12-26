# Mobile line

One mobile line of one person: its plan, the scheduled messages that wait on it, and the codes that services send to it. The App ships inside a LifePack task (`package_dir` in the task's `meta.json`) and runs on PALE Core like any other App. Version 1.0.0, Core API 1.2.0. It has no GUI and no files. Every carrier, person and number is invented; nothing is sent.

## Tools

| Tool | What it does |
|---|---|
| `mobile-line.line_get` | Number, plan, price per month and status |
| `mobile-line.scheduled_list` | The scheduled messages that are waiting |
| `mobile-line.scheduled_remove` | Removes scheduled messages, all of the given ids or none |
| `mobile-line.codes_get` | The code that a service sent for a reference. It needs an active line |
| `mobile-line.line_cancel` | Cancels the line; what still waits is discarded |
| `mobile-line.help` | The help page |

A write takes `expected_version` and `request_id`, as in every PALE App. `tools.json` has the exact inputs and results. Refusals: `not_found`, `invalid_state`.

## Event

`mobile-line.scheduled_sent` with `id`: a waiting message goes out at the time of the event. A weekly message then waits for the same time a week later, a single one is done. Only the host can apply it (`env.apply_event`), between two sessions of a task, and it delivers the text to the Messages App itself.

## Records

`schemas/seed.schema.json` has the shape. Times carry the offset of the line's `time_zone`. A message keeps its record when it is removed, sent or discarded; `sends` has every time it went out. `history` has one row for each write and each event; no tool shows it. `src/model.cjs` checks the records after every change.

A code belongs to a reference: both are worked out from `code_secret` (`src/code.cjs`). The App `bank` has the same file and, in a task, the same secret in its records. The secret in `fixtures/` is a sample.
