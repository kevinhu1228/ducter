# Start one from a sentence

The person said what they want done again and again. All of it happens in this conversation, with one
question.

1. **Stakes.** If it checks expenses, touches payments, or writes anything others will act on as settled,
   it needs the gate ([`schedule.md`](schedule.md)): say so plainly and offer the gated way (their own
   computer's scheduler, or a runtime that runs the gate's checks itself), or a low-stakes version that only drafts a list for them. Never set
   it up on a cloud schedule alone. Everything else (pull requests, digests, answers) needs no gate but
   still takes steps 2–6: never a scheduled task with its own prompt instead of the file.
2. **Shape.** Read the closest file in `templates/` and fill it from their sentence. Default what is safe
   to default (a time, a weekday window, their time zone as an IANA name) and say each default in the
   read-back. Never default a money limit, a person or a place. `owner:` is their login (letters, digits,
   `. _ @ -`), never a display name like "Mia Wong" or 王敏 (the gate refuses it): take the one you already have (who Mem
   says you work for, the repository's owner, git's email) and say it in the read-back; ask only if none.
3. **The rules, written before the read-back.** Every limit is in one document in the repository
   (`rules/…`), named on one line, `policy: rules/<name>.md`, never a line you invent in the file. Use the organization's document if one exists; else write **their
   own words** from `starters/` (`expense-policy.md`, `release-runbook.md`, `keeper-words.md`): every
   number they said and nothing they didn't, with the document's owner named at the top.
4. **One read-back, one question.** At most ten short lines: what it does; when; where its items come
   from; that only their yes makes it do more; what it never does; each document's clauses as written;
   where results go. Then one question that also carries anything you couldn't default: a missing limit,
   or where items come from ("Where do receipts arrive: photos you send me, a folder, your mail?"). Stop.
   A Mem folder they name: find its id yourself first ([`mem.md`](mem.md)), never ask for an id.
5. **On their yes:**
   - One pull request with `auto/<name>.md`, the documents, and this skill's whole folder
     (`.claude/skills/neo-corp-auto/` for Claude Code, `.agents/skills/` for Codex), even if it is
     untracked here: a cloud run and the gate see only what is committed. Don't ask. Say: **"It starts once
     this pull request is merged."**
   - After the merge: pull, then the pin, which is **theirs to make**. Show them the one command and say:
     **"Pinning is yours: run this one command."** (`neo-corp-gate print auto/<name>.md >>
     ~/.config/neo-corp/pins`, `schedule.md`). Never run it for them, even on "do what you suggest".
     Without the gate, there is no pin: tier 1 only.
   - Set the schedule: [`schedule.md`](schedule.md).
6. **Run the first round now, in this conversation,** unless they said not to (`round.md`; gated: once
   `neo-corp-gate check` passes; expense work without the gate: the draft list only, no records). If it finds no items, say once where it looked and
   how items get there; then one line on where they'll see results.
