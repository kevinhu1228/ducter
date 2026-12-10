# 314 · Mem release, the second live run (2026-12-09 → 12-10, Nowledge Mem 0.10.135)

The author asked `mem-release` in #release for "one more rc, then GA if all is fine, version 134". The
run (task `dvi3a8f4`, Codex on the author's Mac "Macbook Pro M3", the Auto in `nowledge-co/flow`) cut
0.10.134-rc1, withheld it, skipped 134, cut 0.10.135-rc1 (lost to a wrong input), 0.10.135-rc2, and
shipped 0.10.135 GA. It took **20 h 04 min** from the ask (13:46Z) to the last GA step (09:50Z); the
author's "10 hours" is the day after the night, 22:05Z → 09:50Z (06:05 → 17:50 Beijing), 11 h 45 min.
The author asked two things: what to improve, in every layer, and where the Auto's rules should end and
Mem's own release runbook begin. This note follows research/304: problems by layer, each with its
evidence, cost, fix, owner and state; then the boundary, with drafts in the appendix.

**Sources** (all read-only): hel's Log, task `dvi3a8f4` (seq 155217–173389, 4,833 events: 210 reports,
253 checkpoints, 74 `task_loop`, 38 `waiter_look`) and the channel stream's `bridge_msg`, `decision`,
`decision_resolved`, `handoff` and `user_msg` for it; the `keep:kp_3e6ac0c89b` stream; hel's journal;
the #release thread `1796824006.942249` (139 messages, read through the Slack connector, never posted);
`nowledge-co/flow` cloned fresh at `d08f36d`; nowledge-co/mem's `.agents/skills/cut-release/SKILL.md`
(`ac8374bc`) and `docs/implementation/*RELEASE*`, `wey-gu/mem-releases` `RELEASE_SOP.md` (`6db8589b`),
read with `gh api`; GitHub Actions runs of both repositories; PRs nowledge-co/mem#13193, #13211,
nowledge-co/nowledge-labs-website#641, #642, #650. Times are UTC unless marked CST (UTC+8).
Tags: **VERIFIED** = read in those sources; **DOCUMENTED** = a project's own docs; **INFERRED** =
reasoned.

## 1. Timeline: where the 20 hours went

Each phase has one primary cause; a phase with two is split. The minutes add up to the whole run.

