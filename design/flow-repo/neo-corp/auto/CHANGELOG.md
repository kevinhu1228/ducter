# Changelog

## Unreleased

- The gate no longer strips the letter t from values on macOS (`[ \t]` in BSD `sed` and `grep` is not a
  tab): owners, policies and signed records with a t in them now pass; tests for them.
- The agent never edits or installs the gate, writes a pin or touches the owner's home: pinning is the
  owner's own command. The README says how to make that hold without the agent's word.
- With Mem: `records: mem:` is a folder id; how to find a folder the person names; a `decided` goes in
  the records folder, never a memory; the exact Bridge commands for an `inbox:` Auto, and what `mine`
  does not mean (`references/inbox.md`).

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
