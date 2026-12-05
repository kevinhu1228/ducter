---
auto: 1
title: Expense check
owner: {owner}
task: each-wake
when:
  every: week
  on: [mon]
  time: "09:07"
  zone: mine
policy:
  - {expense-policy}
records: {records-folder, e.g. 财务/报销记录}
tells-you: one line after each round, and at once when a bill needs me
never:
  - pay, reimburse or move any money
  - check a bill of mine
accounts: []
---

Only {owner}'s yes makes this do more.
Kept with the neo-corp-auto skill: read it before you run, schedule, copy or change this file.

Each wake, take every receipt that arrived in {where receipts arrive: photos people send their own agent
saved to 财务/票据, a forwarded mail, a shared folder} and isn't in the records yet. Read its amount,
date, currency and merchant; if any is unreadable, ask. Check it against the newest approved version of the
expense policy: amount per bill, the person's total this month (by the bill's date), category, receipt.
Every check passes: record it as checked against that version, with the clause. Anything else (over a
limit, another currency, no receipt, unclear, a first of its kind, two bills that look like one, a part of
a bill the policy doesn't cover) is recorded as asked, with what I could accept. Checked is not approved:
I decide what waits, and payment is mine, in the bank. On the 1st, give me last month's export.

## Examples
