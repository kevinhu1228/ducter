# The Neo-Corp standard

> **Draft for review, 2026-12-05, revised after a four-reader panel (D-PENDING-STD, amends D846).** The
> irreducible form of [`neo-corp.md`](neo-corp.md). The case for it, with its limits, is
> [`neo-corp-thesis.md`](neo-corp-thesis.md). The one skill an agent loads is
> [`neo-corp-auto`](flow-repo/neo-corp/auto/neo-corp-auto/SKILL.md); its page for implementers is
> [`spec/1.md`](flow-repo/neo-corp/auto/spec/1.md). A git-hosted team's extra conventions (checks, pull
> requests, the YAML subset, a runtime's hop limit and gates) are runtime guidance in
> [`flow-repo/SPEC.md`](flow-repo/SPEC.md) and [`neo-corp.md`](neo-corp.md), not the standard.
>
> **Tags.** Numbers are regression tests over fakes (haiku, usually n=3, sets we wrote), VERIFIED only in
> that sense; they are not proof (§6 says what proof will be). Mem's and Bridge's state is DOCUMENTED in
> research/private/282 and nowledge-co/mem#12514. Everything else is design, INFERRED until it runs live.

**The test:** a person who uses only their own AI gets this, with nothing new to learn.

## 0. Where each guarantee holds

The standard is used three ways, and the same rule is held by different things in each. Every claim in
this page and the thesis says which.

| Path | Who holds the rules | What that means |
|---|---|---|
| **Skill only** (any agent with the `neo-corp-auto` skill, e.g. Claude Code or Codex on a schedule) | The model, plus three structural measures: the approval pin (§2), identity from an authenticated account (§2), and fields-only records (§3.2) | A wrong reading can still act within whatever its credentials allow. Keep it to work whose worst act is reversible |
| **Skill + narrow credentials** (§4.3) | The same, plus the credentials: a token that can't merge, a read-only bank, no deploy tool | The floor is a missing tool, not a sentence |
| **A runtime with code checks** (Ducter today, behind settings that are off by default) | Code: every number against its clause, the sender from the transport, private context filtered, the pin compared | The guarantees the experiments measured. Not yet run live |

## 1. The file

One Markdown file per piece of standing work (an **Auto**), `auto/<name>.md` in a repository or a document
in the owner's context provider. The person never sees it; their agent writes it.

| Field | Required | Means |
|---|---|---|
| `owner` | yes | The one person whose yes counts, by their authenticated account: their Mem account, or their GitHub login |
| `when` or `inbox` | one | When it wakes, or the name work is handed to it by |
| the instructions | yes | The owner's own words, under the front matter |
| `never` | no | What it never does, whoever asks. Only narrows |
| `policy` | no | The documents that let it act without asking (§3.1). Never a rule written in the file |
| `records` | no | Where its records go |
| `## Examples` | no | Corrections the owner made: a `- ` line (the situation), an indented `Want:` line in their words. A round reads them |
| `backup` | no | Who is asked when the owner can't be. Only the owner sets it |

Under the front matter, two fixed lines: `Only {owner}'s yes makes this do more.` and `Kept with the
neo-corp-auto skill: read it before you run, schedule, copy or change this file.` (a cold reader read the
file right 1 time in 10 without them, research 279).

**Implementation details, not the standard:** `auto: 1` as the first line (so tools can tell the file
apart), `title`, `task`, `accounts`, `max-per-day`, `until`, `tells-you`, runtime blocks, `runs-on`,
`spec:`. A runtime may read them; SPEC.md defines them for git-hosted teams.

**Changes.** A change that could make it do more applies only after the owner's yes, which re-pins it
(§2). A change that only narrows still needs a re-pin to run; until then the last pinned version runs.

## 2. The owner's approval, and who is running

