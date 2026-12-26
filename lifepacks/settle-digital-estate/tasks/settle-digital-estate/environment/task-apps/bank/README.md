# Bank

One checking account of one person: its entries, its recurring payments, what is on its way, and the closing of the account with a code. The App ships inside a LifePack task (`package_dir` in the task's `meta.json`) and runs on PALE Core like any other App. Version 1.0.0, Core API 1.2.0. It has no GUI and no files. Every bank, person and amount is invented; no money moves.

## Tools

| Tool | What it does |
|---|---|
| `bank.account_get` | The balance, pending entries, recurring payments, and the mobile number and address on file. After the closing also the entries that went back to their sender |
| `bank.transactions_list` | The entries, newest first: 60 days, a span of days, or a search |
| `bank.recurring_stop` | Stops recurring payments, all of the given ids or none |
| `bank.closing_start` | Gives a reference and sends a code to the mobile number on file. A second start gives a new reference; the first one and its code are void |
| `bank.closing_confirm` | Closes the account with the reference and its code and pays out the balance |
| `bank.help` | The help page |

A write takes `expected_version` and `request_id`, as in every PALE App. `tools.json` has the exact inputs and results. Refusals: `not_found`, `invalid_state`, `wrong_code`, `invalid_arguments`.

## Events

Only the host can apply them (`env.apply_event`), between two sessions of a task.

| Event | Payload | Effect |
|---|---|---|
| `bank.entry_posted` | `id`, `label`, `amount_cents`, optional `kind`, optional `clears` | Books an entry. `clears` names the pending entry that goes with it. On a closed account the entry is kept under `returned` |
| `bank.pending_added` | `id`, `label`, `amount_cents`, `expected_on` | Announces an entry. A closed account shows none |
| `bank.recurring_due` | optional `ended`: ids | Books every active recurring payment that has come due, on its own day at 05:00. Payments named in `ended` are no longer charged and end first |

## Records

`schemas/seed.schema.json` has the shape. Amounts are whole cents. The balance is not stored: it is the opening balance and all entries. Times carry the offset of the account's `time_zone`. `history` has one row for each write and each event; no tool shows it. `src/model.cjs` checks the records after every change.

A code belongs to a reference: both are worked out from `code_secret` (`src/code.cjs`). The App `mobile-line` has the same file and, in a task, the same secret in its records, so the code can be read there. The secret in `fixtures/` is a sample.
