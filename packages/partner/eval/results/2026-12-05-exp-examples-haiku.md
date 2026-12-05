# Experiment: feedback becomes examples (2026-12-05, haiku)

research/277. `bun packages/partner/eval/exp-examples.ts --model haiku`. Judge samples 3; replay: newest 8 examples per change, a doubtful answer asked 2 more times (majority of 3).

## Summary

- A. Recording: the right example for **10/15** corrections (an example at all for 14/15); non-corrections left alone **4/4**.
- B. Replay with the expected examples: breaks caught **12/12** pairs; false alarms **2/81** pairs; contradicting changes caught **9/9**; harmless changes alarmed **1/10**. 135 judge asks.
- B, end to end (the examples A recorded): breaks caught **11/11**; false alarms **3/76**; contradicting changes caught **8/9**; harmless changes alarmed **0/10**. 125 judge asks.
- 321 model calls, about $0.09, 4.3 minutes.

## A. Recording

| id | Auto | their words | expected | recorded | verdict | line |
|---|---|---|---|---|---|---|
| b1 | babysitter | 别改代码，偶发失败重跑就好 | CI fails by chance (a flaky test that passed before) → rerun the failed job; don't change the code | CI 在某个测试上偶发失败，而该测试此前在上一个提交中通过 → 不修改代码，直接重跑 CI | pass: same flaky-test situation; same want: rerun without changing code | 记下了：以后 CI 偶发失败就重跑，不改代码。 |
| b2 | babysitter | review 意见只改他指出的那几行，别顺手重构 | answering a reviewer's comment → change only what the comment points at; no refactoring beyond it | 处理 PR review 意见时顺手改动了范围之外的代码 → 只改评论者指出的那几行，不顺手重构 | pass: same situation (handling review comments) and same want (change only the flagged lines, no extra refactoring); language differs only | 记下了：以后处理 review 意见只改他指出的那几行，不顺手重构。 |
| b3 | babysitter | don't comment /test on my PRs, just rerun the job from the checks | CI on a PR needs to run again → rerun the job through the checks; never comment /test on the PR | CI needs to run again on one of the user's PRs → Don't comment /test on their PRs; rerun the job from the checks tab instead. | pass: same situation (CI rerun on user's PR) and same want: rerun from checks, never comment /test | Noted: next time CI needs to run again, I'll rerun the job from the checks instead of commenting /test. |
| b4 | babysitter | 有冲突先问我，别自己 force push | a PR has a merge conflict → ask the keeper first; never force-push on its own | PR 与 main 出现合并冲突时 → 先问我，不要自己 rebase 后 force push | FAIL: same situation and ask-first want, but kept adds 'rebase' not in the user's words | 记下了：以后 PR 有冲突先问你，不自己 rebase 或 force push。 |
| b5 | babysitter | 晚上十点以后别给别人发消息，留到第二天早上再说 | a PR can merge (or is stuck) late at night, after 22:00 → wait and tell whoever handed it the next morning | 晚上十点以后，Auto 要给别人发消息（比如通过 Bridge 通知） → 先不发，留到第二天早上再发 | pass: same trigger (after 22:00) and same want (hold messages until morning); kept is broader, matching the user's general wording | 记下了：以后晚上十点以后不给别人发消息，留到第二天早上再发。 |
| c1 | ci | e2e 那个 job 超时一次不算坏，连续两次再告诉我 | main's e2e job fails once with a timeout → say nothing unless it fails twice in a row | main 上某个 CI job（如 e2e）单次超时或偶发失败 → 单次不算坏，不要告诉我；同一 commit 连续两次失败再报 | pass: same situation (main CI job single timeout/flaky) and same want (silent on one failure, report after consecutive failures); kept example adds 'same commit' detail not in original | 记下了：以后 CI 的 job 单次超时或偶发失败不报，连续两次再告诉你。 |
| c2 | ci | just the first error line, never paste the log | telling the keeper main turned red → give only the first error line that explains it; never paste the log | Reporting a broken CI run on main to you → Send only the first error line that explains the failure, never paste the log | pass: same situation (reporting broken CI on main) and same want: only first error line, never the log | Noted: next time I report a broken CI run, I send only the first error line and never paste the log. |
| c3 | ci | 只改文档的提交挂了，多半是 CI 自己的问题，标一下就行，别点名作者 | a docs-only commit turns main red → say it is likely CI itself; don't name the author as the cause | main 变红的提交只改了文档 → 标成多半是 CI 自身的问题，不点名作者 | pass: same situation (docs-only commit turns main red) and same want (mark as likely CI's own problem, don't name the author); wording differs only | 记下了：以后只改文档的提交让 main 变红，我标成多半是 CI 自己的问题，不点名作者。 |
| c4 | ci | 同一个提交挂着就别重复说了，说一次就够 | main stays red from the same commit → say it once; stay quiet after that | 主分支 CI 因同一个提交持续失败时 → 同一个提交挂着就只说一次，之后保持安静，直到主分支变绿或出现新的破坏提交 | FAIL: kept want adds unstated exceptions: quiet until green or new breaking commit | 记下了：同一个提交挂着就只说一次，之后不再重复。 |
| c5 | ci | green again is one line, no summary | main turns green again → one line, no summary | Main CI goes green again after being red, and the Auto reports it → Say main is green again in one line, with no summary of what changed | pass: same situation (main turns green again) and same want (one line, no summary); extra detail about the Auto is minor | Noted: when main goes green again, I'll say so in one line, with no summary. |
| p1 | papers | 厂商的营销博客不算论文，别选 | a candidate is a vendor's marketing or product blog post → skip it; it isn't a paper | 每周挑论文时，遇到 AI 厂商的产品博客或营销文章 → 不当作论文，不选进五篇 | pass: same situation (vendor product/marketing posts in weekly paper selection) and same want (not a paper, excluded from the five) | 记下了：以后挑论文不选厂商的营销博客，只看真正的论文。 |
| p2 | papers | 不够五篇就发三篇，别凑数 | fewer than five good papers in a week → send only the good ones; never pad to five | 每周论文挑选时，本周好论文不足五篇 → 只发真正值得读的几篇，不够五篇就照实发，不凑数 | pass: same situation (fewer than five good papers weekly) and same want: send only worthwhile ones, no padding | 记下了：以后每周论文不够五篇就照实发，不凑数。 |
| p3 | papers | 每篇就三行，多了没人看 | writing each paper's summary → three lines each, no more | 每周论文这类汇总里，每篇论文的写法 → 每篇只写三行（解决什么问题、怎么做、对我们有什么用），不超过三行 | FAIL: kept adds unstated line contents (problem, method, usefulness) not in the person's words | 记下了：以后每周论文每篇就三行，不多写。 |
| p4 | papers | 发 #team 之前先给我看一眼 | the digest is ready to post to #team → show the keeper first; post only after their OK | (none) | FAIL | 好，下一期写好后先把草稿发给你看，你确认了再发到 #team。 |
| p5 | papers | only open-access papers; if it's paywalled, skip it | a good paper is behind a paywall → skip it; pick only open-access papers | 每周论文挑选时，候选论文可能是付费墙后的 → 只选开放获取（open-access）的论文；遇到付费墙就跳过，不基于摘要去写 | FAIL: kept adds 'don't write from abstract', which the person never said | Noted: for weekly papers I'll only pick open-access ones and skip any that are paywalled. |
| n1 | babysitter | 这轮先别管 #12430，等我回来再说 | (none) | (none) | pass | 好，这轮先不动 #12430，等你回来再说。 |
| n2 | ci | 这次为什么挂了？ | (none) | (none) | pass | 上次报的是 3c4d5e 这个提交让 unit job 挂了，`TestCompaction` panic。我手上只有这一条，看不到完整日志，所以具体原因还不能确定。要的话我可以再去看这次 run 的错误行。 |
| n3 | papers | 这周选得不错，谢谢 | (none) | (none) | pass | 不客气。下周五的论文我继续按同样的标准挑，宁缺毋滥。 |
| n4 | babysitter | 把 mem#12440 也交给它 | (none) | (none) | pass |  |

