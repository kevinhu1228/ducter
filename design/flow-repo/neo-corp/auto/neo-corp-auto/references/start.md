# Start one from a sentence

The person said what they want done again and again. All of it happens in this conversation, with one
question.

1. **Stakes.** If it checks expenses, touches payments, or writes anything others will act on as settled,
   it needs the gate ([`schedule.md`](schedule.md)): say so plainly and offer the gated way (their own
   computer's scheduler, or Ducter), or a low-stakes version that only drafts a list for them. Never set
   it up on a cloud schedule alone.
2. **Shape.** Read the closest file in `templates/` and fill it from their sentence. Default what is safe
   to default (a time, a weekday window, their time zone as an IANA name) and say each default in the
   read-back. Never default a money limit, a person or a place.
3. **The rules, written before the read-back.** Every limit is in one document in the repository
   (`rules/…`), named on one line, `policy: rules/<name>.md`, never a line you invent in the file. Use the organization's document if one exists; else write **their
   own words** from `starters/` (`expense-policy.md`, `release-runbook.md`, `keeper-words.md`): every
   number they said and nothing they didn't, with the document's owner named at the top.
4. **One read-back, one question.** At most ten short lines: what it does; when; where its items come
   from; that only their yes makes it do more; what it never does; each document's clauses as written;
   where results go. Then one question that also carries anything you couldn't default: a missing limit,
   or where items come from ("Where do receipts arrive: photos you send me, a folder, your mail?"). Stop.
5. **On their yes:**
   - Write `auto/<name>.md`, the documents, and this skill's folder (`.claude/skills/` for Claude Code,
     `.agents/skills/` for Codex), on a branch, and open a pull request. Say: **"It starts once this pull
     request is merged."**
   - After the merge: the pin. Run `neo-corp-gate print auto/<name>.md` and save the line where only they
     keep it (`schedule.md`), never in the repository. Without the gate, there is no pin: tier 1 only.
   - Set the schedule: [`schedule.md`](schedule.md).
6. **Run the first round now** unless they said not to. If it finds no items, say once where it looked and
   how items get there; then one line on where they'll see results.
