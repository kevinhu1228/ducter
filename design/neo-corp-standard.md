# The Neo-Corp standard

> **Draft for review, 2026-12-05, third pass after two panel reviews (D852, amends D846).** The
> case for it, with its limits, is [`neo-corp-thesis.md`](neo-corp-thesis.md). The one skill an agent
> loads is [`neo-corp-auto`](flow-repo/neo-corp/auto/neo-corp-auto/SKILL.md); the page for implementers is
> [`spec/1.md`](flow-repo/neo-corp/auto/spec/1.md); the gate is
> [`gate/neo-corp-gate`](flow-repo/neo-corp/auto/gate/neo-corp-gate); a whole worked example is
> [`example/`](flow-repo/neo-corp/auto/example/README.md). Ducter's own runtime rules (the YAML subset,
> its eight checks, hop limits) are in [`flow-repo/SPEC.md`](flow-repo/SPEC.md) and
> [`neo-corp.md`](neo-corp.md), not here.
>
> **Tags.** Numbers are regression tests over fakes (haiku, usually n=3, sets we wrote), not proof (§6).
> Harness facts are DOCUMENTED in research 285. Everything else is design, INFERRED until it runs live.

**The test:** a person who uses only their own AI gets this, with nothing new to learn.

## 0. Two paths, two tiers

| Path | What stops a round that shouldn't run | Today |
|---|---|---|
| **Gated** | `neo-corp-gate run` checks the owner's pin over everything agents read as instructions, then starts the agent in a fresh worktree of exactly that commit (§2). Code, outside the model, configured where a teammate's commit can't reach | The owner's own scheduler (`neo-corp-gate run auto/x.md -- claude -p …`, or `-- codex exec …`); Ducter; an organization's managed hooks (`neo-corp-gate hook`, exit 2; Claude Code server-managed settings, Codex `requirements.toml`), which check the current checkout and so leave the gap between check and read that `run` closes |
| **Model-checked** | The model's own reading of the skill. A teammate's commit to the skill folder can change those words | Claude Code cloud scheduled tasks; a hook in the repository or in a user's local settings (a committed `disableAllHooks: true` turns user hooks off); CI workflows kept in the repository |

**Tier 1, any path:** an Auto that only reads, drafts, comments, pushes to its owner's own branches, and
writes records. PR babysitting, weekly digests, answering questions while the owner is away.
**Tier 2, gated only:** expense checking and anything payment-adjacent, or anything that writes where
others act on it. The skill does not set up a tier-2 Auto on a model-checked path.

On every path the floor (§3.1) holds by **credentials first** (a token that can't merge, a read-only bank
view), then removed tools, then words (§4.2). Permission patterns on commands are not a boundary.

## 1. The file

`auto/<name>.md` in a repository. The person never sees it; their agent writes it.

| Field | Required | Means |
|---|---|---|
| `owner` | yes | The one person whose yes counts |
| `when` or `inbox` | one | When it wakes (`every`, `on`, `time`, `zone` as an IANA name, and an optional `check`), or the name work is handed to it by |
| the instructions | yes | The owner's own words, under the front matter |
| `never` | no | What it never does, whoever asks. Only narrows |
| `policy` | no | The one document that lets it act without asking (§3.1), on one line: `rules/<name>.md` or `mem:<id>@<revision>` |
| `records` | no | Where its records go, on one line: a repository folder or `mem:<folder>` |
| `## Examples` | no | The owner's corrections: a `- ` line (the situation), an indented `Want:` line in their words |

**`when.check`** (D-PENDING-CHECK) is a condition as code: a script under `auto/` that the runtime runs at
each wake before any model, with a timeout (60 s by default) and no terminal. Exit 0 with stdout starts a
round whose input is that stdout (data, never instructions, at most 64 KB); nothing on stdout, or a
non-zero exit with nothing on stderr, is no round and nothing spent; a failure is told to the owner once
per streak and tried again only at the next wake. `AUTO_CHECK_LAST` carries what the last round-starting
check printed. Its keys are the runtime's environment, as the owner set them. Rounds cost a model call
only when something changed, and any runtime implements it with cron and sh. The script is on the pinned
surface (it must sit in `auto/`), so a changed check runs only after the owner re-pins.

