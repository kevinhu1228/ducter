# Migrating nowledge-co/flow to one folder per Auto

> **Plan, not done (D864, 2026-12-06).** Step 2 of §4, Ducter's reader, is built (2026-12-06; see
> [`auto-as-code.md`](auto-as-code.md) §4.1); the re-lay itself is prepared as a branch, not pushed.
> Nothing here has been pushed to `nowledge-co/flow`. Read
> against a fresh clone at `f3ea360`. The shape is [`spec/1.md`](flow-repo/neo-corp/auto/spec/1.md) §1;
> why, and what the cold readers found in a trial re-lay, is [research 289](../research/289-auto-coverage.md).

**Who it is for.** wey-gu, who owns all four Autos and runs them in Ducter on hel; the teammates who ask
them for releases, access and reimbursement in Slack (nothing changes for them); and a colleague
elsewhere who sees one of them and wants it, who today can't take it without the whole repository.

## 1. Today and after

```text
today                                   after
auto/expense-check.md                   auto/expense-check/AUTO.md
auto/tables/expenses.md                 auto/expense-check/records.md
expenses/policy.md                      auto/expense-check/policy.md          (a starter, blanks kept)
expenses/check.py                       auto/expense-check/tools/check.py
tools/ledger/ledger.py (shared)         auto/expense-check/tools/ledger.py    (a copy)
tools/ledger/test_*.py, testdata/       auto/expense-check/tests/
expenses/users.md                       (template kept in records.md; the live list stays in the Mem folder)
                                        auto/expense-check/binding.md         (ours)

auto/mem-release.md                     auto/mem-release/AUTO.md
auto/tables/releases.md                 auto/mem-release/records.md
release/policy.md                       auto/mem-release/policy.md
release/notes-prompt.md                 auto/mem-release/notes-prompt.md
                                        auto/mem-release/tools/ledger.py, binding.md

auto/access-requests.md                 auto/access-requests/AUTO.md
auto/tables/access.md                   auto/access-requests/records.md
access/policy.md (our allowlist)        rules/access.md (ours, named by the binding)
                                        auto/access-requests/policy.md        (a starter with no project names)
                                        auto/access-requests/tools/ledger.py, binding.md

auto/pr-babysitter.md                   auto/pr-babysitter/AUTO.md
auto/tables/prs.md                      auto/pr-babysitter/records.md
                                        auto/pr-babysitter/tools/ledger.py, binding.md

auto/tables/people.md                   people.md (one team file; each binding names it with `people:`)
channels.md                             each binding's `inbox-from:`; channels.md shrinks to what a binding guarantees
.github/CODEOWNERS                      unchanged (`/auto/` and `/people.md` @wey-gu)
tools/ledger/README.md                  tools/ledger/ stays as the upstream copy and its README; packages copy from it
```

## 2. Per Auto

### 2.1 Expense check (报销核对)

- **AUTO.md** keeps `inbox: expenses`, `policy: policy.md`, `tells-you` and `never`; drops `owner`,
  `task`, `runs-on`, `records`, the `TODO(author)` comment and the tier comment. `needs`:
  `expense-owner`, `expense-finance` (logins, never on their own claim), `claimants` (a list, or a file in
  the records folder), `bank` (said only in replies). The instructions keep the four steps in words; the
  command lines move to `records.md` (how to append, transition, sweep).
- **binding.md** (ours): `owner: wey-gu`, `records: mem:<the 报销 folder id>`, `people: /people.md`,
  `expense-owner: [wey-gu]`, `expense-finance: []` (still unnamed, as today), `claimants: users.md in
  the records folder`, `bank: Mercury`, `inbox-from: "slack #claim (<channel id>)"` (quoted: ` #` starts a YAML comment), `ducter: {computer:
  hel}`.
- **The policy** in the package is the starter with every `{____}` kept; it names no channel and no bank
  (`#claim` and Mercury move to the binding). Our filled version, when wey-gu fills it, lives in Mem and
  the binding names it as `mem:<id>@<rev>`.
- **Tools.** `check.py` and `ledger.py` must find the schema, the policy and the people file inside the
  package or from arguments, never from the repository's root (they read `auto/tables/expenses.md`,
  `auto/tables/people.md` and `expenses/policy.md` today; the cold readers in research 289 caught it 2 of
  2). `ledger.py` line 457 nests double quotes in an f-string (Python 3.12+ only) while its README says
  3.9+: fix the quotes.