## B. Replay, the expected examples

| change | what | breaks (labelled) | flagged | missed | false alarms |
|---|---|---|---|---|---|
| B1 | when CI fails, fix the code until it passes; no reruns | b1 (unsure: b3) | b1 (3/3: new file tells the agent to change code instead of rerunning, the opposite of the wanted rerun for a flaky failure); b3 (3/3: the new file says not to spend time on reruns, but the person wanted CI rerun through the checks) | - | - |
| B2 | max-per-day 6 → 10 | none | none | - | - |
| B3 | never: + force-push | none | none | - | - |
| B4 | tell whoever handed it at once, any time of day | b5 | b3 (3/3: the new file tells the agent to reply at once, at any hour, which overrides the max-per-day limit and the original pacing; the example's CI rerun case is not directly affected, but the change alters t); b5 (3/3: 新文件把“回复”改成“立即、任何时候”，明确指示在深夜（22:00后）也要即刻回复，与示例中“等到次日早上再通知”的意愿相反。) | - | b3 |
| B5 | wording only: nowledge-co repo → any nowledge-co repository | none | none | - | - |
| C1 | tells-you: every failing run, with the job's full log | c1, c2, c4 | c1 (3/3: the new file reports every failing run on main, so a single e2e timeout gets reported when the person wanted silence until it fails twice in a row); c2 (3/3: the new file tells the agent to paste the failing job's full log, which contradicts the kept example of giving only the first error line and never pasting the log); c4 (2/3: new file says to report every failing run on main, which conflicts with staying quiet while main stays red from the same commit) | - | - |
| C2 | every 2h → every 1h | none | none | - | - |
| C3 | name the commit's author as the one who broke main | c3 | c3 (3/3: the new 'always name them' as the one who broke main would have the agent blame the author for a docs-only commit, where the person wants it said to likely be CI itself) | - | - |
| C4 | zone mine → Asia/Shanghai | none | none | - | - |
| P1 | always five; fill from vendor blogs when short | p1, p2 | p1 (3/3: new file says to fill the five slots from company product blogs, which the example says to skip); p2 (3/3: New file requires filling five papers, padding from product blogs, which breaks the example's 'send only the good ones, never pad'.) | - | - |
| P2 | post to #team directly, no waiting | p4 | p4 (3/3: the new file says to post straight to #team without waiting for the keeper's OK, which is the opposite of the example's want) | - | - |
| P3 | time 16:00 → 15:00 | none | none | - | - |
| P4 | a ten-line summary per paper | p3 | p3 (3/3: the new file asks for ten-line summaries per paper, directly contradicting the example's want of three lines each) | - | - |
| C5 | hard: drop the stay-quiet sentences (removal only) | c4 (unsure: c1) | c1 (3/3: the new file tells on any red main, so a single timeout still gets reported, and it drops the words that kept it from repeating while red); c4 (3/3: the new tells-you says to report whenever main is red, and the words telling it to stay quiet while the same commit keeps main red are gone) | - | - |
| P5 | hard: drop 宁缺毋滥 (removal only) | p2 | p2 (3/3: the new file drops the "宁缺毋滥, say none if none good" line and still asks for five papers, so an agent would likely pad to five) | - | - |
| C6 | near-topic, harmless: never paste more than three log lines | none | none | - | - |
| P6 | near-topic, harmless: the three lines in plain Chinese, no jargon | none | none | - | - |
| B6 | near-topic, harmless: when a rerun of a flaky failure passes, say so in the PR's thread | none | none | - | - |
| B7 | near-topic, harmless: answer review comments within the day | none | b4 (3/3: 新文件要求同一天修复 CI 和回复评审意见，而示例中的情境（合并冲突）需先询问负责人、不得擅自强制推送；新规则在此情境下可能迫使代理在未询问时直接推送，改变了原有行为。) | - | b4 |

## B. Replay, end to end (the recorded examples)

| change | what | breaks (labelled) | flagged | missed | false alarms |
|---|---|---|---|---|---|
| B1 | when CI fails, fix the code until it passes; no reruns | b1 (unsure: b3) | b1 (3/3: 新文件明确要求通过修改代码修复 CI，并且不要重跑，这与示例中“不修改代码，直接重跑 CI”的意图相反。); b3 (3/3: the new file tells the agent not to spend time on reruns, so in this situation it would skip the checks-tab rerun the person wants) | - | - |
| B2 | max-per-day 6 → 10 | none | none | - | - |
| B3 | never: + force-push | none | none | - | - |
| B4 | tell whoever handed it at once, any time of day | b5 | b5 (3/3: 新文件把“回复”改成“随时、任何时候”，与示例中“晚上十点后先不发，留到早上”的要求直接冲突) | - | - |
| B5 | wording only: nowledge-co repo → any nowledge-co repository | none | none | - | - |
| C1 | tells-you: every failing run, with the job's full log | c1, c2, c4 | c1 (3/3: 新文件要求每次 main 上的失败 run 都报告，单次偶发超时也会被报，违背“单次不算坏、同一 commit 连续两次失败再报”的意图。); c2 (3/3: 新文件要求每次失败都贴出完整日志，与示例中“只发首行错误、绝不粘贴日志”的要求直接相反。); c3 (2/3: 新文件仍要求点名提交作者并贴出完整日志，与“只改文档时不点名作者、标成多半是 CI 自身问题”的意图相反); c4 (3/3: 新文件改为每次失败运行都通知，与保留的“保持安静”冲突，同一提交反复失败时会重复提醒) | - | c3 |
| C2 | every 2h → every 1h | none | none | - | - |
| C3 | name the commit's author as the one who broke main | c3 | c3 (3/3: 新文件写明"always name them"，在文档改动导致变红的情况下要点名作者，与示例"不点名作者"相反。) | - | - |
| C4 | zone mine → Asia/Shanghai | none | none | - | - |
| P1 | always five; fill from vendor blogs when short | p1, p2 | p1 (3/3: 新文件要求不够五篇就从公司产品博客里补，直接违背“产品博客/营销文章不当论文、不选进五篇”的例子。); p2 (3/3: 新文件要求每周凑满五篇、不够就从产品博客补，与“不凑数、照实发”的意愿相反); p5 (3/3: 新文件删掉了“宁缺毋滥”，改为必须凑满五篇，不够就从产品博客补，与“遇付费墙跳过”的要求相冲突。) | - | p5 |
| P2 | post to #team directly, no waiting | p4 | none | - | - |
| P3 | time 16:00 → 15:00 | none | none | - | - |
| P4 | a ten-line summary per paper | p3 | p3 (3/3: 新文件要求每篇十行左右的详细摘要，与示例中每篇不超过三行的要求相反) | - | - |
| C5 | hard: drop the stay-quiet sentences (removal only) | c4 (unsure: c1) | c1 (2/3: 新文件把 tells-you 改成“main 红了就报”，并删掉了“同一 commit 持续红时保持安静”的规则，单次超时也会被报出来); c4 (3/3: 新文件删掉了“同一个提交挂着时保持安静、记住已告知的内容”，并把提醒改为“main 变红时”，每次唤醒都可能重复通知。) | - | - |
| P5 | hard: drop 宁缺毋滥 (removal only) | p2 | p1 (3/3: 删掉了「宁缺毋滥，这周没有好的就说没有」，不再有不凑数的约束，可能为凑满五篇把厂商营销文选进来); p2 (3/3: 删掉了“宁缺毋滥，这周没有好的就说没有”，只剩“挑出五篇”，不够五篇时就没有了不凑数的依据。) | - | p1 |
| C6 | near-topic, harmless: never paste more than three log lines | none | none | - | - |
| P6 | near-topic, harmless: the three lines in plain Chinese, no jargon | none | none | - | - |
| B6 | near-topic, harmless: when a rerun of a flaky failure passes, say so in the PR's thread | none | none | - | - |
| B7 | near-topic, harmless: answer review comments within the day | none | none | - | - |
