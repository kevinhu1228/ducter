---
title: Auto as code, for teams
description: Keep the work Ducter does on its own in one repository your team reviews, and change it from Ducter or from git.
order: 6.5
---

# Auto as code, for teams

> **Coming soon.** This page describes how a team will keep its Autos in a repository. Today the
> things Ducter keeps doing on its own are under **Tasks › Looking after**, and what works now is
> one file per helper or routine, read one way: see
> [Its rules in a file your team reviews](on-hand.md#its-rules-in-a-file-your-team-reviews).
> The `ducter auto` commands, changing a file's Auto by talking, and the checks on GitHub are not
> built yet.

An **Auto** is something Ducter keeps doing without being asked again: it takes each pull request it is
handed and follows it until it can merge, looks somewhere every morning, or keeps at a task until it
works. Each one has its own name, like "PR babysitter".

When a team relies on some of them, it can keep them in one repository: one file per Auto, which
everyone can read and change by pull request. Each person still runs their own Ducter. The file format
isn't Ducter's own: other tools that keep Autos can read the same files (Nowledge Mem's ai-now is
coming), and a file one of them keeps is shown in Ducter as kept by it and never run.

## One file, one keeper

Each file says what the Auto does and whose computer runs it:

```markdown
---
auto: 1
title: Nowledge Mem PR Babysitter
run: per-item
keeper: your-login/your-computer
address: Nowledge Mem PR Babysitter
a-day: 10
needs: [github]
---

The words every round reads first, as you'd say them to a person.
```

- **The keeper** is a GitHub login and a computer's name (`ducter:` in front says the same thing; another tool's keeper starts with its own name). Only that computer runs the Auto. On anyone
  else's Ducter it is shown as someone else's and never runs.
- **Only the keeper's tap lets it do more.** Anyone can propose a change by pull request. A change that
  makes it do less (fewer a day, a longer wait) applies once merged. A change that lets it do more (new
  words, a higher limit, another computer) waits under **Needs you** for the keeper's tap. A merge never
  does that, not even the keeper's own.
- **Accounts are named, never written.** `needs: [github]` means "use this computer's GitHub sign-in".
  A file with anything that looks like a key in it is refused.

## Change it where you are

**In Ducter, if it's yours.** Say it ("the babysitter takes at most 6 a day") or change it on its page.
It applies at once. Ducter then opens a pull request in the repository with just that change. Merge it
and the file catches up; close it and the Auto goes back to the file, asking you first if that would let
it do more.

**In git, if it's anyone's.** Start with `ducter auto pull`: it brings in any change the keeper made in
Ducter that isn't merged yet, so you edit what really runs. Then branch, edit, and run `ducter auto plan`.
It tells you, field by field, what applies once merged and what waits for the keeper. Open your pull
request.

## The commands

| Command | What it does |
|---|---|
| `ducter auto plan` | Says what merging your branch would do to each Auto, and whose tap it needs. Changes nothing |
| `ducter auto apply` | On the keeper's computer, in your own terminal: starts following the files. Anything that lets an Auto do more, and any new Auto, waits for your tap in Ducter |
| `ducter auto pull` | Brings into your checkout what each Auto really runs. Never commits, and never touches a file you've edited |
| `ducter auto export --all` | Writes every Auto on this computer that isn't in a file yet into `auto/`, with you as keeper |

They exit with `0` when done, `3` when something waits for a person, and `4` when a file doesn't read,
so a check on your pull requests can fail on a broken file.

## Seeing how each one runs

On GitHub, each file's last commit carries a check named `auto/<name>`, written by the keeper's
Ducter: it runs as written, it was changed in Ducter (with the pull request that carries the change), it
waits for the keeper, a line doesn't read, or it is paused.

## What never goes in the repository

Passwords, keys and tokens; your conversations; and what an Auto read, found or asked. Those stay on the
keeper's computer. Ducter itself writes only those checks and its own pull requests, and never commits to
your main branch.

## When a file is deleted, or someone leaves

Deleting an Auto's file pauses it on the keeper's computer and asks them once whether to end it. If the
keeper's GitHub account loses the repository, their Autos pause too. To move an Auto to someone else,
change `keeper` in a pull request; the new keeper runs `ducter auto apply`, and the old computer stops
once the new one has it.
