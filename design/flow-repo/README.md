# flow

Our team's Autos: work that Ducter keeps doing for one of us, written down where everyone can read it
and change it. One file per Auto, in [`auto/`](auto/). Each of us runs our own Ducter. A file says whose
computer runs it, and only that computer does.

Read this page once. It is how we work.

## What an Auto is

An Auto is something Ducter keeps doing without being asked again. It might take each PR it is handed
and follow it until it can merge, look somewhere every morning, or run in rounds until a goal is met.
We call each one by its own name ("the PR babysitter"). "Auto" is the kind, and it is never made plural.

Its file has two parts:

```markdown
---
ducter: auto/1
# Ducter runs this on its keeper's computer. Change it by pull request; see README.md.
title: Nowledge Mem PR Babysitter
run: per-item               # same: one task in rounds · fresh: a new task each time · per-item: a task per piece of work
keeper: wey-gu/hel          # GitHub login / the computer's name in Ducter
address: Nowledge Mem PR Babysitter
a-day: 10
speaks: When a PR can merge, or when I'm needed.
needs: [github]             # names only, never a value
---

The words every round reads first, as you would say them to a person.
```

Ducter reads the file with its own strict reader. An unknown field, a tab, or anything that looks like
a key is refused with its line number, and the Auto keeps running on its last good version.

## Who decides

- **The keeper** is the person in `keeper`. Only their computer runs the Auto. Only their tap in Ducter
  lets it do more: more a day, a shorter rhythm, new words, a new account, another computer. A merge
  never does that, not even the keeper's own merge.
- **Anyone** may propose a change by pull request, and anything that makes the Auto do less applies
  once merged.
- **Review:** [`.github/CODEOWNERS`](.github/CODEOWNERS) names each file's keeper, so they see every
  change to their Auto before it merges.

## How we work

### Add an Auto

1. Easiest: make it in Ducter by saying it ("every morning, find the threads about agent memory worth
   joining"), then try it for a few days.
2. Write it out: in your clone, `ducter auto export --all` writes every Auto of yours that isn't in a file
   yet into `auto/`, with you as keeper. Or write the file by hand.
3. Add your line to `.github/CODEOWNERS` (export prints it), and open a pull request.
4. Once it merges, run `ducter auto apply` on your own computer, in your own terminal. An Auto that was
   already running binds to its file with nothing changed. A new one waits for your tap in Ducter.

### Review a change

Run `ducter auto plan` on the branch. For each file it says whose it is and, field by field, whether
the change makes the Auto do less (it applies once merged) or more (it waits for the keeper's Go). A
change to the words always counts as more, because only a person can judge words. Review the words the
way you would review a prompt: they are one.

### Apply

`ducter auto apply` runs only on the keeper's computer and reads only `main`, so nothing unreviewed is
ever applied. It shows the plan and asks once. It asks only at a real terminal: run from a script or an
agent, it binds nothing and leaves the decisions in Ducter. It exits 3 when something waits for your tap.
You rarely need it after setup, since a merged change is read within ten minutes.

### Change it by talking

If you are the keeper, just say it to your partner, or change it on the Auto's page. It applies at once,
because it is your own decision. Ducter then opens a pull request here, on the branch
`ducter/auto/<name>`, with only the changed lines. Merge it and the file catches up. Close it and the
Auto goes back to the file; anything that would make it do more asks you first.

Never push to a `ducter/auto/…` branch yourself. Ducter leaves alone a pull request that has someone
else's commits on it.

### Pull before you edit

Ducter may be running a change that is not merged yet. Always start with:

```sh
ducter auto pull
```

It fast-forwards `main`, then writes into each file whatever its keeper changed in Ducter, so you edit
what really runs. It never commits and never touches a file you have already edited. Then branch, edit,
`ducter auto plan`, and open a pull request. When yours merges, Ducter's own pull request for the same
change closes by itself.

### See how each one runs

On GitHub, each file's last commit carries a check named `ducter/auto:<name>`, written by its keeper's
Ducter:

| Check | Means |
|---|---|
| success: Runs on wey-gu/hel as this file says | All in step |
| pending: Changed in Ducter on wey-gu/hel; PR #12 carries it | The keeper changed it in Ducter; review PR #12 |
| pending: Waiting for wey-gu's Go: it lets it do more | Merged; waits for the keeper's tap |
| failure: Line 7 doesn't read; still runs 3e9d2b1 | Fix the file |
| error: Paused on wey-gu/hel | Its file was deleted, or the keeper paused it |

`ducter auto plan` shows the same for every file at once.

### Hand work to someone else's Auto

Hand it to the Auto's address (its `address`, in Nowledge Bridge), never to its keeper's computer. Your
agents do this already when they say "hand this PR to the PR Babysitter". The work is taken, done or
returned on the keeper's side, and your task hears which.

### Move an Auto to another keeper

Open a pull request that changes `keeper`. Once it merges, the new keeper runs `ducter auto apply` and
taps. The old computer keeps running it until the new one's check says it runs there, then stops by
itself. An Auto with an address takes its address along when it can; one tied to the old keeper's own
Nowledge Mem needs a new address, and the plan says so.

### Leave the team

Before you go, open one pull request that moves each of your Autos to someone else, or deletes them. If
you don't, your Ducter pauses them once it can no longer read this repository. Your own rounds stay on
your own computer. A file whose keeper has said nothing for seven days shows up in `ducter auto plan`.

### Remove an Auto

Delete its file in a pull request. Once that merges, the Auto pauses on its keeper's computer and asks
them once whether to end it. Running `ducter auto apply --prune` ends it from the terminal.

## What never goes in this repository

- A password, key, token or any account's value. Name the account under `needs` (`github`, `slack`);
  each computer uses its own sign-in. [`accounts.md`](accounts.md) lists the names we use.
- Anyone's conversation, or what an Auto read or found: rounds, results and asks stay on the keeper's
  computer.
- Personal data of anyone outside the team.
- Generated files. Ducter writes only checks and its own pull requests here, never a commit on `main`.

## Layout

```text
README.md                    this page
auto/<name>.md               one Auto per file
accounts.md                  the account names Autos use, never their values
.github/CODEOWNERS           each file's keeper reviews it
.github/PULL_REQUEST_TEMPLATE.md
```

Learn more: [Auto as code](https://ducter.ai/docs/auto-as-code).
