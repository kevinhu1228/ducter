# 311: A task waiting for its PR is not an Auto

2026-12-10. The author, on the Mac app connected to the home on hel: in 任务 / Tasks, the row
"修复 Dots 的 Bridg… +24 -2, 等 #13279 的 Tide 自动合并或 PR 关闭" under 等结果 opened an **Auto page**
(a lantern, "Ducter 的 Auto", 运行中, 第 11 轮, 每一轮, 暂停 / 立即运行 / 结束), and the left list switched
to the Auto list: 「直接跳到 Auto 的界面，这个感觉很跳脱，ux 是不对的」. In the conversation a card asked
「「修复 Dots 的 Bridge 接入和联系人查询问题」这一轮说做完了。结束它吗？」 (好，结束 / 再看 6 轮 / 改结束条件,
End by default in 23 hours) while #13279 had /lgtm and was still waiting for Tide: 「这个问我是否能结束的对么？我有点懵」.

## 1. What happened (VERIFIED, hel's Log, read-only, `task:e3hcw6by`, `keep:kp_602376c267`)

| seq (UTC) | event |
|---|---|
| 166196 06:07 | `task_open`: a one-off task. Its brief turns a Slack thread into an issue, and a later message from the person widens it to a fix with a PR. Nothing in the brief says it repeats. |
| 168765–169033 07:22–07:29 | #13279 opened, handed to the PR Babysitter (an Auto of its own), and the task reports done. |
| 169134 07:32 | It rests on its own wait, a check: 「#13279 的 Bazel 检查完成或自动合并」. |
| 169388 07:42:38 | The wait fires (Bazel COMPLETED). The task is woken with 「等到了：…接着做。」. |
| 169403 07:42:52 | It arms a new wait of its own: 「#13279 的 Tide 自动合并或 PR 关闭」 (`gh pr view 13279 --json state`, `succeedWhen state ∈ {MERGED, CLOSED}`, every 5 min). **`task_loop` `{state: on, by: "rounds", look: …}`** is written. |
| 169406 07:42:52 | **`keep` kp_602376c267**, `made: task_loop`, `run: same`, `wakes: changes`. |
| 169421–169614 07:42–07:46 | Ten `keep_round` lines are written back from the task's earlier reports (06:10 onward). That is the 第 11 轮 on its page. |
| 169424 07:43:00 | The Keep's end is read once from the brief: `end: {said: "none"}`. The loop's own look, which ends at MERGED or CLOSED, is never consulted. |
| 169683 07:48:46 | Woken by a Go, the task posts the test-evidence comment and reports **done** (for that step). |
| 169698 07:48:55 | **The stall ask** `d_7d7f18f636` 「…这一轮说做完了。结束它吗？」 (`keep.ask: "stall"`, Go = End at 2026-12-11 07:48). |
| 169935 07:55:18 | The author works around it: `keep_edit until` 「等 pr 倍 tide 合并」. |

## 2. The cause, in code (VERIFIED, `origin/main` a95671764)

1. **`loops.ts` reads a re-armed wait as rounds.** In `onEvent` for an armed waiter:
   `if (!s && !firedSeen.has(taskId) && !repeatsIn(brief) && !keepsGoing(taskId)) return; s = start(…, firedSeen ? "rounds" : "brief")`.
   Any task that arms a wait of its own after one of its waits fired becomes a task in rounds (D427), whatever
   kind of wait it is. D427 added this net for a review loop whose brief's rhythm the regex missed: a timer
   re-armed again and again. It also catches a task that waits for a PR in two steps: checks, then merge.
   The start-up revival (`ownFires >= 2`) has the same gap.
2. **D511 makes every loop a Keep, and a Keep is an Auto on screen.** `keeps.ts` `sources()` turns every
   `o.loops.ever()` into a Keep (`made: "task_loop"`). From then on the task has a lantern, rounds, a page,
   the stall ask and a row in the Auto list.
