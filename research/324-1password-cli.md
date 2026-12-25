# 324. 1Password's `op` command, from its docs, its open source and what others recorded

2026-12-26, for D1156 (issue #895). Ducter has no 1Password account and never ran `op`; nothing here is our own
measurement of the real service. DOCUMENTED: 1Password's own page or source says so. VERIFIED: a recording or a
quoted run somebody published, which we read. INFERRED: ours. The error texts and JSON shapes Ducter is tested on sit
in `packages/core/test/op-said.ts`, each with its source.

Short names: **pyop**, [zcutlip/pyonepassword](https://github.com/zcutlip/pyonepassword) at 5a243867, which records `op`'s answers
(2022 to 2024, op 2.18 for the service account ones); **spike**, [matt-cochran/1password-vault](https://github.com/matt-cochran/1password-vault)
(`docs/design/spike-338-findings.md`, `src/adapters/onepassword_diagnose.rs`; op 2.40.0, a real service account); **hub**,
[ooloth/hub](https://github.com/ooloth/hub) (op 2.34.0 and 2.40.0 behind a dead network); **docs**, [www.1password.dev](https://www.1password.dev).

## The four things no page of theirs says

| Question | Answer | How sure |
|---|---|---|
| Does `op vault list` work with a service account? | Yes, and lists only the vaults it was given. The page of supported commands leaves it out | VERIFIED (pyop 2.18, spike 2.40.0). They differ: 2.18 has `content_version`, 2.40.0 has no `type` |
| Does `op item list --format json` hold websites and user names? | Yes: `urls` (only the first has `primary: true`; no key at all without one) and `additional_information`, the user name of a Login. On other kinds of item that field is other text | VERIFIED (pyop), and typed so in 1Password's own [op-js](https://github.com/1Password/op-js) |
| What does a revoked token or a missing item say? | `(403) (Forbidden (Service Account Deleted))` in 2.18, `(403) Forbidden (Service Account Deleted)` in 2.40.0; `"X" isn't an item in the "V" vault` | VERIFIED (pyop, spike) |
| Which field does `op://…/password` pick when an item has two? | Not found for `op`. The SDK names an error for it (`tooManyMatchingFields`) | Open. Ducter no longer asks: it reads the item's JSON and takes the field whose `purpose` is `PASSWORD` |

## What it prints

- **An item** (`op item get <id> --vault <v> --format json`) holds its fields with `type`, `label`, `purpose` for the built-in user name,
  password and notes, and for a one-time code the current code as `totp` beside the `otpauth://` address (VERIFIED, pyop). One call gives any of
  the three values and says whether the item is archived and which websites it still names.
- **Without JSON** a value with a comma comes back in CSV quotes (VERIFIED, NousResearch/hermes-agent#143582). `op read` of a code's field gives the whole
  `otpauth://` secret unless `?attribute=otp` is asked for (VERIFIED, Bad3r/nixos#437).
- **Archived** items are listed only with `--include-archive`, with `state: "ARCHIVED"` (VERIFIED, pyop).
- **Passkeys**: no field at all in 2.43.0 and 2.45.0-beta; a kind it doesn't know is `UNKNOWN` (VERIFIED, kitlangton/2password#19). An item with only a passkey reads as one
  without a password (INFERRED).
- **Ids** are 26 letters and digits, the same until the item moves to another vault (DOCUMENTED).

## How it fails

- Nearly everything exits 1 (VERIFIED). A string that isn't a token: `failed to DecodeSACredentials`, exit 9 on 2.40.0 (spike); a cut token crashed 2.18, exit 2 (pyop).
- A vault not given: `"Local" isn't a vault in this account` (VERIFIED, pyop). No permission: `(101) You do not have permission`, exit 12 (spike).
- No network: `dial tcp … connect: connection refused` (VERIFIED, hub). A failed name lookup was only found in other projects' made-up tests.
- The limit: `(429) Too Many Requests … Please retry in 59 minutes` or `… 23 hours and 59 minutes` (DOCUMENTED).
- An account's firewall rule: `(403) Forbidden (Firewall Rule)` (VERIFIED, 1Password/onepassword-sdk-python#214).
- **An empty `OP_SERVICE_ACCOUNT_TOKEN` counts as none:** `op` then acts as whoever is signed in on that computer (VERIFIED, igorlino/agent-skills#4, 2.42.0).
- Not found anywhere: an expired token's words, and what `--otp` says of an item with no code.
- The texts quote item and vault names. A name such as "credentials" or "rate limit 401" is not a reason, so the names are taken out before the words are matched.

## Limits and what a call costs (DOCUMENTED)

| Account | Reads an hour, per token | Requests a day, whole account |
|---|---|---|
| Individual, Families | 1,000 | 1,000 |
| Teams | 1,000 | 5,000 |
| Business | 10,000 | 50,000 |

`op item list` is one request plus one per vault; `op item get` and `op read` are three, fewer when given ids. In Teams and Business only owners and admins make service accounts by default.

## The `op` command or 1Password's SDK

| | `op` | `@1password/sdk` 0.6.0 |
|---|---|---|
| On a server under launchd or systemd | A separate program: it can be stopped, and its token leaves with it. Needs no session with a service account | Runs inside Ducter: a hang or a crash there is Ducter's. 1Password names Node; Bun is not mentioned (DOCUMENTED) |
| What the person does | Installs one package, once | Nothing |
| The list | Sites and user names in one call | Sites, no user name: each item must be opened to know it (DOCUMENTED in its types) |
| Requests | See above | The same limits. Signing in alone took 8 HTTP requests and 3.7 s, a read 3 (VERIFIED, zelkovajs/zelkova#589, Node 24) |
| Licence and size | Not stated; Ducter ships nothing of it | MIT; a 15.2 MB WebAssembly file (VERIFIED, npm) in every Ducter, used by few |
| Maturity | Version 2, years of public recordings | "Version 0", its own words |

**Stay with `op`.** The SDK's one real gain is that nothing is installed. It costs every home 15 MB, keeps the token in Ducter's own process for good, and
opens every item to learn a user name, against a limit of 1,000 a day. Look again when the SDK's list carries the user name or 1Password states Bun support.

## Finding `op`, and running it

- A service's PATH is short: neither launchd, systemd nor a Windows service reads the person's shell files, where Homebrew and others add theirs (INFERRED; not measured on each). Where 1Password's own
  ways of installing put it (DOCUMENTED, [get started](https://www.1password.dev/cli/get-started), Homebrew's prefixes): `/usr/local/bin/op` (the macOS package, a manual Linux install),
  `/opt/homebrew/bin/op`, `/usr/bin/op` (apt, rpm), `/home/linuxbrew/.linuxbrew/bin/op`, `C:\Program Files\1Password CLI\op.exe`, winget's links folder.
- Ducter looks there first, then in PATH, and takes only an absolute path to a program owned by root or by itself, in folders others can't write to, outside its own data and the folders tasks work in. It keeps the path it
  found and asks the person before running another one. On Windows it checks only the folders: file permissions there are not read.
- `op` keeps a background process for caching on macOS and Linux, off with `OP_CACHE=false` (DOCUMENTED). On Linux with 2.38.1 one `op daemon` was left behind by each call (VERIFIED,
  NousResearch/hermes-agent#87082). Ducter sets `OP_CACHE=false` and kills the whole process group after each call. Whether one still escapes is not known: it is on the test list.
- `OP_CONNECT_HOST` and `OP_CONNECT_TOKEN` win over a service account's token (DOCUMENTED), so none of the person's `OP_*` are passed on.

## Implications for Ducter

1. Read by id and as JSON, one call per value; check the id, the state and the websites before typing anything.
2. Match reasons on the recorded texts with quoted names removed; an unknown text stays "it didn't say why".
3. Believe "retry in …": ask nothing until then. Remember a miss for a minute. At most two `op` at once.
4. Never run `op` with an empty token.
5. A task with a shell on the home runs as the same user as Ducter, so it can get at the token whatever `op` does (INFERRED from how the store is
   kept, `design/autofill.md` §2). Until tasks have a user of their own, the answer is a small vault, said on the screen.
6. What only a real account can settle is the test list for issue #895: a revoked token on today's `op`, an expired one, an item with no code, leftover `op daemon`s, a fill of six boxes.

**In short:** the shapes Ducter relies on are real and recorded, three of the four unknowns are settled and the fourth no longer matters, `op` stays the way in, and nobody has yet run Ducter against 1Password itself.
