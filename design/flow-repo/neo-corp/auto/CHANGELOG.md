# Changelog

## 0.1.0 (2026-12-05)

First public release.

- The `neo-corp-auto` skill: start an Auto from one sentence, run a round, take a correction, record and
  export decisions, explain or dry-run someone else's Auto. Templates for a PR babysitter, a release check,
  answers while you're away and an expense check.
- The file format, version 1 (`spec/1.md`): the Auto file, the owner's pin, documents and the floor,
  records, two tiers.
- `neo-corp-gate`: checks the owner's pin over everything an agent reads as instructions, then runs the
  agent on exactly the checked commit. POSIX `sh` and git, with regression tests in `gate/test.sh`.
- A worked example: an expense check, gated, with Codex.