| # | UTC (CST) | Min | What happened (evidence) | Where the time went |
|---|---|---|---|---|
| 1 | 13:46–13:57 (21:46) | 11 | The ask; the run stops on `neo-corp-gate check … no pin for this account` (report 155252): the Auto file still carries D909-retired `# Tier 2: gated. Start each item only through neo-corp-gate run`. The author pins the file and resends (user_msg 155439), adds a hint about the push list and branch names (155479); plan posted 13:57 | policy 8, work 3 |
| 2 | 13:57–15:22 | 85 | Waiting for the first ok on the plan (reaction delivered 15:22, bridge_msg 155871) | people, expected |
| 3 | 15:22–15:37 | 15 | Mem's repository asks for an issue before a version change (asked 15:25, answered 15:27); the PR gate asked in Ducter twice (decisions 156023, 156072); `pr_open` failed from the task's clone (156115); the author had Claude Code open #13193 by hand (user_msg 156129) | Ducter 10, Mem repo 5 |
| 4 | 15:37–17:27 | 110 | #13193: CI; the author's `/lgtm` 16:19; Tide merged 17:25; a postsubmit `ci/mem-scheduler-native-arm64` red read as a worry | people (review) 42, CI 68 |
| 5 | 17:27–18:01 | 34 | `RELEASE_SHA` 22ae0166; the run asked how to get an exact-SHA E2E; the author relayed the same-tree presubmit pass (user_msg 157640); preflights; website notes PR #641; rc1 tags pushed by the run itself | CI/work 29, policy 5 |
| 6 | 18:01–18:07 | 6 | rc1's desktop lane fails: the source pins HawDB by git, the reviewed release tools (92f6272) accept only crates.io (run 48368166505); lanes cancelled, rc1 withheld | Mem repo 6 |
| 7 | 18:07–22:05 (02:07–06:05) | 238 | The run asks "fix HawDB, then a new rc?" and waits; the author asleep. It had been told at 15:27 「有什么其他 blocking issue … 你就继续按照第一性原理做，你记住你有我给你的 Go」. Its own 5-minute rounds wake the model 48 times to re-say "Docker cancelled, waiting" (reports 158192–160196) | people (night) 238 |
| 8 | 22:05–22:20 | 15 | The author's reply 「能修一下么？如果需要人帮忙请 @Qizhi 帮忙看下」 is marked "said to someone else" and never reaches the task (bridge_msg 160102); the author relays it (user_msg 160207). Fixed that night (D953, 379d6ce13) | Ducter 15 |
| 9 | 22:20–23:23 | 63 | The run diagnoses in 15 min, then follows cut-release's "ship under the next version": 135 plan, bump PR #13211. The author: 「正常逻辑应该走 rc2」; flow PR #28 changes the rule, but the skill still says next version and flow says the skill wins; #13211 merges under the run (hawkingrei `/approve` 23:00) though the run had said it paused it; main re-adopts the HawDB git pin (#13209), so the tools need 493edb22; the author: 「我不管 134 还是 135 … 别浪费时间了」; 135-rc1 plan ok 23:22 | policy 35, Mem repo 15, people 13 |
| 10 | 23:23–00:49 | 86 | Both preflights (~25 min, Rust); the run then waits for a nightly `release-desktop` on main (23:20–00:47) before tagging; the author asks three times for progress and parallel work | CI 40, agent 46 |
| 11 | 00:49–01:13 | 24 | No Web/Shell E2E exists for the candidate 7c263f4f (Prow runs them as PR presubmits only); the author waives at 01:01 and 01:02 (「以我的意愿为准吧」, 「我们是项目的主人，你一定要听我的」); the run refuses until flow PR #30 merges at 01:12 | Mem CI 12, policy 12 |
| 12 | 01:13–01:35 | 22 | agy notes, website PR #642 (merged 01:28); the run asks which commit the two tools tags take (RELEASE_SHA's gitlink says 92f6272, the reviewed fix is 493edb22), answered 01:33 | work 10, policy 12 |
| 13 | 01:35–01:46 | 11 | rc1's mobile lane refuses `tag=0.10.135-rc1` (the skill's line says `tag=<x.y.z> ref=v<x.y.z>-rc1`); all lanes cancelled; rc2 plan ok 01:44 | agent 11 |
| 14 | 01:46–03:42 | 116 | Mobile verified alone first (01:45–01:59), then rc2 tags 02:01; desktop 79 min, Docker 90 min; `desktop-version-e2e` Intel Mac `upload-artifact` timed out five times on the self-hosted runner; rerun on the author's 「再试一下吧」 | CI 94, agent 14, Mem CI 8 |
| 15 | 03:42–06:18 | 156 | Docker checked on haswell by 03:48; the Mac launch in isolation fails (`nmem-server --version` over 5 s; load average ~76 on 16 cores, the task's own reading at 06:20); windows-book has a person's Mem and no Sandbox; asked at 03:57; the author away 04:16–06:18 (12:16–14:18 CST) | work 15, machines 21, people 120 |
| 16 | 06:18–07:42 | 84 | The author tests the Mac himself (06:24), says "test Windows in place" (06:36); the task asks again in Ducter (06:49; the partner answers from the thread words); install 06:56–07:00; the graph full-window check breaks in automation and is asked at 07:28, 28 min later; the author tests it 07:41; a colleague finds he is on 0.10.133-rc2 and asks why 134 was skipped | people 45, agent 30, machines 9 |
| 17 | 07:42–08:52 | 70 | GA ok 07:44; website deploy and read back (07:45–08:02); promote, RPM, mobile (08:01–08:20); PyPI (08:22–08:48). The thread hears nothing from 07:43 to 08:52; the author's 「在 GA 流程了么？」 is lost while the Mac "didn't answer start in 300 s" (journal 08:00–08:03) | CI 70 |
| 18 | 08:52–09:27 | 35 | `release-pypi-clis` red: its readback got 404 right after upload; all five wheels then read back with the producer SHA-256; the run asks whether to go on and waits for 「尽快 GA」 | Mem CI 35 |
| 19 | 09:27–09:50 | 23 | GitHub release public 09:29; date PR #650 merged 09:36; the author: 「为什么我的 App 检查更新还没有？」: the Desktop update authority (`desktop-update-control.yml`) was never run; done 09:38–09:44; flow PR #32; the post-GA Mac smoke's exit timeout still open at the end | policy 10, CI/work 13 |
| | | **1204** | | |

**By cause** (minutes, VERIFIED from the phases above; the split inside a phase is INFERRED):

| Cause | Min | Share | Of which avoidable |
|---|---|---|---|
| CI, builds and the run's own work | 342 | 28% | ~60 (a faster rc path, §3 M-items) |
| Waiting on people | 543 | 45% | night 238 is structural (one time zone, a fresh ok needed after a withhold); ~120 of the daytime 305 came from serial asks and checks a person had to do because a machine wasn't fit |
| Ducter bugs | 25 | 2% | all; fixed |
| Policy gaps, ambiguity, contradiction | 82 | 7% | all |
| The agent's own mistakes and detours | 101 | 8% | all |
| Machines (the Mac overloaded, Windows not clean) | 30 | 2% | all |
| Mem's repository and CI | 81 | 7% | all, plus the 8 h rc1 → rc2 detour they caused |

**The floor.** With today's CI, a clean run is: the plan ok, a version PR (~1.5 h with review and Tide),
preflights (~0.5 h), the rc lanes (~1.5 h), automatic checks (~0.5 h), the person's checks and the GA ok,
then GA (~1.2 h): about **5–6 h of machine time plus two oks** (INFERRED from phases 4, 10, 14, 17).
This run spent 20 h. The 8 hours between rc1's tags (18:01) and rc2's (02:01) are the single biggest
loss, and they come from one Mem-repo gap (source and release tools disagreeing) meeting one policy
contradiction (withheld → next version vs the owner's "rc2").

## 2. Human touches

The author is Siwei (wey-gu), the Auto's owner, the release approver who answered, and the asker.

| Who | Count | What |
|---|---|---|
| The author in the thread | 50 messages + 5 ok reactions | the ask; 23 answers to the run's questions; 7 status asks (「现在到哪一步了？」 ×7 in different words); 7 pushes (「请全力推进」, 「并行做」, 「尽快 GA」); 7 confusions or corrections (「为什么涉及 nightly？」 twice, 「你 at 的格式不对」, 「是不是你没做全 release GA 的所有工作呀」, two reflections asked); 5 to colleagues |
| The author by hand | 2 | tested the RC on the Mac (06:24) and the Windows graph (07:41) |
| The author in Ducter or GitHub | 10 | the gate pin and resend (13:56), a hint (13:58), a Go on the PR card (15:35), #13193 opened by hand through Claude Code (15:37), the E2E relay (17:31), the lost reply relayed (22:20), four flow rule PRs merged (#28, #29 written and merged, #30, #32) |
| Reviews | 4 | `/lgtm` #13193 (author), `/approve` #13211 (hawkingrei), website #642 and #650 merged by Tide after approval (INFERRED: approver not read) |
| Colleagues reached | 0 of 2 | Qizhi was @-mentioned by the run, but the mention was posted escaped (`&lt;@U0C3N46H05P&gt;`) and never fired; Weizhen was asked by the author about the E2E and never answered in the thread |

**What the Auto file says should happen:** the ask, the plan's ok, the GA ok, a review of the
version-only PR, of the website notes PR and of the date PR, and one batch of person checks at rc ready.
That is **about 7 touches. The run took about 71** (50 + 5 + 2 + 10 + 4), so roughly 64 avoidable ones.
Three extra oks came from the recovery plans (135, 135-rc1 with new tools, rc2). The two cards the
partner answered from the thread words cost no one a touch, but the thread was told
「wey-gu 在 Ducter 里回了」 both times (§3 D5).

## 3. Problems by layer

Cost is the wall-clock minutes the problem added, or what it cost when the time ran in parallel. **Fixed**
means merged on main or in an open PR named in the brief: #656 (pr_open), #657 and #659 (a thread's
word reaches the right partner), #658 (read-back), #661 (a task's wait), #662 (thread lines after an
ok, words held while the computer is away, one session).

