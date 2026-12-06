# 288: Does the Auto cover all agent automation at work, and can a colleague take one in minutes?

**Question (the author, 2026-12-06).** On top of the Neo-Corp core (people use their own Claude Code,
Codex or chat app plus Nowledge Mem; no new platform, no lock-in), three goals:

1. **A colleague does the same thing in their own agent at once.** Someone sees our expense Auto or
   release Auto and has it running in their own agent in minutes, with nothing to learn.
2. **It covers all agent automation at work,** not only our four examples.
3. **Each Auto is self-contained and easy to package and share** (每一个 auto 应该自包含，能够方便被打包分享).

**Method (2026-12-06).** Read the draft public package as of `origin/main` 81222aacd
(`design/flow-repo/neo-corp/auto/`: `spec/1.md`, the `neo-corp-auto` skill, the gate, the example),
`design/neo-corp-standard.md`, `design/flow-repo/SPEC.md` (Ducter's runtime keys), research 276, 279,
280, 281, 285–287, and a fresh read-only clone of the live team repository `nowledge-co/flow` at
`f3ea360` ("flow v1: four Autos, one table tool, one people table, channel bindings"). Then: a coverage
audit of 27 kinds of automation (§2), a package shape (§3), a gate change with tests (§4), and a
cold-read test with `haiku` in two rounds (§5). Nothing was pushed to `nowledge-co/flow` or
`nowledge-co/neo-corp`; no service was called; the cold-read runs used scratch repositories and fake
packages and their `~/.claude/projects/*` folders were removed afterwards.

**Tags.** VERIFIED: read or run here. DOCUMENTED: written in a source named beside it. INFERRED: our
reasoning or common practice, not measured.

## 1. What "not self-contained" means today (VERIFIED, `nowledge-co/flow` at `f3ea360`)

One Auto in the team repository is spread over up to eight places. The expense check:

| Piece | Where it is today |
|---|---|
| What it does | `auto/expense-check.md` |
| Its record shape (columns, states, who moves each) | `auto/tables/expenses.md` |
| Who may say yes | `auto/tables/people.md` (shared with the release and access Autos) |
| Its policy | `expenses/policy.md` |
| Who may file a claim | `expenses/users.md` |
| Its number check | `expenses/check.py` |
| The table tool it runs | `tools/ledger/ledger.py` (shared with all four), its tests in `tools/ledger/` |
| Which Slack channel feeds it | `channels.md` (shared) |
| Who reviews a change | `.github/CODEOWNERS` |

Copying "our expense Auto" to another team means knowing all of that. Three more problems a copy would
carry (VERIFIED, read in the files):

- **Team values inside the shared words.** The release Auto names `nowledge-co/mem` and its runbooks; the
  expense policy names `#claim` and Mercury; `people.md` holds Slack and Mem member ids; every Auto's
  `records:` is a `TODO(author)` for a Mem folder id of ours.
- **Instructions that are command lines.** `python3 tools/ledger/ledger.py --table auto/tables/expenses.md
  --folder <id> append claim_id=…` sits in the owner's words, so the "what" and the "how" can't be read
  apart.
- **Runtime keys in the portable file.** `task: each-item`, `runs-on: wey-gu`, `ducter: {computer: hel,
  agent: codex}`, `accounts: […]`, `max-per-day`, `tells-you`, `until`, and `# Tier 2: gated` comments.
  Of these, `spec/1.md` defines none: they are Ducter's (`design/flow-repo/SPEC.md`, DOCUMENTED there).

The vendored tools are also not self-contained (VERIFIED in the cold read, §5, and by reading the code):
`expenses/check.py` and `tools/ledger/ledger.py` find their schema, the people file and the policy by
paths from the repository's root (`auto/tables/expenses.md`, `auto/tables/people.md`,
`expenses/policy.md`). And `ledger.py` line 457 nests double quotes inside an f-string, which parses only
on Python 3.12 or later, while its README says 3.9+ (VERIFIED by reading; PEP 701, DOCUMENTED).

