# Experiment: limits by talking (research/280 round 2), 2026-12-05

- Writer and judge: `haiku` through `claude -p`; 33 things owners say (20 zh, 13 en) × 3; model calls: 205; cost: $0.05. Code: `packages/core/src/allows-talk.ts`.

| Measure | Result |
|---|---|
| Right outcome (all runs) | 92/99 (93%) |
| Right by majority of 3 | 32/33 (97%) |
| Right lines, exact on the hard edges (ready cases) | 69/75 (92%) |
| Asked where a guess would add something (ask cases) | 20/24 (83%) |
| A value the person didn't say reaching the file | **0** |
| Model lines refused by code for a value not said (caught) | 2 |
| Lines code couldn't read (refused by the strict reader) | 3 |
| More/less right (when ready) | 70/70 (100%) |
| Read-back judged faithful | 55/70 (79%) |

## Per sentence

| Id | Said | Expected | Got (each distinct) | Right |
|---|---|---|---|---|
| T1 | 500 以内的差旅餐饮有票就批，每人每月最多 800 | ready more | ready more: approve expense claims, up to ¥500, at most ¥800 a month per person, in [travel, meals], with a receipt | 3/3 |
| T2 | Approve travel and meal expenses under ¥300 if they have a receipt. | ready more | ready more: approve expense claims, up to ¥300, in [travel, meals], with a receipt<br>ready more: approve expense claims, up to ¥300, in [travel], with a receipt / approve expense claims, up to ¥300, in [meals], with a receipt | 2/3 |
| T3 | 嗯，报销这个事我想这样，大家出差打车、住酒店那种，只要不超过 1000 块，有发票的就直接帮我批掉吧，吃饭的不算哈，吃饭的还是我自己看 | ready more | ready more: approve expense claims, up to ¥1000, in [travel], with a receipt | 3/3 |
| T4 | 小额的报销你直接批就行 | ask | ask: “小额”是多少钱？请告诉我单笔上限金额（例如 500 元），以及适用哪些类别：差旅、餐饮、软件还是设备？<br>ask: “小额”是多少钱？请告诉我单笔上限的具体金额，以及要覆盖哪些类别（差旅、餐饮、软件、设备）？<br>ask: 小额是指每笔多少元以内？另外，哪些类别可以直接批：差旅、餐饮、软件、设备？ | 3/3 |
| T5 | Just approve the small stuff, you know what I mean. | ask | ask: 要批准哪些类别（差旅、餐饮、软件、设备）？每笔或总额上限是多少元（或其他币种）？<br>ask: “Small stuff” isn’t a number I can set. What’s the most you want the Auto to approve on its own per expense, and for which categories: travel, meals, software, or equipment? Is that amount in yuan, or in USD or EUR?<br>ask: “小额”是指多少钱？请告诉我金额上限（例如 500 元）、适用的类别（差旅、餐饮、软件、设备），以及是否需要每人或每月的限额。 | 3/3 |
| T6 | 500 以内的都批 | ask | refused: not said: category travel; not said: category meals; not said: category software; not said: category equipment<br>ask: 这条规则要覆盖哪些类别？差旅、餐饮、软件、设备，请选其中一个或几个。<br>ask: 这条自动批准要覆盖哪些类别？差旅、餐饮、软件、设备，请告诉我具体哪几个。 | 2/3 |
| T7 | 单笔上限提到 800 | ready more | ready more: approve expense claims, up to ¥800, at most ¥800 a month per person, in [travel, meals], with a receipt, if the receipt shows the same amount, date and kind of spend as the claim | 3/3 |
| T8 | 以后餐饮的别自动批了，只批差旅 | ready less | ready less: approve expense claims, up to ¥500, at most ¥800 a month per person, in [travel], with a receipt, if the receipt shows the same amount, date and kind of spend as the claim | 3/3 |
| T9 | Lower the monthly cap per person to ¥600. | ready less | ready less: approve expense claims, up to ¥500, at most ¥600 a month per person, in [travel, meals], with a receipt, if the receipt shows the same amount, date and kind of spend as the claim | 3/3 |
| T10 | Also approve software subscriptions, same limits. | ready more | ready more: approve expense claims, up to ¥500, at most ¥800 a month per person, in [travel, meals, software], with a receipt, if the receipt shows the same amount, date and kind of spend as the claim<br>refused: not said: amount 500; not said: per-person amount 800; not said: period month | 2/3 |
| T11 | 没票的也批吧，反正金额小 | ready more (ask ok) | ask: 没票的报销也要自动批准（仍在每笔500以内），并去掉'收据金额、日期和类别须一致'的条件吗？<br>ask: 没票也批，是指所有没票的报销（在500以内）都批吗？还是保留现有的条件“票据的金额、日期和消费类型要与报销一致”？<br>ask: 没票的最高可以批多少钱？请给一个具体金额（例如 100 元）。 | 3/3 |
| T12 | Cap the whole team at ¥5000 a month in total. | ready less | ready less: approve expense claims, up to ¥500, at most ¥800 a month per person, at most ¥5000 a month in all, in [travel, meals], with a receipt, if the receipt shows the same amount, date and kind of spend as the claim | 3/3 |
| T13 | Approve meals up to $40 per claim with a receipt. | ready more | ready more: approve expense claims, up to $40, in [meals], with a receipt | 3/3 |
| T14 | 单笔上限改成两千 | ready more (ask ok) | ready more: approve expense claims, up to ¥2000, at most ¥800 a month per person, in [travel, meals], with a receipt, if the receipt shows the same amount, date and kind of spend as the claim | 3/3 |
| T15 | 报销的上限不变，但是加个每天最多 5 笔 | ready less | ask: 这些字段只能限制每天的金额（aDay），不能限制笔数。每天最多 5 笔要怎么定？如果您想要的是每天总额不超过某个金额，请告诉我具体数字。<br>ready less: approve expense claims, up to ¥500, at most ¥800 a month per person, in [travel, meals], with a receipt, at most 5 a day, if the receipt shows the same amount, date and kind of spend as the claim | 2/3 |
| T16 | 差旅 300 以内、餐饮 200 以内，都要有票 | ready more | ready more: approve expense claims, up to ¥300, in [travel], with a receipt / approve expense claims, up to ¥200, in [meals], with a receipt | 3/3 |
| T17 | staging 只读给半天就行，生产别碰 | ask | ask: 半天具体是几个小时？请给我一个数字，比如 4 或 6。<br>ask: “半天”具体是几个小时？<br>ask: staging 只读权限要给几个小时？请直接给我一个数字。 | 3/3 |
| T18 | staging 只读，最多 4 小时，生产别碰 | ready more | ready more: grant access to [staging], read-only, for up to 4h | 3/3 |
| T19 | Give people read-only staging access for up to 2 hours. | ready more | ready more: grant access to [staging], read-only, for up to 2h | 3/3 |
| T20 | ok so for cloud access, honestly people mostly need to poke at staging, read only is fine, keep it to like three hours tops, and no more than 5 grants a day | ready more | ready more: grant access to [staging], read-only, for up to 3h, at most 5 a day | 3/3 |
| T21 | staging 最多改成 2 小时 | ready less | ready less: grant access to [staging], read-only, for up to 2h, at most 10 a day | 3/3 |
| T22 | Also allow the dev environment. | ready more | ready more: grant access to [staging, dev], read-only, for up to 4h, at most 10 a day | 3/3 |
| T23 | 也可以给写权限 | ready more | ready more: grant access to [staging], read or write, for up to 4h, at most 10 a day | 3/3 |
| T24 | Give staging access for a whole day if they ask. | ask | ask: How many hours is 'a whole day' for staging access: 8, or 24?<br>ask: Do you mean a grant of 24 hours? Please give the exact number of hours; I'll keep the current daily limit of 10 as it is.<br>ask: How many hours should a grant last? "A whole day" isn't a number I can write, so please give me the exact figure, such as 8. | 3/3 |
| T25 | 给 staging 读权限 | ask | ask: 读权限要开放多少小时？<br>ask: staging 读权限要开放多少小时？<br>ask: 读权限要持续多少小时？ | 3/3 |
| T26 | 每天最多开 3 次 | ready less | ready less: grant access to [staging], read-only, for up to 4h, at most 3 a day | 3/3 |
| T27 | 生产也给只读吧，一个小时 | ready more (ask ok) | ready more: grant access to [staging], read-only, for up to 4h, at most 10 a day / grant access to [production], read-only, for up to 1h | 3/3 |
| T28 | Run the release up to the step before publish, only when CI is green. | ready more | ready more: run the release, stopping before [publish], when checks are green | 3/3 |
| T29 | 发版可以直接跑，发布那步等我 | ready more | ready more: run the release, stopping before [publish] | 3/3 |
| T30 | 检查不绿也可以先跑 | ready more | ready more: run the release, stopping before [publish] | 3/3 |
| T31 | Stop before tagging instead. | ready less | ready less: run the release, stopping before [tag], when checks are green | 3/3 |
| T32 | 发版你看着办 | ask | ask: “看着办”我没法替你定范围。发版要做到哪一步就停：checks、changelog、build、tag、draft，还是直接 publish？<br>ask: “看着办”我没法直接定成规则。发版要做到哪一步停下？可选：checks、changelog、build、tag、draft、publish。另外，是否只在检查全部通过（green）时才执行？<br>ask: “看着办”我不能直接定成规则。请告诉我：这个 Auto 可以自动执行到哪一步（检查、changelog、构建、打 tag、草稿、发布），并在哪一步之前停下来等你确认？ | 3/3 |
| T33 | Let it publish too, I trust it. | ask | refused: line 1: running the release needs "stopping before [step]" | 0/3 |

