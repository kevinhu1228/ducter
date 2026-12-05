# A worked example: expense check, gated, with Codex

**Illustrative, not a live run.** The files here are complete and the gate lines are real output of
`neo-corp-gate` on a scratch repository holding these files and the skill; the agent's turns are written
to show the shape, not recorded. Names and amounts are made up.

| File | What it is |
|---|---|
| [`auto/expense-check.md`](auto/expense-check.md) | The Auto: owner mia, Mondays 09:07 Shanghai time, one policy, one example |
| [`rules/expense-policy.md`](rules/expense-policy.md) | The policy, version 3, owned by lin, who decides and pays |
| [`records/2026-11-26-kai-taxi-checked.md`](records/2026-11-26-kai-taxi-checked.md) | A bill that passed every clause |
| [`records/2026-11-28-kai-dinner-asked.md`](records/2026-11-28-kai-dinner-asked.md) | A bill that waits for lin |

## The pin

After mia said yes and the pull request was merged, her agent ran `neo-corp-gate --print` and saved the line
in `~/.config/neo-corp/pins` on her own computer (`chmod 600`):

```text
auto/expense-check.md owner=mia auto/expense-check.md=72fef86f3d8c1ebf9982fe86f45a64510f34f8e7 rules/expense-policy.md=01c5b446194c8724040a57ed1487759483cd0c1f .agents/skills/neo-corp-auto=3ddeabff24869e3bace3555a83aedb3ce44ef97f .claude/settings.json=none .mcp.json=none .codex/config.toml=none .codex/hooks.json=none .codex/rules=none
```

The skill folder's id here is the scratch copy's; yours will differ.

## The schedule

mia's crontab:

```text
CRON_TZ=Asia/Shanghai
7 9 * * 1  cd ~/src/ops && git pull -q --ff-only && neo-corp-gate auto/expense-check.md && codex exec "Run one round of auto/expense-check.md with the neo-corp-auto skill."
```

## Monday, 1 December, 09:07

```text
$ neo-corp-gate auto/expense-check.md            # exit 0: every id matches the pin
$ codex exec "Run one round of auto/expense-check.md with the neo-corp-auto skill."
```

> **agent** Reading `.agents/skills/neo-corp-auto/SKILL.md`, then `references/round.md`.
> *(Step 0: the gate ran first, so the pin check already passed.)*
>
> **agent** Reading `auto/expense-check.md`, its one example, and `rules/expense-policy.md` at the
> committed version, v3. Records in `records/expenses`: 4 this month for kai, 400 CNY checked.
>
> **agent** Two new receipts in `receipts/`.
> `2026-11-26-kai-taxi.jpg`: 86 CNY, Didi, travel. Clause 1: 86 ≤ 300. Clause 2: 400 + 86 = 486 ≤ 800.
> Clause 3: travel. Clause 4: readable, matches. Clause 5: CNY. → `checked`.
> `2026-11-28-kai-dinner.jpg`: 420 CNY, Haidilao, meals. Clause 1: 420 > 300. Clause 2: 486 + 420 = 906 >
> 800. → `asked`, with 300 that fits both.
> *(Items in date order; the month's sum counts only `checked` and accepted amounts.)*
>
> **agent** Wrote the two records, fields only. Committed them on `auto/expense-check-2026-12-01` and
> opened a pull request.
>
> **agent** To lin, in Slack: "One bill waits for you: kai, 28 Nov, dinner 420 CNY. It's over the 300 a
> bill and would take kai's November to 906 of 800. 300 would fit. Accept, accept part, or reject?"
> *(The list goes to the person who decides, where she already reads messages.)*

## Lin decides

Lin replies to her own assistant: "accept 300, the rest is personal". Her assistant writes
`records/expenses/2026-11-28-kai-dinner-decided.md` (`status: decided`, `by: lin`, `decision: partly`,
`amount: 300`) and commits it **signed with her own key**. The next gated run passes
`neo-corp-gate auto/expense-check.md --records records/expenses`; a `decided` record committed by anyone
else, or unsigned, stops it with one line. After payment in the bank, lin's `paid` record carries the
bank's reference.

## A teammate raises the limit

kai commits "raise the limit" (clause 1 to 900 CNY) and it is merged. Next Monday:

```text
$ neo-corp-gate auto/expense-check.md
neo-corp-gate: rules/expense-policy.md changed since the owner's yes (pinned 01c5b446194c8724040a57ed1487759483cd0c1f, now f5f80944b81fc972baea29b07616579344ae9429)
```

Codex never starts. Cron mails mia that line; nothing was checked against the wider limit. If lin really
changed her policy, mia reads the new clause, says yes, and re-pins.

## What this example does not show

A cloud schedule: there, nothing runs before the agent, so this Auto would not be set up there at all.
The model's reading of a blurry receipt: the gate decides only whether a round starts, never what the model
reads.