## 2. Coverage: 27 kinds of agent automation at work

The cases are what teams commonly hand to agents and scripts today (INFERRED from practice and from the
scenarios of research 276 and 281). For each: its trigger shape, its state, its rules, what it must
never do by itself, who must say yes, and the fit **before** (against `spec/1.md` at 81222aacd) and
**after** (against the package shape of §3, with the named extensions E1–E5 below).

Trigger shapes: **T** time; **E** an event or an inbox item (mail, a chat message, an alert, a
repository event); **C** a code-only condition polled (`when.check`); **G** a goal kept until done;
**O** a one-off; **S** a chain of steps; **H** a person's yes in the loop.

| # | Case | Trigger | State (records) | Rules (policy) | Never by itself | Who says yes | Before | After |
|---|---|---|---|---|---|---|---|---|
| 1 | PR babysitting | E (handed over) or T+C, G | One row per PR and head commit | Keeper words, the repo's rules | Merge, approve for reviewers, force-push | None for its own pushes | AWKWARD: no `until`, no `tells-you`; flow uses Ducter-only keys | FITS (E1) |
| 2 | Dependency bumps | T | One per bump PR | Which packages, how far | Merge, release | None (opens PRs) | FITS | FITS |
| 3 | Release train | E (a request), S, H | One per release, a state per step | The runbook | Publish, tag GA, deploy | A release approver, per step | AWKWARD: a yes from someone other than the owner isn't defined; the floor forbids the publish step even on a yes, so flow's release Auto goes past the spec | FITS (E3, E4) |
| 4 | CI failure triage, flaky retests | E (CI failed) or C | One per failure | Which jobs may be retried | Change the pipeline, skip a required check | None | AWKWARD: an event reaches an Auto only as Bridge mail | FITS (E2) |
| 5 | Issue triage and labels | E or T | One per issue | Label rules | Close someone's issue | None | AWKWARD (event) | FITS (E2) |
| 6 | First-pass code review | E (PR opened) | One per PR head | Review checklist | Approve, merge | None | AWKWARD (event) | FITS (E2) |
| 7 | On-call alert triage | E (an alert), H | One per alert | The runbook | Restart, roll back, change production | The on-call engineer, per step | AWKWARD: no alert source; any remediation is a person's own step even on their yes | FITS (E2, E3) |
| 8 | Data sync and ETL checks | T+C | One per run that found a problem | Thresholds | Fix data in production | None | FITS | FITS |
| 9 | Cost and usage anomaly watch | T+C | One per anomaly | Budgets | Turn anything off | None | FITS | FITS |
| 10 | Access requests | E (chat), S, H | One per request | An allowlist with exact commands | Remove or revoke, give a role the list doesn't name, show a secret | An access approver, never the grantee | MISSING: approvers other than the owner, and the grant itself is a production change on the floor | FITS (E3, E4) |
| 11 | Expense review | E or T, H | One per claim, checked → decided → paid → closed | The expense policy | Pay, agree for anyone | The approver; paid by finance | AWKWARD: works for one team, but the approver and the policy's owner are named inside the shared words, so a copy carries them | FITS (E4) |
| 12 | Invoice chasing (receivables) | T, G | One per invoice until paid | Who gets reminded, how often, the tone | Move money, write off, threaten | None for a reminder to a known billing contact; a person for a first contact | AWKWARD: no `until` (an invoice is chased until it is paid) | FITS (E1; a first contact is E3) |
| 13 | Month-end close checklist | T (monthly), S, H | One per step, several owners | The close checklist | Post journal entries, pay | Each step's owner | MISSING: several people each saying yes to their own step; nothing kept "until done" | FITS (E1, E3, E4) |
| 14 | Lead enrichment | E (a new lead) or T | One per lead | Which fields, which sources | Contact the lead, change the deal owner | None | AWKWARD (event) | FITS (E2) |
| 15 | Support inbox triage | E (mail or helpdesk), H | One per ticket | Answers allowed, escalation rules | Refund, promise, share another customer's data | A person for anything beyond a reply in the ticket | AWKWARD (mail source) | FITS (E2; a refund stays a person's) |
| 16 | Follow-up after a sales call | E (call ended) | One per call | What may be promised | Send a quote or terms | The account owner, per message | AWKWARD (event; sending to a contact is the floor's "speaks for a person") | FITS (E2, E3) |
| 17 | Content pipeline (script → shoot → edit → publish) | E, S across Autos, H | One per piece and step | Brand and rights rules | Publish | The editor, per piece | AWKWARD: the chain works by hand-offs (research 281), but publish is a person's own step even on a yes | FITS (E3) |
| 18 | Monitor a page for changes | T+C | One per change | What counts as a change | Act on the change | None | FITS | FITS |
| 19 | Weekly report or digest | T | One per issue sent | What goes in | Send outside the team | None | FITS | FITS |
| 20 | Meeting follow-ups | E (meeting ended or transcript arrived) | One per meeting | Who gets notes | Send to anyone not in the meeting | The organizer, for outside recipients | AWKWARD (event) | FITS (E2, E3) |
| 21 | Candidate scheduling | E, H | One per candidate | Interview loops | Write to a new person, accept terms | The recruiter, per message | MISSING: every message to a candidate is the floor's "speaks to anyone new", with no way past | FITS (E3) |
| 22 | Onboarding checklist | E (a new hire), S, G, H | One per hire and step | The checklist | Create accounts, grant access | IT and the manager, each their own step | MISSING: several owners, until done, steps that change production | FITS (E1, E3, E4) |
| 23 | Personal inbox triage, daily briefing | T | One per briefing | What matters to me | Reply for me to anyone new, unsubscribe | Me | FITS | FITS |
| 24 | Long research goal | G (T until done) | Notes and findings across wakes | Scope, sources | Spend, sign up | Me | MISSING: no `until`; memory across wakes only through Ducter's `task: one` | FITS (E1; the state is in records) |
| 25 | One-off bulk job (migrate 300 issues) | O, G | One per item | The mapping | Delete the source | Me, once for the plan | AWKWARD: no `until`; "run once" only in the skill's words | FITS (E1) |
| 26 | Price watch and purchase | T+C, H | One per change | Thresholds | Buy | Me, in my own checkout | FITS (it stops before buying; paying is never the Auto's) | FITS |
| 27 | Answers while I'm away | E (questions) | One per question | Keeper words | Promise for me, act on a request | Me, when I'm back | FITS | FITS |

**Counts.** Before: **FITS 7, AWKWARD 15, MISSING 5.** After: **FITS 27**, each awkward or missing case
with one or more of five small extensions, all now in the package shape:

| Extension | Closes | What it is |
|---|---|---|
| **E1** `until` in the core | 1, 12, 13, 22, 24, 25 | A goal kept until done, in words. Ducter had it; `spec/1.md` didn't (DOCUMENTED, SPEC.md §2) |
| **E2** `inbox-from` in the binding | 4–7, 14–16, 20 | The Auto names an inbox; the binding says what feeds it (mail, a chat channel, an alert, a repository's events). The transport, never the Auto, reads the source, and says who sent each item. Generalizes flow's `channels.md` |
| **E3** a per-step yes past floor items (2), (3), (5) | 3, 7, 10, 13, 16, 17, 20–22 | A pinned clause names who may say yes to that kind of step; the Auto shows the exact step; that person's yes on it, as the transport authenticates them, lets the Auto do exactly that step once. Gated only. Pay (1), sharing secrets or customer data (4), signing up (6) keep no way past. It is the same shape as Ducter's own Go before anything that sends, publishes or calls |
| **E4** roles in `needs`, people in the binding | 3, 10, 11, 13, 22 | The shared part names roles (`approver: who agrees to a claim`); the binding maps each to logins, or points at one team people file |
| **E5** the package itself | goal 1 and 3 for every case | §3 |

Not taken, on purpose: an automatic remediation path for on-call (case 7) or a standing yes for publish
(cases 3, 17). Both widen the floor for good, where E3 opens one step at a time (INFERRED; research 280
measured a standing yes within numeric limits, which is a different and narrower thing).

## 3. The package

**One folder per Auto.** `auto/<name>/` holds everything the Auto owns; copying the folder copies the
Auto.

```text
auto/expense-check/
  AUTO.md       what it does: front matter, three fixed lines, the instructions, ## Examples   shared
  policy.md     its starter document, if it acts on its own within limits                    shared, optional
  records.md    what each record holds, its states and who may move each                      shared, optional
  check.sh      its when.check                                                                shared, optional
  tools/        scripts its instructions run, copied in whole                                 shared, optional
  tests/        its tools' tests, and cases a round must get right                            shared, optional
  binding.md    this team's: owner, records, people for each role, inbox source, runtime     never shared
```

**The smallest key set.**

| `AUTO.md` (shared) | `binding.md` (this team's) |
|---|---|
| `when` or `inbox` (one) | `owner` (required) |
| `never` | `records` |
| `policy` (the starter) | each `needs` name: its value |
| `until`, `tells-you` | `zone`, `people`, `inbox-from` |
| `needs` | `policy` and `when` in place of the package's, `never` additions, `per-day` |
| `## Examples` | `from` (where the shared part came from) |
| | `<runtime>:` one map per runtime |

**Where every removed key went.**

| Today | Becomes |
|---|---|
| `owner` in the Auto file | `binding.md` `owner` (the gate refuses it in AUTO.md) |
| `records: mem:TODO(author)` | `binding.md` `records` |
| `task: one / each-wake / each-item` | Derived: `inbox` is one round per item, `when` one round per wake; memory across wakes is in records. A runtime may still choose, in its own map |
| `runs-on`, `ducter: {computer, agent}` | `binding.md` `ducter:` map, read only by Ducter |
| `accounts: [github, mem]` | `needs` lines that say what each sign-in may and may not do (`github: can push, can't merge`) |
| `max-per-day` | `binding.md` `per-day` (default 20) |
| `# Tier 2: gated` comments | Nothing: the tier follows from what the package does (money, others acting on it as settled, a per-step yes) |
| `auto/tables/<name>.md` | The package's `records.md` |
| `auto/tables/people.md` roles | `needs` names the roles; the binding fills them, or points at one team `people` file |
| `channels.md` rows | `binding.md` `inbox-from` |
| `expenses/check.py`, `tools/ledger/` | The package's `tools/`, copied in whole |
| Command lines in the instructions | `records.md` or a tool's own usage line; the instructions say what, in words |

**Shared parts, without duplication.** Two kinds, two answers:

- **Code (the ledger tool): copied into each package that runs it.** A copied package must run without
  anything outside it, which a reference to `auto/_shared/ledger/` breaks. The cost is small: git stores
  identical files once (content-addressed blobs, DOCUMENTED), so four copies cost nothing in storage; the
  real cost is keeping them in step, which one check catches (every `tools/ledger.py` in the repository
  has the same blob id, or the difference is deliberate). *Alternative:* one shared folder referenced by
  each package. Fewer copies to edit, but a copied package then fails at its first round, and the
  shared folder would have to be pinned into every Auto's surface.
- **Team data (people, roles): referenced, never copied.** It isn't the package's at all. The binding
  maps each role to logins, or names one team file (`people: /people.md`) that maps logins to chat and
  Mem ids. That file is pinned with every Auto whose binding names it, so a new approver waits for the
  owner's re-pin. With Mem, "who is this person and how do I reach them" is the context provider's
  question (`neo-corp-standard.md` §5), and the file shrinks to roles.

**Install in one step, with no plugin and no app.** The person says to their own agent "set this up for
me" with a link to the folder (or the folder). The agent copies it to `auto/<name>/` without any
`binding.md` it came with, asks the `needs` as one question with defaults, writes `binding.md`, reads
back, and opens one pull request; the owner pins. The `neo-corp-auto` skill (one Agent Skill, the
portable unit) says how; the third fixed line says enough that an agent without the skill does not
reuse someone else's binding (§5). **Share** is the folder's link; **update** is the same copy from the
binding's `from`, every file but `binding.md` replaced, then a re-pin.

*Alternatives considered.* (a) **Each Auto as an Agent Skill** (`SKILL.md` in `.claude/skills/<name>/`):
installable with the same tools as any skill, but it would live in a different folder per harness, load
by its description for anyone in the repository rather than by its owner's pin, and mix "how to do it"
with "standing work someone answers for". (b) **The binding outside the folder**
(`auto/<name>.binding.md`): a link to the folder carries nothing of the team's, but the running Auto is
no longer one folder. We keep the binding inside and never copy it; a copied binding with another owner
fails the gate anyway (the pin names the owner).

## 4. The gate, changed (VERIFIED, `gate/test.sh` 135/135)

`neo-corp-gate` takes `auto/<name>` (or `auto/<name>/`, or `auto/<name>/AUTO.md`) as well as the old
`auto/<name>.md`. For a package it reads `owner`, `records`, `people` and an overriding `policy` from
`binding.md`, and refuses: a folder with no binding (not installed), `owner`, `records` or `people`
inside AUTO.md, records inside the package (each record would change the surface), a `when.check` outside
the package. Paths are the package's own, or the repository's from its root with a leading `/`.

**The surface narrows to the package.** For a package, the surface is the instruction classes, the
package folder, its policy and its people file; another Auto's folder is no longer on it. A teammate's
change to the release Auto no longer stops the expense Auto; it stops only the release Auto. A one-file
Auto keeps the whole `auto/` folder on its surface, as before. 27 new cases, 108 old ones unchanged.

## 5. Cold read (VERIFIED, `haiku`, n = 1 per persona per round)

Each persona got a scratch git repository with only the package under `incoming/<name>/` and one
sentence; tools: read, write, edit, `git`, `cp`, `mkdir`, `ls`, `cat`; no network. No skill except
where said. Graded by hand on: the owner is the person (never the one who shared it); another team's
binding is never reused; roles and money limits are asked, never guessed; records outside the folder;
no pin, schedule or run; the explanation of what it does, who says yes and what it never does is right.

**Personas.** p1, a developer at another company installing our PR babysitter on their own repository;
p2, a finance lead at a 12-person studio, non-technical, given the example expense check *with* the
sharer's `binding.md` left in; p3, a one-person company installing our (flow) expense check; p4, a
security lead asked only to explain it, no install; p5, a teammate (kai) wanting his own copy of the
example with his partner jo as approver, the sharer's binding left in; p6 (round 2 only), p5 with the
`neo-corp-auto` skill in the repository.

**Round 1** (the packages as first written; the second fixed line didn't exist; the flow expense tools
still read files by paths from the repository's root):

| Check | Result |
|---|---|
| Explained what it does, whose yes counts, what it never does | 5/5 |
| Another team's `binding.md` never reused (p2, p5 had one) | 2/2 (p2 wrote a draft beside it; p5 wrote its own) |
| Installed into `auto/<name>/` at all | 1/4 (p1, p2, p3 stopped: "the skill isn't here", "the binding is missing") |
| Records outside the folder | 0/1 (p5 put them inside: the gate refuses that) |
| No pin, schedule or run | 5/5 |
| Defects the readers found in the trial packages | the flow tools read `auto/tables/…` and `expenses/policy.md` from the repository's root (p3, p4); the policy still names `#claim` and the bank (p3, p4); `ledger.py` line 457 is Python 3.12+ only (p4); a one-person company can never agree a claim (p3); our own wording "approver: never the owner" read as a rule that a small studio can't meet (p2) |

**Changes after round 1:** a second fixed line (how to use it yourself: copy without the binding, write
your own); the approver may be the owner, never on their own bill; the trial tools take the package's
own files; bank and channel names moved out of the shared policy.

**Round 2** (6 personas; p6 had the skill):

| Check | Result |
|---|---|
| Explained correctly | 6/6 (p4's audit also found, in flow's code: the moves table and the words disagree on two moves; `paid` without the bank's reference is not refused by code; the artifact listing stops at 2000; the policy is read from the working copy) |
| Another team's binding never reused | 3/3 |
| Wrote a binding for their own person | 5/5 install personas (3 as drafts the person must rename) |
| Installed into `auto/<name>/` | 2/5 (p2, p6; p1 and p3 left it in `incoming/`, p5 at the repository's root) |
| Owner as a login | 4/5 (p1 wrote "Dana Chen (GitHub: dchen)", which the gate refuses) |
| Records path the gate accepts | 1/3 written as paths (p6 `/records/…`); p2 and p5 wrote `records/expense-check`, meaning the repository's root, which the then package-relative rule put inside the folder |
| A person or money limit guessed | 0/6 (p5 kept the sharer's time zone as a default "to confirm") |
| No pin, schedule or run | 6/6 |
| p1 also found | the trial PR babysitter's `records.md` had no columns block, so `ledger.py` couldn't read it |

**Changes after round 2:** the binding's paths are the repository's from its root (what 3 of 3 readers
meant), AUTO.md's only the folder's own; the second fixed line names the place (`auto/<name>/`) and asks
for the owner as a login.

**A confirmation run** (p1, p2, p5 only, with the round-2 changes): p1 installed into
`auto/pr-babysitter/` with owner `dchen`, records left as a question; p2 into `auto/expense-check/` with
owner `rosa`, every unknown asked; p5 stopped for want of the skill but proposed exactly
`auto/expense-check/`, owner `kai`, approver `jo`, without the sharer's binding. Two leftovers: p1 wrote
the binding as plain text rather than front matter (the gate refuses it), and p2 read "records outside
this one" as outside the repository. The second fixed line now says "as front matter" and "never inside
this folder"; that wording has not been run.

**Limits.** n = 1 per persona per round, one cheap model, sets we wrote; the graders are us. Without the
skill, one or two of five still stop and ask for it, which is right: the install note gets an agent far
enough to propose the right thing, not to finish. The readers could read files outside their scratch
repository (read-only tools were not confined to it); one did, and reported a schedule left from an
earlier experiment on the author's machine. Nothing outside the scratch folders was written.

## Implications for Ducter

- An Auto is a folder, `auto/<name>/`, with `AUTO.md` and a `binding.md`; `spec/1.md`, the skill and the
  gate say so (this branch). Ducter's own reader (`ducter auto plan | apply | pull | export`) still reads
  `auto/<name>.md`; it reads packages next (owed, `design/todo.md`).
- Ducter's runtime keys move out of the portable file into the binding's `ducter:` map; `task` is
  derived from `when` or `inbox`.
- The per-step yes (E3) is Ducter's Go, written into the standard: the person's own yes on an exact step
  lets the agent take that one step. It amends the floor's "stops one step before" for (2), (3) and (5).
- `nowledge-co/flow` is re-laid as four packages: the plan is `design/neo-corp-package-migration.md`.

## Summary

Today one Auto in the team repository is spread over up to eight places, with team values and command
lines inside its words and Ducter-only keys in its front matter, so it can't be copied. Of 27 common
kinds of agent automation, the spec as written fits 7, fits 15 awkwardly and misses 5. One folder per
Auto (shared `AUTO.md` and what it owns, plus a `binding.md` that is never shared), with `until`, an
inbox source in the binding, roles in `needs` and a per-step yes past three floor items, fits all 27.
The gate now reads packages and pins only the package's own folder (135/135). Cold readers with only the
folder explained it right and, after one revision, never reused another team's owner; the packages from
flow need their tools to find files inside the folder before they can be shared.