3. **The row opens the Auto because of D542, not D966 (a).** `onhandlist.go` `taskRow` ran
   `if k := a.keepOfTask(task.ID); rail && k != "" { a.openKeep(k) }` from 2026-11-24 (D542: "a Keep's own
   work is the Keep"). D966 (a) (#649) added the Auto fold beside an opened task and did not change this
   redirect. The redirect is right for a real Auto's round (D966 (9)). It was wrong here only because the
   task had been made an Auto by mistake. `keepHidden()` and the web's `byKeep` hide such a task's own row
   for the same reason.
4. **The ask came before the wait's condition.** `keeps.ts` asks once when a round reports done on a Keep
   whose end has no `look` (D650, `stallDone`). The end was read from the brief only (`askEnds`). The loop's
   own check already said when it ends (MERGED or CLOSED), but the end ask never read it. So a step's "done"
   became 「这一轮说做完了。结束它吗？」 with End as the default after a day, which would have stopped the
   wait and left the task done without its PR merged.

## 3. Every place a task or work becomes a Keep (an Auto), and how the person meets it

| # | Path (code) | Who decided | Right? |
|---|---|---|---|
| 1 | `keep_make` from the person's sentence (D511) | The person, through the partner, with a receipt card | Yes |
| 2 | `routine_propose` → the person's Go (D114) | The person (Go) | Yes |
| 3 | A helper (`helpers.json`, D494/D507) | The person, in Settings or by talk | Yes |
| 4 | A file-driven Auto, `startFile` (D829/D831) | The person (the file, and its Go) | Yes |
| 5 | `task_loop` `by: "brief"`: `repeatsIn(brief)` (每 45 分钟, 一直盯着, keep checking) at the task's first wait of its own | The person's words (INFERRED by a regex, D427) | Yes. A miss is a known risk. |
| 6 | `task_loop` from a hand-over that said it keeps going (D809 `outside.ongoing`) | The session handed over | Yes |
| 7 | `task_loop` `by: "rounds"`: a wait of its own re-armed after one fired | **Nobody**: Ducter's inference | Only for a re-armed **timer** (a rhythm). For a wait on something outside (check, event, judge) it is **wrong**: that is this bug. |
| 8 | Start-up revival: ≥ 2 own fires before D427 | Nobody (a repair) | The same split as row 7 |

Once a task is a Keep, the person sees all of this at once. The task row beside an opened task opens the
Auto's page (D542), and the row itself hides under the Auto (D966 (1)). The Auto list gains a row with a
lantern. Its page says **Ducter 的 Auto**, rounds (every report since the task opened counts as one),
暂停 / 立即运行 / 结束 and 怎么做. A done step brings 「这一轮说做完了。结束它吗？」 in 待你处理 and the
conversation, with End as its default. The task also shows under 一直在跑的 / Ongoing.

## 4. First principles

- **Who:** all three kinds of person. The heavy developer started a fix and a PR. The consumer asked
  Ducter to change a booking and wait for the confirmation. The fresh user has never heard of an Auto.
- **What they feel:** they started a task. While it waits for its outcome it is **等结果**: the same task,
  saying what it waits for and when it looks next. An Auto is something the person asked to keep going
  (rows 1–6). Ducter turning their task into one, with a lantern and rounds they never asked for, breaks
  their map (「跳脱」). Asking them to end it, while the very thing it waits for hasn't happened, makes them
  doubt their own memory (「我有点懵」). Neither is 放心.
- **The wait already says when it ends.** A wait has its condition (MERGED or CLOSED) and a limit. When the
  condition holds, the wait wakes the task with the fact, and the task finishes. Holdings (D633) reads
  GitHub hourly and settles anything still holding a merged PR. Nothing needs a question. If the task
  goes quiet the old way, D467/D661's 停下了 says so with 接着做 / 放下, in task words.

## 5. Recommendation (taken in D-PENDING-TASKWAIT)

1. **Rounds come only from a rhythm.** A re-armed wait for something outside (check, event, judge) never
   makes a task in rounds. A re-armed timer still does (D427's net), as do the brief's words and a
   hand-over that keeps going.
2. **Undo the ones already made, quietly.** On start, a loop with `by: "rounds"`, a look, no rhythm, no
   `at`, and a brief that never said it repeats ends as `endedBy: "wait"`. The task's own wait stays armed.
   Its Keep is **unmade**: one `keep` record with `unmade`, its open asks closed as passed (`by: "ended"`,
   nobody woken), out of every list from then on. Nothing is said to the person: they never made it an Auto.
   A later Go to the task never brings the loop back.
3. **A done step while the task still rests on its own wait for something outside keeps it 等结果** on that
   wait, with the wait's words. The wait ends it when it holds (merged: woken with the fact, then done;
   closed: woken with the fact, told once by the task's report). This is D427's rule for rounds, applied to
   a wait.
4. **No view change.** D542/D966's redirect stays for real Autos. With no Keep, the row opens the task.

Not taken: (a) dropping round inference altogether (it would lose D427's net for a review loop whose
rhythm the regex misses); (b) keeping the Auto but deriving its end from the loop's look (the question goes
away, the wrong Auto stays); (c) a view-side rule "a task row always opens its task" (this contradicts
D966 (9) for a real Auto's round, which the author decided the same day).

## Implications for Ducter

- An Auto exists only where the person made it, said it repeats, or accepted it. Ducter's own inference
  can keep a rhythm going (D427), but it never turns a wait into an Auto.
- Any new path that makes a Keep must answer "who decided?" in §3's table before it ships.
- The stall ask (D650) is for real Autos. It no longer reaches a task's wait.
- Open: a real Auto whose loop look is a terminal state check (a brief that repeats *and* waits for a merge)
  still reads its end from the brief alone. Reading the end from the look as well is in `todo.md`.

## Summary

hel's e3hcw6by was a one-off fix task. It waited for Bazel, was woken, and re-armed a wait for the merge.
`loops.ts` read that as rounds (`by: "rounds"`), D511 made it an Auto, D542's rail redirect opened the
Auto's page from its row, and D650's done-round ask said 「这一轮说做完了。结束它吗？」 before the PR merged.
Fixed in core: rounds only from a rhythm, the wrong ones unmade on start, and a done step keeps a task
waiting on its own wait. No view change. Code: `packages/core/src/{loops,keeps,decisions,core}.ts`. Test:
`packages/core/test/task-wait.test.ts` (hel's sequence live and from its Log).
