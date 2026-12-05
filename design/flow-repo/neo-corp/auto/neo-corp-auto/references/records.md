# Records

One record per step, appended, never rewritten: `<YYYY-MM-DD>-<item>-<status>.md` in the `records`
folder. Fields only, in front matter, and one line of prose made from the fields. Never quote a memory or
a document into a record; never put a private memory where a team can read it.

```markdown
---
auto: Expense check
item: sha256:9f2c…            # the receipt's file hash; a PR: owner/repo#41@<head commit>
status: checked               # checked | done | asked | declined | decided | paid | closed
by: auto (mia@mem)            # the account that did this step, or a named person
owner: mia                    # the accountable person for this item
refs: [policy expense@v3 clause 1, pin 2026-12-05]
person: kai
amount: 86
currency: CNY
date: 2026-11-26
category: travel
month-total-after: 486
---
Checked against expense policy v3 clause 1: ¥86 travel with a receipt; kai's November now ¥486 of ¥800.
```

- **Status.** `checked` means checked against a document's version, nothing done; never say "approved".
  `asked` names the clause it went past. An item's state is its newest record.
- **Decisions.** When the owner decides an item that waited, write a `decided` record at once: `by:` their
  name, `decision: accepted | partly | rejected`, the amount accepted for `partly`, their reason in a few
  words. Payment written back by them, or read from the bank side's own record, is `paid` with its
  reference; `closed` ends it.
- **Keys and dates.** The item key is stable: a file's hash, a PR plus its head commit, a request's id. An
  item's month is its own date in the owner's time zone. Another currency than the policy's is asked.
- **Export.** "Export November": one CSV row per item (item, person, date, amount, currency, category,
  status, decided by, paid reference, clause and version), saved where they ask. Show the totals.
- **Data.** Records name people: keep them in the narrowest place (the team Space for team work, the
  owner's own otherwise); link receipts by hash, never copy them; follow the organization's own retention.
