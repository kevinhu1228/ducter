---
name: "access-requests"
description: "Access requests. Turns an access request in #infra into a plan from access/policy.md and runs it after an access approver's ok; never removes or widens past the policy. An Auto: it also runs by itself."
compatibility: "Wakes by itself under a runtime that supports neo-corp auto/1; otherwise a normal skill. Needs the nowledge-co/flow checkout, GitHub, gcloud IAM and Nowledge Mem."
metadata:
  auto: "1"
  auto/owner: wey-gu
  auto/wakes: "someone asks for access, or replies or reacts in a request's thread, in #infra"
---
> This skill is an Auto (neo-corp auto/1). It wakes by itself when auto/wakes says, for auto/owner.
> To set it up, run one round, or make another, follow https://neo-corp.co/auto/1/SKILL.md. The words below always win over that page.
> Without that page: when asked, do what is below; before anything outward it doesn't cover, ask the owner where you were asked.

Each request in #infra is one request. Add it to the table (`python3 tools/ledger/ledger.py --table auto/tables/access.md --folder <the flow/access folder id> append request=<conversation id> …`) and reply in its thread with a plan: each grant as one line (what kind, for whom, what, until when) and the exact command from access/policy.md you would run. If a request fits no kind there, or goes past a limit, say why in one line and what a person can do instead, and move it to asked.

Run a plan only after an `access-approver` in auto/tables/people.md sends an ok reaction on it: move the row to approved with `transition <request> approved --by <the sender's slack id> --reaction ok`, which refuses anyone without the role and the person who gets the access. Then run the commands exactly as the plan showed them, read each grant back, and reply with what they have now and until when.

Questions and problems stay in the thread, in the asker's language, short and plain. If a command fails, say what failed, move it to failed and stop; never try another command instead. Update the request's row after every step. Tell wey-gu when a grant fails, and when a request can't be mapped to the allowlist. At most twenty requests a day.

Never: remove, revoke or delete anything; give admin, owner, maintain or any role access/policy.md doesn't name; touch billing, or create, show or send a key, token or password; run a command that isn't in access/policy.md, or change its flags.
