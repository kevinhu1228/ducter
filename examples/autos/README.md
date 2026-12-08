# Example Autos

An Auto is an ordinary Agent Skill that also runs by itself
([the standard](../../design/neo-corp-standard.md)). Each folder here is one skill. Copy the
folder to wherever your agent reads skills (for Claude Code, `~/.claude/skills/<name>/`) and it
works as a normal skill right away, with no runtime and nothing to install: ask your agent to "run
mem-release" and it follows the words.

A runtime that supports `auto/1` also runs it by itself when `metadata.auto/wakes` says, for
`metadata.auto/owner`. Before anything outward the words don't cover, it asks the owner, in the place
that woke it.

| Folder | What it does | Wakes |
|---|---|---|
| `mem-release` | Takes a Nowledge Mem release from plan to GA, waiting for an approver's ok before each step that reaches users | a release asked for in #release |
| `access-requests` | Turns an access request into a plan from the access policy, and runs it after an approver's ok | a request in #infra |
| `expense-check` | Checks expense claims against the expense policy; never pays | a claim in #claim |
| `pr-babysitter` | Keeps a Mem pull request it is handed moving until it can merge or is stuck; never merges | a pull request handed to it |
| `mem-pr-review` | Reviews Mem pull requests when someone asks for its review or @-mentions it | a review request or an @-mention |

Change the owner, the channel and the repository names to your own before you use one. The first
four come from the `auto: 1` files that run today in `nowledge-co/flow`. They still call that
repository's own `tools/ledger` script, so they need a checkout of it.
