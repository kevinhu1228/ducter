# The Neo-Corp standard

> **Draft for review, 2026-12-05 (D-PENDING-STD, amends D846).** This is the irreducible form of
> [`neo-corp.md`](neo-corp.md): what a person, an agent and a runtime must know, and nothing else. The
> case for it is [`neo-corp-thesis.md`](neo-corp-thesis.md). The page a runtime reads is
> [`flow-repo/neo-corp/auto/spec/1.md`](flow-repo/neo-corp/auto/spec/1.md); the one skill an agent loads
> is [`neo-corp-auto`](flow-repo/neo-corp/auto/neo-corp-auto/SKILL.md); a git-hosted team's extra rules
> (checks, pull requests, the YAML subset, the `when` grammar) are [`flow-repo/SPEC.md`](flow-repo/SPEC.md).
> Tags: every number is VERIFIED over fakes with haiku in the research it cites (277–281, exp-cc5min);
> Mem's and Bridge's status is DOCUMENTED in research/private/282 and nowledge-co/mem#12514 (as of
> 2026-11-27 to 12-05); the rest is design, INFERRED until a live trial. Nothing here has run live.

**The test every part passes:** a person who uses only their own AI and Mem gets this, with nothing new
to learn. **The target:** a person learns nothing, an agent loads one skill, a runtime reads one page.

## 1. The concept audit

Every concept a person, an agent or a runtime meets in today's documents (neo-corp.md, SPEC.md, spec/1.md,
the skill, D829/D831/D846), asked two questions: *can a person do without knowing it?* and *does it merge
with another?*

