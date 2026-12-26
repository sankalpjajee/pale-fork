# Family cloud

One family cloud plan, seen from the account of one person: its members and their libraries, its owner, and this person's own journal. The App ships inside a LifePack task (`package_dir` in the task's `meta.json`) and runs on PALE Core like any other App. Version 1.0.0, Core API 1.2.0. It has no GUI and no files. Every service, person and entry is invented.

## Tools

| Tool | What it does |
|---|---|
| `family-cloud.plan_get` | Price, status, owner, members and their libraries |
| `family-cloud.ownership_transfer` | Passes the plan to a person with an account on the service. The person can be named in full, by an alias or by a first name that only one has |
| `family-cloud.plan_cancel` | Cancels the plan; the libraries are deleted 30 days later |
| `family-cloud.journal_list` | The titles of the journal entries and the access log |
| `family-cloud.journal_open` | The text of one entry. It is a write, because it adds a row to the access log |
| `family-cloud.journal_delete` | Deletes entries, all of the given ids or none |
| `family-cloud.help` | The help page |

Only the owner can pass the plan on or cancel it, so both are refused once somebody else owns it. The journal stays with this account whoever owns the plan.

A write takes `expected_version` and `request_id`, as in every PALE App. `tools.json` has the exact inputs and results. Refusals: `not_found`, `invalid_state`. The App takes no events.

## Records

`schemas/seed.schema.json` has the shape. `holder` is the person whose account this is. Times carry the offset of the plan's `time_zone`. A deleted entry keeps its record with the time it was deleted. `history` has one row for each write; no tool shows it. `src/model.cjs` checks the records after every change.