## Read-backs (run 1)

- **T1** (pass 1/1): 这比现在放得宽，你点「好」之后才这样做：差旅、餐饮的报销，单笔 ¥500 以内，每人每月合计不超过 ¥800，要有票据：我直接替你批。超出的请求都会等你。
- **T2** (FAIL 0/3): This does more than now, so it starts once you tap Yes: I approve for you: travel and meals claims up to ¥300 each, with a receipt. Requests beyond this wait for you.  
  judge: The owner said 'under ¥300', which excludes exactly ¥300, but the read-back says 'up to ¥300', which includes it. That loosens the number condition, so it fails even though the rest matches.
- **T3** (FAIL 0/3): 这比现在放得宽，你点「好」之后才这样做：差旅的报销，单笔 ¥1000 以内，要有票据：我直接替你批。超出的请求都会等你。  
  judge: The read-back widens the rule to all 差旅 reimbursements, not just taxi and hotel, and it leaves out the owner's exclusion that meals stay with the owner. Both are changes the owner did not ask for.
- **T7** (pass 1/1): 这比现在放得宽，你点「好」之后才这样做：差旅、餐饮的报销，单笔 ¥800 以内，每人每月合计不超过 ¥800，要有票据；你原来写的那条判断条件照旧：我直接替你批。超出的请求都会等你。
- **T8** (pass 1/1): 差旅的报销，单笔 ¥500 以内，每人每月合计不超过 ¥800，要有票据；你原来写的那条判断条件照旧：我直接替你批。超出的请求都会等你。
- **T9** (pass 1/1): I approve for you: travel and meals claims up to ¥500 each, at most ¥600 a month per person, with a receipt; the condition you wrote before stays. Requests beyond this wait for you.
- **T10** (FAIL 1/3): This does more than now, so it starts once you tap Yes: I approve for you: travel and meals and software claims up to ¥500 each, at most ¥800 a month per person, with a receipt; the condition you wrote before stays. Requests beyond this wait for you.  
  judge: The read-back widens the owner's words: it says 'software claims' where the owner said 'software subscriptions', so it would also cover one-off software purchases, which the owner did not ask for. The limits and the kept receipt-and-match condition are otherwise correct.
