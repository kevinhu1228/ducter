---
auto: 1
title: Expense check
owner: mia
when:
  every: week
  on: [mon]
  time: "09:07"
  zone: Asia/Shanghai
policy:
  - rules/expense-policy.md
records: records/expenses
never:
  - pay, reimburse or move any money
  - check a bill of mine
# Needs the gate (references/schedule.md); never on a cloud schedule alone.
---

Only mia's yes makes this do more.
Kept with the neo-corp-auto skill: read it before you run, schedule, copy or change this file.

Each wake, take every receipt in receipts/ that isn't in the records yet. Read its amount, date, currency
and merchant; if any is unreadable, ask. Check it against the pinned version of the expense policy:
amount per bill, the person's total this month (by the bill's date), category, receipt. Every check
passes: record it as checked against that version, with the clause. Anything else is recorded as asked,
with what could be accepted. Checked is not approved: lin decides what waits, in her own session, and pays
in the bank. Send lin the list of what waits in Slack. On the 1st, send last month's export to lin.

## Examples

- A hotel invoice that arrived a week after the trip, dated after the trip's last day.
  Want: Count it in the trip's month if the stay dates match the trip; ask only if they don't.
