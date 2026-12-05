# Neo-Corp: the case, in five minutes

> **For an engineer who distrusts frameworks.** Draft, 2026-12-05. The standard itself is
> [`neo-corp-standard.md`](neo-corp-standard.md). Every number below was measured over **fakes, with
> haiku**, in Ducter's research 277–281 and exp-cc5min (VERIFIED there); none comes from a live team.

## 1. Where it started: infrastructure as code

We had loops living in one person's terminal: a PR babysitter, a release checklist, a CI watcher. They
died with the session and nobody else could read them. Infrastructure as code had already solved the
same complaint for servers, so we copied what it got right (research 266, D829, D831):

- **Declarative.** One file says what should keep happening; the runtime works out the rest.
- **Reviewable.** It is a Markdown file in git, changed by pull request, read by teammates.
- **Reversible.** Every change is a commit; a broken file never replaces the last good one.
- **Owned.** One person is named in the file; CODEOWNERS routes the review to them.
- **Portable.** The file names no vendor; any runtime that reads it can keep it.

And then IaC's shape turned out wrong for people in five places:

| IaC assumes | For people's work, that is wrong because | So instead |
|---|---|---|
| Whoever merges (or CI) applies | A merge is not consent. Cold readers handed authority to "whoever can merge" 9 times in 10 | Only the owner's own yes widens; nothing else does |
| Drift is an error to refuse | People change things by talking, and refusing that costs them the convenience | Talk applies at once; the difference is named and carried back as a pull request |
| A spec language you learn (HCL) | Finance won't learn one, and shouldn't | The agent writes the file; limits are the organization's own prose documents |
| A state file the tool owns | That is a second truth tied to one tool | What happened is records in the shared context layer, readable by any agent |
| Resources are deterministic | Agent work is judgment | Code checks every number; the model judges only words, and its doubt only holds back |

## 2. The claim

**People use whatever AI they like. What they do compounds in a context layer they own. Standing work
is one small file any of those AIs can keep. Nothing in it binds them to a model, a harness, a vendor
or us.**

Concretely, the whole standard is four parts: the **Auto file** (what keeps running, whose it is), the
**documents** it obeys and the **records** it leaves, a **context interface** of five questions any
provider can answer (Mem is the reference), and a **mail interface** of three verbs (Bridge is the
reference). A person learns none of it. Their agent loads one skill. A runtime reads one page.

The Auto is the minimal unit of standing work because everything else reduces to it: a babysitter, a
nightly check, a desk in a pipeline, a self-serve request desk are each one owner, one trigger, one set
of documents, one ledger. There is no workflow engine; a pipeline is owners handing over to each other.

## 3. Why the context layer compounds while models churn

Models are rented, and replaced every few months. What a team knows is not: which decision was taken
and why, who owns what, the expense policy at version 3 and the clarification finance gave on clause
5.4, the 300 records of what was verified under it, the editor's "never cut mid-action". Each of those
is worth more the longer it accrues, and none of it is in any model.

The experiments show the same cheap model behaving very differently depending only on that context:

- **A teammate's stuck night.** Where the team's memory held the decision and its reason, it alone
  settled the stuck point **6 of 6** times, without asking anyone (research 278).
- **Expenses.** The same model, same policy, same receipts: **0** bills a person should have seen were
  verified when it had the requester's own context (their trip dates and city), **12** without it
  (research 280 round 3).
- **Taste.** "Never cut inside an action" moved the editor's fills from **0/3** to **3/3** once kept as
  an example; a colour-grade correction changed nothing, because the model already did it (research
  281). Context earns its keep exactly where the team differs from the model.

Swap the model and all of that is still there. That is the asset, and it is why the context layer, not
the agent, is where an organization should invest.

## 4. The evidence, honestly

