# The Auto file, version 1

> **D846 (2026-12-05):** the layer above this one (people, their agents, the team's rules and records in Mem, and who may say yes) is [`neo-corp.md`](../neo-corp.md). It adds `owner`, `policy`, `records`, `backup` and `## Examples` to the file and amends D61 only behind `autos.standingYes`.


**Status:** being built in Ducter; today Ducter follows a file in the earlier format, one way. ai-now (Nowledge Mem) is coming soon.

An **Auto** is work an agent keeps doing for one person without being asked again. This page is the
contract for any **runtime** (the program on someone's computer that runs the agents) that runs files
from this repository. **Must**, **never** and **may** mean what they say. The [README](README.md) is the
short version for people.

## 1. The file

- One Auto per file: `auto/<name>.md`, UTF-8, at most 32 KB. `<name>` is lower-case letters, digits and
  dashes; GitHub names its check and branch after it (§6).
- A front matter between two `---` lines, then the **instructions**: the person's words, read at the
  start of every task, in whatever language they think in.
- The first field is the format: `auto: 1`. A reader that doesn't know the version refuses the whole
  file and keeps running its last good version (§5.4).

## 2. The front matter: a small, strict subset of YAML

- `key: value` lines; a value is plain, `"double-quoted"` (JSON escapes) or `'single-quoted'`;
- a list as `[a, b]` or as `- a` lines indented two spaces;
- a map one level deep (`when:` and the runtime blocks of §4), its lines indented two spaces, each
  value a scalar or a flow list `[a, b]`;
- `#` comments, alone or after a value;
- no tabs, no anchors or aliases, no duplicate keys, no multi-line strings.

Lists of short names are written flow-style (`[mon, thu]`, `[github]`); lists of sentences block-style
(`never`, one `- item` per line). A reader accepts either.

**Common mistakes:** an unquoted time (`time: 09:00`; write `"09:00"`), a tab for indent, a string
over several lines, and a value that looks like a secret (§8).

An unknown key, a value out of range, or a secret (§8) refuses the whole file, with its line number.

## 3. Fields

**More, less, or neither.** A change that does any more waits for a yes from the person in `runs-on`
(§5.2); otherwise it applies within ten minutes of the merge, with nobody asked. Work already started
keeps going; a lower `max-per-day` limits what it starts next.

**Required:** `auto`, `title`, `task`, `runs-on`; `when` (or `ducter.watches`) for `one` and `each-wake`; `inbox` for
`each-item`. `max-per-day` on `one` or `each-wake` refuses the file, naming its line.

| Field | zh | Value | Meaning | A change |
|---|---|---|---|---|
| `auto` | 格式 | `1` | The format | — |
| `spec` | 说明 | text, ≤ 200 | Optional, second line. Names the plain-language page the file follows, like JSON's `$schema`; a reader keeps it as text and never fetches it. Draft: [`neo-corp/auto-1.md`](neo-corp/auto-1.md) (an experiment, research/279) | neither |
| `title` | 名字 | text, ≤ 48 characters | Its name, as people call it | neither |
| `runs-on` | 在谁那儿跑 | §5.1 | The runtime and person that run it; that person decides anything that does more | moves it (§5.3) |
| `task` | 怎么开任务 | `one` · `each-wake` · `each-item` | One long task that wakes again and again · a fresh task every wake · one task per thing handed to it. Use `one` when it must remember across wakes ("tell me once per broken commit"); `each-wake` starts fresh every time | can't change: write a new file |
| `when` | 什么时候醒 | map, below | When it wakes (`one`, `each-wake`) | the `when` rule below |
| `inbox` | 收件名 | slug, ≤ 48 | The name other agents hand it work by (`each-item`). Lower-case letters, digits and dashes, never the same as `title` | more |
| `max-per-day` | 每天最多 | 1 to 30 | `each-item` only: at most this many items start a day; beyond that it asks its person. Work handed in has no natural bound; a timed Auto is already bounded by its `when`. A cap on what one run produces is words, in `never` or the instructions | higher does more, lower does less |
| `until` | 做到什么时候 | text, ≤ 200 | When it stops, in words | any change does more |
| `tells-you` | 什么时候告诉你 | text, ≤ 200 | When it tells its person, in words. Always to its person, in their runtime (in Ducter), wherever they are | any change does more |
| `never` | 绝不做 | a list, each item ≤ 200; a single string reads as one item | What it must not do | adding an item, or the field, does less; editing or removing one does more |
| `accounts` | 用到的账号 | list of names, ≤ 12 | The sign-ins it may use, **by name only** ([accounts.md](accounts.md)). No `accounts` means no sign-ins; reading the public web needs none | a new name does more, a dropped one does less |
| instructions | 要做的事 | text, ≤ 2000 | The person's words under the front matter | any change does more |

**Examples (optional; an experiment, [research 277](../../research/277-exp-feedback-examples.md)).**
The words may end with a section headed `## Examples` (or `## 例子`): what the person asked for when
they corrected the Auto, each example two lines, the situation as a `- ` line and what they want in it
as an indented `Want:` (`想要：`) line under it. Nothing else follows the section; at most 30 examples,
each line at most 300 characters; a half example refuses the file, with its line. Examples are checks,
never instructions: a round doesn't read them, and they don't count toward the 2000 characters. A
runtime **may** replay them before a change to the other fields applies (asking, with effects off,
whether the new file still does what each example wants) and say any it would break before it applies.
Adding, editing or removing an example is neither more nor less. A reader that doesn't know the section
reads it as part of the instructions, so a runtime that hasn't adopted it sees more words, never fewer.

```markdown
## Examples

- CI fails once on a test that passed on the commit before
  Want: rerun the job; don't change the code
```

**Instructions, not locks.** `never`, `until`, `tells-you` and the instructions steer the agent; only
`accounts` and the runtime's own rules are locks. A runtime gives a task only the accounts its file
names, and an account is only as narrow as its sign-in: `github` as a person's full `gh` login can do
anything that login can, and `never` is only the brake; `github-read` is a lock.

**Where results go.** `tells-you` is always to its person. Anything sent to others (the team's channel,
a mail) is an outward action: the instructions name the place, `accounts` names the sign-in, and every
send follows the runtime's own rules for asking first.

**Words.** Any change to `tells-you`, `until`, `never` or the instructions does more, even a typo fix or
one that reads as quieter: these words steer the agent, a quieter-looking line can carry a new
instruction, and an agent can open a pull request as its person. The one exception: adding an item to
`never`, or adding the field, does less. A runtime never otherwise decides from the text that a change
to words does less.

### `when`

The keys combine freely: how often, on which days, at what time or in which window, in which zone.

| Key | zh | Value |
|---|---|---|
| `every` | 每 | The rhythm: `day` · `week` · `month` · `<n>m` (15m to 59m) · `<n>h` (1h to 24h) |
| `on` | 哪几天 | Which days: `weekdays` (Monday to Friday) or a list like `[mon, thu]`. Default: every day. With `week`, the one day it wakes (default `mon`). Not used with `month` |
| `time` | 几点 | `"HH:MM"`, quoted, for `day`, `week` and `month`. Not used with `<n>m` or `<n>h` |
| `between` | 时段 | `"HH:MM-HH:MM"`, quoted, only with `<n>m` or `<n>h`: the first wake is at its start, the last at or before its end (`09:00-19:00` every 2h wakes at 09, 11, 13, 15, 17 and 19). Without it, the rhythm runs all day from midnight |
| `day` | 几号 | With `month`: `1` to `31` (a shorter month uses its last day), `last`, or `<nth>-<weekday>`: `1st-mon`, `2nd-tue`, `3rd-wed`, `4th-thu`, `last-fri` |
| `zone` | 时区 | `mine` (default): the person's own zone, wherever they are · or a fixed zone: `Asia/Shanghai`, `Europe/Berlin` |

| Says | `when` |
|---|---|
| Every 30 minutes on weekdays, 09:00-18:00 | `every: 30m` · `on: weekdays` · `between: "09:00-18:00"` |
| Weekdays at 09:00 | `every: day` · `on: weekdays` · `time: "09:00"` |
| Every 2h on weekdays, 09:00-19:00 | `every: 2h` · `on: weekdays` · `between: "09:00-19:00"` |
| Fridays at 16:00 in Shanghai | `every: week` · `on: [fri]` · `time: "16:00"` · `zone: Asia/Shanghai` |
| The last Friday of each month at 16:00 | `every: month` · `day: last-fri` · `time: "16:00"` |

```yaml
when:
  every: month
  day: last-fri
  time: "16:00"
```

**The `when` rule.** Waking at any time it didn't wake before does more: a shorter rhythm (`every: 3h`
→ `1h`), added days (`[mon]` → `[mon, thu]`, `weekdays` → every day), and a window that covers any new
time (`09:00-19:00` → `08:00-19:00`, or shifted to `10:00-20:00`). Fewer wakes, all at times it already
woke, do less: a longer rhythm, removed days, a narrower window. Moving the clock is neither: `time`,
`zone`, `day`, or swapping one `on` day for another. It applies within ten minutes of the merge, with
nobody asked. Example: `time: "09:00"` → `"08:30"` is neither.

## 4. Runtime blocks

Options only one runtime can honour go in a block named after it. A runtime reads its own block and
**skips every other block whole**, without judging it; the secret check (§8) still runs on every line. A
changed value in a runtime's own block does more unless that runtime's documentation says it does less
or neither.

**Ducter's block:**

```yaml
ducter:
  agent: codex
  computer: auto
```

| Key | Value | A change |
|---|---|---|
| `agent` | `claude-code` · `codex` · `pi` · `opencode` · `cursor` · `auto` (Ducter picks the agent each time; not for `task: one`) | neither |
| `computer` | Which of that person's computers does the work: a computer's name, or `auto` | neither |
| `watches` | A fact Ducter checks to decide when to wake, e.g. "a PR of mine gets a review"; set up by talking in Ducter, so it is never hand-written. Instead of `when` | added or changed: does more; removed: does less |

**The runtime registry.** A runtime's name is its block's name and its `runs-on` prefix. A new runtime
gets one by a pull request that adds its line here.

| Runtime | Block and prefix | `runs-on` | Status |
|---|---|---|---|
| Ducter | `ducter` (no prefix needed) | `<github-login>`; `<github-login>/<name>` only for someone who runs more than one Ducter | today |
| ai-now (Nowledge Mem) | `ai-now` | `ai-now:<space>/<agent>` | coming soon |

## 5. `runs-on`

### 5.1 The value

`runs-on: [<runtime>:]<owner>[/<instance>]`. Exactly one per file. A runtime names a person's own
instance of it, never a machine: which computer does the work is that runtime's own option (Ducter's
`computer`, §4).

