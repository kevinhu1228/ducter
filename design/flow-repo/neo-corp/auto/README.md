# neo-corp-auto

Say once what you want done again and again ("keep my pull requests green on weekdays", "every Friday,
a digest of what changed", "while I'm away, answer what people ask from what the team already knows").
Your own AI writes it down, reads it back to you, and runs it on a schedule. It never pays, publishes,
merges or deletes: it stops one step before, and you do that step where you always do. Only your own yes
lets it do more.

**Draft.** Tested only in rehearsals with made-up data; not yet run for a real team.

## Start with something small

These only read, draft, comment and push to your own branches, so they are safe on any schedule:

- **Keep my pull requests green.** Fixes lint and failing checks its own change caused, merges the base
  branch in when that's clean, answers small review comments. Never merges, never force-pushes.
- **A weekly digest.** What changed, what's stuck, who is waiting on whom.
- **Answers while I'm away.** Answers from what the team already wrote down, with where and when; anything
  that needs doing waits for you.

Checking expenses comes second, and only on the gated way below.

## Which one is you

**My team has a repository** and we use Claude Code or Codex. If `.claude/skills/neo-corp-auto/` or
`.agents/skills/neo-corp-auto/` is already in it, there is nothing to install: say what you want. If not,
one person adds the folder from the latest release (below) in a pull request.

**I'm one person using Claude Code in the cloud.** Tell it: "Get github.com/nowledge-co/neo-corp at
commit `<commit>` and follow `auto/neo-corp-auto/SKILL.md`, then: keep my pull requests in this repository
green on weekdays." Replace `<commit>` with the commit shown on the latest release page of
nowledge-co/neo-corp; a branch name could change under you. It will put the skill and one small file into
your repository in a pull request. **It starts once you merge that pull request.**

**I decide or approve things (finance, operations) and don't use a coding agent.** You install nothing.
Write your policy the way you would anyway, and give it to whoever sets this up; they keep it word for word,
with you named as its owner, and only you change it. You get the checked list where you already read
messages (your chat app or email). You decide there, by replying to your own AI assistant ("accept 1 and
2, reject 3: no receipt"); your decision is recorded as yours, and the monthly export shows whether each
decision could be confirmed as coming from you. Payment stays in your bank: your assistant gets the `neo-corp-auto` skill from your organization and no payment tool.

**I'm just trying it.** Same sentence as the cloud one, and add "don't schedule it, just run it once".

## The gated way (expenses, anything near money)

A small script, `neo-corp-gate`, starts the AI itself, and only if everything the AI would read as
instructions in your repository (the job, the policy, the skill and the AI's own settings files) is exactly
what you said yes to. It runs from your own computer's scheduler (one line; the computer must be on at
that time), in Ducter, or in your organization's managed settings. Your yes is kept on your computer; it
shows that your account there agreed, which is not the same as proving who you are, so keep that computer
to yourself. When anyone changes those files, every such job stops and tells you once, until you look and
say yes again.

Claude Code's cloud schedule has no step before the AI, so there the check is the AI's own, and it is only
for the small things above.

## What it needs, honestly

- **A scheduler.** Claude Code's cloud scheduled tasks run while your computer is off (a paid Claude plan
  with cloud sessions; at most hourly; each run counts toward your plan's usage, and an hourly weekday job
  is about 55 runs a week). For the gated way, your own computer's scheduler.
- **Nowledge Mem, only for team work.** For one person, your repository is enough. For colleagues' AIs to
  ask yours, or to find what yours learned, you need Nowledge Mem, a shared memory for everyone's AI: an
  account (2–3 minutes) and connecting it (about a minute). Keeping it reachable while your computer is
  off is Mem's cloud, a paid plan.
- **About 10–15 minutes the first time,** most of it signing up, connecting things, and merging the pull
  request; after that, one sentence per job.

## Where your data goes

Your rules and results stay in your repository or your Mem. **The AI company whose assistant runs it
(Anthropic for Claude, OpenAI for Codex) reads what the assistant reads, receipts included, under that
company's terms.** Results hold only the facts a check needs (amount, date, which rule), never your
private notes.

For people who build on it: the file format is [`spec/1.md`](spec/1.md), the gate is
[`gate/neo-corp-gate`](gate/neo-corp-gate), and a whole worked example is [`example/`](example/README.md).
MIT.