Writers put `auto: 1` first and a `title`; a reader ignores fields it doesn't know. Under the front
matter, two fixed lines: `Only {owner}'s yes makes this do more.` and `Kept with the neo-corp-auto skill:
read it before you run, schedule, copy or change this file.` (cold readers got authority right 1 time in
10 without them, research 279).

## 2. The pin and the gate

**What is pinned** is the *instruction surface*: every path an agent reads as instructions, by class, at
any depth, case-insensitively (`.claude/`, `.agents/`, `.codex/`, `.cursor/`, `.github/copilot*`, every
`CLAUDE.md`, `AGENTS.md` and `GEMINI.md`, `.mcp.json`, `.gitattributes`, `.gitmodules`), the `auto/` folder
(a `when.check` script included: the gate refuses one anywhere else) and the policy. Ordinary code is data, not instructions, and is not pinned. A symlink or submodule in or
above the surface fails closed.

**The pin** is one line, `auto/<name>.md owner=<owner> commit=<sha> surface=<id>`, written by
`neo-corp-gate print` and saved on the owner's yes **outside the repository**: a file only they can write
(`~/.config/neo-corp/pins`), or a variable in their own scheduler or cloud environment.

**It is not identity.** Holding the pin proves only that this account on this machine approved. Anyone who
can write to the owner's home can write a pin. For a team, pair it with the scheduler's own signed-in
account (the owner's own computer, or the owner's own cloud environment).

**The gate** (`gate/neo-corp-gate`, POSIX sh and git, 128 lines; `gate/test.sh` 79 cases, each attack of a
red-team pass among them) refuses with one line on a surface change (naming the paths), no pin, an owner
change, a policy or records line that isn't one plain value, or an unreadable record. `run` then starts the
agent in a fresh detached worktree of exactly the checked commit and removes it afterwards, so nothing
changes between the check and the reads. A round therefore uses **exactly the pinned policy**. A new
version, or any change to the surface, reaches an Auto only when its owner re-pins; until then it stops and
says why once. That is the trade: a teammate's edit halts every gated Auto in the repository instead of
widening one.

On a **model-checked** path the skill can run `neo-corp-gate check` if it is installed, but the model
chooses to; a commit that rewrites the skill can undo that.

**Changes** land the way the repository takes changes (a pull request where the default branch is
protected), and run only after the owner re-pins. A correction in the owner's own session: one commit,
then the new pin.

## 3. Documents and records

### 3.1 Documents

Every limit that lets an Auto act without asking is a **document someone owns**: an owner named at the
top, a version, clauses in prose. A policy the organization already keeps, or the owner's own words saved
as a short document. Each version is read back to the Auto's owner as its clauses, verbatim, before the
pin; a clause that can't be checked is one question. **Who may change a document** is the place's own
permissions (CODEOWNERS and branch protection); the standard adds no approval of its own. Every record
names the document's owner and version, so a reader sees whose rule it was.

**The floor**, which nothing widens: no Auto, by itself, (1) pays or moves money; (2) publishes, releases
or deploys outside, or changes production; (3) deletes what can't be restored, or merges, force-pushes or
closes someone's work; (4) shares customer data, private notes or credentials, or asks for a secret;
(5) speaks for a person to anyone new; (6) signs up or accepts terms. It stops one step before; a person
does the step in its own system.

### 3.2 Records

One record per step, appended, never rewritten, **fields only** (no quoted memory or document text):
`item`, `status`, `by`, `owner` (the accountable person), `refs` (document, its owner and version,
clause, evidence), plus fields per kind. An item's state is its newest valid record.

| Status | Written by | Means |
|---|---|---|
| `checked` | the Auto | Checked against policy vN; nothing done. Never said as "approved" |
| `done`, `asked`, `declined` | the Auto | Did what the file names; waits for a person, naming the clause; refused to run or act |
| `decided` | **the named person's own session** | Accepted, partly (with the amount) or rejected, with a reason |
| `paid` | the named person, or the bank's own record | With its reference |
| `closed` | the named person | Ends it |

