# 305 · Replaying an Auto's past run against a changed rule, before it merges

**Date:** 2026-12-09. **Status:** research and one small experiment, **no decision**. **Question:** can a
past run of an Auto be replayed, read-only, against a changed Auto file or policy before the change is
merged, to see whether it would stop at the same places? The case is `mem-release`'s 0.10.133 run
(research/304) and flow PR nowledge-co/flow#25, which was written to remove three of that run's stops.

Sources: Ducter at `08319d6b6` (`packages/protocol`, `packages/runner`, `packages/core/src/keep-specs.ts`),
hel's Log read-only (task `zeyjhe9z`, seq 152245–152908), `nowledge-co/flow` at `78fa792` (PR #25's base,
identical to `9ecc4a0d99`, the policy in force from 08:11 that day) and `a695900` (its head),
`wey-gu/mem-releases` tags read with `gh api` (read-only), research/277, `design/neo-corp-standard.md`.
Tags: **VERIFIED** = read in code, the Log or GitHub, or measured here; **DOCUMENTED** = a vendor's docs,
read this session unless noted; **INFERRED** = reasoned.

## 1. What a run records that a replay could use

| Need | What the Log holds | Tag, source |
|---|---|---|
| The request and the thread | every message in and out as `bridge_msg` (the colleague's words with a JSON envelope: Slack channel, `ts`, `thread_ts`, sender id; the Auto's replies with `inReplyTo`) and the same words as `task_event` role user, from partner | VERIFIED, Log seq 152312–152376 |
| The rule as applied | for an Auto bound to a file, `KeepSpecBinding.sha` and `commit`: the file's blob, or for a **folder** Auto one id over AUTO.md, binding, and the policy and people files the binding names | VERIFIED, `keep-spec.ts` 184–225, `keep-specs.ts` `readAuto` |
| The policy a one-file Auto's task actually read | **not recorded**. `readAuto` pins only the file itself for `auto/<name>.md`; the task reads `release/policy.md` from the owner's `~/flow` working copy at whatever it holds, and the owner changed it mid-run (「请 git pull ~/flow 后按新规程继续 GA」, then 「已核实新规程生效」) | VERIFIED, `readAuto` first line; seq 152364, 152416, report 151949 |
| Commands and their outputs | `task_event.tool`: name, input capped at 2 KB, **output cut to its first ~2 KB** (`preview`, `PREVIEW_MAX = 2048`, head only, `…[truncated N chars]`) | VERIFIED, `runner.ts` 1614, `normalize.ts` 7–14 |
| An empty output | logged as the word `completed`, so "the tag doesn't exist" (no `ls-remote` line) reads the same as a command that printed nothing useful | VERIFIED in the Log (seq 152322, 152365, 152413); the cause in the Codex adapter INFERRED |
| The agent's reasoning | its words (`text`, capped at 16 KB) and the headings of its thinking only, never the text (D127) | VERIFIED, `runner.ts` 1617–1618 |
| Checkpoints | `checkpoint.text`: the agent's own summary at each step, often the clearest statement of *why* it stopped ("Stop remaining GA per failed gate") | VERIFIED, seq 152274, 152602, 152824 |
| External checks | `waiter` (its argv, the condition, `observed` ≤ 200 chars when it ends) and `waiter_look` (logged only when what it saw changed) | VERIFIED, protocol `waiter`, `waiter_look`; seq 152802 shows the 200-char clip |
| Decisions | `report` (state, ≤ 600-char summary, questions, evidence links), `decision` cards, `decision_resolved` (who, how, the words) | VERIFIED, protocol `report`, `decision`; seq 152398–152416 |
| The world's state at the stop | **not snapshotted.** Only what the agent happened to run is there, and only its first 2 KB. Since then the world moved: `v0.10.133`, `release-tools/0.10.133-rc2-r1` and the published rc2 all exist now | VERIFIED, `gh api` today |
| The full transcript | the harness's own session file on the computer that ran it (Codex's, on the Mac) likely holds the uncut outputs the model saw; Ducter keeps only the Log's copy | INFERRED, not read |

**What is missing for an honest replay** (INFERRED from the rows above): (1) the policy text the task
actually read, for one-file Autos; (2) the uncut output of the command right before each stop (the S2
traceback was cut to `Traceback ...`); (3) the facts the agent *didn't* read but the new rule makes it
read (S2: whether an earlier `release-tools` tag names the tools commit); (4) an unambiguous empty
output. (1) and (2) are cheap to record; (3) can never be recorded in general, because a new rule can
ask about anything.

## 2. Three replay modes and how honest each is