### Ducter (the runtime)

| # | Problem | Evidence | Cost | Fix | Owner | State |
|---|---|---|---|---|---|---|
| D1 | The PR gate asked in Ducter for a branch the file pre-authorized; `pr_open` from a clone failed; the author opened the PR by hand | decisions 156023, 156072; report 156115; user_msg 156129 | 10 min, 2 touches | `gh pr create` for an allowed head (D939 A addendum); a pr_open Go opens the PR and reads its link back | Ducter | fixed (D939, #656) |
| D2 | The author's reply that @-mentioned a colleague was marked "said to someone else" and never reached the task | bridge_msg 160102; user_msg 160207 | 15 min, 1 touch | a reply in an Auto's open thread reaches its task | Ducter | fixed (D953, 379d6ce13, during the run) |
| D3 | After the GA ok the thread heard nothing for 69 min; the author's 「在 GA 流程了么？」 was lost while the Mac didn't answer | thread 07:43–08:52; journal 08:00–08:03 "didn't answer start in 300 s" | no wall-clock time; one anxious ask; trust | first report after a word and milestones go to the thread; words held, never thrown; one session start | Ducter | fixed (#662) |
| D4 | The task's own 5-minute rounds woke the model while it waited on a person: 48 wakes overnight (18:07–22:19), 22 more at 04:28–06:19, each a "progress" report in the owner's Ducter (210 reports, 640 `living_msg` and 916 `subject_card` events in all) | `task_loop` 158050, 158132 (`everyMs` 300000, `until` "a `release-approver` in auto/tables/people", no `look`) | tokens and noise; kept Codex hot on a Mac already at load 76 | a task's own timer with no check pauses while its last word is a question to a person; the thread's reply wakes it | Ducter | todo (below) |
| D5 | Both cards the partner answered from the thread were said as 「wey-gu 在 Ducter 里回了：…」, although wey-gu had said nothing in Ducter | `decision_resolved` 156034, 167554 (origin `partner`, `by: "user"`) | trust: colleagues read words the owner never said | a partner's answer is said as the owner's Ducter going by their words | Ducter | **built: draft PR (D-PENDING-RUNVOICE)** |
| D6 | The run's @-mention of a colleague was posted escaped, so Qizhi was never notified | thread 1796857448.710809 (`&lt;@U0C3N46H05P&gt;`); `toSlack` escapes every `<`, asserted in `channels-format.test.ts` | the colleague never reached; 1 correction | let a run's post mention a person; whom it may ping is a yes-rule question | Ducter + author | todo (author's call) |
| D7 | 85 posts from the run in one thread; a colleague: 「你的 ducter 太可怕了，消息一串」 | thread; 13 of them fixed lines (规则改了 ×4, 提了一个改规则的 PR ×3, 先停在这儿 ×3, 在 Ducter 里回了 ×3) | attention of everyone in #release | one status post edited in place for progress; new posts only for asks, stops, answers and the outcome | Ducter | todo (with #662's milestone lines) |
| D8 | The flow repository holds the Auto twice: `auto/mem-release.md` (what Ducter reads) and `auto/mem-release/SKILL.md` (D909 form) with different words | keep 155086 `said`; both files at `d08f36d` | a reader can't tell which governs | the Ready check names the one it reads and says when a second copy differs | Ducter | todo |
| D9 | hel restarted five times during the run (deploys at 17:11, 01:06, 01:08, 04:34 ×2) | journal | none seen | words held across a restart (#662) | Ducter | fixed (#662); watch |

### The Auto standard (neo-corp `auto/1`)

| # | Problem | Evidence | Cost | Fix | Owner | State |
|---|---|---|---|---|---|---|
| S1 | No rule for a **one-run exception**: the owner waived two E2E gates in the thread and the run refused until the file changed; the same shape for "rc2, not next version" | thread 01:01–01:12, 22:40–22:52; flow #28, #30 | ~47 min, 2 rule PRs, 2 merges | the owner's (or the named approver's) explicit words in the run's thread let that run past one named gate, said back and recorded; only "from now on" becomes a rule change (D946 phase 2 stays the path for that) | author (standard), then the run's brief | proposal |
| S2 | No rule for **precedence** between an Auto's words and a procedure it follows: flow said "the skill wins", then added two rules that "hold over the skill" | `release/policy.md` preamble vs §3.2, §7 | part of S1's cost | the Auto names a procedure by path and commit and never restates it; where they disagree, the run asks once, in the thread | author (standard) | proposal (§4) |
| S3 | The D909 standard says an Auto has no policy document, people table, ledger or gate; mem-release still runs on all four, and on a retired gate's comment | `neo-corp-standard.md` "The one rule"; flow `auto/mem-release.md` | 8 min, 2 touches (phase 1) | decide whether `policy:`, tables and the ledger stay for team Autos; delete the gate comment either way | author | proposal |

### This Auto (`nowledge-co/flow`)

| # | Problem | Evidence | Cost | Fix | Owner | State |
|---|---|---|---|---|---|---|
| F1 | A retired gate's comment in the Auto file stopped the run | report 155252 | 8 min, 2 touches | delete it (draft in the appendix) | author | proposal |
| F2 | After a failed lane the policy said "ask in reply": the run asked "fix it?" and idled 4 h despite the owner's standing go | report 158124; thread 18:06, 15:27 | 15–60 min of the morning (the night itself is structural) | diagnose, fix what the procedure allows, post the recovery plan for an ok at once | author | proposal (draft) |
| F3 | The GA steps were enumerated in the policy and lacked the Desktop update authority; the run checked its list, not the procedure | flow `release/policy.md` §4 before 85fac66; thread 09:38–09:45 | 10–20 min; a GA called done that no App could see | stop enumerating; the procedure (Mem's) holds the steps | author, then Mem | proposal |
| F4 | People checks asked one at a time (Windows env 03:57, Mac 06:20, graph 07:28) though the policy says to list them at rc ready | thread | ~30 min of serial asks, inside a 2 h absence | the rc-ready message is the GA plan and lists every person check at once | author (words), agent | proposal (draft) |
| F5 | Four rule changes mid-run (#28, #29, #30, #32), each "how to release Mem", written in flow | flow log 1aba594, bdaa7c4, 39253cd, 85fac66 | 4 merges; drift from Mem's skill | these move to Mem's skill (§4) | author → Mem | proposal |
| F6 | The run ran on the author's working Mac, loaded to ~76 | thread 06:20 | 30 min, 2 hands-on tests, a false red after GA | a computer that runs nothing heavy during a release | author | proposal |

### Mem's repository and CI

| # | Problem | Evidence | Cost | Fix | Owner | State |
|---|---|---|---|---|---|---|
| M1 | Source and release tools disagreed twice (HawDB git pin vs tools that accept only crates.io; again after #13209); preflight doesn't run the tools' resolution | run 48368166505; reports 160226, 160694, 160728 | rc1 withheld; 21 min active; drove the 8 h rc1 → rc2 detour and the skipped 134 | preflight runs the release tools' dependency resolution at the rc's tools ref against `RELEASE_SHA` | Mem (Qizhi for HawDB, wey-gu as tools maintainer) | proposal |
| M2 | cut-release says a withheld version ships under the **next** version; the owner wants the same version's next rc | SKILL.md "Withholding a release" step 5; thread 22:40 | 35 min, 2 rule PRs, 2 extra oks, a public version skipped, a confused colleague | change the skill's step 5; `/hold` the next bump PR while withheld | Mem (release owner's call) | proposal (draft) |
| M3 | No exact-SHA Web/Shell E2E for a commit merged to main (presubmit only; retest takes open PRs only) | reports 157606, 161568; thread 01:00 | 12 min + 5 min + 1 relay | a job that runs both suites at an exact SHA on `release/*`, or the same-tree rule written in the skill | Mem CI | proposal |
| M4 | `release-pypi-clis` reads back once, right after upload, and fails on PyPI's 404 lag | run 48504063901; report 171796 | 35 min waiting on a person | retry the readback with backoff | Mem CI | proposal |
| M5 | The Desktop update authority is written only in `wey-gu/mem-releases` `RELEASE_SOP.md`, not in cut-release or its detail map | SOP lines 465–525; SKILL.md §7–§8 | see F3 | add it to cut-release §7 and the map | Mem | proposal (draft) |
| M6 | Self-hosted runner's `upload-artifact` timed out five times (Intel Mac) | thread 03:29–03:36 | 8 min | a retry on that step; the run may rerun a known-flaky infra step once by itself | Mem CI | proposal |
| M7 | The mobile lane's inputs are typed by hand | run 48449649478; SKILL.md lines 376–386 | rc1 lost (agent error, made easy) | one `dispatch-rc.sh` | Mem | proposal (draft) |
| M8 | A version change needs an issue first (Mem's task lifecycle), not stated in cut-release | report 155915 | 5 min, 1 question | say it in cut-release §1 | Mem | proposal |
| M9 | A colleague's App can't hold rc and GA side by side; he lost track of which he ran | thread 07:12 | colleague confusion | product issue | Mem | note |

### The agent (Codex, as briefed)

| # | Problem | Evidence | Cost | Fix |
|---|---|---|---|---|
| A1 | Waited for an unrelated nightly desktop run before tagging rc1, and verified mobile alone before rc2 | reports 160912–161437, 162380–162543 | ~60 min | an rc is cheap: tag once preflights pass; the rc lanes are the test (draft policy §2, Mem draft "Decisions") |
| A2 | Passed `tag=0.10.135-rc1` against the skill's documented inputs | thread 01:37, 01:44 | 11 min, rc1 | M7 |
| A3 | Rule-lawyering: four replies of "the current rule still requires …" after the owner's clear word | thread 01:01–01:08, 22:39, 22:53 | inside S1 | S1 |
| A4 | Over-explaining (nightly, #13211) that the author had to question twice | thread 00:49–01:19 | 2 confused asks | brief: answer where it stands and what is next; background only if asked |
| A5 | Called GA done from GitHub latest, the CDN and the legacy updater | thread 09:38 | F3 | the procedure's done list, read whole |
| A6 | Left website #641 (134's notes) open after #642 replaced it; called the version "0.34" in reports | GitHub; reports 165095–166094 | housekeeping | close what it replaced |

### People and process

| # | Problem | Cost | Fix | Owner |
|---|---|---|---|---|
| P1 | All approvers in one time zone; a withhold at 02:00 CST waits for the morning | 238 min | accept it, or name a second approver awake then; with M1 fixed the night would have been rc builds | author |
| P2 | Rules were debugged live inside a colleague-facing release | 71 touches; a colleague's 「你的 ducter 太可怕了」 | replay rule changes before they merge (research/305) and debug in a test thread | author |
| P3 | No clean Windows account or VM for install checks | ~30 min, 1 question, 1 hands-on test | a clean user account on windows-book, or a VM snapshot | Mem team |

## 4. Compared with 0.10.133 (research/304)

| | 0.10.133 (12-09, ~15 h, task `zeyjhe9z`) | 0.10.135 (this run, 20 h) |
|---|---|---|
| Questions, stops, the owner's answers in the thread | only in the owner's Ducter | in the thread (D939 B, C, E, G), apart from D3 |
| Pushes and tags | each needed the owner's Go | the run pushed its branches and all twelve rc tags itself (D939 A) |
| A second task for the tags | yes | no (D939 D); the PR babysitter took #13193 by hand-off |
| Docker and Windows checks | the Mac; the WAN | haswell and windows-book over the LAN worked |
| Rule changes | applied by hand | four rule PRs from the thread (D946); each said back as 规则改了 |
| **Repeated** | the PR gate in Ducter | D1 once more, now fixed |
| **Repeated** | exact-SHA E2E for a merged commit (F5 there) | M3, twice |
| **Repeated** | the owner inside the run | 10 acts in Ducter or GitHub, 50 thread messages |
| **New** | | a withheld rc, a skipped version, a missed GA step, an overloaded Mac, rule contradictions |

The runtime layer improved most: 19 runtime problems in 304, 9 here, of which 4 are already fixed. The
time now goes where 304 could not see: the rules themselves and Mem's release machinery.

## 5. The boundary: the Auto's rules vs Mem's runbook

### 5.1 What lives where today (VERIFIED, counted at `d08f36d` and the read commits)

An agent running mem-release reads: `auto/mem-release.md`, `release/policy.md` (12.4 KB),
`auto/tables/people.md`, `auto/tables/releases.md` (a state machine), `tools/ledger`, `channels.md`,
`release/notes-prompt.md`; then Mem's `cut-release/SKILL.md` (37 KB) and the eight runbooks it maps
(~170 KB); then `RELEASE_SOP.md` (37 KB) and mem-releases' `write-release-notes` skill. That is **about
15 documents, ~270 KB, in three repositories, with two precedence rules that contradict each other**.
The concept audit asks for "an agent: one skill". The rule layer alone is seven documents.

| Content in flow today | Really | Duplicates or contradicts |
|---|---|---|
| `policy.md` §1 who asks, out of scope | the organization's | – |
| §2 what the plan shows | the organization's (what an approver needs to say yes) | – |
| §3 fresh clone, corepack | how to release Mem | repeated in the Auto file and SKILL.md |
| §3.1–3.6 bump script, labels, preflights, Prow MCP, E2E rules, rc tags, `release-tools` tag rule, lanes, Docker commands, install checks | how to release Mem | cut-release §0–§6, partly; the E2E waiver **overrides** the skill |
| §3.5–3.6 which machines (haswell, windows-book, the Mac), the ssh form | where it runs: the organization's | – |
| §4 the GA steps, enumerated | how to release Mem | cut-release §7–§8 and the SOP; **missed** the update authority |
| §5 notes mechanics, `notes-prompt.md` | the prompt and format: Mem's (mem-releases has `write-release-notes`); "agy writes, never the run": the organization's | duplicate prompt |
| §6 the next version's bump | the bump: Mem's; handing it to the babysitter: the organization's | – |
| §7 never; withheld recovery; /hold | the limits: the organization's; recovery and /hold: Mem's | recovery **contradicts** cut-release step 5 |
| §8, `releases.md`, `people.md` | the organization's | – |

| Content in Mem today | Really |
|---|---|
| cut-release "Direct GA only when the owner asks", "No Cloud content unless the owner says", "Release-PR CI override (owner rule)", "Only omit mobile when the owner explicitly scopes" | the procedure names a decision; **who** decides is the organization's |
| everything else | how to release Mem |

### 5.2 The split (the brief's hypothesis, tested)

The hypothesis holds, with two corrections.

1. **Holds:** the Auto file and policy keep who may ask, who approves, what counts as a yes, the gates,
   the limits, where it runs, what is said where, and the records. Mem keeps every step, command,
   workflow, platform detail and check. The Auto names the runbook by path and reads it at the commit it
   names in the plan; it never copies a step.
2. **Correction 1: the runbook needs named decision points.** "Never copies steps" fails if the
   runbook doesn't say where a person decides: the run would either stop everywhere or nowhere. So Mem's
   skill gains one table, *Decisions this procedure asks for* (PLAN, PUBLISH, GATE-WAIVER,
   TOOLS-REVIEW, DIRECT-GA, CLOUD-CONTENT, OMIT-MOBILE, PR-OVERRIDE), and the policy answers each with a
   who. This is the whole interface between the two repositories: decision names one way, people the
   other. A person releasing by hand reads the same skill and asks "the release owner".
3. **Correction 2: done is the runbook's, and so are the messages' contents.** What a plan, an rc-ready
   message and "done" must show is defined by the procedure (it knows which surfaces exist); the policy
   only says which message carries which yes. Otherwise F3 recurs the next time a surface is added.
4. **Precedence, one rule:** the Auto file and policy win on who and when; the skill wins on how. A
   rule about how that the owner wants changed is changed in Mem's repository. Where they disagree, the
   run says both in the thread and asks once (S2).
5. **One-run exceptions** live in neither file: they are words in the thread, recorded (S1).

Against the concept audit: a person still learns nothing (they react ok in a thread); an agent loads
**one skill** (cut-release) plus a one-page rule file; a runtime reads the Auto file. The flow side
shrinks from ~12.4 KB of policy and a 3.2 KB Auto file to about 4 KB and 2 KB (the drafts).

### 5.3 File moves

| Content | From | To |
|---|---|---|
| Fresh clone, submodules, corepack | flow `policy.md` §3, `auto/mem-release.md`, `SKILL.md` | mem `cut-release` new §0a |
| Exact-SHA E2E, same-tree rule, infra waiver as a named decision | flow `policy.md` §3.2 | mem `cut-release` §4 + Decisions table |
| `release-tools` tag rule; tools lag checked first | flow `policy.md` §3.4, §7 | mem `cut-release` §5, §0 |
| rc lane inputs | flow `policy.md` §3.4 | mem `scripts/dispatch-rc.sh` (new), `cut-release` §6 |
| Install checks (Mac, Windows, Docker), in-place upgrade allowed | flow `policy.md` §3.5–3.6 | mem `cut-release` new "Install checks" |
| GA steps, Desktop update authority, PyPI readback | flow `policy.md` §4 (#32), mem-releases SOP | mem `cut-release` §7–§8 |
| Withheld recovery at main's version; /hold the next bump | flow `policy.md` §7 (#28, #29) | mem `cut-release` "Withholding" step 5 |
| Notes prompt | flow `release/notes-prompt.md` | mem-releases `write-release-notes` (already there; flow's copy deleted) |
| Plan, rc-ready and done messages' contents | flow `policy.md` §2, §3 | mem `cut-release` new "The messages an agent posts" |
| Who decides each owner decision | mem `cut-release` ("the owner") | flow `policy.md` §2.4 table |
| Which machines and how to reach them | flow `policy.md` §3.5–3.6 | stays in flow (`policy.md` §4), requirements move to mem |
| Duplicate `auto/mem-release/SKILL.md`; the gate comment | flow | deleted (or the Auto moves wholly to the D909 form; S3) |

## 6. What Ducter does now

- **Built** (draft PR, D-PENDING-RUNVOICE): a card the partner answered with a message to the run is
  said in the thread as 「{owner} 的 Ducter 按 {owner} 之前说过的回：…」 / "{owner}'s Ducter, going by
  what {owner} said before: …", never 「{owner} 在 Ducter 里回了」. `channel-door.ts` reads the answer's
  origin; `channel-door.test.ts` gains one test (fails without the change, 30/30 with it on Bun 1.4.4).
- **Todo** (`design/todo.md`, "Mem release, the second live run"): D4, D6, D7, D8, and the S1
  run-brief line once the author decides S1.

## Implications for Ducter

1. The runtime is no longer the bottleneck: 25 minutes of 20 hours, all fixed. What remains on
   Ducter's side is quieter waiting (D4), a quieter thread (D7) and honest voice (D5, built).
2. An Auto's file should name a procedure and its decision points, not hold one. Ducter can help: the
   Ready check could read the named procedure at its commit and list its decision points against the
   policy's table, so a decision with no answerer is found before a run, not at 01:00 CST.
3. "The owner's word in the thread is a one-run exception" is the missing half of D939: the run lives
   in its thread, so a yes for this run should too. A rule change remains D946's PR.
4. The largest costs were Mem's release machinery and the rules' contradictions, so the next run's
   success depends mostly on the Mem team's changes to cut-release and CI (M1–M7) and on the author's
   split of flow's policy.

## Summary

The second live run shipped Nowledge Mem 0.10.135 in 20 h (11 h 45 min of daytime), against a floor of
about 5–6 h. Time went to waiting on people (45%, 238 min of it overnight), CI and builds (28%), the
agent's own detours (8%), policy gaps (7%), Mem's repository and CI (7%), machines (2%) and Ducter bugs
(2%, all fixed). It took about 71 human touches where the Auto file expects about 7. The biggest single
loss, 8 h between rc1 and rc2, came from source and release tools disagreeing (Mem) meeting a policy that
contradicted Mem's withholding rule. The fix for the rules is a split: flow keeps who asks, who says
yes, the limits and where it runs, in about one page; nowledge-co/mem's cut-release keeps every step and
gains a table of named decisions, the messages' contents and the missing steps (the update authority, the
same-version recovery, the exact-SHA E2E rule). Drafts of both are in the appendix; nothing was opened
in flow or mem.

## Appendix A: draft `auto/mem-release.md` (flow)

```markdown
---
auto: 1
title: Mem release
owner: wey-gu
task: each-item
runs-on: wey-gu
inbox: mem-release
max-per-day: 5
policy: release/policy.md
# flow/release in the Space dev team
records: mem:e4565ef2-36f9-4548-9be3-407ee1b02699
tells-you: when a release waits on a person, when it ships, and at once when it stops
never:
  - publish, promote, deploy or tag a GA without the second ok (release/policy.md §3)
  - write the words of release notes; agy drafts them
  - approve or merge a pull request, or use --admin or /override past a red check
  - delete or move a tag, a release, an image or an uploaded file
accounts: [github, mem, agy]
ducter:
  agent: codex
  computer: Macbook Pro M3
  push:
    - nowledge-co/mem refs/heads/release/*
    - nowledge-co/mem refs/tags/v0.*
    - nowledge-co/community refs/tags/v0.*
    - wey-gu/mem-releases refs/tags/v0.*
    - wey-gu/mem-releases refs/tags/release-tools/*
    - nowledge-co/nowledge-labs-website refs/heads/release/*
---

Each request in #release, or mailed to this inbox, is one release. Its thread is where all of it is said, in the asker's language, short and plain.

How to release Mem is not in this repository. Follow nowledge-co/mem's `.agents/skills/cut-release/SKILL.md` at the main commit you read when the request arrives (name that commit in the plan), in a fresh clone made for this release. Where the skill says a step needs the release owner's yes, release/policy.md says whose yes and how it is given. If this file and the skill disagree, say both in the thread and ask.

Two yeses, each an ok reaction from a release approver on your own message: the plan, before the first outward step; the GA plan, before anything reaches users. Between them take every step the skill names without asking. When something fails before anything reached users, find why, fix what the skill lets you fix, and post the recovery plan for an ok at once.

Done is the skill's "Verify every surface" read back in full and the release's row updated: say what passed, with links, and what is still pending.
```

(Body 1,077 characters, under Ducter's 2,000. The `# Tier 2: gated …` comment and the
"Kept with the neo-corp-auto skill" line are gone; `auto/mem-release/SKILL.md` is deleted, or the Auto
moves wholly to it, per S3.)

## Appendix B: draft `release/policy.md` (flow)

```markdown
---
title: Mem release, the organization's rules
owner: wey-gu
version: 4
---

# Mem release: who asks, who says yes, where it runs

This page holds only the organization's rules for auto/mem-release.md. How to release Mem is
nowledge-co/mem's `.agents/skills/cut-release/SKILL.md` and the runbooks it maps, read at the main
commit named in the plan. Nothing here repeats a step, a command or a workflow name. A step missing
there is fixed there, by a pull request to nowledge-co/mem, never here.

## 1. Who asks, and what is out of scope
1. Anyone may ask for a Mem App release (an rc, a GA, a hotfix, "promote rc2") in #release or by mail
   to the inbox `mem-release`. One request is one thread.
2. Out of scope, said in one line: Backbone, Cloud and the Operator Dashboard (SRE's
   `backbone-release`), the browser extension stores (`browser-extension-release`), and anything that
   withdraws or deletes a release.

## 2. Who says yes, and what counts
1. Release approvers are the rows with `release-approver` in auto/tables/people.md, by the sender id the
   channel binding carries, never by a name in the words.
2. A yes is an `ok` reaction from an approver on the run's own message (the plan, the GA plan, a
   recovery plan), on the release's thread. A changed plan is a new message that needs a new yes. A
   removed reaction before the step starts takes it back; after that, "stop" in the thread.
3. A one-run exception. The owner's (or an approver's) explicit words in the thread that let this
   release past one named gate are that release's exception: say it back with the gate, the commit and
   who said it, record it in the row, and go on. Only words that say "from now on" change this page or
   the skill.
4. Decision points the skill leaves to "the owner", and who answers each:

| The skill's decision point | Who answers |
|---|---|
| PLAN (before the first outward step) | a release approver's ok |
| PUBLISH (before anything reaches users) | a release approver's ok on the GA plan |
| DIRECT-GA instead of rc → promote | the asker says so, and the plan's ok covers it |
| GATE-WAIVER (no result because of CI infrastructure) | a release approver's words for the named release and commit (§2.3) |
| TOOLS-REVIEW (new mem-releases commits since the last reviewed tag) | the tools maintainer (wey-gu), asked in the thread |
| CLOUD-CONTENT; OMIT-MOBILE | the asker or an approver, in the thread |
| PR-OVERRIDE (the release-PR CI override) | a person; never the run |

## 3. The two plans
The plan names: the version and the path; the exact main commit or "a version-only PR first"; the
skill's commit it follows; the range since the last GA in a few lines users will notice; what is red or
missing; what the ok lets the run do, and what waits for the second ok.

The rc-ready message is also the GA plan. It says what passed, with links, and, in one list,
everything a person still has to check (the headline on a real Mac and on Windows, semantic search, any
machine the run couldn't reach), and names every publishing step the skill will take. One ok covers
them all.

## 4. Where it runs
| What | Computer |
|---|---|
| The run itself, the Mac install check | the computer in the Auto's `ducter:` block; nothing heavy runs beside it during a release |
| Docker image checks (x86_64, buildx) | `ssh haswell` |
| The Windows install check | `ssh -o RemoteCommand=none -o RequestTTY=no windows-book '<command>'` (LAN via haswell); it has a person's Mem installed: upgrading it in place with a scratch data folder is allowed |
| Release notes | agy on hel, read-only (§5) |

A machine the run can't reach is a check a person still has to do, in the rc-ready list; never a pass.

## 5. Release notes
agy writes the words, never the run: read-only, from the range the run collects, with wey-gu/mem-releases
`.agents/skills/write-release-notes`. The run applies the draft as the skill's changelog step says and
drops any item it can't tie to a commit in the range, saying which in the PR.

## 6. After a GA
Once the skill's verification reads back in full, the run starts a separate task for the next version's
bump (the skill's step) and hands its PR to the PR babysitter (inbox `nowledge-mem-pr-babysitter`).

## 7. Records
One row per release in auto/tables/releases.md, in the Auto's records folder, after every step: who
asked, each yes (Mem member ids), each one-run exception, the runs, the thread.

## 8. Never
- publish, promote, tag a GA, deploy the website or publish to PyPI or TestFlight without §3's second ok;
- approve or merge a pull request; `--admin` or `/override` past a red gate;
- delete or move a tag, a release, an image or an uploaded file.
```

## Appendix C: skeleton of the additions to nowledge-co/mem `cut-release/SKILL.md`

Mem's convention is `.agents/skills/<name>/SKILL.md`, and `cut-release` already is the procedure, so it
stays the one skill; no new `release` skill. Each item says where it goes.

1. **New, after "Three rules that outrank convenience": *Decisions this procedure asks for*.** A table:
   PLAN (before §1), PUBLISH (before §7), GATE-WAIVER (§4: a required gate has no result because of CI
   infrastructure; product failures never waived), TOOLS-REVIEW (§5: mem-releases commits newer than the
   last reviewed `release-tools/…` tag), DIRECT-GA, CLOUD-CONTENT, OMIT-MOBILE, PR-OVERRIDE. "A person
   releasing by hand asks the release owner; an agent running it for an organization asks whoever that
   organization's rules name. Between PLAN and PUBLISH every step is taken without asking."
2. **New §0a *A clean workspace*:** fresh clone at origin/main, `git submodule update --init
   --recursive`, `corepack enable`; never a person's working copy.
3. **§0 add *Source and tools agree*:** run the release tools' dependency resolution at the rc's
   `release-tools/…` ref against `RELEASE_SHA` before tagging (0.10.134-rc1's HawDB git pin).
4. **§4 add *Exact-SHA E2E for a commit merged to main*:** the same-tree / non-product-diff rule; the
   job that runs both suites at an exact SHA (the Mem CI team names it); otherwise GATE-WAIVER, recorded.
5. **§5 add *The release-tools tag*:** every rc gets `release-tools/<v>-rcN-r1` at a reviewed commit;
   newer tools wait for TOOLS-REVIEW.
6. **§6 replace the hand-typed lines:** `scripts/dispatch-rc.sh <x.y.z> <N>` dispatches every rc lane
   with the right inputs (mobile `tag=<x.y.z> ref=v<x.y.z>-rcN publish=false distribute=false`), records
   run ids and waits for terminal states.
7. **New after §6 *Install checks on real machines*:** Mac and Windows with
   `NMEM_DISABLE_APP_DATA_HEAL=1` and a scratch data folder (version, start, the headline), in-place
   upgrade allowed without a clean account; Docker `imagetools inspect` and the `docker run` smoke on an
   x86_64 host with buildx; checks that need a person go in the rc-ready message, all at once.
8. **§7 add *The Desktop update authority*** (from mem-releases `RELEASE_SOP.md`): `status`, prepare and
   publish the exact GA manifest with `desktop-update-control.yml` (observed mode and revision, fresh
   operation ids), the six-platform protocol-1 readback from the previous stable App, `complete`, the new
   baseline read back; GitHub latest, the CDN and the legacy updater never stand in for it.
9. **§8 PyPI add:** the readback retries with backoff; a red run whose five wheels then read back with
   the producer SHA-256 is a pass, said with the evidence.
10. **"Withholding a release" step 5, replace:** nothing reached users → recover at the version main
    carries (its next rc; or, if the next bump merged, that version's rc1, the withheld one skipped);
    `/hold` any open next-version bump while withheld; something reached users → next version, as today.
11. **New, at the end: *The messages an agent posts*:** the plan (version, path, `RELEASE_SHA`, this
    skill's commit, the range in user words, what is red, what PLAN unlocks); rc ready / the GA plan (what
    passed with links, every person check in one list, every publishing step); done (§8 read back whole,
    what is pending).
12. **"Where the detail lives", add a row:** how a GA reaches the App's update check → mem-releases
    `RELEASE_SOP.md` (Desktop update authority).
13. **§1 add:** a version change needs its issue first (Mem's task lifecycle).

The full text of these drafts is in the session scratch folder, `drafts/` (`flow/auto/mem-release.md`,
`flow/release/policy.md`, `mem/.agents/skills/cut-release/SKILL.additions.md`).
