---
name: "auto-sync"
description: "Keeps the Autos in the team's repository and the keeper's runtime in step: brings in what merged on main, and proposes what changed in the runtime as one pull request per Auto."
compatibility: "Wakes by itself under a runtime that supports neo-corp auto/1; otherwise a normal skill."
metadata:
  auto: "1"
  auto/owner: "lin"
  auto/wakes: "when look.sh prints an item that is new, looked at every 10 minutes"
---
> This skill is an Auto (neo-corp auto/1). It wakes by itself when auto/wakes says, for auto/owner.

Work in the checkout of the team's repository. Each round:

1. Pull main. If main has changes that aren't committed, or the pull doesn't fast-forward, stop and tell lin in one line.
2. Bring in what changed on main: for each folder under `auto/` whose `SKILL.md` changed since the last round, import it. A new Auto waits for its owner to start it, and a change that lets an Auto do more waits for its owner's yes. Never answer it, never add `--force`, and never change another Auto yourself.
3. Propose what changed in the runtime, for the Autos kept in the repository only: on the branch `auto/<name>`, put the exported file, commit it, push the branch, and open a pull request, or update the one already open. Never merge it.
4. Write one line for the round, for example "imported expenses; proposed #31 for access", or "nothing new".

Never: merge a pull request; push to main; widen another Auto or answer its owner's ask; change anything but `auto/<name>/SKILL.md` in a pull request you open.