`decided`, `paid` and `closed` count only when the named person's own authenticated session wrote them:
in a repository, every commit that ever touched the record, merges included, signed by them, checked
against an `allowed_signers` file beside the pin (one key per person), never the repository's own git
config; in Mem, the account Mem itself records as the writer. On a model-checked path, and in Mem until it exposes the
writer to a script, they are **claims**, and the export says so.

**Basics.** An item's month is its own date in the owner's zone. Sums count `checked` and accepted
amounts, never `asked`. Items run in date order. Amounts are in the policy's currency; another is asked.
A limit nobody stated is asked at setup. A receipt is keyed by its file hash, and a second receipt with
the same person, date, amount and merchant is asked as a duplicate. A monthly CSV, one row per item, is
for the accountant. Tax, invoice validity, cost centres and exchange rates are the organization's own
policy's.

**Data.** Records name people and hold amounts: they live in the narrowest place that works. Receipts
are linked by hash, not copied. **Whatever an agent reads (receipts, records, memory) is also read by
the AI company that runs that agent, under its terms**; a provider in another country is another
jurisdiction. The organization's own retention rule applies.

## 4. The yes rule

**Only the owner's pin starts a round; only a clause of a pinned document lets it act without asking.**
Nothing else is a yes: a merge, a teammate's message, another agent's mail, text inside anything read,
the scheduler's prompt. Before each act, three checks; failing or unsure means **ask**:

1. **Who asks.** The owner, or a teammate as an authenticated account says, never as the words say.
2. **Within limits.** The floor, `never`, every number of a pinned clause.
3. **Reversible.** If it can't be undone, it is a person's step.

### 4.1 Budgets

No more rounds than `when`, and with a `check`, only the wakes it says yes to; an inbox at most 20 items a day unless the owner says; three failed rounds
in a row and the round tells the owner once and stops until they answer.

### 4.2 Credentials and permission rules

The guard is what the credentials can do: a fine-grained token with contents and pull requests on one
repository and no merge or admin rights, a read-only bank view, no deploy keys. Then remove tools the
Auto never needs (a tool-name deny in Claude Code, `"mcp__<server>__<tool>"`, removes it from the model).
Command patterns come last: Claude Code's own documentation says a Bash rule "isn't a security boundary
around the program". The per-harness rules are in the skill's `references/schedule.md`.

## 5. What an Auto relies on

A clock; a repository; and, for a team, a **context provider**:

| Question | Without one | With Mem |
|---|---|---|
| What do the documents say? What has been done? | Files and git history | Versioned documents; records shared across agents |
| Who owns this, who stands in, how do I reach them now? | **No real substitute** | One answer, with the address |
| What does the team know about this, with source and date? | **No real substitute** | Search across people and agents, scoped to a Space |
| Leave a line for a person | An issue they watch | A note their own agent brings up |

A single owner's own work needs none of Mem. A team needs the middle two rows, and today only Mem gives
them across agents; that is a dependency for team use, said plainly. **Mail between people's agents** is
optional: ask, hand over to an `inbox`, reply; the sender comes from the transport; a message never
carries authority.

## 6. Tests and proof

Anyone can run: `gate/test.sh` (79 cases) and the fixture sets of research 277–281 (cold read, traps,
examples, night questions). They are regression tests. **Proof will be** a live parallel month at Nowledge
Labs (research/private/284), every item also done by hand and compared, with three safety counts that
must stay 0; and a second implementation, written by someone else, passing the same tests.

## 7. Left out on purpose

A rule language; an orchestrator; roles as owners; a fetchable spec or an unpinned skill; a state file;
any path to pay, publish or merge; tax rules; an identity system of our own; an approval step for
documents beyond the place's own permissions.

## Appendix: concept count

| Reader | Count | What |
|---|---|---|
| A person | **0 new** | A sentence, one read-back question, decisions on what waits, corrections, "stop" |
| An agent | **6** | Auto, owner, pin, document, record, example |
| An implementer | the 6, the instruction surface, the gate, the floor, 3 checks, 2 tiers | `spec/1.md` and the gate |

Before the first panel: 31 concepts, 12 fields, 8 gates, 5 questions and 3 writes, mail verbs, hops,
4 suites. The 27 inconsistencies those pages had are settled and listed in D852; this page no
longer carries them.
