# Accounts

The names our Autos use under `needs`. Only names live here: each keeper's computer uses its own
sign-in, and no value ever goes in this repository.

| Name | What it is | Used by | Each keeper signs in with |
|---|---|---|---|
| `github` | GitHub, through `gh` on the keeper's computer | `auto/pr-babysitter.md` | `gh auth login` |

To add one, add its row in the same pull request as the Auto that first needs it. On a computer
without that sign-in, `ducter auto plan` says so. Ducter never asks for the value.
