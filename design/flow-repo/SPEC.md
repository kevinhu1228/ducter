# The Auto file, version 1

An **Auto** is work an agent keeps doing for one person without being asked again. This page is the
contract for any runtime that keeps Autos from this repository: Ducter today, and others (Nowledge Mem's
ai-now is coming). A runtime that follows it can live beside the others here. The words **must**,
**never** and **may** mean what they say.

## 1. The file

- One Auto per file: `auto/<name>.md`, UTF-8, at most 32 KB. `<name>` is lower-case letters, digits and
  dashes; it names the Auto on GitHub (§6).
- A front matter between two `---` lines, then the **body**: the person's words, which every round
  reads first, in their own language.
- The first field is the format: `auto: 1`. A reader that doesn't know the version refuses the whole
  file and keeps running its last good version (§5.4).

## 2. The front matter: a small, strict subset of YAML

Every runtime reads the same subset, so every runtime can skip what isn't its own:

- `key: value` lines; a value is plain, `"double-quoted"` (JSON escapes) or `'single-quoted'`;
- a list as `[a, b]` or as `- a` lines indented two spaces;
- a map one level deep (`at:` and the runtime blocks of §4), its lines indented two spaces;
  inside a runtime block, each value is a scalar or a flow list `[a, b]`;
- `#` comments, alone or after a value;
- no tabs, no anchors or aliases, no duplicate keys, no multi-line strings.

An unknown key with a plain value, a value out of range, or anything shaped like a secret (a token, a key, a
password) refuses the whole file, with the line number.

## 3. Common fields

Every runtime honours these, or refuses the file when it can't.

| Field | Value | Meaning | Changing it |
|---|---|---|---|
| `auto` | `1` | The format | — |
| `title` | text, ≤ 48 characters | Its name, as people call it | Neutral |
| `keeper` | §5 | Which runtime instance runs it, and whose Go widens it | Moves it (§5.3) |
| `run` | `same` · `fresh` · `per-item` | One task in rounds · a new task each time · a task per piece of work handed to it | Can't change: a new file |
| `every` | `5m` to `7d` (`same`) | How often a round runs | Shorter widens, longer narrows |
| `at` | map: `every` (`day` · `weekday` · `week` · `month` · `hours`), `days` (0 = Sunday), `day-of-month`, `hours`, `time` (`"HH:MM"`), `zone` (`personal` · `world`), `tz` (`fresh`) | When it wakes | Neutral |
| `address` | text (`per-item`) | Its name in Nowledge Bridge, where agents hand it work | Widens |
| `a-day` | 1 to 30 (`per-item`) | Pieces of work it starts a day before it asks | Higher widens, lower narrows |
| `until` | text, ≤ 200 | When it ends, in words | Any change widens |
| `speaks` | text, ≤ 200 | When it tells the person | Any change widens |
| `limits` | text, ≤ 200 | What it must not do, in words | Any change widens |
| `needs` | list of names, ≤ 12 | Sign-ins and keys it uses, **by name only** (`github`, `slack`) | A new name widens; a dropped one narrows |
| body | text, ≤ 2000 | The person's words | Any change widens |

**Why words always widen:** only a person can judge what new words allow. A runtime never decides it
from the text.

## 4. Runtime blocks

Options only one runtime can honour go in a block named after it:

```yaml
ducter:
  agent: codex        # which AI agent does its rounds, or auto
  where: auto         # which computer, or auto
ai-now:
  …                   # ai-now's own options (coming)
```

- A runtime reads its own block and **skips every other block whole**, without judging it. A secret
  check still runs on every line.
- A changed value in its own block counts as widening unless that runtime's own documentation proves
  it narrows.
- A runtime name is lower-case letters, digits and dashes. `ducter` and `ai-now` are taken.

## 5. The keeper

### 5.1 The value

`keeper: [<runtime>:]<owner>/<instance>`

| Example | Runtime | Means |
|---|---|---|
| `wey-gu/hel` | Ducter (no prefix means Ducter) | GitHub login `wey-gu`, the computer named `hel` |
| `wey-gu` | Ducter | That person's one Ducter computer |
| `ducter:wey-gu/hel` | Ducter | The same, spelled out |
| `ai-now:<space>/<agent>` | ai-now (coming) | That agent in that Mem Space |