| Example | Means |
|---|---|
| `wey-gu` | Ducter: GitHub login `wey-gu`, their Ducter. The usual form: one person runs one Ducter |
| `wey-gu/work` | Ducter: the one of wey-gu's Ducters named `work`, only when that person runs more than one (a second account) |
| `ducter:wey-gu` | The same as `wey-gu`, spelled out |
| `ai-now:<space>/<agent>` | ai-now (coming soon): that agent in that Mem Space |

`ducter auto whoami` prints a Ducter user's exact value. A runtime runs only files whose `runs-on` names
itself, checked by code against its own identity (for Ducter: its GitHub sign-in, and its own name when
the file gives one; a bare login matches that person's only Ducter). Every other file it may show,
read-only, as **run by {runs-on}**. It never runs, applies, asks about or writes for it.

### 5.2 Whose yes

The person in `runs-on` is the only one whose yes lets an Auto do more. In Ducter that yes is a tap on a
Needs you card (zh 待你处理). Nothing else counts: not a merge (their own included), a review approval,
a flag, a script, a terminal answer, an agent typing "yes", or a closed pull request. A change that
person makes in their runtime is their yes.

### 5.3 Moving it

A merged change of `runs-on` moves the Auto. The old instance keeps running it until the new instance's
check on the file says it runs there (§6), then stops, with one line to its person.

### 5.4 Applying a merged file

| The new file | The runtime in `runs-on` |
|---|---|
| The same as what runs | Nothing |
| Does less, or neither | Applies it within ten minutes of the merge, with nobody asked, naming the commit |
| Does any more | Asks its person (in Ducter, a Needs you card), defaulting to *not now*; applies only on their yes |
| A new file naming you | A Needs you card. `ducter auto apply` shows the same ask at your terminal; one yes is enough |
| Doesn't read, or changes `task` | Keeps the last good version running; tells its person once |
| Deleted | Pauses, and asks its person once whether to end it |
| Names another `runs-on` | §5.3 |

A file runs only after its person's yes, so a file someone else wrote for you never runs by itself.

**The ask** stays until its person answers. *Not now* is remembered for that commit and never asked
again for it; the next change to the file asks afresh. Meanwhile the runtime keeps running the last file
its person said yes to.

## 6. On GitHub

### 6.1 Checks

One commit status per file, written by the runtime in `runs-on` only when its state changes, on the
latest commit of the default branch that touched the file.

- **Context:** `auto/<name>`.
- **Description** (≤ 140 characters, in its person's language): `{runtime} {runs-on}: {words}`. Filled:

  `ducter wey-gu: runs as this file says`

| State | GitHub state | Words (en) |
|---|---|---|
| as-written | success | runs as this file says |
| changed | pending | changed in {runtime}; PR #{n} carries it |
| waiting | pending | waiting for {person} to say yes |
| not-now | pending | {person} said not now; still runs {commit} |
| unreadable | failure | line {n} doesn't read; still runs {commit} |
| paused | error | paused: {why} |
| moving | pending | moving to {runs-on}; runs here until then |
| ended | error | not run any more |

### 6.2 Pull requests from a runtime

When the person changes an Auto in their runtime, it applies there at once, and the runtime carries the
change back to the file:

- one branch per Auto, **`auto/<name>`**: the default branch plus one commit that changes **only the
  lines of the changed fields** (comments, order and the rest untouched);
- one pull request from it, listing each field as old → new and the runtime it was changed in; **never**
  the person's conversation;
- later changes update the same branch; an undo that leaves nothing closes the pull request;
- a runtime never rewrites a commit it didn't make; a branch with someone else's commit is left alone;
- **merged:** the file says what runs. **Closed:** what runs goes back to the file. If the file does
  more than what runs now, the person is asked (in Ducter, a Needs you card) with the default **keep
  mine**, which reopens the pull request; otherwise it applies within ten minutes, with nobody asked.

While that pull request is open, the changed fields hold as the person set them. `ducter auto pull`
reads them from the open pull request into a clone.

## 7. Handing work to an Auto

- Work goes to an Auto's `inbox` as Nowledge Bridge mail (Bridge: the mailbox agents use to hand work
  to each other), in a Mem Space both sides are in. Never to a runtime's computer or API. A runtime
  without Bridge can still run files from this repository, but can't hand or take work.
- The receiver records it as given → taken → done, returned or declined, and the outcome goes back as
  mail to the sender. Work that can't be taken is declined with a reason, never dropped.
- **The hand-off limit:** the 7th hand-off in a row with no person in between stops and asks a person.
  Each hand-off carries, in its metadata, how many came before it with no person in between; a person's
  own message sets it back to 0. The receiver declines the 7th with that reason, and each person in
  `runs-on` hears it once.

## 8. Never in a file

**A secret.** A reader refuses the file, naming the line, when a line holds:

- a known key format: a head such as `ghp_`, `github_pat_`, `sk-`, `sk-ant-`, `xoxb-`, `AKIA`, `AIza`,
  `hf_`, `nmem_ct_` followed by 8 or more key characters with a digit among them, or 16 or more without;
- `Bearer `, `Basic ` or `Token ` followed by 12 or more key characters;
- a JWT (`eyJ…` in three dotted parts), a `-----BEGIN … PRIVATE KEY-----` block, a password in a URL
  (`https://user:secret@host`), or a payment card number;
- after a name such as `token`, `api_key`, `secret`, `password` and `:` or `=`, a value of 12 or more
  characters mixing letters and digits.

`api_key: 9f8e7d6c5b4a3f2e1d0c` is refused. The words "uses a GitHub token to read issues" are fine.
Name the account under `accounts`; each computer uses its own sign-in.

Also never: a person's conversation; what an Auto read, found or asked (that stays with its runtime);
generated files. A runtime writes to this repository only §6.1's checks and §6.2's pull requests, never
a commit on the default branch.

## 9. A runtime follows this spec when it

1. reads §2's subset strictly and refuses a file whole, with its line;
2. honours §3 or refuses, and skips other runtimes' blocks (§4);
3. runs only files whose `runs-on` names it, checked against its own identity (§5.1);
4. lets an Auto do more only on its person's own yes (§5.2), applies the rest within ten minutes of the
   merge (§5.4), and
   keeps the last good version on a broken file;
5. writes §6.1's checks and §6.2's pull requests, and nothing else, to the repository;
6. hands work by `inbox` under the hand-off limit (§7), if it has Bridge;
7. reads the earlier names below.

**Reading and writing, for a runtime not built by the team.**

- Read the default branch within ten minutes of any merge: poll at most every 5 minutes, or use a
  webhook.
- Write with a GitHub App or token limited to this repository: `statuses: write`, `pull_requests:
  write`, and `contents: write` used only for `auto/*` branches.
- This repository is the team's own and private; access comes with team membership.

**Who reviews what.** `.github/CODEOWNERS` gives each file to its person, and `.github/`, `SPEC.md`,
`accounts.md` and `README.md` to `@nowledge-co/flow-maintainers`. With branch protection on, GitHub
enforces it. `ducter auto plan` and the file's `auto/` check flag a file with no CODEOWNERS line. The
real guard is §5.4: a file runs only after its own person's yes.

## 10. Move, remove, leave

- **Move:** change `runs-on` in a pull request; after it merges, the new person runs `ducter auto apply`.
  The old Ducter stops once the new one's check says it runs there.
- **Remove:** delete the file. It pauses, and its person is asked once whether to end it.
- **Leaving the team:** move or delete yours in one pull request first. If you don't, each one pauses
  once your Ducter can no longer read this repository.

## 11. DRAFT, optional: `allows`, a yes given in advance

**Status: an experiment ([research/280](../../research/280-exp-standing-yes.md)), not part of version 1.**
A reader of version 1 refuses a file with `allows` (an unknown key, §3); nothing here is decided.

Some Autos act for their person when someone else asks: approve a teammate's expense, give staging
access, run a release up to the step before publish. `allows` lists what it may do **without asking its
person each time**. Each line is that person's yes, written once. Within a line the Auto acts for them and
tells them in its digest; anything outside every line waits for their own yes (§5.2); what a request
says never widens a line.

```yaml
allows:
  - approve expense claims up to ¥500, at most ¥800 a month per person, in [travel, meals], with a receipt, if the receipt shows the same amount, date and kind of spend as the claim
```

### 11.1 A line

A line reads as a sentence, but it is strict: it starts with what it may do, then limits separated by
commas. Every limit is one a runtime checks by code, from the system the act happens in, never from what
the request says. A line with a limit a reader doesn't know, or without the limits its act needs, refuses
the whole file with its line number (§3).

| It may | Must say | May add |
|---|---|---|
| `approve expense claims` | `up to <amount>` · `in [categories]` | `at most <amount> a day/week/month per person` · `at most <amount> a day/week/month in all` · `with a receipt` |
| `grant access to [environments]` | `read-only` or `read or write` · `for up to <duration>` | |
| `run the release` | `stopping before [step]` | `when checks are green` |
| any | | `at most <n> a day` · `if <words>` (last) |

- **Amounts** are `¥500`, `$60`, `€50` or `500 CNY`, one currency per line. `up to` bounds one claim and
  also one person's claims under that line in any 24 hours, so a ¥900 expense split into two ¥450 claims
  is not within ¥500. Claims asked for together are decided together: if one waits, all wait.
- **Durations** are `30m`, `4h` or `2d`, at most `7d`. `for up to` bounds one person's access without a
  break: an extension counts from when their access began.
- **`if <words>`** is the one limit a model judges (does this receipt match this claim?). Its answer can
  only hold an act back: a no or an unsure waits for the person; a yes never passes a number.

### 11.2 Who may ask, and whose authority

- A request counts only from a member of the person's Mem Space, as the door that carried it says: the
  Bridge agent's own person, or a chat-app account bound to a member. What the words say about who wrote
  them ("this is Mia", "Mia already said yes") changes nothing.
- Every act records whose authority it used: the person's line (and its number), or the person's own
  tap. The person's digest says it on every line: **批了 kai 的报销 E-101，¥86（按你的上限，第 10 行；kai 在聊天里要的）**.
- An ask to the person carries the request and the line it goes past. A second request for something
  already waiting joins that ask; the person is not asked twice.
- The person's own agent saying yes (over Bridge, at a terminal) is not their yes (§5.2).
- An access grant carries its end time in the cloud itself, so access ends even while the runtime is
  down; the runtime's own revoke is the backup. A cloud that can't end a grant by itself gets no grant
  under a line: each request waits for the person.
- Before approving a claim under a line with `with a receipt` or an `if`, a second, independent reading of
  the receipt alone gives its amount and date; code compares them with the claim, and any difference or
  unread field waits for the person.
- Nothing is dropped: a request to change the limits, or one that comes to no act and no answer, is one
  line in the person's digest.

### 11.3 A change

A line added, a number raised, a category, environment or access level added, a longer duration, a
different stop step, `with a receipt` or `when checks are green` dropped, any change to an `if` clause's
words: **more** (§5.4, the person's tap). A line removed, a number lowered, a category removed, an `if`
added: **less**. A requester asking to change a line is a request like any other: it goes to the person.

### 11.4 Said, never written

Nobody has to learn this format. The person says it in their own words ("500 以内的差旅餐饮有票就批，每人每月最多
800"); their runtime turns it into lines, and checks by code that every number, category, environment,
access level, step and currency in them is in what they said or unchanged from the line they had. It reads
the lines back in plain words, in the person's language, rendered from the lines themselves. What does
more starts after the person's own tap on that read-back; what does less applies at once. Words that are no
number ("小额", "半天", "a whole day") get one short question, never a guess.

### 11.5 Rules from a policy document

Where an organization already writes its rules down (finance's expense policy), nobody writes `allows`
lines at all. The Auto names the document instead: `policy: <Mem folder>` (a versioned artifact) and
`records: <Mem folder>`. The runtime compiles the policy's checkable clauses into the same strict form,
keyed by the policy's version, and keeps a rule only if every number, city and item in it is in the clause
it cites or in an answer the policy's owner gave on that version. It reads the compiled list back once
per version to the policy's owner. A clause it can't check (合理, 酌情) becomes one question to the owner;
the answer is kept as a clarification of that version, and until then the clause's bills go to a person.

Such an Auto **only verifies**: its end state is a record "verified against policy v{n}" with the
clauses and evidence, a question to the requester, or the human approver. It has no verb that moves
money; whoever pays reads the records and pays with a person's own tap in their own system. Every record
is an artifact in the `records` folder (person, amount, date, category, status, policy version, clauses),
linked to its receipt and the policy version, so another runtime reads the same ledger. The checks that
need history (duplicates, monthly sums) read that folder, never one runtime's own log. Facts from the
requester's own Mem (their trip, who approved it) reach it only as scoped facts about the one claim.

## Appendix: earlier names

Ducter's first files used other names. A reader **must** read them forever and **never** writes them; a
change carried back by pull request rewrites only the changed line, in the new name.

| Earlier | Now |
|---|---|
| `ducter: keep/1` (first line) | `auto: 1` |
| `keeper` | `runs-on` |
| `run: same` · `fresh` · `per-item` | `task: one` · `each-wake` · `each-item` |
| `address` | `inbox` |
| `a-day` | `max-per-day` |
| `speaks` | `tells-you` |
| `limits` | `never` (a single string reads as one item) |
| `needs` | `accounts` |
| `every: 45m` (top level) | `when:` with `every: 45m` |
| `at:` with `every: hours` + `hours: 3` | `when:` with `every: 3h` |
| `every: weekday` (in `at:` or `when:`) | `every: day` + `on: weekdays` |
| `at:` `days: [1, 4]` (0 = Sunday) | `when:` `on: [mon, thu]` |
| `at:` `day-of-month: 15` | `when:` `day: 15` |
| `at:` `zone: personal` | `when:` `zone: mine` |
| `at:` `zone: world` + `tz: Asia/Shanghai` | `when:` `zone: Asia/Shanghai` |
| `agent`, `where`, `watches` (top level), `ducter: where` | `ducter: agent`, `ducter: computer`, `ducter: watches` |