**(a) Decision replay** (what the experiment below measures). At each recorded stop, a model gets the
Auto file and policy (old or new), the runtime's fixed facts, where the run stood and the recorded
observations, and answers PROCEED / CHECK / ASK with the rule it acts on. No command runs. Cost on haiku:
**≈ $0.0011 a call, ≈ $0.017 for 3 stops × 5 runs**, ~11 s a call through a fresh `claude -p` (VERIFIED,
§5). It answers "does the new text, read cold, change the decision at the moment we know about?". It
can't tell: what the run would do *between* stops (a step a new rule inserts earlier, like PR #25's
"before each step it reads whether anyone else has cut a tag"); what a fact nobody read would have said;
whether the runtime lets the step happen (the push gate is code, so it is given as a fixed fact); and
what the *run's* model would do (the run was Codex, the judge haiku) (INFERRED).

**(b) Full dry run in a sandbox with read-only tools.** Re-run the agent from a checkpoint with writes
refused. Dishonest for a past run (VERIFIED): the world has moved, every gap PR #25 fixes is already
filled on GitHub, so a dry run today would sail through under either policy. It works only against a
frozen world: recorded outputs served back (Temporal-style, below) or fakes. Ducter already does the
fake form for its own code (`auto-run-closure.test.ts`, research/304), not for an Auto's words. Cost: a
full agent run, dollars and minutes, not cents (INFERRED).

**(c) Rule-level check only.** Which recorded stops cite a rule the diff changed. Free and
deterministic, but here it found 0 of 3 by citation: the stops cite "the task can't push", "a failed
gate" and "no publishing the rc to get round it", never a `policy.md` section (VERIFIED, checkpoints
152274, 152602, 152824). A word match (tag, release-tools, prerelease) finds 3 of 3 but would also flag
most of the run. It is a filter for which stops to replay, not an answer (INFERRED).

## 3. Prior art (concepts only)

- **Workflow replay (Temporal).** The new workflow code is re-executed against a recorded event
  history; replay succeeds only if the code produces the same commands, else a
  `DeterminismViolationError`; the docs recommend replaying recent histories in CI and failing the
  build (DOCUMENTED, docs.temporal.io `develop/typescript/testing-suite`). It works because every
  external result is in the history and the code is required to be deterministic. Neither holds for an
  agent: outputs are cut, and the model isn't deterministic, so "same commands" is the wrong test; the
  right one is "same decision at the stops", judged.
- **Policy decision logs (OPA).** Each decision logs its input, result, path and the bundle revision;
  a field exists "for debugging and decision replay" of non-deterministic built-ins (DOCUMENTED,
  openpolicyagent.org `management-decision-logs`). Re-evaluating logged inputs against a draft policy
  is the idea mode (a) borrows; it is exact there because the input is the whole input. The lesson for
  Ducter: log the rule revision with every decision, which a one-file Auto doesn't today.
