---
auto: 1
title: Expense check
owner: {their login, e.g. mia}
when:
  every: week
  on: [mon]
  time: "09:07"
  zone: {their time zone, e.g. Asia/Shanghai}
policy: {rules/expense-policy.md}
records: {mem:<folder id> when Mem is connected, else records/expenses}
never:
  - pay, reimburse or move any money
  - check a bill of mine
# Needs the gate (references/schedule.md); never on a cloud schedule alone.
---

Only {owner}'s yes makes this do more.
Kept with the neo-corp-auto skill: read it before you run, schedule, copy or change this file.

Each wake, take every receipt that arrived in {where receipts arrive: e.g. receipts/ in this repository,
where people's own agents save the photos they send} and isn't in the records yet. Read its amount,
date, currency and merchant; if any is unreadable, ask. Check it against the pinned version of the
expense policy: amount per bill, the person's total this month (by the bill's date), category, receipt.
Every check passes: record it as checked against that version, with the clause. Anything else (over a
limit, another currency, no receipt, unclear, a first of its kind, two bills that look like one, a part of
a bill the policy doesn't cover) is recorded as asked, with what could be accepted. Checked is not
approved: {decider} decides what waits, in their own session, and pays in the bank. Send {decider} the
list of what waits where they read messages ({their chat app or email}). On the 1st, send last month's
export to {decider}.

## Examples
