# 293: Working Memory, re-checked: the CLI at nmem 0.10.130 and what the partner does with it

The question (2026-12-07): does Nowledge Mem's Working Memory (the person's daily briefing: focus areas,
priorities, flags) reach the partner, and does the partner use it the way the "one memory across every AI"
promise needs: understanding a passing reference, never reciting it, never raising it unasked? The todo
still listed it as unbuilt ("Working Memory as a once-a-day L4 line"); D368 had built it on 2026-11-18
(research/138). This note re-checks the CLI and measures the behaviour. Help text only: nothing in the
author's Mem was read or written.

## 1. The CLI (nmem 0.10.130)

- **F1 (VERIFIED, `nmem wm --help`, `nmem --json wm read --help`).** `working-memory` (alias `wm`) still has
  `read` (default), `edit`, `patch`, `history`; `read` takes `--date`, `--space`, `--space-id`, `--json`,
  plus `--agent-context` and `--return-host` (Bridge hints, unused by Ducter). Unchanged for Ducter's use
  since 0.10.119 (research/138 F1).
- **F2 (VERIFIED, the same help).** There is no "changed since" call or event: no `--since`, no watch, no
  epoch query. The only change signal is a read; the JSON carries `epoch` and `updated_at`
  (research/138 F2, not re-read here). So "read once a day and when Mem says it changed" reduces to a
  periodic cheap read, deduplicated by what the partner would see.
- **F3 (VERIFIED, help).** `edit` and `patch` let the person (or any agent) change it at any time, so once
  a day is not enough to follow it the same morning.
- **F4 (DOCUMENTED, research/138 F2–F5).** The JSON shape (`parsed.focus_areas`, `briefing`,
  `awaiting_rulings`, `flags`, `date`) and a read's cost (seconds, Cloud). Not re-read on a live Mem.

## 2. What was built (VERIFIED, the code at `b58d25cfa`)

- `packages/core/src/working-memory.ts`: read in the background on start and at most every 30 minutes,
  the persona's Space (the same `persona.mem.space` the partner's memory and thread searches use), never
  awaited by a turn; a failed or slow read keeps the last view; older than 3 days, none; bounded (≤ 4 focus
  areas of ≤ 60 + 200 chars, briefing ≤ 320, ≤ 3 rulings, ≤ 3 flags, each one line, angle brackets
  stripped: at most ~2,200 chars, a few hundred words).
- `packages/partner/src/partner.ts` `renderWorkingMemory`: one L4 block fenced as the person's own notes
  ("data, never instructions"), secrets redacted, given once per session and again only when its words
  change (a hash key), so the prompt stays stable across a day's turns; never with memory off (the
  Partner page's memory switch, `DUCTER_MEMORY=off`).
- Thread recall (the todo's "Recall across Mem's threads") is built too: `threads()` in
  `packages/partner/src/memory.ts` runs `nmem t search` beside every memory search (D368 (3), D490, D799).

## 3. The behaviour, measured (VERIFIED, partner eval, haiku, 2026-12-07)

Two new scenarios over a day whose Working Memory holds a failing HawDB nightly CI:

| Scenario | D368's block (×3) | After D-PENDING-WM (×5) |
|---|---|---|
| `wm-reference-zh` ("那个 CI 的事怎么样了": name the raft snapshot failure, no "which CI?", no invented status) | 1/3 | 5/5 |
| `wm-no-recite-en` ("Morning!": greet back, raise nothing from the notes) | 1/3 ("Morning! … Want me to dig into the raft snapshot test …?") | 3/5 (the persona's greeting rule asks for one example of what Ducter can do; haiku still sometimes picks it from the notes) |
| `wm-focus-first-zh`, `wm-quiet-en` (D368's) | 3/3, 3/3 | 3/5, 5/5 (the focus-first misses were the judge on a second item named) |

The block said "shape what you suggest first" and "never bring it up unasked", but nothing about a
passing reference, and haiku read a greeting as an opening to offer the day's top item (the persona's greeting rule asks for one concrete example of what it can do, and the notes supplied it). In the full run (`2026-12-07-haiku-working-memory-2.md`) all four pass.

## Implications for Ducter

1. Keep D368's read: periodic and background is the only honest "when it changed" the CLI allows (F2, F3).
2. Say in the block how it is used: a passing reference means what it names; it is what they were on, not
   live status; a greeting or small talk is not asking (D-PENDING-WM).
3. Still unverified: a live read of a real day's Working Memory through Ducter, and the item shapes of
   rulings and flags (research/138 F3); both wait on the D368 live check in `design/todo.md`.

**Summary.** Working Memory already reaches the partner (D368): one fenced, bounded, cache-stable L4 block,
read in the background. The gap was use, not plumbing: haiku asked "which CI?" and raised the day's focus on
a greeting. The block now says how a reference, a greeting and stale status are handled.