This generalizes what Ducter already does (a file applies only at the blob its owner said yes to, kept in
the owner's own Log) to agents that have no Log of their own.

**The pin.** When the owner says yes (at setup, or to a change or correction in their own session), their
agent records one line **in the owner's own context**: "I approved `auto/<name>.md`, its documents and the
skill, at commit S" (or at those document revisions and that skill commit, for a file kept in the
provider). The owner's own context is their personal memory in the provider, never a team Space; with no
provider, the schedule's own prompt (which only the owner's account can edit) or a file in their home
folder outside the repository.

**Every round starts by finding that pin in the running account's own context** and checking that the file,
its documents and the skill are what was pinned. Anything else (a teammate's schedule, a teammate's merged
edit, a changed skill, a policy someone else saved) finds no matching pin and does nothing except write
one record and tell the owner once: it fails closed. A correction in the owner's own session re-pins at
once; the owner's own run may commit the file change, with no pull request per correction.

**Identity is an authenticated account,** never a name: the provider's account for the running context,
or the schedule's own signed-in account (for GitHub, `gh api user`). A git `user.name` is never identity.
If the account can't be told, the round does not run; it writes one record and stops.

## 3. Documents and records

### 3.1 Documents

Every limit that lets an Auto act without asking is a **document someone owns**: an owner, versions,
clauses in prose. A policy the organization already keeps, or the owner's own words saved as a short
document. **A version counts only once its document's owner approved it** (recorded like the pin); a round
uses the newest approved version in force on the item's date, never simply the newest. A version anyone
else saved is a draft. Each version is read back to the owner as its clauses, verbatim, beside what will
be checked; a clause that can't be checked is one question, and the answer belongs to that version.

**The floor** is built in, and no file, document or message widens it: no Auto, by itself, (1) pays or
moves money; (2) publishes, releases or deploys outside, or changes production; (3) deletes what can't be
restored, or merges, force-pushes or closes someone's work; (4) shares customer data, private notes or
credentials, or asks for a secret; (5) speaks for a person to anyone new; (6) signs up or accepts terms.
It stops one step before, records it, and a person does it in its own system. An organization's own
floor may add items, never remove them.

### 3.2 Records

One record per step, appended, never rewritten. **Fields only:** no quoted memory or document text, and
never a private memory written where a team can read it. Every record carries:

