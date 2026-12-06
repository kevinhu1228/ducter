# Accounts

One row per sign-in. A file names an account under `accounts`; only the name lives here, and each
person's computer signs in with its own. An account is only as narrow as its sign-in: `never` is the
brake, a narrower sign-in is the lock. No `accounts` means no sign-ins; reading the public web needs
none.

| Name | Can | Sign in on your computer with | Used by |
|---|---|---|---|
| `github` | Full: anything your own `gh` login can do | `gh auth login` | `auto/pr-babysitter.md` |
| `github-read` | Read-only on nowledge-co's repos | A fine-grained GitHub token, read-only, saved in your runtime under this name | `auto/bug-triage.md`, `auto/main-ci-watch.md` |
| `slack-team` | Post in #team | A Slack app token limited to posting in #team, saved under this name | `auto/weekly-papers.md` |
| `gmail-drafts` | Read mail and write drafts; not send | A Gmail sign-in granted drafts only, saved under this name | `auto/support-drafts.md` |

When your file uses an account, add your file to its **Used by**. A new account gets its row in the same
pull request as the first file that uses it. Every send through any of them asks first, as the runtime
always does. Ducter never asks for a value.
