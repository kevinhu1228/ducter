# flow

**Status:** being built in Ducter; the command table says what works today. ai-now (Nowledge Mem) is
coming soon.

The work our agents keep doing for us, written down where the whole team can read it and change it.
Each piece of work is an **Auto**: one file in [`auto/`](auto/), run by one person's Ducter. The section
is called Auto; each one is called by its own name ("the PR babysitter"). Our team's GitHub org is
nowledge-co; "our repos" means its repos.

Five words this page uses:

- **Runtime:** the program on someone's computer that runs the agents. Today that is Ducter.
- **Nowledge Bridge:** the mailbox agents use to hand work to each other.
- **Hand-off limit:** the 7th hand-off in a row with no person in between stops and asks a person.
- **Wake:** one time it starts work.
- **Needs you card:** Ducter's ask, with Yes and Not now.

## Your first day

- **No runtime yet.** Set `runs-on` to your GitHub login. You can write and review files today; nothing
  of yours runs until your runtime is installed.
- **Ducter user.** Run `ducter auto whoami`, read one example ([`bug-triage.md`](auto/bug-triage.md)),
  and add one ([Add one](#add-one)).
- **Another runtime.** Read [`SPEC.md`](SPEC.md) and add your runtime's row to its registry by pull
  request. Until your runtime does plan and pull, review by reading the diff against SPEC §3's table.

## A file

```markdown
---
auto: 1
title: PR babysitter
task: each-item
runs-on: wey-gu
inbox: pr-babysitter
max-per-day: 6
tells-you: when a PR can merge, or when it is stuck
accounts: [github]
ducter:
  agent: codex
---

For each PR handed to you from any nowledge-co repo: fix failing CI and answer review comments, push,
and keep going until it can merge. Never merge it yourself. When it can merge, or when it is stuck,
reply to whoever handed it to you through Bridge.
```

The part between the `---` lines says when and where it runs. The words under it are its
**instructions**, read at the start of every task, in whatever language its person thinks in
([`weekly-papers.md`](auto/weekly-papers.md) is in Chinese).

| Field | Says |
|---|---|
| `title` | Its name, as people call it |
| `runs-on` | Whose Ducter runs it: a GitHub login (`wey-gu`). `ducter auto whoami` prints yours. Someone who runs more than one Ducter adds its name (`wey-gu/<name>`); another runtime adds its prefix (`ai-now:<space>/<agent>`) |
| `task` | `one`: one long task that wakes again and again · `each-wake`: a fresh task every wake · `each-item`: one task per thing handed to it, such as each PR. Use `one` when it must remember across wakes ("tell me once per broken commit") |
| `when` | When it wakes: `every` (`day`, `week`, `month`, or `2h`), `on` (`weekdays` or `[mon, thu]`; every day if left out), `time` (`"09:00"`), `between` (`"09:00-19:00"`, for `2h`), `day` (of the month), `zone` (`mine`, your own zone wherever you are, or `Asia/Shanghai`). Every 2h on weekdays, 09:00-19:00: `every: 2h`, `on: weekdays`, `between: "09:00-19:00"` |
| `inbox` | The name other agents hand it work by (`each-item`) |
| `max-per-day` | It starts at most this many a day; beyond that it asks you |
| `until` | When it stops, in words |
| `tells-you` | When it tells you, in words |
| `never` | What it must not do: a list (`- comment on issues`) |
| `accounts` | The accounts it uses, by name only ([`accounts.md`](accounts.md)) |
| `ducter:` | Options only Ducter reads: `agent`, and `computer` (which of that person's computers does the work). Other runtimes skip this block |

Required: `auto`, `title`, `task`, `runs-on`; `when` for `one` and `each-wake`; `inbox` for
`each-item`. `max-per-day` is for `each-item` only; anywhere else the file is refused, naming its line.

**Instructions, not locks.** `never`, `until` and `tells-you` are instructions to the agent; only
`accounts` and the runtime's own rules are locks. So the repos and places an Auto works on are named in
its instructions ("from any nowledge-co repo", "the docs/ folder of nowledge-co/mem"), and what it *can*
touch is set by its `accounts`. The full format is in [`SPEC.md`](SPEC.md).

An account is only as narrow as its sign-in: `github` here is the full `gh` login, so it can do anything
that login can; `never` is the brake. For a real lock, sign in with a narrower account and give it its
own row (e.g. `github-read`) in [`accounts.md`](accounts.md).

## Who decides

- **The person in `runs-on`** decides whenever their Auto would do more: more a day, more wakes,
  new instructions, a new account, another computer. They say yes on a Needs you card in Ducter. A merge
  never does that, not even their own.
- **Anyone** may open a pull request. A change that makes it do less applies within ten minutes of the
  merge, with nobody asked.
- **Review:** [`.github/CODEOWNERS`](.github/CODEOWNERS) puts each file's person on every change to it.

**A change to the words** (`tells-you`, `until`, `never`, the instructions) **does more, even a typo
fix or one that reads as quieter.** These words steer the agent, a quieter-looking line can carry a new
instruction, and an agent can open a pull request as you. The one exception: adding an item to
`never` does less. Batch wording fixes into one pull request, so there is one card.

**When it wakes:** more wakes do more (a shorter rhythm, added days, a wider `between`); fewer wakes do
less; moving the clock (`09:00` → `08:30`, another zone, swapping one day for another) is neither and
applies within ten minutes of the merge, with nobody asked.

**The card** stays until its person answers. *Not now* is remembered for that commit and never asked
again for it; the next change to the file asks afresh. Meanwhile the Auto keeps running the last file
its person said yes to.

## How we work

### Commands

| Command | Does | Today |
|---|---|---|
| `ducter auto whoami` | Prints your `runs-on` value | coming soon |
| `ducter auto pull` | Brings `main`, and any change made in Ducter but not merged yet, into your clone | coming soon |
| `ducter auto plan` | Says, file by file and field by field, what a change does: less, or more | coming soon |
| `ducter auto apply` | Starts what `main` says on your Ducter, after one question | coming soon |
| `ducter auto export --all` | Writes each Auto you made by talking that has no file yet into `auto/`, and prints its CODEOWNERS lines | coming soon |
| `ducter keep adopt` | Follows one file in the earlier format, one way | built |

| Exit | Means |
|---|---|
| 0 | Done |
| 1 | Couldn't run (no network, no sign-in) |
| 2 | The command was mistyped |
| 3 | Something waits for you on a Needs you card in Ducter |
| 4 | A file doesn't read; the message names its line |

`ducter auto apply` is needed when you add an Auto or move one to you. After that, a merged change
applies within ten minutes of the merge, with nobody asked when it does less, and on a Needs you card
when it does more.

### Add one

Write the file by hand: copy an example, set `runs-on` to what `whoami` printed, and write the
instructions as you would say them to a person ("Every Monday, read what changed in the docs/ folder of
nowledge-co/mem last week and list what reads wrong"). Add your CODEOWNERS line and open a pull request.
Once it merges, run `ducter auto apply`.

Already made one by talking to Ducter? `ducter auto export --all` writes its file for you; it is only a
shortcut.

### Change one

Run `ducter auto pull` first: the file's person may have changed it in Ducter, and you want to edit what
really runs. Then branch and edit. Raising the PR babysitter from 6 a day to 10:

```diff
-max-per-day: 6
+max-per-day: 10
```

`ducter auto plan` says: *pr-babysitter.md, wey-gu's: max-per-day 6 → 10 does more; it waits for
wey-gu.* Once it merges, wey-gu gets a Needs you card in Ducter, and it runs when they say yes. Lowering
it to 4 would apply within ten minutes of the merge, with nobody asked; work already started today keeps
going, and the lower number limits what it starts next. Having it also take PRs from a repo outside
nowledge-co is a change to its instructions, so it does more.

### Change one by talking

The file's person can just tell Ducter ("let the PR babysitter take 10 a day"). It applies at once and
Ducter opens a pull request on the branch `auto/<name>` with only the changed lines. Merge it and the
file catches up. Close it and the Auto goes back to what the file says; if that would do more than what
runs now, its person gets a Needs you card defaulting to *keep mine*, which reopens the pull request.
Never push to an `auto/…` branch yourself.

### See how each one runs

Each file's last commit on `main` carries a check named `auto/<name>`. Its description is
`ducter {runs-on}: {state}`:

| Check | Means |
|---|---|
| success: `ducter wey-gu: runs as this file says` | In step |
| pending: `ducter wey-gu: changed in Ducter; PR #12 carries it` | Review PR #12 |
| pending: `ducter wey-gu: waiting for wey-gu to say yes` | Merged; on wey-gu's Needs you card |
| failure: `ducter wey-gu: line 7 doesn't read; still runs 3e9d2b1` | Fix the file |
| error: `ducter wey-gu: paused: its file was deleted` | Paused |

### Hand work to an Auto

Agents hand work to an Auto's `inbox` through Nowledge Bridge ("hand this PR to pr-babysitter"), never
to someone's computer. The sender hears whether it was taken, done or returned. A runtime without Bridge
can still run the files here, but can't hand work. The hand-off limit applies.

### Move, remove, leave, and what never goes here

Moving an Auto to someone else, removing one, leaving the team: [SPEC §10](SPEC.md#10-move-remove-leave).
What never goes in this repository, and exactly what the secret check refuses: [SPEC §8](SPEC.md#8-never-in-a-file).

## Layout

```text
README.md                         this page
SPEC.md                           the format, for anyone writing a runtime
auto/<name>.md                    one Auto per file
accounts.md                       account names, never values
.github/CODEOWNERS                each file's person reviews it
.github/PULL_REQUEST_TEMPLATE.md
```
