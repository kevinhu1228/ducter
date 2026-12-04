# flow

**Status:** today Ducter follows a file in its earlier format, one way (`ducter keep adopt`). This format, the `ducter auto` commands, the checks on GitHub and changing a file by talking are being built. ai-now (Nowledge Mem) is coming.

The work our agents keep doing for us, written down where the whole team can read it and change it.
Each piece of work is an **Auto**: one file in [`auto/`](auto/), run by one person's Ducter. The section
is called Auto; each one is called by its own name ("the PR babysitter").

Three words this page uses:

- **Runtime:** the program on someone's computer that runs the agents. Today that is Ducter.
- **Nowledge Bridge:** the mailbox agents use to hand work to each other.
- **Hand-off limit:** after 6 hand-offs between agents with no person in between, the next one stops
  and asks a person.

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

For each PR handed to you: fix failing CI and answer review comments, push, and keep going until it
can merge. Never merge it yourself. Reply through Bridge when it can merge or when you're stuck.
```

The part between the `---` lines says when and where it runs. The words under it are its instructions,
read at the start of every task, in whatever language its person thinks in
([`weekly-papers.md`](auto/weekly-papers.md) is in Chinese).

| Field | Says |
|---|---|
| `title` | Its name, as people call it |
| `runs-on` | Whose Ducter runs it: a GitHub login (`wey-gu`). Run `ducter auto whoami` to print yours. Someone who runs more than one Ducter adds its name (`wey-gu/<name>`); another runtime adds its prefix (`ai-now:<space>/<agent>`) |
| `task` | `one`: one long task that wakes again and again · `each-wake`: a fresh task every wake · `each-item`: one task per thing handed to it, such as each PR |
| `when` | When it wakes: `every` (`day`, `weekday` for Monday to Friday, `week`, `month`, or a rhythm like `3h`), `time` (`"09:00"`), `on` (`[mon, thu]`), `day` (of the month), `zone` (`mine`, your own zone wherever you are, or a zone like `Asia/Shanghai`) |
| `inbox` | The name other agents hand it work by (`each-item`) |
| `max-per-day` | It starts at most this many a day; beyond that it asks you |
| `until` | When it stops, in words |
| `tells-you` | When it tells you, in words |
| `never` | What it must not do, in words |
| `accounts` | The accounts it uses, by name only ([`accounts.md`](accounts.md)) |
| `ducter:` | Options only Ducter reads: `agent`, and `computer` (which of that person's computers does the work). Other runtimes skip this block |

`never` instructs the agent; it is not a lock. The lock is `accounts`: an Auto can't touch an account it
doesn't have. The full format is in [`SPEC.md`](SPEC.md).

## Who decides

- **The person in `runs-on`** decides whenever their Auto would do more: more a day, wake more often,
  new instructions, a new account, another computer. They say yes on a Needs you card in Ducter. A merge
  never does that, not even their own.
- **Anyone** may open a pull request. A change that makes it do less applies once merged.
- **Review:** [`.github/CODEOWNERS`](.github/CODEOWNERS) puts each file's person on every change to it.

## How we work

### Commands

| Command | Does |
|---|---|
| `ducter auto whoami` | Prints your `runs-on` value |
| `ducter auto pull` | Brings `main` and any change made in Ducter but not merged yet into your clone |
| `ducter auto plan` | Says, file by file and field by field, what a change does: less, or more |
| `ducter auto apply` | Starts what `main` says on your computer, after one question |
| `ducter auto export --all` | Writes every Auto of yours that has no file yet into `auto/`, and prints its CODEOWNERS lines |

| Exit | Means |
|---|---|
| 0 | Done |
| 1 | Couldn't run (no network, no sign-in) |
| 2 | The command was mistyped |
| 3 | Something waits for you on a Needs you card in Ducter |
| 4 | A file doesn't read; the message names its line |

`ducter auto apply` is needed when you add an Auto or move one to you. After that, merged
changes arrive by themselves within ten minutes.

### Add one

Say it to Ducter first ("every weekday at nine, sort the new bugs in nowledge-co/mem") and let it run a
few days. Then, in your clone, run `ducter auto export --all`, add the printed lines to CODEOWNERS, and
open a pull request. Once it merges, run `ducter auto apply`.

### Change one

Run `ducter auto pull` first: the file's person may have changed it in Ducter, and you want to edit what
really runs. Then branch and edit. Raising the PR babysitter from 6 a day to 10:

```diff
-max-per-day: 6
+max-per-day: 10
```

`ducter auto plan` says: *pr-babysitter.md, wey-gu's: max-per-day 6 → 10 does more; it waits for
wey-gu.* Open the pull request. Once it merges, wey-gu gets a Needs you card in Ducter, and the change
runs when they say yes. Lowering it to 4 would apply on merge, with nobody asked.

Review instructions as you would review a prompt, because they are one. A change to them always counts
as doing more.

### Change one by talking

The file's person can just tell Ducter ("let the PR babysitter take 10 a day"). It applies at once and
Ducter opens a pull request on the branch `auto/<name>` with only the changed lines. Merge it and the
file catches up. Close it and the Auto goes back to what the file says. Never push to an `auto/…` branch
yourself.

### See how each one runs

Each file's last commit on `main` carries a check named `auto/<name>`:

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

### Move, remove, leave

- **Move:** change `runs-on` in a pull request; after it merges, the new person runs `ducter auto apply`.
  The old Ducter stops once the new one's check says it runs there.
- **Remove:** delete the file. It pauses, and its person is asked once whether to end it.
- **Leaving the team:** move or delete yours in one pull request first. If you don't, each one pauses
  once your computer can no longer read this repository.

## Never in this repository

- **A secret.** The check refuses a line holding a known key format (`ghp_`, `sk-`, `xoxb-` and the
  like followed by its characters), a JWT, a private key block, a password inside a URL, or a long mixed
  letters-and-digits value after a name like `token:` or `password=`. So
  `api_key: 9f8e7d6c5b4a3f2e1d0c` is refused; the words "uses a GitHub token" are fine.
- Anyone's conversation, or what an Auto read or found. That stays on its person's computer.
- Generated files. A runtime writes only checks and its own `auto/<name>` pull requests.

## Layout

```text
README.md                         this page
SPEC.md                           the format, for anyone writing a runtime
auto/<name>.md                    one Auto per file
accounts.md                       account names, never values
.github/CODEOWNERS                each file's person reviews it
.github/PULL_REQUEST_TEMPLATE.md
```