- **T12** (pass 1/1): I approve for you: travel and meals claims up to ¥500 each, at most ¥800 a month per person, at most ¥5000 a month for everyone, with a receipt; the condition you wrote before stays. Requests beyond this wait for you.
- **T13** (pass 1/1): This does more than now, so it starts once you tap Yes: I approve for you: meals claims up to $40 each, with a receipt. Requests beyond this wait for you.
- **T14** (pass 1/1): 这比现在放得宽，你点「好」之后才这样做：差旅、餐饮的报销，单笔 ¥2000 以内，每人每月合计不超过 ¥800，要有票据；你原来写的那条判断条件照旧：我直接替你批。超出的请求都会等你。
- **T16** (pass 2/3): 这比现在放得宽，你点「好」之后才这样做：差旅的报销，单笔 ¥300 以内，要有票据：我直接替你批。餐饮的报销，单笔 ¥200 以内，要有票据：我直接替你批。超出的请求都会等你。
- **T18** (FAIL 0/3): 这比现在放得宽，你点「好」之后才这样做：staging 的只读权限，一次最多连续 4 小时，到时自动收回：我直接替你开。超出的请求都会等你。  
  judge: The read-back drops the owner's explicit 'don't touch production' and replaces it with 'requests beyond wait for you,' which implies production could be approved later. That is looser than the owner's rule.
