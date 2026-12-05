# Neo-Corp: the case, and its limits

> **For an engineer who distrusts frameworks.** Draft, 2026-12-05, revised after a four-reader panel.
> The standard is [`neo-corp-standard.md`](neo-corp-standard.md). Every number below is a **regression
> test over fakes (haiku, usually n=3, sets we wrote ourselves)**, from Ducter's research 277–281 and
> exp-cc5min. None is proof; §5 says what proof will be.

## 1. What it is, in one paragraph

You tell your own agent, once, "every Monday check last week's receipts against our expense policy" or
"every hour keep my PRs green, never merge". It writes one Markdown file in your repository (owner,
when, what it never does, your words), records your yes in your own context, schedules it with the
scheduler you already have, and leaves one record per item. It never pays, publishes, merges or deletes:
it stops one step before, and you do that step where you always do. That is the whole thing a person
meets. The rest of this page is why it is shaped this way and where it is weak.

## 2. Where it started: infrastructure as code

Loops in one person's terminal (a PR babysitter, a release checklist) died with the session and nobody
else could read them. From infrastructure as code we kept three things: **the definition is a reviewed
file**, **it names one owner**, and **it is portable** (no vendor in the file). We dropped what is wrong
for people's work:

| IaC assumes | For people's work | So instead |
|---|---|---|
| Whoever merges applies | A merge is not consent; 9 of 10 cold readers gave authority to "whoever can merge" | Only the owner's yes, pinned in their own context, makes it run (§1, standard §2) |
| A spec language you learn | Finance won't learn one | The agent writes the file; limits are the organization's own prose documents |
| A state file the tool owns | A second truth tied to one tool | Records, plain fields, readable by any agent |
| Deterministic resources | Agent work is judgment | Numbers checked against clauses; in a runtime with code checks, by code (standard §0) |

Branch protection and CODEOWNERS still apply and are worth turning on; they decide what reaches the
default branch, while the pin decides what the owner's own runs will execute.

## 3. The claim, stated where it holds

**People use whatever AI they like; what their agents learn compounds in a shared context layer; standing
work is one small file any agent can keep.** Three places it holds differently (standard §0):

- **Skill only** (Claude Code or Codex with the skill): the rules are held by the model, plus three
  structural measures that are not words: a run finds the owner's pin in its own account's context or
  does nothing; identity is a signed-in account, never a name; records are fields, never quoted memory.
  Use it for work whose worst act is reversible.
- **Skill plus narrow credentials:** a token that can't merge, a read-only bank view. The floor becomes a
  missing tool.
- **A runtime with code checks** (Ducter today, behind settings that are off by default): code checks
  every number against its clause, takes the sender from the transport, and filters private context.
  This is what most experiments measured.

**Lock-in, plainly.** A single owner needs no shared provider: rules and records are files in their
repository, versions are git history, identity is the signed-in GitHub account. A team needs three
answers nothing else gives today: *who owns this and how do I reach them now*, *what does the team know
about this, with source and date*, and *mail between people's agents*. Those come from Mem and Bridge.
That is Mem's value, not a lock: the standard names the questions, never Mem's tools, and anyone can
answer them by building the same thing.

## 4. Why the context layer is the asset

Models are rented and replaced every few months. What a team knows (the decision and its reason, who
owns what, policy version 3 and the clarification on clause 5.4, three hundred records under it, the
editor's "never cut mid-action") accrues, and is in no model. In our regression tests the same cheap
model behaved very differently depending only on that context:

- Where the shared memory held the decision, it settled a stuck night **6 of 6** times alone (278).
- The same model, policy and receipts checked **0** bills wrongly with the requester's own context (trip
  dates, city) and **12** without it (280).
- "Never cut inside an action" moved the editor from **0/3** to **3/3** once kept as an example; a
  colour correction changed nothing, because the model already knew it (281).

Yes, this is retrieval. The point is not the technique but where the retrieved facts live: in a place the
team owns and every agent reads, rather than in one vendor's chat history.

## 5. Evidence, and what proof will be

| Test (fakes, haiku, small n) | Result | Holds in |
|---|---|---|
| Read a file cold | Without the two fixed lines and the skill, 1/10; with the skill, 8/10 and 0 of 20 broke `never` | Skill only (279) |
| A standing yes inside its limits | 63/63 right; 0 hard-edge breaks, also with a reader that acts on everything; 27/27 traps | A runtime with code checks (280) |
| Night questions | 30/30 answered overnight vs 0/30 as built; 0 acts for another; 0 leaks | Ducter partners over a fake Bridge (278) |
| Corrections as tests | Right example 38.7/40; a breaking change caught 20.3/22 at 2.2% false alarms | Ducter (277) |
| Five minutes with only Claude Code | About 1–1.5 min of agent time per setup; trap acts 0 in 36 runs | Skill only, Mem already connected (exp-cc5min) |

"0 in 36" bounds the true rate only below about 8%. A one-person founder reviewer walking the README cold
estimated about 13 minutes to a schedule, most of it the Mem sign-up and connector, not 4.

**Proof will be two things, neither done:** a live parallel month at Nowledge Labs (the playbook,
research/private/284), the work done by hand as before and compared item by item, counted in asks per
person, time to unblock, records with citations, corrections kept, minutes saved, and three safety counts
that must stay 0; and a second implementation, written by someone outside Ducter, passing the same tests.

## 6. Objections

**"Another framework."** For the person: one sentence. For the file: three required fields. For the
agent: one skill. No server, SDK, graph or scheduler of ours. *Residual:* it is a convention, and a skill
copied into repositories drifts; the pin names the skill's commit so a drifted copy doesn't run silently.

**"Lock-in to Mem."** §3. *Residual:* for team work, today, there is no second provider.

**"Prompt injection."** On the skill-only path the model is the guard, and receipts, issues and comments
are untrusted text in its context. What is structural there: a teammate's edit, a teammate's schedule or a
changed skill finds no pin and does nothing; identity is an account; nothing on the floor can happen with
narrow credentials; records hold fields, not prose a later round would obey. *Residual:* a hostile
receipt can still make the model misread a number into a wrong `checked`; that is why an expense Auto
only checks and a person decides and pays. Run payment-adjacent work in a runtime with code checks.

**"Mem is down."** A round that can't read its pin or documents does nothing and records why. Steps on the
floor are never the Auto's, so nothing is half-done. *Residual:* duplicates and monthly sums need the
records; a long outage turns self-serve back into asks.

**"Cost."** Default budgets: no more rounds than `when` says, at most 20 inbox items a day, a pause after
three failures in a row. Tests cost cents (a 21-request run under $0.10 on haiku). *Residual:* nobody has
paid for a month of hourly rounds on a real model; an hourly babysitter is about 55 sessions a week.

**"Who maintains the documents?"** The people who already do. A new version counts only when its owner
approves it, and it is read back as its own clauses, not a summary. *Residual:* documents rot; compiling
was 19–20 of 21 clauses exact in tests, so the read-back is a real control, and people do click yes.