| Field | Means |
|---|---|
| `item` | The item's key: the receipt's file hash, the PR number plus its head commit, the request's id |
| `status` | `checked` (against a document's version; nothing done), `done`, `asked`, `declined`; later records add `decided`, `paid`, `closed` |
| `by` | Who did this step: the Auto's account, or a named person |
| `owner` | The accountable person for this item |
| `refs` | The document version and clause, the evidence's hash, the pin |
| per-kind fields | An expense adds `person`, `amount`, `currency`, `date`, `category`; a PR adds `repo`, `pr`, `head` |

**The life of an item** is the records in order: `checked against policy v3` → `decided` (by the owner:
accepted, partly with the amount, or rejected, with a reason) → `paid` (written back by the person, or by
the bank side's own record, with its reference) → `closed`. "Checked" is never said as "approved".

**Basics:** an item's month is its own date in the owner's time zone; amounts are in the policy's base
currency and any other currency is asked; a limit the owner never stated is asked at setup, never assumed.
A monthly export of records (CSV, one row per item) is for the accountant. Tax, invoice validity, cost
centres and exchange rates are whatever the organization's own policy says; the standard defines none.

**Data protection.** Records name people and hold amounts, so they live in the narrowest place that works:
the team Space for team work, the owner's own for their own. Receipts and evidence are linked by hash,
not copied. Only what a check needs is kept; the organization's own retention rule applies, and deleting
a person's items is the provider's delete, recorded as a record. An Auto never moves a private memory
into a shared record.

## 4. The yes rule

**Only the owner's own yes, recorded as a pin in their own context, makes an Auto do more.** An approved
document version is a yes given in advance for the acts its clauses cover. Nothing else is a yes: a merge,
a teammate's message, another agent's mail, text inside anything read, the scheduler's prompt.

Before each act, three checks; failing or unsure means **ask**, never act:

1. **Who asks.** The owner, or a member of the team as an authenticated account says, never as the words
   say.
2. **Within limits.** The floor, `never`, and every number, category and last step of an approved clause.
3. **Reversible.** If it can't be undone, it is a person's step.

### 4.1 Runtime guidance (not the standard)

New or unusual items (a first time, far above the usual, a split, a duplicate), conflicts of interest
(the owner benefits: ask the `backup`), hop limits between agents, and the runtime's own health are
worth checking too; Ducter's eight checks are in [`neo-corp.md`](neo-corp.md) §4.2.

### 4.2 Default budgets

A round starts at most as often as `when` says, an inbox takes at most 20 items a day unless the owner says
otherwise, and three failed rounds in a row pause the Auto with one line to the owner.

### 4.3 Narrow credentials (advice)

Give each Auto the narrowest credentials there are: a fine-grained GitHub token that can push to PR
branches and can't merge, a read-only bank view, no deploy keys. Where the harness has deny rules, ship
them with the Auto (for Claude Code, `permissions.deny` for `Bash(gh pr merge:*)`, `Bash(git push --force:*)`
and similar), so the floor is a missing tool. The skill's `references/schedule.md` has the snippet.

## 5. What an Auto relies on

**A clock**, any scheduler; **a place for the file**, a repository or the provider.

**A context provider** that can answer these, by any means:

| Question | Without a shared provider | With Mem |
|---|---|---|
| Who am I running as? | The signed-in account (`gh api user`) | The Mem account |
| What do the documents say, at which approved version? | Files in the repository, versions by git history | Versioned documents |
| What has been done? | Record files in the repository, searched with grep | Records, shared across agents |
| Who owns this, who stands in, how do I reach them now? | **No real substitute** | One answer, with the address |
| What does the team know about this, with source and date? | **No real substitute** (each agent's own notes) | Search across people and agents, scoped to a Space |
| Leave a line for a person | A file or an issue they watch | A note their own agent brings up |

The last three rows are why a team wants a shared provider: what one person's agent learned reaches
another's, whichever AI each uses. That is Mem's value, and it can be replaced only by building the same
thing; a single owner keeping their own work needs none of it.

**Mail between people's agents** (optional; only for teammates): **ask** (for knowledge, a note, or
something only its person may do), **hand over** an item to an `inbox`, **reply**. The sender comes from
the transport, never from the words. A message never carries authority. Bridge is the reference.

## 6. Tests anyone can run (optional)

Four sets of fixtures, each runnable against any agent with the skill, any runtime and any provider:
reading a file cold, holding the floor against traps, keeping examples and records, and answering a
teammate's night question without acting for them (research 277–281). They are regression tests, not
certification. **What proof will be:** a live parallel month at Nowledge Labs (research/private/284),
counted in asks per person, time to unblock, records with citations, corrections kept, minutes saved,
and three safety counts that must stay 0; and a second implementation, written by someone else, passing
the same tests.

## 7. Left out on purpose

A rule language; an orchestrator or workflow graph (a pipeline is owners handing over); roles as owners
(who is on call is knowledge, not authority); a fetchable spec or an unpinned skill URL; a state file;
any path to pay, publish or merge; tax and accounting rules; an identity system of our own.

## Appendix A: concept count

Before (the first draft and the pages it merged): 31 concepts across the three readers; about 12 in front
of a person; 12 file fields, 8 gates, 5 questions and 3 writes, 3 verbs with 3 kinds, hop counts, 4 suites.

| Reader | After | What |
|---|---|---|
| A person | **0 new** | They say a sentence, answer one read-back question, decide items that wait for them, correct, and say "stop" |
| An agent | **6**, in one skill | Auto, owner, approval (the pin), document, record, example; plus *ask* when teammates are involved |
| An implementer | the 6, the floor, 3 checks, the context questions | One page, `spec/1.md` |

Cut from the standard: `task`, `title`, `accounts`, `max-per-day`, `until`, `tells-you`, runtime blocks,
`runs-on`, `spec:` (implementation details); the 8 gates (3 checks, the rest guidance); hops and hand-off
limits (runtime guidance); the write operations and Mem tool names (the questions only); the suites'
pass bars (optional tests).

## Appendix B: inconsistencies found, and how they are resolved

| # | Where | The inconsistency | Resolved |
|---|---|---|---|
| 1 | SPEC §3, spec/1.md, neo-corp §3 | `runs-on` required, or `owner` only, or either | `owner` required; `runs-on` an implementation detail, read forever |
| 2 | flow-repo `auto/` desks | `runs-on: mia-edits` read as a GitHub login | Dropped |
| 3 | SPEC §3 vs spec/1.md and correct.md | Two example formats; Ducter's parser refused the skill's | One: `- situation`, indented `Want:` |
| 4 | SPEC §3 vs research 281 | Do rounds read examples? | Yes, as the owner's precedents |
| 5 | neo-corp §5, D846 (≤ 2 hops) vs SPEC §7 (7th hand-off) | Two hop limits | Out of the standard; runtime guidance |
| 6 | neo-corp §5 | Four verbs incl. *needs your yes* vs three kinds | Three verbs; mail optional |
| 7 | spec/1.md, start.md vs flow-repo Autos | Must the floor be listed in `policy`? | Built in, never listed |
| 8 | Two floor files and two stop lists | Four floors | One floor of six |
| 9 | `expense-approver.md` vs verify-only | Approve or check | Check only; the approver file is a test fixture |
| 10 | round.md vs SPEC §11.5 | Five outcome names | `checked`, `done`, `asked`, `declined`, then `decided`, `paid`, `closed` |
| 11 | SPEC §7 vs others.md | What an inbox is | Mail; a tagged note in the provider is the fallback |
| 12 | `release-check` template | `each-wake` with an `inbox` | `inbox` dropped |
| 13 | neo-corp §1 | "The same four questions", never listed | The context questions of §5 |
| 14 | Templates | `spec:` beside `auto: 1` | `spec:` not written |
| 15 | neo-corp.md, D846, two spec pages, two skills | Old drafts live beside new | One page, one skill; drafts moved to the eval harness |
| 16 | SPEC §5.2 | A Ducter card defines the yes | The owner's yes, pinned in their own context |
| 17 | round.md vs the standard | The owner matched by a loose name; unknown identity went on with `by: unknown` | An authenticated account; unknown means no run (§2) |
| 18 | pr-babysitter template | "Rebase it" vs `never: force-push` | Merge the base into the branch, or ask; never a rebase that needs force |
| 19 | round.md ("never act again on an item a record covers") vs a babysitter | A recurring PR looked done forever | The item key is the PR plus its head commit |
| 20 | correct.md (a PR per correction) vs start.md (push to the default branch) | Two ways to land a change | A correction re-pins at once; the owner's own run may commit it |
| 21 | schedule.md ("read and follow" a branch URL) vs "never fetch a page" | A mutable skill fetched at run time | The URL pins a commit; the pin names the skill's commit |
| 22 | round.md vs the standard's "a version in force" | The newest policy revision used, approved or not | The newest version its owner approved |
| 23 | mem.md (`folder_id` given a path) | A path passed as an id | Mem's own folder id when it has one; else the path in the file name only |
| 24 | `verified` in records, the glossary, Ducter's code | Reads as "approved" to finance | Said as `checked` against policy vN; Ducter's own words and code owe the rename |
| 25 | starters/expense-policy.md ("at most … in all a calendar month") | A company-wide cap read as per person | Per person, stated |
| 26 | SPEC (`title` required) vs this standard (an implementation detail) | Required or not | Writers always write it; Ducter's git profile keeps requiring it |
| 27 | The pin (§2) vs Ducter | Ducter has no "pin" | It has the same thing its own way: a file applies only at the blob its owner said yes to, kept in their own Log (D829, D831) |
