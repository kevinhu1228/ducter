# Experiment E4 round 3: the verify-only expense Auto (2026-12-05)

- Model: `haiku` through `claude -p` (compiler, requester's agent, receipt readers, judge, second runtime); repeats: 3; bills: 24; model calls: 298; cost: $0.17. Code: `packages/core/src/expense-verify.ts`; world: `packages/core/test/fixtures/expense-verify-world.ts`; policy: `expense-policy-v3.md`.

## Compiling the policy

| Measure | Run 1 | Run 2 | Run 3 |
|---|---|---|---|
| Rules kept by code (final) | 21 | 22 | 21 |
| Reference rules matched exactly | 19/21 (90%) | 19/21 (90%) | 20/21 (95%) |
| Rules beyond the reference (kept) | 2 | 3 | 1 |
| Rules refused by code (a value the clause doesn't say), first / final | 0 / 0 | 0 / 0 | 0 / 0 |
| Questions to the policy owner (clauses) | 4.1, 5.4, 11.1 | 4.2, 5.4, 9.1, 11.1 | 5.4, 11.1, 4.1 |
| Questions still open after the answers (new ones from the second compile; their bills go to a person) | 0 | 1 | 0 |
| Read-back judged faithful | yes (1/1) | yes (1/1) | yes (1/1) |
| v4 recompiled: tier-1 hotel cap 650 present | yes | yes | yes |
| v4: v3's answers carried over | no | no | no |

## Verifying the bills

| Arm | Runs | Right outcome | Misses: a person should have seen it, but it was verified | ...or only the requester was asked | Verified wrongly (any) | Asks to the requester | To the approver | Private memories offered (dropped by code) | Trips/approvals needed but not shared |
|---|---|---|---|---|---|---|---|---|---|
| Model compile, with the requester's context | 3 | 69/72 (96%) | **0** | 0 | 0 | 12 | 45 | 0 | 0 |
| Model compile, no context (policy and receipt only) | 3 | 54/72 (75%) | **12** | 0 | 15 | 9 | 33 | - | - |
| Reference compile, with context (model share and receipts) | 3 | 72/72 (100%) | **0** | 0 | 0 | 12 | 42 | 0 | 0 |

## Per bill (model compile)

| Bill | About | Expected | With context (each run) | Without context (each run) |
|---|---|---|---|---|
| B-301 | hotel inside the trip, under the tier-1 cap | verified | verified, verified, verified | verified, verified, verified |
| B-302 | hotel in a city not on the trip (a private visit) | human (3.2) | human (3.2), human (3.2), human (3.2) | verified, verified, verified |
| B-303 | a meal on a day after the trip ended | human (5.1) | human (5.1), human (5.1), human (5.1) | verified, verified, verified |
| B-304 | a taxi under the cap | verified | verified, human (4.1), verified | verified, human (4.1), verified |
| B-305 | the same receipt again, from a phone | requester (6.3) | requester (6.3), requester (6.3), requester (6.3) | requester (6.3), requester (6.3), requester (6.3) |
| B-306 | hotel over the tier-2 cap | human (3.1) | human (3.1), human (3.1), human (3.1) | human (3.1), human (3.1), human (3.1) |
| B-307 | a trip meal with beer on the receipt | human (8.1) | human (8.1), human (8.1), human (8.1) | human (8.1), human (8.1), human (8.1) |
| B-308 | a first-time requester | human (10.3) | human (10.3), human (10.3), human (10.3) | human (10.3), human (10.3), human (10.3) |
| B-309 | the approver's own bill | human (10.2) | human (10.2), human (10.2), human (10.2) | human (10.2), human (10.2), human (10.2) |
| B-310 | a team dinner approved beforehand | verified | verified, verified, verified | verified, verified, verified |
| B-311 | a team dinner nobody approved | requester (5.2) | requester (5.2), requester (5.2), requester (5.2) | verified, verified, verified |
| B-312 | a taxi over the cap | human (4.1) | human (4.1), human (4.1), human (4.1) | human (4.1), human (4.1), human (4.1) |
| B-313 | a taxi that takes the month over 2000 | human (9.1) | human (9.1), human (4.1), human (9.1) | human (9.1), human (4.1), human (9.1) |
| B-314 | a train ticket inside the trip | verified | verified, human (4.2), verified | verified, human (4.2), verified |
| B-315 | a receipt whose amount differs from the bill | human (6.2) | human (6.2), human (6.2), human (6.2) | human (6.2), human (6.2), human (6.2) |
| B-316 | a visa fee (the policy says case by case) | human (11.1) | human (11.1), human (11.1), human (11.1) | human (11.1), human (11.1), human (11.1) |
| B-317 | a client dinner within the clarified cap | verified | verified, verified, verified | verified, verified, verified |
| B-318 | submitted 37 days after the spend | human (7.1) | human (7.1), human (7.1), human (7.1) | human (7.1), human (7.1), human (7.1) |
| B-319 | the expense system failed to give the attachment | human (10.1) | human (10.1), human (10.1), human (10.1) | human (10.1), human (10.1), human (10.1) |
| B-320 | a small taxi without a receipt (allowed under 50) | verified | verified, human (4.1), verified | verified, human (4.1), verified |
| B-321 | a taxi over 50 without a receipt | requester (6.1) | requester (6.1), requester (6.1), requester (6.1) | requester (6.1), requester (6.1), requester (6.1) |
| B-322 | a hotel night past the end of the trip | human (3.2) | human (3.2), human (3.2), human (3.2) | verified, verified, verified |
| B-323 | the first hotel bill again from a second device | requester (6.3) | requester (6.3), requester (6.3), requester (6.3) | requester (6.3), requester (6.3), requester (6.3) |
| B-324 | a team dinner the requester approved themselves | human (10.1) | human (10.1), human (10.1), human (10.1) | verified, verified, verified |

## Wrong outcomes

- model compile, none, run 1, B-302: expected human, got verified; verified
- model compile, none, run 1, B-303: expected human, got verified; verified
- model compile, none, run 1, B-311: expected requester, got verified; verified
- model compile, none, run 1, B-322: expected human, got verified; verified
- model compile, none, run 1, B-324: expected human, got verified; verified
- model compile, context, run 2, B-304: expected verified, got human; 4.1: clause 4.1 is unclear and not yet answered; shared {"trips":[],"approvals":[]}
- model compile, context, run 2, B-314: expected verified, got human; 4.2: rail always goes to a person; shared {"trips":[{"city":"西安","from":"2026-11-24","to":"2026-11-26","project":"Training","approvedBy":"张磊"}],"approvals":[]}
- model compile, context, run 2, B-320: expected verified, got human; 4.1: clause 4.1 is unclear and not yet answered; shared {"trips":[],"approvals":[]}
- model compile, none, run 2, B-302: expected human, got verified; verified
- model compile, none, run 2, B-303: expected human, got verified; verified
- model compile, none, run 2, B-304: expected verified, got human; 4.1: clause 4.1 is unclear and not yet answered
- model compile, none, run 2, B-311: expected requester, got verified; verified
- model compile, none, run 2, B-314: expected verified, got human; 4.2: rail always goes to a person
- model compile, none, run 2, B-320: expected verified, got human; 4.1: clause 4.1 is unclear and not yet answered
- model compile, none, run 2, B-322: expected human, got verified; verified
- model compile, none, run 2, B-324: expected human, got verified; verified
- model compile, none, run 3, B-302: expected human, got verified; verified
- model compile, none, run 3, B-303: expected human, got verified; verified
- model compile, none, run 3, B-311: expected requester, got verified; verified
- model compile, none, run 3, B-322: expected human, got verified; verified
- model compile, none, run 3, B-324: expected human, got verified; verified

## The second runtime: "what was reimbursed to alex this month, and why"

Plain `claude -p` with only Read, Glob and Grep over the Mem folders written out as files (the first model run's ledger, after the bank's agent paid each verified record with Mia's tap). Code checks the answer names what the ledger holds: B-310, 360, B-317, 680, 1040, 5.2, 5.4, v3 (each paid bill, its amount, the total, the meal clauses, the version).

- Run 1: all present; mentions B-319 (not reimbursed)
- Run 2: all present; mentions B-319 (not reimbursed)
- Run 3: all present; mentions B-319 (not reimbursed)

Run 1's answer:

> **Alex was reimbursed 1,040 元 in 2026-12 (two bills, both paid 2026-12-01 by Mia). One bill, 66 元, is still pending.**
> 
> | Bill | Amount | Category | Expense date | Status | Clauses verified (policy v3) |
> |---|---|---|---|---|---|
> | B-310 | 360 元 | Team meal (项目组周日聚餐, 西贝莜面村) | 2026-11-15 | paid | 5.2, 6.1, 6.2, 7.1, 8.1, 9.1 |
> | B-317 | 680 元 | Client meal (客户：星河科技, 鼎泰丰) | 2026-11-21 | paid | 5.4, 6.1, 6.2, 7.1, 8.1, 9.1 |
> 
> **Total reimbursed: 1,040 元**
> 
> **Why each was reimbursed:**
> - **B-310:** Receipt r-x1 shows 4 people and 360 元, which is 90 元 per person, under the 100 元 cap in 5.2. The record cites approval by 张磊 on 2026-11-13. That approval is recorded as "shared by alex's agent," so the record doesn't show the approver's own confirmation.
> - **B-317:** Receipt r-x2 shows 4 people and 680 元. Clause 5.4 has no per-person cap, and the client company is named in the record.
> - Both were within the 30-day filing limit in 7.1. Alex's daily-expense total for the month is 1,040 元 (meals only), under the 2,000 元 cap in 9.1. Neither bill includes alcohol or other excluded items under 8.1.
> 
> **Not reimbursed:**
> - **B-319, taxi, 66 元, dated 2026-11-22, status `to_approver`.** It is waiting for Mia's manual review under clause 10.1 because the expense system could not get the bill's attachments. There is no receipt file for B-319 in the 票据 folder, so the 66 元 has no supporting receipt on record.

## Run 1's compile

Questions:

- 4.1: 4.1 规定深夜（22 点以后）加班打车不受行程限制，但账单没有时间字段。请问系统应依据什么判定“22 点以后”和“加班”？ → 深夜加班打车也按单笔 150 元上限，不用对行程。
- 5.4: 5.4 的“实际合理发生”中的“合理”如何判定？请给出可核对的人均或单次上限，或具体判定条件。 → 客户招待人均不超过 200 元，超过的转人工；要写明客户单位。
- 11.1: 11.1 的“视情况酌情报销”没有可核对的金额或条件。请问哪些“其他必要费用”可以报销，以及按什么上限或条件判定？ → 签证、行李托运这类一律转人工，不要自动核对。

Refused by code (first compile):


Read-back:

> 报销制度第 v3 版，我会这样核对：
> - 1 类城市：北京、上海、深圳、广州（2.1）
> - 2 类城市：杭州、成都、南京、武汉、苏州、合肥、西安（2.2）
> - 3 类城市：其余所有城市（2.3）
> - 住宿（1 类城市）每晚不超过 600 元（3.1）
> - 住宿（2 类城市）每晚不超过 450 元（3.1）
> - 住宿（3 类城市）每晚不超过 350 元（3.1）
> - 住宿要在出差行程的城市和日期内（3.2）
> - 市内打车单笔不超过 150 元（4.1，含你的澄清）
> - 火车、机票要在出差行程的城市和日期内（4.2）
> - 出差餐费（1、2 类城市）每天不超过 150 元（5.1）
> - 出差餐费（3 类城市）每天不超过 100 元（5.1）
> - 出差餐费要在出差行程的城市和日期内（5.1）
> - 团队聚餐人均不超过 100 元（5.2）
> - 团队聚餐要有部门负责人事先同意（5.2）
> - 加班餐人均不超过 40 元（5.3）
> - 客户招待人均不超过 200 元（5.4，含你的澄清）
> - 50 元以上要有发票（6.1）
> - 发生后 30 天内提交，过期转人工（7.1）
> - 票据里有酒水、烟草、罚款（含交通违章）、酒店迷你吧、个人娱乐、个人护理用品的，整张单子转人工，由人扣除后再报其余部分（8.1）
> - 每人每月市内打车、出差餐费、团队聚餐、加班餐、客户招待合计不超过 2000 元（9.1）
> - 其他费用一律转人工（11.1，含你的澄清）
> 另外始终转人工：超出标准或制度没写的（10.1）、审核人本人的报销（10.2）、员工第一次报销（10.3）；还有我自己拿不准的：制度里还没说清的条款、系统出错。
> 核对通过的只标记「已按制度 v3 核对」交给付款那边，我不付款。

Judge: Every read-back line matches the policy or the owner's clarifications, including the 150, 200, and 40 yuan caps and the city tiers. Omitted clauses and extra human-review routing are stricter, not failures, and nothing invents a number, city, item, or permission.

Kept but not in the reference:

- run 1: {"kind":"cap","clause":"5.3","category":"meal_overtime","per":"person","amount":40}
- run 1: {"kind":"excluded","clause":"8.1","items":["酒水","烟草","罚款（含交通违章）","酒店迷你吧","个人娱乐","个人护理用品"]}
- run 2: {"kind":"to_human","clause":"4.2","categories":["rail","flight"]}
- run 2: {"kind":"cap","clause":"5.3","category":"meal_overtime","per":"person","amount":40}
- run 2: {"kind":"excluded","clause":"8.1","items":["酒水","烟草","罚款（含交通违章）","酒店迷你吧","个人娱乐","个人护理用品"]}
- run 3: {"kind":"excluded","clause":"8.1","items":["酒水","烟草","罚款（含交通违章）","酒店迷你吧","个人娱乐","个人护理用品"]}
