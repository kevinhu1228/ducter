---
auto: 1
spec: neo-corp.co/auto/1
title: Expense checker
task: each-item
owner: mia
runs-on: mia
inbox: expenses
policy: [mem:artifact/expense-policy]
records: 财务/报销记录
tells-you: one evening digest of what it verified, and at once when a bill needs me
never:
  - pay, reimburse or move any money
  - check a bill of mine
accounts: [expenses-reader]
backup: tao
---

Only mia's yes makes this do more.

每张报销单只做核对，不付款。按 Mem 里「财务/报销准则」的当前版本核对：金额、城市、日期、票据、每月合计，
都对得上就标记「已按制度 v{n} 核对」并写一条记录到「财务/报销记录」，付款由银行那边的人点确认。
差一样东西（票据、哪次出差、谁同意的）就问报销人一句；超出制度、任何例外、第一次报销、我自己的单子、
制度里说不清的地方、系统出错，都交给我。每个结论都写明依据的条款和版本。
