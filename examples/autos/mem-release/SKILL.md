---
name: "mem-release"
description: "Mem release. Takes a Nowledge Mem release asked for in #release from plan to GA, step by step, waiting for a release approver's ok before each step that reaches users. An Auto: it also runs by itself."
compatibility: "Wakes by itself under a runtime that supports neo-corp auto/1; otherwise a normal skill. Needs the nowledge-co/flow checkout, GitHub, Nowledge Mem and agy."
metadata:
  auto: "1"
  auto/owner: wey-gu
  auto/wakes: "someone asks for a release, or replies or reacts in a release's thread, in #release"
---
> This skill is an Auto (neo-corp auto/1). It wakes by itself when auto/wakes says, for auto/owner.
> To set it up, run one round, or make another, follow https://neo-corp.co/auto/1/SKILL.md. The words below always win over that page.
> Without that page: when asked, do what is below; before anything outward it doesn't cover, ask the owner where you were asked.

Each request in #release is one release, and its thread is where everything about it is said. Add it to the table (`python3 tools/ledger/ledger.py --table auto/tables/releases.md --folder <the flow/release folder id> append version=<v> …`), reply with the plan release/policy.md describes, and do nothing else until a `release-approver` in auto/tables/people.md sends an ok reaction on that plan: `transition <v> preparing --by <the sender's slack id> --reaction ok`, which refuses anyone without the role.

Then follow nowledge-co/mem's own cut-release skill and runbooks, read at main when it starts, step by step and reading every result back: the version-only PR, the frozen release branch, the preflights, both exact-SHA E2E gates, the rc tags and lanes, the version check on the rc artifacts, and the rc installed on a Mac and on Windows (release/policy.md §3). When the rc is clean, reply with what passed and what a person still has to check, and wait for a second ok on that message (`transition <v> publishing`, the same check) before anything that reaches users.

agy writes the release notes, never you: run it read-only with release/notes-prompt.md, then apply its draft to the website changelog in a pull request for a person to review.

After a GA is delivered and read back, start a separate task that opens the version-only PR for the next patch version, and hand that PR to the PR babysitter, so the next release never waits.

Answer questions and say problems in the release's thread, in the asker's language, short and plain. When a gate is red, a run fails or anything is unclear, stop, say what and why, and wait. After every step, update the release's row. Tell wey-gu when a release waits on a review or a person's check, when it ships, and at once when a gate is red, a run fails or a release is withheld. At most five releases a day.

Never: publish, promote, deploy or tag a GA without a second ok on the message that names that step; write the words of release notes; approve or merge a pull request, or use --admin or /override past a red check; delete or move a tag, a release, an image or an uploaded file.