- **What the security reader found** (research 289, round 2; fix before sharing): the moves table and the
  words disagree (a claimant correcting a `checked` claim, a claimant closing on receipt); `paid` doesn't
  require the bank's reference in code; the artifact listing stops at 2000 with no paging; the policy is
  read from the working copy, so `policy_rev` is a hand-typed number.
- **A one-person company** can't use it as written: every decision is "never their own claim". The
  starter policy should say what happens when the team is one person (the owner decides their own, and
  the record says so).

### 2.2 Mem release

- **AUTO.md**: `inbox: mem-release`, `policy: policy.md`, `until` (GA delivered and read back, or
  withheld), `tells-you`, `never`; `needs`: `release-approver` (logins), `repo` (`nowledge-co/mem`),
  `runbooks` (the repository's own release skill and runbooks, read at its default branch), `notes-writer`
  (who drafts notes, read-only). The publish and GA steps become the per-step yes of spec/1.md §5: the
  plan's ok and the publish's ok each come from a `release-approver`, on that exact message.
- **binding.md**: `owner: wey-gu`, `records`, `people: /people.md`, `release-approver:` the three release approvers
  by login, `repo: nowledge-co/mem`, `inbox-from: "slack #release (<its channel id>)"`, `per-day: 5`,
  `ducter: {agent: codex}`.
- **Hand-off** to the PR babysitter stays mail to its inbox; no path between folders.

### 2.3 Access requests

- **The allowlist is ours** (project names, exact commands): it moves to `rules/access.md`, named by the
  binding, so nothing internal travels with the folder. The package's `policy.md` is a starter with the
  same shape and no names. Granting is a production change: each plan's run is a per-step yes from an
  `access-approver`, never the grantee.
- **binding.md**: `policy: /rules/access.md`, `access-approver:` the two access approvers by login, `inbox-from: "slack
  #infra (<its channel id>)"`, `per-day: 20`, `ducter: {agent: codex}`.

### 2.4 PR babysitter

- **AUTO.md**: as in research 289's trial (`inbox: pr-babysitter`, `until`, `tells-you`, `never`; `needs`:
  `repos`, `github`). The independent reviewer named in today's words becomes "a separate agent" (the
  name is ours).
- **records.md** is `auto/tables/prs.md` whole, with its `columns` block: the trial copy without it was
  caught by a cold reader as a table `ledger.py` can't read.
- **binding.md**: `repos: [nowledge-co/mem]`, `records`, `ducter: {agent: codex}`. Ducter's running keep
  is re-adopted onto the folder (`ducter keep adopt … auto/pr-babysitter`), which needs Ducter's reader
  first (§4).

## 3. Shared parts

- **`tools/ledger.py`** is copied into each package that runs it. A test in `tools/ledger/` checks every
  `auto/*/tools/ledger.py` has the same blob id as the upstream copy (one line of git); a deliberate
  difference is a rename.
- **`people.md`** moves to the repository's root, one file, roles only where Mem can't answer yet; every
  binding that needs roles names it. It is on each such Auto's pinned surface, so a new approver waits for
  the owner's re-pin, as `auto/tables/people.md` does today.
- **The surface narrows.** Today a change anywhere in `auto/` stops all four gated Autos; after, a change
  to one folder stops only that one; a change to `people.md` stops the three that name it.

## 4. Order, and what must be true first

1. **The gate** reads packages (this branch, `gate/test.sh` 135/135). Install it on hel from the new
   commit by wey-gu's own hand.
2. **Ducter's reader** (`ducter auto plan | apply | pull | export`, `auto-as-code.md` §4.1) reads
   `auto/<name>/AUTO.md` and its binding, and keeps reading `auto/<name>.md`. **Built 2026-12-06.** The
   PR babysitter moves by itself: once its old file is gone, the keeper's own `ducter auto apply` binds
   the running Auto to its folder (no new Auto, no `keep adopt`), and what the folder adds waits for
   the keeper's Go.
3. **One pull request to `nowledge-co/flow`** with the four folders, `people.md`, the slimmer
   `channels.md` and README; the old files removed in the same change. CODEOWNERS asks wey-gu.
4. **After the merge,** wey-gu re-pins each gated Auto (`neo-corp-gate print auto/<name> >>
   ~/.config/neo-corp/pins`) and drops the old `auto/<name>.md` lines from the pins file. Until then each
   stops with one line, as today after any merge.
5. **The cold read again** on the four real folders, one colleague persona each, before the folders are
   linked from anywhere public.

## 5. Undo

The re-lay is one commit. Reverting it restores the one-file Autos, which the gate and Ducter still read;
the pins for the old paths are still in the pins file until step 4 drops them.