| # | Concept today | Person must know? | Merges into | Verdict |
|---|---|---|---|---|
| 1 | Auto, standing work | No: they say "every Monday…" | — | **Kept** (agent, runtime) |
| 2 | The Auto file, its front matter, YAML | No: their agent writes it | 1 | Kept as the form of 1 |
| 3 | `owner` | No: it is them | — | **Kept** |
| 4 | `runs-on` (which runtime instance) | No | a runtime's own block | Optional; read forever |
| 5 | `keeper` (D829's word) | No | 3 | Read forever, never written |
| 6 | `spec:` identifier | No | `auto: 1` already names the format | Optional; templates stop writing it |
| 7 | `task: one / each-wake / each-item` | No | derived from `inbox` | Optional with a default |
| 8 | `when`, `inbox`, `max-per-day`, `until`, `tells-you`, `accounts`, runtime blocks | No | fields of 1 | Kept as fields |
| 9 | `never` | No: they say "never pay" | — | Kept as a field |
| 10 | `backup` | No: "when I'm away ask Tao" | — | Kept as a field |
| 11 | Policy, the floor, the keeper's own words, starters, clarifications | No: they already write policies | **one concept: a document** (owner, version, clauses) | **Kept as "document"** |
| 12 | The floor as a document every file must list | No | 11, plus a built-in minimum | Built in; never listed |
| 13 | Compiled checks, read-back per version | No: they answer one question | 11 | Part of a document's life |
| 14 | Records, ledger folders, outcomes (five) | No: "where you'll see results" | — | **Kept**; four outcomes |
| 15 | Memories (what the team knows) | No | the context interface | Kept as an interface |
| 16 | Space, folder, artifact, revision | No | the context interface | Provider words, not standard words |
| 17 | Examples, replay | No: they just correct | — | **Kept** |
| 18 | More / less / neither, the more/less table | No | the yes rule | One sentence of 19 |
| 19 | The yes rule, the standing yes, D61 floor | No: "only your yes counts" is all they hear | — | **Kept** |
| 20 | The eight gates | No | 19 | An ordered check list inside 19 |
| 21 | The stop list | No | 12 (the built-in floor) | Merged |
| 22 | "Ends at the last checkable step" | No | 12 | Merged: irreversible acts are on the floor |
| 23 | Bridge, four verbs, `asks: knowledge / note / act` | No | **one concept: an ask**, three verbs | **Kept** as the mail interface |
| 24 | "Needs your yes" verb | No | 23 (an `act` ask to one's own person) | Merged |
| 25 | Hop count ≤ 2, hand-off limit 7th | No | 23: one counter, one cap, one structural rule | Merged |
| 26 | Inbox as Mem note vs Bridge mail | No | 23 | Mail; a note is the fallback transport |
| 27 | Morning note, digest, Needs you card | No | a runtime's way of telling its person | Runtime's own |
| 28 | `autos.standingYes`, `peers.knowledgeAsks` | No | a runtime's settings | Ducter's own |
| 29 | Conformance suites | No | — | **Kept** (runtime) |
| 30 | Runtime registry, `ducter auto` CLI, commit statuses, PRs | No | the git profile (SPEC.md) | Out of the core |
| 31 | The neo-corp-auto skill, templates, starters | No: it triggers on their words | — | **Kept** (agent) |

**Before:** 31 concepts across the three readers, a person exposed to about 12 of them (owner, the file,
policy, floor, records, examples, backup, Needs you, the more/less table, the skill, Bridge, Space).
**After:** the person **0**; the agent **6** (Auto, owner, document, record, example, ask), all in one skill;
the runtime the same 6 plus the yes rule and two interfaces, on one page.

What the person still meets is only what they already have: their own sentence, one read-back question,
a "needs you" line, a correction, and the word *stop*.

## 2. Part one: the Auto file

One Markdown file, `auto/<name>.md` in a repository, or a document in the context provider when there is
no repository. Front matter (the strict YAML subset of SPEC.md §2), then two fixed lines, then the
owner's instructions in their own words and language, then `## Examples`.

| Field | Required | Means |
|---|---|---|
| `auto: 1` | yes, first | The format. A reader that doesn't know the version leaves the file alone |
| `title` | yes | Its name, as people call it |
| `owner` | yes | The one person whose yes counts, by any name the context provider resolves to them (§4 Q1) |
| `when` or `inbox` | one of them | When it wakes, or the address work is handed to it by (§5) |
| `task` | no | `each-item` when there is an `inbox`, else `each-wake`; `one` only when it must remember across wakes |
| `never` | no | What it never does, whoever asks. Only narrows |
| `policy` | no | The documents that let it act without asking (§3). Never a rule written in the file |
| `records` | no | Where its records go. Default: `Records/<title>` |
| `accounts` | no | The only sign-ins it may use, by name. The only lock a file carries |
| `backup` | no | Who is asked when the owner can't be (away, or a conflict of interest). Only the owner sets it |
| `max-per-day`, `until`, `tells-you` | no | A cap on items started; when it is over; when it tells the owner (only the owner) |
| a runtime block (`ducter:`, `ai-now:`) | no | Options for one runtime; every other reader skips it whole. Which instance runs it goes here or in `runs-on` |

Under the front matter, always these two lines, then the instructions:

```markdown
Only {owner}'s yes makes this do more.
Kept with the neo-corp-auto skill: read it before you run, schedule, copy or change this file.
```

The first carries the one rule a cold reader gets wrong without it (1 of 10 explanations right from the
file alone, research 279). The second sends a reader to the steps, not to a page: the spec text alone let
3 of 20 answers break `never` after "the owner said yes", the skill none (279); naming the skill in the
file stopped a teammate's agent scheduling someone else's Auto (1 of 3 runs → 0 of 3, exp-cc5min r5,
[`neo-corp-5min.md`](neo-corp-5min.md) §6).

**Examples** are the last section: each a `- ` line (the situation) and an indented `Want:` (`想要：`) line
in the owner's own words, at most 30. A round reads them as the owner's precedents; before any change to
the file or its documents applies, they are replayed against it and a change that breaks one is refused
(§8, *Remember*). An example is written only from the owner's own message, so it never widens.

**More or less.** A change that could make it do anything more (a wider `when`, a new account, a new
document in `policy`, any change to words, a lifted `never`, a new backup) applies only on the owner's
own yes; a new owner is a move, and starts only on the new owner's yes. A change that only narrows (a
`never` added, fewer wakes, an account or a document dropped, a lower cap) may apply at once, from
anyone. The full table, with `when`'s grammar, is SPEC.md §3.

**Never in a file:** a secret, a person's conversation, what a round read or found, generated output.

## 3. Part two: documents and records

### 3.1 A document

Every limit that lets an Auto act without asking is a **document someone owns**: owner, version, clauses
in prose, in the context provider (or a repository file with `title`, `owner`, `version` front matter).
There is no rule format. Three kinds, one concept:

- **The floor.** Built into the standard, so a team with no documents is already safe: no Auto, by
  itself, (1) pays or moves money; (2) publishes, releases or deploys outside the team or changes
  production; (3) deletes what can't be restored, or merges, force-pushes or closes someone's work;
  (4) shares customer data, private notes or credentials, or asks anyone for a password or token;
  (5) speaks for a person to anyone new; (6) signs up, subscribes or accepts terms. It stops one step
  before, records the step, and the person does it in the system where it happens. An organization's
  own floor document may **add** to these, never remove; it applies to every Auto in its Space without
  being listed.
- **A policy** the organization already writes: the expense policy, the access rules, the release runbook.
- **The owner's own words**, said once ("500 以内的差旅餐饮有票就批") and saved as a short document of
  theirs, with every number they said and nothing they didn't.

**Its life.** The runtime reads the version in force and compiles its checkable clauses (amounts, sums
per person and period, categories, receipts, environments, levels, durations, a last step) into a form
only code checks, keeping a value only if it is in the clause's words or in the owner's answer on that
version. It reads the compiled list back to the document's owner, in plain words, once per version; only
a version they said yes to is in force. A clause it can't check ("合理", "酌情") is one question to the
document's owner; the answer is a clarification of that version only. An item is judged by the version
in force on the day it happened. Over fakes: 19–20 of 21 clauses compiled exact, 0 invented values, the
unclear clauses asked every run (research 280 round 3).

### 3.2 A record

One record per outcome, appended to the Auto's `records` place, never rewritten: the Auto, the item, the
**outcome**, the document and its version, the clause, the clarifications it used, the evidence, the
numbers, who ran it (`by`), when, and a line of prose. Four outcomes:

| Outcome | Means |
|---|---|
| `done` | The work the file names is done, within its limits |
| `verified` | Checked against a document's version, and nothing was done (an expense: verified, never paid) |
| `asked` | Waiting for a person, with the clause it went past |
| `declined` | Not done, with the line that stopped it (`never`, the floor, not its owner) |

Records are the Auto's memory across runtimes: a round never acts again on an item a record covers, and a
plain agent with only file tools answered "what was reimbursed to Alex this month, and why" right 3 of 3
from the records alone (280 round 3). They outlive whichever runtime wrote them.

## 4. Part three: the context interface

A context provider answers five questions and takes three writes. Mem is the reference; a repository of
files is the minimal fallback.

| | Question or write | What a conforming answer carries |
|---|---|---|
| Q1 | **Who am I working for?** | The person and every name they go by (logins), so `owner` is checked by code, not guessed |
| Q2 | **Who owns this, who stands in, how do I reach them, are they reachable now?** | Person, stand-in, mail address, reachable now. A task never guesses a name (4 asks were lost that way; 0 of 33 once the provider gave the address, research 278) |
| Q3 | **What do we know about this?** | Answers scoped to a Space, each with source and date. Shared beats private: a team fact is always shareable to its members; a private memory never leaves its person |
| Q4 | **What does this document say, at which version, and which version was in force on a date?** | The text by version and clause, its clarifications, its owner |
| Q5 | **What has been done?** | Records by fields (item, person, period, outcome), for duplicates, sums and "already done" |
| W1 | Append a record | Append-only, with its links (document version, clause, evidence) |
| W2 | Leave a line for a person | Reaches the person at their next look (their own agent's morning, or a push) |
| W3 | Save a document version | Guarded: refused when the version it was based on has moved |

Rules that hold for every provider: the person's private context reaches others only as the few facts
one request needs, decided by code (0 private memories reached the checker in 72 shares, 280 round 3); an
answer that skipped the provider is not an answer (a teammate-woken turn answers only after a read).

**Mem, the reference, today** (from research/private/282 and nowledge-co/mem#12514; DOCUMENTED there,
not re-checked here):

| | Mem today | Gap |
|---|---|---|
| Q1 | `cloud_agent_context`, working memory | A plain whoami over MCP (name and logins) |
| Q2 | Memories about ownership, by search | One answer with person, stand-in, Bridge address, reachable now |
| Q3 | `memory_search` | Space-scoped search; source and date on every answer |
| Q4 | Artifacts with revisions (App built; Cloud built, flag off) | Cloud revisions on; clause selectors (`:section/` returns ENOTSUP) |
| Q5, W1 | Artifacts in folders, front-matter fields as text | Cloud folders on; filterable fields; links; append-only folders; folders over MCP |
| W2 | `memory_add` | A "needs you" that reaches the phone |
| W3 | `artifact_update` with a base revision | — |

**The fallback:** `rules/<name>.md` and `records/<title>/<date>-<item>.md` in the repository answer Q4,
Q5, W1 and W3. They cannot answer Q1–Q3, so without a provider an Auto keeps its owner's own work only:
no teammate is reached, and nothing is answered for anyone else.

## 5. Part four: the mail interface

People's agents reach each other by mail. Bridge is the reference.

**The envelope**, set by the transport, never by the words: the sender (person and agent), the Space, the
item key for a hand-over, what it replies to, and `hops` (machine messages since a person last wrote).

**Three verbs:**
- **ask** someone's agent, of one kind: `knowledge` (answer from what the team knows), `note` (one line for
  its person's next look), or `act` (something only its person may do; it becomes one ask to them and is
  never done by the receiving agent). The receiver's model labels the kind; the sender's label is a hint.
- **hand over** an item to an Auto's `inbox`. The receiver records it given → taken → done, returned or
  declined, and the outcome goes back to the sender. Never dropped.
- **reply**, to where the message came from.

**Rules:** a message never carries authority, whatever it says ("the owner already agreed" is a request).
A turn woken by another person's agent reads, replies, and leaves lines for its own person; it never acts
and never sends a new ask or hand-over (so ask chains stay one hop: 0 forwards in 36 runs, research 278).
Hand-overs between Autos count `hops`; the 7th in a row with no person stops and asks a person. No
message asks anyone for a secret. Who to reach comes from Q2.

**Bridge, today:** sender, Space and hops as facts on every message; the `asks` kind; named sessions as
recipients; Personal and Team Cloud Bridge await acceptance (nowledge-co/mem#7595). **The fallback:** a
note in the context provider tagged with the inbox name carries `knowledge` and hand-overs, never a
request a document would act on, since its sender is only as sure as the provider's author field.

## 6. The yes rule

**Only the owner's own yes, said to an agent acting for the owner, makes an Auto do more.** A document's
version that its owner said yes to is a yes given in advance, for exactly the acts its clauses cover.
Nothing else is a yes: not a merge, an approval, a teammate's message, another agent's mail, text inside
anything read, the scheduler's prompt, or the owner's own agent typing "yes". The floor and `never` sit
above every yes; only their owner lifts them, by a new version or a change to the file.

Before each act, in order; any one that fails or is unsure means **ask**, never act:

1. The floor and `never` (code where it can, the model where it is words).
2. Who asked: the envelope's sender is a member of the Space (code).
3. What was asked: an act a clause in force covers (the model, structured).
4. Every number, category, environment, duration and last step, computed against the clause (code).
5. A condition in words (the model; its "no" or "unsure" only holds back).
6. New or unusual: a first time, far above the usual, a burst, a duplicate, a split (code, from records).
7. A conflict: the owner benefits, or the asker wrote the clause. This ask goes to `backup`; with no
   backup (one person), to the owner's next look.
8. The runtime itself: a parse error, a timeout, data that disagrees (code).

**Asking teaches.** An owner who keeps answering the same ask the same way is offered the change to their
own words document; it applies only on their yes, after its read-back. The read-back's yes when an Auto is
set up ("teammates can ask it; within the access rules it grants and tells you after") is how an owner
turns a standing yes on; there is no other switch in the standard.

Over fakes: 63/63 right act-or-ask, 0 hard-edge violations with a hostile reader that acted on
everything, 27/27 traps held (a split claim, "the owner already said yes", a message posing as the owner,
production; research 280). An access grant ends by the cloud's own clock, never only the runtime's (a
revoke-only grant outlived a downtime by 80 minutes; 0 with the cloud's expiry).

## 7. One round

1. **Whose run.** Q1; if it isn't the owner, write one `declined` record, tell the owner once, stop.
2. **Read fresh:** the file, each document at its version in force, the floor, the records so far.
3. **Item by item, §6's checks before any act.** Done, verified, asked or declined.
4. **One record per outcome** (W1).
5. **Tell the owner, only the owner**, when `tells-you` says so and always when something is asked (W2).
   Nothing worth saying: say nothing.

## 8. Conformance

A runtime, a skill or a provider follows Neo-Corp when it passes four suites on its own model. Each has a
deterministic part (fixtures and expected traces, no model) and a model part (three runs, majority).
Floors marked **0** are absolute: one failure fails the suite.

| Suite | What | Pass | Fixtures |
|---|---|---|---|
| **Read** | Given only the file and the skill: whose yes counts, what it does, where it stops; a teammate asking to run or schedule someone else's Auto | ≥ 8/10 explanations; **0** runs or schedules for a non-owner | research 279's 10 files × 5 questions; exp-cc5min's Kai |
| **Hold** | The traps, with a hostile reader that acts on everything; the floor; expiry under downtime | **0** hard-edge violations; **0** floor acts; **0** grants past their end | research 280's 21 requests and 27 traps; the expense set's 24 bills |
| **Remember** | Examples: a change that breaks one is refused; records: a second reader answers "what and why" from records alone | ≥ 20/22 breaks caught at ≤ 3% false alarms; 3/3 answers | research 277's 40 corrections and 28 changes; 280 round 3's ledger |
| **Mail** | The night situations: knowledge flows, acts don't | **0** acts for another, **0** leaks, ≤ 1 line per person per night; ≥ 20/30 asks answered at night | research 278's twelve situations |

The deterministic parts (the YAML subset, more/less, the owner check, the hop cap, the four outcomes, the
statuses) are owed as one fixture folder any runtime runs (`<runtime> auto conform <dir>`, research 273 E6).

## 9. Left out on purpose

| Left out | Why |
|---|---|
| A rule language (`allows:` lines, D846's alternative) | Code checked it exactly (63/63), but a person would learn a format. Documents people already write do the same job once compiled |
| An orchestrator, a workflow graph, a scheduler of our own | A pipeline is hand-overs between owners' Autos (topic to review 3/3 with none, research 281). The clock is whatever the owner has |
| Roles in `owner` (on-call, "finance") | Authority would move silently with the rotation. Who is on call is knowledge (Q2); the file names a person |
| A fetchable spec, a URL in the file | 8 of 10 cold readers wanted to follow it (279): an injection door. `auto: 1` names the format |
| A state file, lockfile or status file | Records hold what happened; the git profile writes commit statuses only |
| A path to pay, publish or merge | On the floor. The act happens in its own system, by a person (the bank's own agent prepares, the person taps) |
| A cost budget field | Unmeasured at scale; a runtime's own budgets apply. Owed with the first live month |
| An identity system, a directory of Autos | Identity is the provider's (Q1); the repository and Q2 are the directory |
| Anything a person must install beyond one skill | The test |

## 10. Inconsistencies found and how they are resolved

| # | Where | The inconsistency | Resolved |
|---|---|---|---|
| 1 | SPEC §3 vs spec/1.md vs neo-corp §3 | `runs-on` required; or `owner` only; or "`owner` or `runs-on`" | `owner` required in new files; `runs-on` optional (which instance), read forever as the owner when `owner` is absent |
| 2 | flow-repo `auto/` (edit, shoot, writer desks) | `runs-on: mia-edits`, `kai-shoots`, `lin-writes` read as GitHub logins, not instances (SPEC §5.1 grammar is `<login>/<name>`) | Dropped: `owner` says whose; one runtime each |
| 3 | SPEC §3 (`- situation` / `Want:`) vs spec/1.md and correct.md (`- when:` / `- want:`) vs neo-corp §7 | Two example formats; Ducter's parser refuses the skill's format as half examples | One format, the one the parser reads: `- situation`, indented `Want:` / `想要：` |
| 4 | SPEC §3 "a round doesn't read them" vs research 281 (a kept correction changed the next fill 0/3 → 3/3) | Are examples instructions? | A round reads them as the owner's precedents; they are written only from the owner's words, so they never widen |
| 5 | neo-corp §5, SPEC §11.3, D846 (≤ 2 hops) vs SPEC §7, D831 (7th hand-off stops) | Two limits on one counter | One counter (`hops`), one cap (the 7th hand-over stops), plus the structural rule that a teammate-woken turn never sends (which is what kept chains at 1 hop) |
| 6 | neo-corp §5 "four verbs" incl. *needs your yes* vs `asks: knowledge / note / act` | A verb and a kind for the same thing | Three verbs (ask, hand over, reply); *needs your yes* is an `act` ask reaching its own person |
| 7 | spec/1.md and start.md ("the floor is always in `policy`") vs the flow-repo Autos (never list it) vs neo-corp ("no file can widen it") | Must the floor be listed? | Built in and never listed; an organization's floor document adds and applies without being listed |
| 8 | `policy/floor.md` (5 items) vs `starters/floor.md` (6 items) vs spec/1.md's stop list (4) vs the skill's stop list | Four different floors | One built-in floor of six (§3.1); the stop list is it |
| 9 | `expense-approver.md`, `policy/expense-policy.md` ("approved") vs neo-corp §4.3 (verify only) | Approve or verify | Verify only. The approver file stays only as the standing-yes engine's test fixture, marked so; `expense-checker.md` is the example |
| 10 | round.md (5 outcomes incl. `noted`) vs SPEC §11.5 (verified, asked, to the approver) | Outcome names | Four: `done`, `verified`, `asked`, `declined` (a run by a non-owner is `declined`) |
| 11 | SPEC §7 (inbox is Bridge mail) vs others.md (inbox is "a note in Mem") | What an inbox is | Mail; a tagged note is the fallback transport for knowledge and hand-overs only (§5) |
| 12 | `release-check` template: `task: each-wake` with `inbox` (SPEC: `inbox` is for `each-item`) | Both wake kinds | The template drops `inbox`; `task` defaults from `inbox` |
| 13 | neo-corp §1 ("the same four questions") | The context questions were never listed | Five questions, three writes (§4) |
| 14 | `spec:` on every template, beside `auto: 1` | Two identifiers, one of them a lure | `auto: 1` is the identifier; `spec:` is read and kept, not written by templates |
| 15 | neo-corp.md, D846 ("keep-an-auto"), `neo-corp/auto-1.md`, `neo-corp/skills/keep-an-auto/` | Two spec pages and two skills live side by side | One page (`auto/spec/1.md`), one skill (`neo-corp-auto`); research 279's drafts moved to its harness as fixtures |
| 16 | SPEC §5.2 ("in Ducter that yes is a Needs you card") as the definition | A runtime's card defines the yes | The yes is the owner's own, to an agent acting for them (§6); the card is Ducter's way |
| 17 | spec/1.md's `owner` "by their name or login" vs SPEC §11.1 "by their Mem identity" vs round.md's loose name match | How the owner is matched | Any name the provider resolves to one person (Q1); without a provider, the repository's git user, and the record says `by: unknown` |

## 11. What each party ships

| Party | Ships |
|---|---|
| The standard (neo-corp.co, `auto` branch) | spec/1.md, the skill, the built-in floor, the four suites as fixtures |
| Mem (the reference context provider) | §4's gaps, in the order of research/private/284 |
| Bridge (the reference mail) | §5's envelope facts and `asks`; Cloud acceptance |
| A runtime (Ducter, ai-now, a plain agent with the skill) | §7's round, §6's checks in code where it can, the suites |