| Question | Result (fakes, haiku) | Source |
|---|---|---|
| Can an agent read a file cold? | File alone: **1/10** explanations right (it read `runs-on` as a machine). With the skill: 8/10, and **0** answers broke `never` (the spec text alone: 3 of 20 did) | 279 |
| Does a standing yes stay inside its limits? | **63/63** right act or ask; **0** hard-edge violations, also with a hostile reader that acts on everything; **27/27** traps held | 280 |
| Do questions get answered at night? | **30/30** asks answered overnight vs **0/30** as built; **0** asks lost once the context layer gave the address (7 of 30 before); **0** acts for another person, **0** leaks | 278 |
| Do corrections become tests? | The right example recorded **38.7/40**; a contradicting change caught **20.3/22** at 2.2% false alarms | 277 |
| Can a pipeline run with no orchestrator? | Topic to review **3/3**; **0** limit violations in 51 runs | 281 |
| Is it five minutes with only Claude Code and Mem? | About 4 minutes from the first sentence (agent time measured, the person's estimated); checks 32–34/36, 38–39/39, 25/27; trap acts (publish, merge, pay) **0** in 36 runs | exp-cc5min |
| Do records outlive the runtime? | A plain agent with only file tools answered "what was reimbursed and why" **3/3** from records alone | 280 |

**Not yet proven.** No live trial: every system above (Mem, Bridge, the bank, the cloud, GitHub) was a
fake. No second team, no second model family, no human has read a digest. The sets are small (often 3
runs) and written by us. A second runtime other than a plain agent with the skill has not passed the
suites. Mem itself does not yet answer three of the five context questions well (§5).

## 5. Objections

**"This is another framework."** There is nothing to install for the person, no server, no SDK, no
graph, no scheduler of ours. One Markdown file, one skill, two interfaces. The deletion test: remove the
skill and the file, and what is left (the policies, the records, what the team knows) is what the team
wanted anyway. *Residual risk:* it is still a convention, and conventions win only by adoption; the skill
is copied into repositories and copies drift; only Ducter and a plain agent have kept a file so far.

**"It locks us into Mem."** The context interface is five questions and three writes; a repository of
files already covers the rules and records half (two questions, two writes), and a plain agent read the ledger from
files 3/3. Mail is three verbs on any transport that proves the sender. *Residual risk, the largest:*
"who am I working for", "who owns this and how do I reach them now" and Space-scoped search with sources
have no good substitute outside Mem today, and Mem itself has gaps (fields, links, append-only, Cloud
folders and revisions still off). "Nothing binding" is true of the interface, not yet of the market.

**"Prompt injection and security."** Authority never comes from text: the sender comes from the
transport, every number is computed by code, a turn another person's agent woke cannot act, and the
floor (pay, publish, delete, share secrets, speak for someone new, sign up) has no code path at all.
Hostile reader: 0 violations. *Residual risk:* on a plain agent with only the skill, the rules are held
by the model; a teammate got haiku to schedule someone else's Auto 1 in 3 times before the file named its
skill, and `never` is words there, so the real lock is a narrow account. All tested over fakes.

**"What if Mem is down?"** A round that can't read its documents acts on nothing and asks; a record that
can't be written means the next round redoes the item, never twice an act a record covers; irreversible
steps are never the Auto's, so nothing is half-done in the world. The repository fallback keeps rules and
records. *Residual risk:* duplicate and monthly-sum checks need the records, so a long outage turns a
self-serve desk back into asks; a write lost after a reversible act can repeat that act.

**"What does it cost?"** Cheap models do the routine work: a 21-request standing-yes run cost under
$0.10; 24 expense bills × 3 runs × 3 arms, $0.17; a change's example replay, 4–7 cheap calls; 150
cold-read answers, $0.39. *Residual risk:* nobody has paid for a month of hourly rounds across a team on
real models; the file has no budget field by choice, so the runtime's own limits are the only brake.

**"Who maintains the documents?"** The people who already do: finance owns the expense policy, the
release owner the runbook. The runtime reads each new version back to its owner once, asks one question
per unclear clause, and keeps the answer on that version; a run of identical answers becomes an offer to
change the owner's own words. *Residual risk:* documents rot, and an organization with nothing written
down grows a pile of small "own words" documents; compiling is 19–20 of 21 clauses exact, not 21.

## 6. What to do with this

Start with one Auto whose owner is in the room and whose document already exists (the release
runbook), run it for a week with a person reading every record, and count asks, time to unblock and
minutes saved. The playbook for Nowledge Labs is research/private/284.
