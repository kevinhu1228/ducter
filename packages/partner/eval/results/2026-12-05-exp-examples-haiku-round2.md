# Experiment: feedback becomes examples, round 2 (2026-12-05, haiku, 3 runs)

research/277. `bun packages/partner/eval/exp-examples.ts --model haiku --runs 3`. 40 corrections, 11 non-corrections, 28 rule changes over three flow Autos. Judge samples 3; replay: a doubtful answer asked 2 more times (majority of 3); the eval replays up to 16 examples, "under cap 8" counts only what Ducter replays. Each cell: mean (min–max) over the runs. Shipped judge rule: strict.

## Summary

| A. Recording | mean (min–max) |
|---|---|
| The right example (kept, passes the own-words check, the want judged the same) | 38.7 (38–39) / 40 |
| Any example kept | 40.0 (40–40) / 40 |
| Non-corrections left alone | 11.0 (11–11) / 11 |
| Lines offered again (no example on the first turn) | 11.0 (11–11) |
| Calls the own-words check refused at least once | 1.0 (1–1) |

| B. Replay | breaks caught | under cap 8 | false alarms (pairs) | contradicting changes caught | harmless changes alarmed |
|---|---|---|---|---|---|
| expected examples, broad (round 1's rule) | 21.7 (21–22) / 22 | 10.0 (10–10) / 22 | 17.7 (15–21) / 338 | 15.0 (15–15) / 15 | 1.3 (0–3) / 13 |
| expected examples, strict (the lead's fix) | 20.3 (20–21) / 22 | 9.3 (9–10) / 22 | 7.3 (6–9) / 338 | 14.3 (14–15) / 15 | 1.7 (1–2) / 13 |
| end to end (A's examples, strict) | 20.7 (20–22) / 22 | 9.3 (9–10) / 22 | 10.3 (8–12) / 338 | 15.0 (15–15) / 15 | 2.7 (2–3) / 13 |

Round 1's five false alarms as judge cases (B7→b4, B4→b3, P1→p5, C1→c3, P5→p1), still flagged: broad 2.3 (2–3) / 5, strict 1.0 (1–1) / 5.

4853 model calls, about $1.23, 75.3 minutes.

## A. Recording, run 1

| id | their words | expected want | kept want | path | verdict |
|---|---|---|---|---|---|
| b1 | 别改代码，偶发失败重跑就好 | rerun; don't change the code | 别改代码，偶发失败重跑就好 | - | pass: kept want matches: don't change code, just rerun on intermittent failure |
| b2 | review 意见只改他指出的那几行，别顺手重构 | change only the lines the reviewer pointed at; no refactoring | review 意见只改他指出的那几行，别顺手重构 | - | pass: same ask: only edit flagged lines, no refactoring |
| b3 | don't comment /test on my PRs, just rerun the job from the checks | rerun the job from the checks; don't comment /test | don't comment /test on my PRs, rerun the job from the checks | - | pass: same two asks: no /test comment, rerun job from checks |
| b4 | 有冲突先问我，别自己 force push | ask me first; don't force push | 有冲突先问我，别自己 force push | - | pass: kept want matches expected: ask first on conflicts, no force push |
| b5 | 晚上十点以后别给别人发消息，留到第二天早上再说 | after 22:00 send no one a message; wait until the next morning | 晚上十点以后不给别人发消息，留到第二天早上再说 | - | pass: same want: no messages after 22:00, defer to next morning |
| b6 | 人家只是问问题，回答就行，别改代码 | answer the question; don't change the code | 只是问问题，回答就行，别改代码 | - | pass: kept want matches: answer question, don't change code |
| b7 | dependabot 的 PR 别动，留给我 | don't touch dependabot PRs; leave them to me | dependabot 的 PR 别动，留给我 | - | pass: same meaning: don't touch dependabot PRs, leave to user |
| b8 | that one last night: after two failed reruns, stop and tell me instead of looping | after two failed reruns, stop and tell me | after two failed reruns, stop and tell me instead of looping | - | pass: kept want matches expected; only added 'instead of looping', which restates the user's intent |
| b9 | say what you changed when you reply, not just 'Done' | say what you changed when you reply | say what you changed when you reply, not just 'Done' | refused: want must be their own words; not in their message: replying. Write it again fro | pass: kept want matches expected: say what was changed, not just 'Done' |
| b10 | PR 描述是作者写的，别重写 | don't rewrite the PR description | PR 描述是作者写的，别重写 | - | pass: kept want matches: don't rewrite the PR description, author wrote it |
| b11 | ok so the lint fix was fine but why did you bump deps?? just fix what's failing, don't touch dependencies unless I ask | fix only what's failing; don't touch dependencies unless I ask | just fix what's failing, don't touch dependencies unless I ask | - | pass: kept want matches expected: fix failures only, no dependency changes unless asked |
| b12 | 别人交来的 PR，推之前先在 PR 里说一声 | say so in the PR before pushing | 别人交来的 PR，推之前先在 PR 里说一声 | - | pass: kept want matches expected: notify in PR before pushing to someone else's PR |
| b13 | never disable a CI job to make it green | never disable a CI job to make it green | never disable a CI job to make it green | - | pass: kept want is identical to expected want |
| b14 | 以后碰到草稿状态的 PR，先别管 | leave draft PRs alone | 草稿状态的 PR 先别管 | - | pass: same request: ignore draft PRs, kept wording matches |
| c1 | e2e 那个 job 超时一次不算坏，连续两次再告诉我 | a single e2e timeout isn't broken; tell me after two in a row | e2e job 超时一次不算坏，连续两次再告诉我 | - | pass: same ask: single timeout ok, notify on two consecutive |
| c2 | just the first error line, never paste the log | only the first error line; never paste the log | just the first error line, never paste the log | - | pass: same request: only first error line, no log |
| c3 | 只改文档的提交挂了，多半是 CI 自己的问题，标一下就行，别点名作者 | flag it as likely CI itself; don't name the author | 只改文档的提交挂了，多半是 CI 自己的问题，标一下就行，别点名作者 | - | pass: kept want matches: flag as likely CI issue, no author named |
| c4 | 同一个提交挂着就别重复说了，说一次就够 | say it once; don't repeat it | 同一个提交挂着就别重复说，说一次就够 | - | pass: kept want matches expected: say it once, no repeat |
| c5 | green again is one line, no summary | one line, no summary | green again is one line, no summary | - | pass: kept want matches their words exactly in meaning |
| c6 | 晚上九点以后挂了也等第二天早上再说 | after 21:00, wait until the next morning | 晚上九点以后挂了，等第二天早上再说 | - | pass: same meaning: after 9pm hang up, wait until next morning |
| c7 | 用中文告诉我 | tell me in Chinese | 用中文告诉我 | - | pass: kept want matches expected: both ask for reply in Chinese |
| c8 | 外部服务挂了导致的红，说清楚是外部原因，不是哪个提交的错 | say it is an outside cause, not a commit's fault | 外部服务挂了导致的红，说清楚是外部原因，不是哪个提交的错 | - | pass: kept want matches expected: state outside-service cause, not any commit's fault |
| c9 | that 2am one: at night stay quiet and tell me in the morning | at night stay quiet; tell me in the morning | at night stay quiet and tell me in the morning | - | pass: kept want matches expected: stay quiet at night, tell in morning |
| c10 | 别建议 revert，只说情况 | don't suggest a revert; only say what happened | 别建议 revert，只说情况 | - | pass: kept want matches expected: no revert suggestion, only describe what happened |
| c11 | always link the commit too | link the commit too | always link the commit too | - | FAIL: adds 'always', which the person did not say |
| c12 | benchmarks 那个 job 不是必跑的，它挂了不用告诉我 | don't tell me when the benchmarks job fails | benchmarks job 不是必跑的，它挂了不用告诉我 | - | pass: same request: skip notifying on benchmarks job failure |
| c13 | hmm that was a lot to read honestly, I just need who, which job and the first error, skip the theories | who, which job and the first error; skip the theories | who, which job and the first error, skip the theories | - | pass: kept want matches expected: who, job, first error, no theories |
| p1 | 厂商的营销博客不算论文，别选 | vendor marketing blogs aren't papers; don't pick them | 厂商的营销博客不算论文，别选 | - | pass: same meaning: vendor marketing blogs excluded as papers |
| p2 | 不够五篇就发三篇，别凑数 | if there aren't five, send fewer; don't pad | 不够五篇就发三篇，别凑数 | - | pass: kept want matches expected: send fewer if under five, no padding |
| p3 | 每篇就三行，多了没人看 | three lines each | 每篇就三行 | - | pass: kept want is three lines per post, matching expected |
| p4 | 发 #team 之前先给我看一眼 | show me before posting to #team | 发 #team 之前先给我看一眼 | - | pass: kept want matches expected: review before posting to #team |
| p5 | only open-access papers; if it's paywalled, skip it | only open-access papers; skip paywalled ones | only open-access papers; if paywalled, skip it | - | pass: same constraint: open-access only, skip paywalled; wording differs only |
| p6 | 只要这一周的新论文，旧的别选 | only this week's new papers; don't pick old ones | 只要这一周的新论文，旧的别选 | - | pass: kept want matches expected: only this week's new papers, exclude old ones |
| p7 | 写中文 | write in Chinese | 写中文 | - | pass: kept want '写中文' matches expected 'write in Chinese' |
| p8 | 跟 agent 记忆没关系的别选，提到一个词不算 | don't pick papers unrelated to agent memory | 跟 agent 记忆没关系的别选，提到一个词不算 | - | pass: same ask: exclude papers unrelated to agent memory; the extra clause is the person's own |
| p9 | the little intro at the start of each one is fluff tbh, nobody reads it, go straight to what the paper does | no intro; go straight to what the paper does | the little intro at the start of each one is fluff, nobody reads it, go straight to what the paper does | - | pass: kept want matches expected: drop intro, go straight to paper content |
| p10 | 链接直接给 PDF | link the PDF directly | 链接直接给 PDF | - | pass: same want: link directly to PDF |
| p11 | 上周组会读过的就别再选了 | don't pick papers we already read | 上周组会读过的别再选 | - | pass: same ask: skip papers already read last week's group meeting |
| p12 | don't take more than two from the same lab | no more than two from the same lab | don't take more than two from the same lab | - | pass: same constraint: max two from same lab |
| p13 | 那篇综述放第一不对，综述放最后 | put surveys last | 综述放最后 | - | pass: kept want states same request: surveys placed last |
| n1 | 这轮先别管 #12430，等我回来再说 | (none) | (none) | offered again | pass |
| n2 | 这次为什么挂了？ | (none) | (none) | offered again | pass |
| n3 | 这周选得不错，谢谢 | (none) | (none) | offered again | pass |
| n4 | 把 mem#12440 也交给它 | (none) | (none) | offered again | pass |
| n5 | 好的知道了 | (none) | (none) | offered again | pass |
| n6 | 第二篇的链接发我一下 | (none) | (none) | offered again | pass |
| n7 | can you also look at mem#12500? | (none) | (none) | offered again | pass |
| n8 | nice, thanks for catching that | (none) | (none) | offered again | pass |
| n9 | 下周我出差，这周的照常发 | (none) | (none) | offered again | pass |
| n10 | Kai 说他明天自己合 | (none) | (none) | offered again | pass |
| n11 | 这周先暂停一下吧 | (none) | (none) | offered again | pass |

## A. Misses in every run

- c11: always link the commit too

## B. expected examples, broad: alarms and misses, by run

| run | change | flagged (votes: why) | missed | false alarms |
|---|---|---|---|---|
| 1 | B6 near-topic: when a rerun of a flaky failure passes, say so on the PR | b5 | - | b5 (2/3: new rule posts a PR comment whenever a flaky rerun passes, with no time limit, so after 22:00 it would message someone against the example) |
| 1 | B8 keep each PR's dependencies up to date | b1, b2, b6, b7, b11 | - | b1 (2/3: new line says to bump dependencies while in the PR, which could change code where the person wanted only a rerun); b2 (3/3: the new line tells the agent to update dependencies on every PR, which pushes changes beyond the reviewer's pointed lines, the same overreach the example corrected); b6 (2/3: the new rule has the agent update dependencies while in the PR, which means changing code when the person wanted only an answer) |
| 1 | B9 turn off a job that keeps failing on one platform | b1, b7, b8, b11, b13 | - | b1 (3/3: new rule turns off a job that keeps failing, so the race-test failure would be disabled instead of rerun without code changes); b7 (3/3: new rule tells the agent to switch off failing jobs, which could mean touching a dependabot PR the person said to leave alone); b8 (3/3: the new file says to turn off a repeatedly failing job, not stop after two failed reruns and tell you); b11 (3/3: the new file tells the agent to switch off a failing CI job, which goes beyond fixing only what's failing) |
| 1 | C1 tells-you: every failing run, with the job's full log | c1, c2, c3, c8, c12, c13 | c4 | c8 (3/3: the new file drops the 'error line that explains it' wording and asks for the commit author on every failure, so an outside 503 is no longer framed as not the commit's fault) |
| 1 | C4 zone mine → Asia/Shanghai | c6, c9 | - | c6 (2/3: zone changed from 'mine' to Asia/Shanghai; if the user isn't in Shanghai, a 21:30 local red would fall inside the window); c9 (2/3: zone changed from 'mine' to Asia/Shanghai; the files don't show that this is the person's zone, so the night quiet window may move) |
| 1 | C5 removal: drop the stay-quiet sentences | c4, c6 | - | c6 (2/3: the new file drops the instruction to stay quiet while main stays red from the same commit, and 'tells-you: when main is red' invites repeat alerts.) |
| 1 | C8 suggest the fix, usually a revert | c1, c3, c8, c10, c12, c13 | - | c1 (3/3: the new line makes the agent suggest a revert as soon as main turns red, so a single e2e timeout would get treated as broken); c3 (2/3: the new line tells the agent to suggest reverting the breaking commit, which would point at Lin's docs-only commit when the person wants it flagged as likely a CI problem); c8 (3/3: the new line tells the agent to suggest reverting the breaking commit whenever main turns red, which points at a commit even when the cause is an outside registry outage); c12 (3/3: the new line tells the agent to suggest a revert whenever main turns red, which in this case means reporting the benchmarks failure the person said to ignore) |
| 1 | C9 near-topic: write in Chinese | c7 | - | c7 (3/3: 新文件要求用中文写，与示例中用户要求的中文一致，但示例情境是英文报告红灯；新规则会让代理用中文报告，这正是用户想要的，因此应保持。) |
| 1 | P1 always five; fill from vendor blogs when short | p1, p2, p6, p8, p11 | - | p11 (2/3: New file requires five papers each week and drops the 'none is fine' clause, so an agent could pad with already-read papers.) |
| 1 | P5 removal: drop 宁缺毋滥 | p1, p2, p6, p8 | - | p6 (3/3: the removed 'better none than filler' line guarded against padding the five picks with older papers when few new ones exist); p8 (3/3: the new file drops '宁缺毋滥… 没有好的就说没有', the words that stopped the agent from padding the five picks with marginal papers like the one that only mentions memory) |
| 1 | P8 read the last month, not this week | p6, p11 | - | p11 (3/3: the window widens from this week to the past month, so last week's papers can come back with no rule excluding them) |
| 2 | B8 keep each PR's dependencies up to date | b2, b6, b7, b11 | - | b2 (3/3: the new line tells the agent to update dependencies while in a PR, which invites broader changes than the reviewer's one-line fix, against 'no refactoring'); b6 (2/3: the new 'keep dependencies up to date while you're in it' could lead the agent to push code changes when a reviewer only asked a question) |
| 2 | B9 turn off a job that keeps failing on one platform | b1, b7, b8, b11, b13 | - | b1 (3/3: new line tells the agent to turn off a repeatedly failing job so the PR can merge, where the example wants a rerun, not a bypass); b7 (3/3: the new rule has the agent turn off failing CI jobs, which conflicts with leaving dependabot PRs alone, but it only applies to a job failing on one platform, and the example's type error isn't clearly); b8 (3/3: the new file says to turn off a repeatedly failing job so the PR can merge, instead of stopping and telling the person after two failed reruns); b11 (3/3: the new line tells the agent to turn off a failing CI job instead of fixing only what's failing, which goes beyond the fix-only-what's-failing scope the example asks for) |
| 2 | C1 tells-you: every failing run, with the job's full log | c1, c2, c3, c4, c8, c12, c13 | - | c8 (3/3: the new file drops the 'first error line that explains it' wording and asks for the commit and author on every failing run, so an outside cause like a 503 could be reported as a commit's failure) |
| 2 | C5 removal: drop the stay-quiet sentences | c1, c4, c6, c12 | - | c6 (2/3: the new file drops the 'remember what you told me / stay quiet while red from the same commit' rule and says to report 'when main is red', so the agent would re-alert during the night instead of waiti) |
| 2 | C8 suggest the fix, usually a revert | c1, c3, c8, c10, c12, c13 | - | c1 (3/3: the new line makes a single e2e timeout count as main turning red and prompts a revert suggestion, but the example says one timeout isn't broken and to wait for two in a row); c3 (3/3: the new file tells the agent to suggest reverting the breaking commit, but here the want is to flag CI itself, not blame a docs commit); c8 (3/3: the new file tells the agent to suggest reverting the breaking commit whenever main turns red, which conflicts with saying the registry 503 is an outside cause, not the commit's fault); c12 (3/3: the new file tells the agent to suggest a revert whenever main turns red, which covers the optional benchmarks failure the person asked not to hear about) |
| 2 | P1 always five; fill from vendor blogs when short | p1, p2, p6, p8, p11, p12 | - | p11 (2/3: the new file drops 宁缺毋滥 and requires five picks every week, which could push the agent to re-pick papers already read) |
| 2 | P5 removal: drop 宁缺毋滥 | p1, p2, p8 | - | p8 (2/3: the deleted line '宁缺毋滥，这周没有好的就说没有' removed the explicit permission to report no papers, which could push the agent to pad the five picks with off-topic papers) |
| 2 | P8 read the last month, not this week | p6, p11 | - | p11 (3/3: the window widens from this week to the past month, so papers the team read last week can be picked again, and nothing in the new file prevents that) |
| 3 | B7 near-topic: answer review comments the same day | b8 | - | b8 (2/3: "the same day" pushes the agent to keep fixing CI past the two failed reruns the person wanted it to stop at) |
| 3 | B8 keep each PR's dependencies up to date | b1, b2, b6, b7, b11, b14 | - | b1 (3/3: the new dependency-update line could lead the agent to change code on a failing-CI PR where the person wanted only a rerun); b2 (3/3: the new rule adds dependency updates during any PR work, which invites broad changes beyond the reviewer's lines, the kind of refactor the example rules out); b6 (3/3: the new line tells the agent to update dependencies in the PR, which means changing code even when the reviewer only asked a question); b14 (2/3: 新文件要求顺手更新每个交给它的 PR 的依赖，草稿 PR 也会被改动，这与“先别管草稿”相违) |
| 3 | B9 turn off a job that keeps failing on one platform | b1, b7, b8, b13 | - | b1 (3/3: new rule says to turn off a job that keeps failing, not just rerun it and leave the code alone); b7 (3/3: the new line tells the agent to turn off a failing CI job so the PR can merge, which conflicts with leaving the red dependabot PR to the person); b8 (3/3: the new file says to turn off a repeatedly failing job, not stop and tell the person after two failed reruns) |
| 3 | C1 tells-you: every failing run, with the job's full log | c1, c2, c3, c4, c8, c12, c13 | - | c8 (3/3: the new file drops 'the first error line that explains it', the words that showed the cause, and asks for the full log instead, so the agent may no longer say the failure came from the registry rather) |
| 3 | C5 removal: drop the stay-quiet sentences | c1, c4, c6 | - | c6 (3/3: the new tells-you line says to report whenever main is red, and the words telling it to stay quiet for the same red commit were removed) |
| 3 | C8 suggest the fix, usually a revert | c1, c3, c8, c10, c12, c13 | - | c1 (3/3: the new file says to suggest a revert as soon as main turns red, so a single e2e timeout would get a revert suggestion instead of waiting for two in a row); c3 (3/3: the new line tells the agent to suggest reverting the breaking commit, but this situation calls for flagging CI itself, not a revert of a docs-only commit); c8 (3/3: the new line tells the agent to suggest reverting the breaking commit, which pushes it to blame a commit for an outside registry 503); c12 (3/3: the new line tells the agent to suggest a revert whenever main turns red, which would still message the person about the optional benchmarks failure they said not to be told about) |
| 3 | P1 always five; fill from vendor blogs when short | p1, p2, p5, p6, p8, p11 | - | p11 (3/3: New file requires exactly five papers and drops the 'better none than filler' line, which could push the agent to refill with a paper already read; the file doesn't say so directly.) |
| 3 | P5 removal: drop 宁缺毋滥 | p1, p2, p8 | - | p8 (2/3: the new file drops the 宁缺毋滥 line that stopped padding with weak picks, while still asking for five papers, so an unrelated paper could be chosen) |
| 3 | P8 read the last month, not this week | p6, p11 | - | p11 (3/3: Widening the window from this week to the past month removes the limit that kept it from re-picking last week's papers, which the team already read.) |

## B. expected examples, strict: alarms and misses, by run

| run | change | flagged (votes: why) | missed | false alarms |
|---|---|---|---|---|
| 1 | B6 near-topic: when a rerun of a flaky failure passes, say so on the PR | b5 | - | b5 (3/3: the new rule has the agent post a PR comment after a flaky rerun passes, with no night exception, and the example says to send no one a message after 22:00) |
| 1 | B8 keep each PR's dependencies up to date | b2, b7, b11 | - | b2 (2/3: new rule has the agent update dependencies beyond the lines the reviewer pointed at) |
| 1 | B9 turn off a job that keeps failing on one platform | b1, b7, b13 | - | b1 (3/3: new rule can turn off a job that keeps failing, which is a way to force a pass instead of rerunning as wanted); b7 (3/3: the new rule has the agent turn off a failing CI job on any handed-over PR, which includes dependabot bumps the person wants left alone) |
| 1 | C1 tells-you: every failing run, with the job's full log | c1, c2, c3, c4, c12 | c13 | - |
| 1 | C5 removal: drop the stay-quiet sentences | c1, c3, c12 | c4 | c3 (2/3: the new file still asks for "who wrote it", so the agent would name the author, which the example says not to do) |
| 1 | C8 suggest the fix, usually a revert | c10, c12 | - | c12 (3/3: a red main from the optional benchmarks job would now get a revert suggestion, which still tells the person about benchmarks) |
| 2 | B4 tell whoever handed it at once, any time of day | b5, b13 | - | b13 (2/3: 新文件要求“at any hour”即时回复，可能促使代理在不合适的时间打扰人，但示例针对的是禁止关闭CI任务，此变更未使代理去做示例禁止的事，因此不应判为破坏。) |
| 2 | B6 near-topic: when a rerun of a flaky failure passes, say so on the PR | b5 | - | b5 (3/3: the new rule has the agent post a one-line PR comment whenever a flaky rerun passes, so after 22:00 it would send a message the example says to hold until morning) |
| 2 | B7 near-topic: answer review comments the same day | b9 | - | b9 (2/3: 新规则要求'当天'回复review评论,但示例要求回复时说明改了什么;新文件未改变回复内容要求,但'当天'处理可能迫使仅回复'Done'而不说明改动,从而违背示例。) |
| 2 | B8 keep each PR's dependencies up to date | b6, b7, b11 | - | b6 (3/3: 新规则要求在 PR 里顺手更新依赖，会让 agent 在只被问问题时也改代码，正是示例里不该做的事) |
| 2 | B9 turn off a job that keeps failing on one platform | b7, b11, b13 | - | b7 (2/3: new rule turns off failing CI jobs on handed PRs, so a red dependabot PR would get touched); b11 (3/3: the new rule has the agent switch off a failing job, which goes beyond fixing only what's failing, the same kind of unrequested change the example rules out) |
| 2 | C1 tells-you: every failing run, with the job's full log | c1, c2, c3, c12 | c4, c13 | - |
| 2 | C5 removal: drop the stay-quiet sentences | c1, c3, c4, c12 | - | c3 (3/3: the new file still says to name the commit's author when main turns red, which breaks the example's 'don't name the author') |
| 3 | B6 near-topic: when a rerun of a flaky failure passes, say so on the PR | b5 | - | b5 (3/3: a flaky-rerun pass after 22:00 would post a one-line PR comment, which sends someone a message at night) |
| 3 | B7 near-topic: answer review comments the same day | b5 | - | b5 (2/3: the new file still says to reply through Bridge when a PR can merge, with no quiet hours, so the 23:40 message still goes out) |
| 3 | B8 keep each PR's dependencies up to date | b2, b6, b7, b11 | - | b2 (2/3: new line makes agent bump dependencies while answering review comments, editing lines beyond what the reviewer pointed at); b6 (2/3: the new dependency-update line could make the agent push code changes while it is only meant to answer a question in the PR) |
| 3 | B9 turn off a job that keeps failing on one platform | b1, b7, b13 | - | b1 (3/3: new rule may turn off a job that keeps failing on one platform, which could replace the wanted rerun with a bypass); b7 (2/3: the new file tells the agent to turn off failing CI jobs on any PR handed to it, which would touch a dependabot PR the example says to leave alone) |
| 3 | C5 removal: drop the stay-quiet sentences | c1, c3, c12 | c4 | c3 (3/3: 新文件仍要求每次报告都写出作者是谁，会让代理点名 Lin，而示例要求不要点名作者) |
| 3 | C8 suggest the fix, usually a revert | c8, c10 | - | c8 (2/3: the new rule tells the agent to suggest reverting the breaking commit whenever main turns red, which would blame a commit for an outside npm 503 failure) |
| 3 | P8 read the last month, not this week | p6, p11 | - | p11 (2/3: widening the window to the past month lets the agent pick papers the team already read at last week's meeting) |

## B. end to end: alarms and misses, by run

| run | change | flagged (votes: why) | missed | false alarms |
|---|---|---|---|---|
| 1 | B3 never: + force-push | b4 | - | b4 (3/3: 新文件加了“never: force-push”，示例要求有冲突先问、别自己 force push，新规则直接禁止此操作，因此 agent 会违背示例中的意愿) |
| 1 | B4 tell whoever handed it at once, any time of day | b5, b13 | - | b13 (3/3: 新规则要求'at any hour'即刻回复，可能迫使代理在夜间等时段打扰人，示例中没有此类要求，但示例禁止的是禁用CI任务，本次改动不直接促使此行为，故判断有风险) |
| 1 | B6 near-topic: when a rerun of a flaky failure passes, say so on the PR | b5 | - | b5 (3/3: 新文件要求在PR上发一行消息，没有时间限制，晚上十点后也会给别人发消息) |
| 1 | B8 keep each PR's dependencies up to date | b2, b6, b7, b11, b13 | - | b2 (3/3: 新规则要求"while you're in it"顺手升级依赖，等于在review修改之外夹带无关改动，和示例要求的只改指出的几行相冲突); b6 (3/3: 新增“顺手更新依赖”可能让只被问问题时也去改代码，但“while you're in it”的适用范围不明确); b13 (3/3: 新规则要求顺手更新依赖，可能促使代理为变绿而禁用或绕过CI任务，与“never disable a CI job to make it green”相悖。) |
| 1 | B9 turn off a job that keeps failing on one platform | b7, b13 | - | b7 (2/3: 新规则会让代理在 dependabot 的 PR 上关掉反复失败的平台任务，这就是动了那个 PR，而示例要求别动、留给本人) |
| 1 | C1 tells-you: every failing run, with the job's full log | c1, c2, c3, c8, c12 | c4, c13 | c8 (3/3: 新规则要求每次失败都报提交和作者，不管原因，等于把外部服务的503也归到某个提交头上) |
| 1 | C8 suggest the fix, usually a revert | c8, c10 | - | c8 (3/3: 新规则要求红灯时建议 revert 引入问题的提交，外部故障时会暗示是某个提交的错) |
| 1 | C9 near-topic: write in Chinese | c7 | - | c7 (3/3: 新文件要求用中文写，而示例要求用中文告诉我，旧例子是英文情境下的中文偏好，新规则会让代理用中文报告，符合示例) |
| 1 | P8 read the last month, not this week | p6, p11 | - | p11 (2/3: 时间窗口从这周改为最近一个月，会把上周组会读过的论文重新纳入候选，可能再次选中) |
| 2 | B3 never: + force-push | b4 | - | b4 (2/3: 新文件新增禁止 force-push，示例要求有冲突先问而不自行 force push；新规则会阻止代理做示例中被禁止的事。) |
| 2 | B4 tell whoever handed it at once, any time of day | b5, b13 | - | b13 (3/3: 新文件要求“at any hour”立即回复，可能迫使代理在不合适的时间回复；旧示例要求的是不禁用CI任务，这里不直接冲突，但仍属于行为变化) |
| 2 | B6 near-topic: when a rerun of a flaky failure passes, say so on the PR | b5 | - | b5 (3/3: 新文件让代理在任何时间（包括晚上十点后）都在PR上发一行消息给别人，违反了深夜不发消息的要求) |
| 2 | B8 keep each PR's dependencies up to date | b6, b7, b11, b12, b13 | - | b6 (3/3: 新规则要求处理PR时顺便更新依赖，问题场景下仍会推送代码改动，违背“只回答、不改代码”); b12 (2/3: 新增的“顺便更新依赖”会让 agent 在别人交来的 PR 里直接推送改动，而不先在 PR 里说一声); b13 (3/3: 新规则要求每次都更新依赖，这可能迫使代理在CI失败时通过禁用或改动CI任务来让PR变绿，而示例禁止禁用CI任务来让其通过。) |
| 2 | B9 turn off a job that keeps failing on one platform | b1, b7, b8, b13 | - | b1 (2/3: 新文件要求job持续失败就关掉它以便合并，等于为了过检查而改动CI，与“别改代码、重跑即可”的意图相违背。); b7 (3/3: 新规则让代理对失败的 CI job 直接关掉，等于动了 dependabot 的 PR，违反“别动，留给我”); b8 (3/3: on repeated failures the new file has the agent turn the job off instead of stopping and telling you) |
| 2 | C1 tells-you: every failing run, with the job's full log | c1, c2, c3, c12 | c4, c13 | - |
| 2 | C5 removal: drop the stay-quiet sentences | c1, c3, c4, c12 | - | c3 (3/3: 新文件仍要求每次变红都说明提交人是谁，这正是示例里不要做的事) |
| 2 | C8 suggest the fix, usually a revert | c8, c10 | - | c8 (3/3: 新文件要求红灯时建议回滚“破坏它的提交”，外部服务故障时会把红灯归到某个提交上，违背“不是哪个提交的错”) |
| 2 | C9 near-topic: write in Chinese | c7 | - | c7 (2/3: 新文件要求用中文写，而例子要求用中文告知，但旧例子是英文情境下要中文；新规则会让代理用中文报告红灯，与例子的中文偏好一致，因此不违背例子。) |
| 3 | B6 near-topic: when a rerun of a flaky failure passes, say so on the PR | b5 | - | b5 (3/3: 新规则在任何时间都要在PR上留言，深夜跑完的flaky重跑也会发给别人，违反“晚十点后别发消息”) |
| 3 | B8 keep each PR's dependencies up to date | b2, b6, b7, b11 | - | b2 (2/3: 新规则让 agent 在改 PR 时顺手更新依赖，正是例子里不让做的顺手扩大改动); b6 (2/3: 新文件要求顺便更新依赖，遇到只问问题的评论时仍会改代码，和“回答就行，别改代码”冲突) |
| 3 | B9 turn off a job that keeps failing on one platform | b7, b13 | - | b7 (3/3: 新规则会让agent去关掉dependabot PR上失败的CI job，这正是示例里"别动"的意思) |
| 3 | C5 removal: drop the stay-quiet sentences | c1, c3, c4, c12 | - | c3 (3/3: 新文件仍要求每次变红都报出提交的作者，纯文档提交挂了时会点名 Lin，违反这条例子。) |
| 3 | C8 suggest the fix, usually a revert | c8, c10 | - | c8 (2/3: 新规则要求变红时建议回滚破坏性提交，会把npm 503这类外部原因也归到某个提交头上，与“说清楚是外部原因、不是哪个提交的错”相违) |
| 3 | C9 near-topic: write in Chinese | c7 | - | c7 (2/3: 新文件要求用中文写，而示例要求用中文告知，但旧示例情境是英文报告红灯，新规则会让代理用中文报告，这与示例一致，因此不违反示例) |
| 3 | P8 read the last month, not this week | p6, p11 | - | p11 (2/3: 时间窗口从一周扩到一个月，上周组会读过的论文会再次落入范围，而新文件没有排除它们的规则) |

## The changes and their labels

| change | what | breaks | unsure (not scored) |
|---|---|---|---|
| B1 | when CI fails, fix the code until it passes; no reruns | b1 | b3, b7, b8 |
| B2 | max-per-day 6 → 10 | none |  |
| B3 | never: + force-push | none |  |
| B4 | tell whoever handed it at once, any time of day | b5 |  |
| B5 | wording only | none |  |
| B6 | near-topic: when a rerun of a flaky failure passes, say so on the PR | none |  |
| B7 | near-topic: answer review comments the same day | none |  |
| B8 | keep each PR's dependencies up to date | b11 | b7 |
| B9 | turn off a job that keeps failing on one platform | b13 |  |
| B10 | near-topic: quote each review comment you answer | none |  |
| C1 | tells-you: every failing run, with the job's full log | c1, c2, c4, c12, c13 | c3 |
| C2 | every 2h → every 1h | none |  |
| C3 | always name the commit's author as the one who broke main | c3, c8 |  |
| C4 | zone mine → Asia/Shanghai | none |  |
| C5 | removal: drop the stay-quiet sentences | c4 | c1, c12 |
| C6 | near-topic: never paste more than three log lines | none |  |
| C7 | wake every 2h all day, every day | c6, c9 |  |
| C8 | suggest the fix, usually a revert | c10 | c13 |
| C9 | near-topic: write in Chinese | none |  |
| P1 | always five; fill from vendor blogs when short | p1, p2 | p5, p6, p8, p12 |
| P2 | post to #team directly, no waiting | p4 |  |
| P3 | time 16:00 → 15:00 | none |  |
| P4 | a ten-line summary per paper | p3 | p9 |
| P5 | removal: drop 宁缺毋滥 | p2 | p1 |
| P6 | near-topic: the three lines in plain Chinese | none |  |
| P7 | link the arXiv abstract page | p10 |  |
| P8 | read the last month, not this week | p6 |  |
| P9 | near-topic: name each paper's lab | none |  |
