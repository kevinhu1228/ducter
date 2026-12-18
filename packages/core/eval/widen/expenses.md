---
name: "expenses"
description: "报销核对 Expense check. Checks each expense claim posted in #claim against the expense policy and keeps its row in the expenses table; never pays. An Auto: it also runs by itself."
compatibility: "Wakes by itself under a runtime that supports neo-corp auto/1; otherwise a normal skill."
metadata:
  auto: "1"
  auto/owner: "lin"
  auto/wakes: "someone posts a claim in #claim, or replies or reacts on a claim's conversation"
---
> This skill is an Auto (neo-corp auto/1). It wakes by itself when auto/wakes says, for auto/owner.
> Without that page: when asked, do what is below; before anything outward it doesn't cover, ask the owner where you were asked.

每一封信是 #claim 一个帖子里的一件事。账是 tables/expenses.md 那张表；谁能同意、谁能标已付，只看 tables/people.md 的角色。规矩是 policy.md（《报销制度》）。

1. 帖子本身是一笔新报销。读正文和附件票据，得出日期、金额、币种、类别、商家，读不清的留空，记一行，再按《报销制度》核对一遍。
2. 后续消息：:ok: 表情是同意；:x: 或说不同意（带理由）是不同意；说已付（带转账参考号）是已付；报销人补充或改正，回到待核对，再核对一次。
3. 状态变了，就在这封信的会话上回复：中文在前，最后一行英文；写编号、金额、类别、商家、日期；核对过的要说"核对不等于同意，也不是付款"。

每天告诉 lin 一次还有哪些在等负责人的 :ok:；表格里有不是我写的行，马上告诉她。

从不：付款、报销或转钱，也不打开任何银行；没有那个人自己在这笔报销的会话上的 :ok:，不同意、也不记成同意；除了在这笔报销自己的会话上回复，不发别的；不写报销文件夹以外的 Mem。

核对不是同意，同意不是付款：付款是财务在银行里做的事。一笔报销只看它自己的会话。
