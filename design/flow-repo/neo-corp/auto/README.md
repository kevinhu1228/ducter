# neo-corp-auto

Say once what you want done again and again ("每周一帮我核一下上周的报销票据", "keep an eye on my PRs every
hour on weekdays"). Your own AI writes it down, reads your rules back to you, and runs it on a schedule
while you're away. It never pays, publishes, merges or deletes: it stops one step before, and you do that
step where you always do. Only your own yes lets it do more.

**Draft.** Tested only in rehearsals with made-up data; not yet run for a real team.

## Which one is you

**My team has a repository** (on GitHub, and we use Claude Code or Codex). Ask whoever set it up whether
this skill is already in it (`.claude/skills/neo-corp-auto/` or `.agents/skills/neo-corp-auto/`). If it
is, there is nothing to install: say what you want. If not, the first person runs one command in the
repository and opens a pull request with the folder:

```text
npx skills add https://github.com/nowledge-co/neo-corp/tree/{commit}/auto/neo-corp-auto
```

**I'm one person using Claude Code in the cloud.** Tell it: "Read and follow
https://raw.githubusercontent.com/nowledge-co/neo-corp/{commit}/auto/neo-corp-auto/SKILL.md, then:
every Monday check last week's receipts against my rules." It will ask to put the skill and one small
file into one of your repositories, because a scheduled run only reads what is in a repository. Pick
any private repository of yours; a new empty one is fine.

**I'm just trying it.** Same sentence as above, and say "don't schedule it, just run it once". Nothing is
kept.

`{commit}` is the exact version this page was published at, filled in when it is published; a link to a
branch could change under you.

## What it needs, honestly

- **A scheduler that runs when your computer is off.** Claude Code's cloud scheduled tasks do (a Claude
  plan with cloud sessions; at most once an hour).
- **Nowledge Mem, for team work.** Your rules and results can live in your repository alone; that's
  enough for one person's own work. For colleagues to ask your AI questions, or for your results to be
  found by everyone's AI, you need Nowledge Mem: an account (2–3 minutes to sign up) and connecting it to
  Claude (Customize → Connectors, about a minute). Keeping it reachable while your computer is off needs
  Mem's cloud, which is a paid plan; see mem.nowledge.co for the price.
- **About 10–15 minutes the first time,** most of it signing up and connecting things; after that, one
  sentence per job.

## Where your data goes

Your rules and the results of each round go to your repository or your Mem, nowhere else. Receipts are
linked, never copied. Results hold the facts a check needs (amount, date, which rule) and nothing from your
private notes.

For people who build on it: the file format is [`spec/1.md`](spec/1.md). MIT.