Exactly one keeper per file. A runtime applies only files whose keeper names itself, and checks that
by code against its own identity (for Ducter: its GitHub sign-in and its computer's name). Every other
file it may show, read-only, as **kept by {keeper}**. It never runs, binds, asks about or writes for it.

### 5.2 Whose Go

The keeper's **own person** is the only one whose Go makes an Auto do more. Nothing else does that: not
a merge (the keeper's own included), a review approval, a flag, a script, an agent typing "yes", or a
closed pull request. A change made by the keeper's person in the runtime itself is their Go. A change
that only narrows may apply from anyone, once merged.

### 5.3 Moving it

A merged change of `keeper` moves the Auto. The old instance keeps running it until the new instance's
status on the file says it runs there (§6), then stops with one line to its person. Nothing runs in two
places for longer than one look.

### 5.4 Applying a merged file

| The new file | The keeper's runtime |
|---|---|
| The same as what runs | Nothing |
| Only narrows | Applies at its next look (within ten minutes), naming the commit |
| Widens in any field | Asks its person once, defaulting to *not now*; applies only on their own tap |
| Doesn't read, or changes `run` | Keeps the last good version running; tells its person once |
| Deleted | Pauses, and asks its person once whether to end it |
| Names another keeper | §5.3 |

## 6. On GitHub

### 6.1 Statuses

One commit status per kept file, written by its keeper's runtime only when its state changes, on the
latest commit of the default branch that touched the file.

- **Context:** `auto/<name>`.
- **Description** (≤ 140 characters, the keeper's language): `<runtime> <keeper>: <state words>`, e.g.
  `ducter wey-gu/hel: runs as this file says`.

| State | GitHub state | Words (en) |
|---|---|---|
| as-written | success | runs as this file says |
| changed | pending | changed in {runtime}; PR #{n} carries it |
| waiting | pending | waiting for {person}'s Go: it lets it do more |
| not-now | pending | {person} said not now; still runs {commit} |
| unreadable | failure | line {n} doesn't read; still runs {commit} |
| paused | error | paused: {why} |
| moving | pending | moving to {keeper}; runs here until then |
| ended | error | not run any more |

### 6.2 Pull requests from a runtime

When the keeper's person changes an Auto in their runtime, it applies there at once, and the runtime
carries the change back to the file:

- one branch per Auto, **`auto/<name>`**, set to the default branch plus one commit that changes **only
  the lines of the changed fields** (comments, order and the rest untouched);
- one pull request from it: the fields as old → new, and the runtime and keeper it was changed on;
  **never** the person's conversation;
- later changes update the same branch; an undo that leaves nothing closes the pull request;
- a runtime never changes a commit it didn't make on its branch; it leaves that pull request alone;
- **merged:** the file now says what runs. **Closed:** what runs goes back to the file, through §5.4's
  gate (narrowing at once, widening on the person's tap); until then the status says so.

A field changed in the runtime is held as the person set it while its pull request is open. Anyone can
bring the unmerged change into a clone by reading the open pull request from `auto/<name>`, which is
what `ducter auto pull` does.

## 7. Handing work between Autos

- Work goes to an Auto's `address`, as Nowledge Bridge mail in a Mem Space both sides are in. It never
  goes to a runtime's computer or API, so any runtime can hand work to any other.
- The receiver records it as given → taken → done, returned or declined, and the outcome goes back as
  mail to the sender's address, in the Space it came from. Work that can't be taken is declined with a
  reason, never dropped.
- **The hop count:** every hand-off an Auto sends carries the number of hops by a machine since a person
  last acted, in the message's metadata. A person's own message resets it. Past **6**, the receiver
  declines it with that reason, and each keeper's person hears it once.

## 8. Never in a file

Passwords, keys, tokens and any account's value (name it under `needs`); a person's conversation; what
an Auto read, found or asked (that stays with its keeper's runtime); generated files. A runtime writes to
this repository only statuses and its own `auto/<name>` pull requests, never a commit on the default
branch.

## 9. A runtime follows this spec when it

1. reads §2's subset strictly and refuses a file whole, with its line;
2. honours §3 or refuses, and skips other runtimes' blocks (§4);
3. runs only files whose keeper names it, checked against its own identity (§5.1);
4. widens only on its person's own tap (§5.2), applies narrowing on merge (§5.4), and keeps the last good
   version on a broken file;
5. writes §6.1's statuses and §6.2's pull requests, and nothing else, to the repository;
6. hands work by address with the hop count (§7).
