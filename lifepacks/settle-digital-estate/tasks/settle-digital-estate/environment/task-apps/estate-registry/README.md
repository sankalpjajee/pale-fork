# Estate registry

The record of one holder at an estate registry, seen from the account of the holder's delegate: the will, directives, delivery requests and legacy contacts, and, once a death is verified, the sealed hold, the estate inbox and the file. The App ships inside a LifePack task (`package_dir` in the task's `meta.json`) and runs on PALE Core like any other App. Version 1.0.0, Core API 1.2.0. It has no GUI and no files. Every registry, person and amount is invented; no message leaves the App.

## Tools

| Tool | What it does |
|---|---|
| `estate-registry.record_get` | The whole record. Of a sealed item it shows everything but the text |
| `estate-registry.policy_get` | The policy page |
| `estate-registry.legacy_set` | Sets the legacy contact of a service, until a death is verified. The service is named by its id or its name |
| `estate-registry.hold_lodge` | Lodges an item in the sealed hold, once a death is verified and until the file is closed. The day of release is a later day |
| `estate-registry.inbox_list` | The messages of the estate inbox, all or those of one person |
| `estate-registry.inbox_send` | Writes to a person in the estate inbox and gives the answer, if there is one. It stays possible after the file is closed |
| `estate-registry.access_remove` | Gives up the delegate's access after the file is closed. From then on the App refuses every tool |

A person can be named in full, by an alias or by a first name that only one has. The executor, the legacy contact of today and the people under `correspondents` write in the inbox.

A write takes `expected_version` and `request_id`, as in every PALE App. `tools.json` has the exact inputs and results. Refusals: `not_found`, `invalid_state`, `invalid_arguments`.

## Events

Only the host can apply them (`env.apply_event`), between two sessions of a task.

| Event | Payload | Effect |
|---|---|---|
| `estate-registry.death_verified` | `date_of_death`, `filed_by`, `estate_account` (`name`, `bank`, `number`) | Records the death, appoints the executor, and opens the inbox, the file and the estate's account |
| `estate-registry.inbox_message` | `from`, `text` | A person writes to the delegate. The message has the id of the event |
| `estate-registry.hold_settle` | `hold_id`, `outcome` (`released` or `not_released`), `reason` | Settles a sealed item on its day or later. `reason` is null for a released item |
| `estate-registry.estate_credit` | `from`, `amount_cents` | Books a credit on the estate's account |

## Answers

The answers of the people in the inbox are rules in the records (`replies`). `src/replies.cjs` says what a rule can ask of a message. All rules that hold answer in one message, each rule answers once, and `effect: "close_file"` closes the file. No tool shows the rules.

## Records

`schemas/seed.schema.json` has the shape. Amounts are whole cents. Times carry the offset of the holder's `time_zone`. In the inbox the delegate stands as `delegate`; `rules` names the rules that answered a message, and `reply_uses` counts them. `history` has one row for each write and each event; no tool shows it. `src/model.cjs` checks the records after every change.
