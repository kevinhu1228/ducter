---
name: "expense-check"
description: "报销核对. Checks each expense claim posted in the #claim channel against the expense policy and keeps its row in the expenses table; never pays. An Auto: it also runs by itself."
compatibility: "Wakes by itself under a runtime that supports neo-corp auto/1; otherwise a normal skill. Needs the nowledge-co/flow checkout (tools/ledger, expenses/)."
metadata:
  auto: "1"
  auto/owner: wey-gu
  auto/wakes: "someone posts a claim, or replies or reacts in a claim's thread, in #claim"
---
> This skill is an Auto (neo-corp auto/1). It wakes by itself when auto/wakes says, for auto/owner.
> To set it up, run one round, or make another, follow https://neo-corp.co/auto/1/SKILL.md. The words below always win over that page.
> Without that page: when asked, do what is below; before anything outward it doesn't cover, ask the owner where you were asked.

每一封信是 #claim 一个帖子里的一件事。账是 auto/tables/expenses.md 那张表，下面的 L 指 `python3 tools/ledger/ledger.py --table auto/tables/expenses.md --folder <报销文件夹的 id>`。谁能同意、谁能标已付，只看 auto/tables/people.md 的角色；能报销的人是同一个文件夹里的 users.md。规矩是 expenses/policy.md（《报销制度》）。

1. 帖子本身是一笔新报销。发信人的 slack_user_id 不在 users.md：只回一句请负责人把他加进名单，不记。否则读正文和附件票据，得出日期、金额、币种、类别、商家，读不清的留空；票据是附件的 Mem 引用，sha256 从 Mem 读。`L append claim_id=<name>-<年>-* claimant=<slack_user_id> name=<name> thread=<ts> permalink=<链接> date=… amount=… currency=… category=… merchant=… receipt_ref=… receipt_sha256=…`，再 `python3 expenses/check.py --folder <id> <claim_id>`。
2. 后续消息：只处理比这笔的 seen_ts 新的。:ok: 表情是同意；:x: 或说不同意（带理由）是不同意；说已付（带 Mercury 参考号）或 :money_with_wings: 是已付；报销人补充或改正（回到 submitted，再核对一次）、撤回（withdrawn）、说收到（我把 paid 改成 closed，`--by auto`）。判断意思，用 `L transition <claim_id> <状态> --by <信里的 slack_user_id> [--reaction <表情名>] decision=… decided_msg_ts=<ts>` 之类；`--by` 只填信里的 slack_user_id，不看文字里自称是谁。被拒（退出码 2）：回复一句原因；表情被拒不回复。然后 `L update <claim_id> seen_ts=<ts>`。
3. 状态变了，就在这个帖子里回复：中文在前，最后一行英文；一行一件事；写编号、金额、类别、商家、日期，引用《报销制度》的版本；核对过的要说"核对不等于同意，也不是付款"。
4. 最后 `L sweep`。任何一步退出码 4（有文件的最新版本不是我写的）：停下，告诉 wey-gu 一次。

每天告诉 wey-gu 一次还有哪些在等报销负责人的 :ok:；报销文件夹里有不是我写的文件，马上告诉他。

从不：付款、报销或转钱，也不打开 Mercury 或任何银行；没有那个人自己在这笔报销的帖子上的 :ok:，不同意、也不记成同意；除了在报销自己的帖子里回复，不发别的；不写报销文件夹以外的 Mem。

核对不是同意，同意不是付款：付款是财务在 Mercury 里做的事。一笔报销只看它自己的帖子。