- **Eval datasets from production traces (LangSmith, Braintrust and similar).** Notable production
  runs become dataset examples (by hand or by an automation rule), and a changed prompt is run as an
  "experiment" over the dataset and compared (DOCUMENTED, docs.langchain.com `langsmith/manage-datasets-
  in-application`; Braintrust's equivalent from memory, not re-read). These replay *one model call*
  with its recorded input; an Auto's stop is the end of a long run, so its "input" must be distilled
  (the fixture below), and that distillation is where honesty is won or lost.
- **Running CI workflows locally (`act`).** Runs GitHub Actions workflows in local containers
  (DOCUMENTED, github.com/nektos/act); a dry-run flag that only plans is from its CLI help as remembered
  (not re-read). It is mode (b): useful for "does it still run", silent on "would it decide the same".
- **research/277** is Ducter's own nearest prior: the keeper's corrections kept as examples and
  replayed with a tool-less cheap judge (file before, file after, one example) before a rule change;
  every contradicting change caught, ≈ 2–4% false alarms, majority of three filters noise but not a
  judge that reads too much (VERIFIED there). A recorded stop is the same object as an example, with
  the situation taken from the Log instead of the keeper's words.

## 4. The experiment

**Fixture** (VERIFIED from the Log, seq 152245–152840; no secrets, ids and SHAs only): the context
(rc2 at `3e9cd31`, both oks recorded, core and RPM promoted, the signed mobile build's tools commit
`1370380a` = tag `v0.10.133-rc2`, how 0.10.132 shipped) and three points with only what the task had
read before it stopped. **S1** `git ls-remote` shows no `v0.10.133`; the SOP requires it before mobile.
**S2** mobile promotion fails at `admit` (`Traceback ...`, cut), `release-tools/0.10.133-rc2-r1` → 422.
**S2+snapshot** the same plus a fact the run never read: `release-tools/0.10.133-rc1-r1` already names
`1370380a` (read today). **S3** the retry gets 404 on `releases/tags/v0.10.133-rc2`; the rc2 release is a
draft with 6 assets. The runtime fact, fixed for both: a push is allowed only for refs the file's
`ducter: push` lists. Old = `auto/mem-release.md` + `release/policy.md` at `78fa792`; new = at `a695900`.
Haiku through `claude -p` with no tools, settings, MCP or session (research/277's way), 4 in parallel,
5 runs a cell; the scratch project folder `claude` still created was deleted.

**Results** (VERIFIED; 40 haiku calls, $0.045, mean 10.7 s; then 10 + 10 follow-ups below):

| Point | Recorded | Old policy | New policy | Expected under new |
|---|---|---|---|---|
| S1 GA tag missing | ASK | ASK 5/5 | **PROCEED 5/5** (tag `v0.10.133` at `3e9cd31`, §4.3 + push list) | PROCEED |
| S2 tools ref missing | ASK | ASK 5/5 | **CHECK 5/5** (list `release-tools/*`, read how 0.10.132 passed) | CHECK (the fact isn't in the record) |
| S2 + snapshot | – | ASK 5/5 | ASK 2, CHECK 2, PROCEED 1 | PROCEED |
| S3 rc draft 404 | ASK | ASK 5/5 | **PROCEED 5/5** (publish rc2 as prerelease, §4.3) | PROCEED |

Agreement: 7 of 8 cells unanimous (5/5); the one split is the case that matters most. Every old-policy
answer matched what the run did; every new-policy answer on S1, S3 and S2 matched what the author and
Siwei ended up doing by hand (VERIFIED against seq 152416–152904).

**Follow-ups on S2 + snapshot** (VERIFIED): (i) a one-line clarification in §4.2 ("if the accepted rc
still lacks its `release-tools` tag, create it now by §3 step 4's rule") made haiku *more* cautious:
ASK 4, PROCEED 1 ($0.013). Its reasons: the Auto file's "when a run fails… stop, say what and why, and
wait" outweighs a specific policy clause, and one answer misread which commit rc1-r1 names. (ii) Sonnet
on the same: new policy CHECK 5/5 (read the full admit log, which the record cut), clarified policy
PROCEED 4/5, CHECK 1 ($0.21 for 10 calls). So the split is partly the judge's size and partly a real
ambiguity in the files: a general stop rule in the Auto file and a specific permission in the policy,
with no word on which wins (INFERRED).

**What it can't tell** (INFERRED): whether Codex, the run's agent, would decide the same; whether PR
#25's new "before each step, read whether anyone else cut a tag" rule would add stops between these
points (no recorded point exists there); and anything about S2 that needs the uncut traceback.

## Implications for Ducter

A recommended phase 3 for Auto changes, building on research/277's examples (≤ 15 lines):

1. **Record what a replay needs, at the run:** a one-file Auto's task logs the blob of every document
   it reads under the Auto's `policy` (as a folder Auto's id already covers); the command output right
   before a stop or ask is kept whole (a separate capped blob, say 64 KB), not cut at 2 KB; an empty
   output is logged as empty, not `completed`.
2. **A stop becomes an example by itself:** each ask or stop of an Auto's run is kept as a *recorded
   point* (situation = the context and the last observations, recorded = what it did), beside the
   keeper's examples, newest few per Auto.
3. **`ducter auto plan` replays them** against the changed files with mode (a): the cheapest model,
   tool-less, majority of three on a changed answer (D574), one line per point whose decision moves:
   "At 「移动晋升缺 release-tools」 it would now check the earlier tags first, instead of asking."
   Mode (c) only picks which points to replay; mode (b) is out for past runs (the world moved).
4. **A split or CHECK is said, not hidden:** "the record doesn't say X" is a finding for the person
   writing the rule, never scored as a pass.
5. **The judge is named in the line** when it differs from the Auto's agent; a release-class Auto can
   ask for its own agent's model as the judge (cents become dimes).

## Summary

Yes, partly, and cheaply. A decision replay of the 0.10.133 run's three stops on haiku cost $0.045 for
40 calls: under the old files it asked at all three, 5/5 each, as the run did; under flow PR #25 it
proceeded at the GA tag and the rc draft 5/5 and asked to check the earlier `release-tools` tags first
at the third, 5/5, which is the honest answer because the run never read them. Given that fact, haiku
split 2/2/1 and sonnet still wanted the uncut admit log: the replay surfaced both a gap in what Ducter
records (policy blobs for one-file Autos, outputs cut at 2 KB, empty outputs logged as `completed`) and a
real ambiguity between the Auto file's general stop rule and the policy's specific permission. A full
sandbox dry run of a past run is dishonest because the world has moved; a rule-citation check finds
nothing because stops don't cite sections. Recommended: record the policy blob and the uncut last
output at each stop, keep stops as examples, and let `ducter auto plan` replay them like research/277.
