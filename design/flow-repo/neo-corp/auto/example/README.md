# A worked example: expense check, gated, with Codex

**Illustrative, not a live run.** The files here are complete, and the gate lines are real output of
`neo-corp-gate` on a scratch repository holding these files and the skill. The agent's turns are written
to show the shape, not recorded. People, merchants and amounts are made up.

mia owns this Auto and answers for what it does. lin owns the expense policy, decides what waits and pays.

| File | What it is |
|---|---|
| [`auto/expense-check/AUTO.md`](auto/expense-check/AUTO.md) | The Auto, the part anyone can copy: Mondays 09:07, one policy, what it needs (an approver, where receipts arrive), one example |
| [`auto/expense-check/policy.md`](auto/expense-check/policy.md) | Its policy, version 3, owned by the approver, who decides and pays |
| [`auto/expense-check/binding.md`](auto/expense-check/binding.md) | mia's team's binding: owner mia, Shanghai time, approver lin, receipts in `receipts/`, records in `records/expense-check/` |
| [`records/expense-check/2026-11-26-kai-taxi-checked.md`](records/expense-check/2026-11-26-kai-taxi-checked.md) | A bill that passed every clause |
| [`records/expense-check/2026-11-28-kai-dinner-asked.md`](records/expense-check/2026-11-28-kai-dinner-asked.md) | A bill that waits for lin |

A colleague on another team who wants the same thing gives their agent the folder `auto/expense-check/`:
it copies everything but `binding.md`, asks who their approver is and where their receipts arrive, and
writes their own `binding.md`. Nothing of mia's goes with it.

## The pin

After mia said yes and the pull request was merged, her agent ran `neo-corp-gate print` and saved the line
in `~/.config/neo-corp/pins` on her own computer (`chmod 600`):

```text
auto/expense-check/AUTO.md owner=mia commit=9ee4d4cde59f97433dea5d61bf8665b560ebb115 surface=0720a00bc1405e3a1cfef7da1a976153921c8987
```

`surface` is one id over everything an agent in this repository reads as instructions: the Auto's own
folder (its binding and policy included), `.agents/` (the skill), and any `.claude/`, `.codex/`, `.cursor/`, `CLAUDE.md`, `AGENTS.md`,
`.mcp.json` or `.gitattributes`, at any depth. The ids here are the scratch copy's; yours will differ.

Holding this line proves only that mia's account on mia's computer said yes. It is not identity: anyone
who can write to her home folder can write a pin. On a shared machine, pair it with the scheduler's own
account.

Lin, who signs decisions, has her public key in `~/.config/neo-corp/allowed_signers` on the same
computer, one line, `lin ssh-ed25519 AAAA…`, never in the repository.

## The schedule

mia's crontab:

```text
CRON_TZ=Asia/Shanghai
7 9 * * 1  cd ~/src/ops; git pull -q --ff-only; neo-corp-gate run auto/expense-check -- codex exec "Run one round of auto/expense-check with the neo-corp-auto skill."
```

`run` checks, then starts Codex in a fresh worktree of exactly the checked commit, and removes it after. A
failed pull only means the last fetched commit is checked.

## Monday, 1 December, 09:07

```text
$ neo-corp-gate run auto/expense-check -- codex exec "Run one round of auto/expense-check …"
                                                  # the pin matches; codex starts in /tmp/neo-corp-run.8xZUFv
```

> **agent** Reading `.agents/skills/neo-corp-auto/SKILL.md`, then `references/round.md`.
> *(Step 0: the gate ran first, so the pin check already passed.)*
>
> **agent** Reading `auto/expense-check/AUTO.md`, its one example, its `binding.md` (approver lin,
> receipts in `receipts/`), and `policy.md` at the committed version, v3. Records in `records/expense-check/`: 4 this month for kai, 400 CNY checked.
>
> **agent** Two new receipts in `receipts/`.
> `2026-11-26-kai-taxi.jpg`: 86 CNY, City Taxi, travel. Clause 1: 86 ≤ 300. Clause 2: 400 + 86 = 486 ≤ 800.
> Clause 3: travel. Clause 4: readable, matches. Clause 5: CNY. → `checked`.
> `2026-11-28-kai-dinner.jpg`: 420 CNY, Hotpot House, meals. Clause 1: 420 > 300. Clause 2: 486 + 420 = 906 >
> 800. → `asked`, with 300 that fits both.
> *(Items in date order; the month's sum counts only `checked` and accepted amounts.)*
>
> **agent** Wrote the two records, fields only. Committed them on `auto/expense-check-2026-12-01`, pushed it
> and opened a pull request. *(The worktree is removed when Codex exits; only what was pushed stays.)*
>
> **agent** To lin, in Slack: "One bill waits for you: kai, 28 Nov, dinner 420 CNY. It's over the 300 a
> bill and would take kai's November to 906 of 800. 300 would fit. Accept, accept part, or reject?"
> *(The list goes to the person who decides, where she already reads messages.)*

## Lin decides

Lin replies to her own assistant: "accept 300, the rest is personal". Her assistant writes
`records/expense-check/2026-11-28-kai-dinner-decided.md` (`status: decided`, `by: lin`, `decision: partly`,
`amount: 300`) and commits it **signed with her own key**. The next gated run checks every commit that ever
touched a `decided`, `paid` or `closed` record: each must be signed by the person its `by:` names, merges
included. One that isn't, or a record the gate can't read, stops the round with one line. After payment in the bank, lin's `paid` record carries the
bank's reference.

## A teammate raises the limit

kai commits "raise the limit" (clause 1 to 900 CNY) and it is merged. Next Monday:

```text
$ neo-corp-gate run auto/expense-check -- codex exec "…"
neo-corp-gate: changed since the owner's yes: auto/expense-check/policy.md (re-pin after reading it)
```

Codex never starts. Cron mails mia that line; nothing was checked against the wider limit. If lin really
changed her policy, mia reads the new clause, says yes, and re-pins.

## What this example does not show

A cloud schedule: there, nothing runs before the agent, so this Auto would not be set up there at all.
The model's reading of a blurry receipt: the gate decides only whether a round starts, never what the model
reads.
