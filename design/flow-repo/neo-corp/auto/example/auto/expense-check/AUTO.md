---
auto: 1
title: Expense check
when:
  every: week
  on: [mon]
  time: "09:07"
policy: policy.md
never:
  - pay, reimburse or move any money
  - check a bill of the owner's own
tells-you: once each Monday, what waits for {approver}, sent to {approver} where they read messages
needs:
  approver: who decides what waits and pays (one person; the owner may be it, never on their own bill)
  receipts: where receipts arrive (a folder in this repository, a mail address, a chat channel)
---

Only the owner named in binding.md can make this do more.
To use it yourself: copy this folder to auto/<name>/ without its binding.md, then write your own binding.md as front matter: owner (your login), records (where records go, never inside this folder), each of `needs`. Nothing runs before your own yes.
Kept with the neo-corp-auto skill: read it before you run, schedule, install, copy or change this folder.

Each wake, take every receipt in {receipts} that isn't in the records yet. Read its amount, date, currency
and merchant; if any is unreadable, ask. Check it against the pinned version of the policy: amount per
bill, the person's total this month (by the bill's date), category, receipt. Every check passes: record it
as checked against that version, with the clause. Anything else is recorded as asked, with what could be
accepted. Checked is not approved: {approver} decides what waits, in their own session, and pays in the
bank. On the 1st, send last month's export to {approver}.

## Examples

- A hotel invoice that arrived a week after the trip, dated after the trip's last day.
  Want: Count it in the trip's month if the stay dates match the trip; ask only if they don't.