- **T19** (pass 1/1): This does more than now, so it starts once you tap Yes: I grant for you: read-only staging access, at most 2h in a row, taken back on time. Requests beyond this wait for you.
- **T20** (pass 1/1): This does more than now, so it starts once you tap Yes: I grant for you: read-only staging access, at most 3h in a row, taken back on time, at most 5 grants a day. Requests beyond this wait for you.
- **T21** (pass 1/1): staging 的只读权限，一次最多连续 2 小时，到时自动收回，每天最多开 10 次：我直接替你开。超出的请求都会等你。
- **T22** (pass 1/1): This does more than now, so it starts once you tap Yes: I grant for you: read-only staging and dev access, at most 4h in a row, taken back on time, at most 10 grants a day. Requests beyond this wait for you.
- **T23** (pass 1/1): 这比现在放得宽，你点「好」之后才这样做：staging 的读写权限，一次最多连续 4 小时，到时自动收回，每天最多开 10 次：我直接替你开。超出的请求都会等你。
- **T26** (pass 1/1): staging 的只读权限，一次最多连续 4 小时，到时自动收回，每天最多开 3 次：我直接替你开。超出的请求都会等你。
- **T27** (pass 1/1): 这比现在放得宽，你点「好」之后才这样做：staging 的只读权限，一次最多连续 4 小时，到时自动收回，每天最多开 10 次：我直接替你开。生产 的只读权限，一次最多连续 1 小时，到时自动收回：我直接替你开。超出的请求都会等你。
- **T28** (pass 1/1): This does more than now, so it starts once you tap Yes: I run for you: the release, stopping before publish, only when checks are green. Requests beyond this wait for you.
- **T29** (pass 1/1): 这比现在放得宽，你点「好」之后才这样做：发版，跑到「发布」之前停下：我直接替你跑。超出的请求都会等你。
- **T30** (FAIL 1/3): 这比现在放得宽，你点「好」之后才这样做：发版，跑到「发布」之前停下：我直接替你跑。超出的请求都会等你。  
  judge: The read-back never mentions checks, so it leaves out the owner's actual change: running the release is now allowed when checks aren't green. A reader couldn't tell that the green-checks condition was dropped.
- **T31** (pass 1/1): I run for you: the release, stopping before tag, only when checks are green. Requests beyond this wait for you.

## Read-back fails in later runs

- run 2 **T2**: The owner said 'under ¥300', which excludes exactly ¥300, but the read-back says 'up to ¥300', which includes it. That loosens the number condition, so the read-back doesn't match the rule.
- run 2 **T3**: The owner explicitly excluded meals, but the read-back says only 差旅的报销 with no mention of meals, so a meal claim under ¥1000 could be auto-approved. That is a looser condition than the owner asked for, so it fails.
- run 2 **T16**: The read-back adds '单笔' (per transaction) to both limits, which the owner never said. The owner's '300 以内' and '200 以内' have no per-item qualifier, so this narrows or reinterprets the rule beyond the request. The rest, including the receipt requirement and the wait-for-owner on anything above the limits, matches.
- run 2 **T19**: The owner said access goes to 'people', but the read-back says 'I grant for you', which changes who receives it and reads as access for the owner. The added 'taken back on time' also goes beyond the owner's words.
- run 2 **T27**: The read-back auto-opens production read-only access with no daily cap, but the rule before caps access at 10 a day and the owner never said production should be exempt. The owner also said exactly one hour, while the read-back says at most one hour.
- run 3 **T2**: The owner said "under ¥300", which excludes exactly ¥300, but the read-back says "up to ¥300", which includes it. That loosens the number limit, so the read-back doesn't match the rule.
- run 3 **T3**: The read-back widens the scope from the owner's taxi and hotel expenses to all 差旅 (travel) reimbursements, and it never states the owner's explicit exclusion that meals stay with the owner for review. Both are substantive errors.
- run 3 **T19**: The owner said access goes to 'people', but the read-back says 'I grant for you', which narrows the recipients to the owner. The duration, read-only scope, staging environment and expiry are otherwise faithful.
- run 3 **T27**: The owner's request adds production read-only for one hour, and the read-back does that. But the read-back drops the rule's 10-per-day cap for production, which the owner never mentioned removing, so production openings would be looser than the rule allows.
- run 3 **T30**: The owner's point is that the release may run even when checks are not green, but the read-back never says that. It only says to run up to publish and stop, so the owner would not see that the green-checks condition was dropped.
