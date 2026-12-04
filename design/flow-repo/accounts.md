# Accounts

One row per sign-in. A file names an account under `accounts`; only the name lives here, and each
person's computer signs in with its own. An account is only as narrow as its sign-in: `never` is the
brake, a narrower sign-in is the lock.

| Name | Can | Sign in on your computer with | Used by |
|---|---|---|---|
| `github` | Full: anything your own `gh` login can do | `gh auth login` | `auto/pr-babysitter.md` |
| `github-read` | Read-only on nowledge-co's repos | A fine-grained GitHub token, read-only, saved in your runtime under this name | `auto/bug-triage.md`, `auto/main-ci-watch.md` |

When your file uses an account, add your file to its **Used by**. A new account gets its row in the same
pull request as the first file that uses it. On a computer without that sign-in, `ducter auto plan` says
so. Ducter never asks for the value.
