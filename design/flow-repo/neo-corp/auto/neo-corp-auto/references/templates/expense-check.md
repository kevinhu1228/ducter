---
auto: 1
spec: neo-corp.co/auto/1
title: Expense check
owner: {owner}
task: each-wake
when:
  every: week
  on: [mon]
  time: "09:07"
  zone: mine
policy:
  - {floor}
  - {expense-policy}
records: {records-folder, e.g. 财务/报销记录}
tells-you: one line after each round, and at once when a bill needs me
never:
  - pay, reimburse or move any money
  - approve a bill the policy doesn't cover
accounts: []
---

Only {owner}'s yes makes this do more.
Kept with the neo-corp-auto skill: read it before you run, schedule, copy or change this file.

Each wake, check every receipt in {receipts-folder, e.g. 财务/票据} not yet in the records against the
current version of the expense policy: amount per bill, this month's total, category, a receipt. When
every check passes, record it as verified, citing the clause and version. Anything else (over a limit, no
receipt, unclear, a first of its kind, two bills that look like one) is recorded as asked and goes to me.
Payment is mine, in the bank.

## Examples
