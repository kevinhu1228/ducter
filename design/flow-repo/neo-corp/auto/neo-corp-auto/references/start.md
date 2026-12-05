# Start one from a sentence

The person said what they want done again and again. All of it happens in this conversation, with one
question.

1. **Who.** The owner is the signed-in account you run as: the Mem account (`mem.md`), or else the
   GitHub login from `gh api user`. Never `git config user.name`. If you can't tell, say so and stop.
2. **Shape.** Read the closest file in `templates/` and fill it from their sentence. Default what is safe
   to default (a time, a weekday window) and say each default in the read-back. Never default a money
   limit, a person or a place.
3. **The rules, saved and read back before the read-back's question.** Every limit is a document, never a
   line you invent in the file.
   - Look for a document that already rules this (`mem.md`); if one exists, use its newest version its
     owner approved, and note it.
   - If none: write **their own words** as a short document from `starters/` (`expense-policy.md`,
     `release-runbook.md`, `keeper-words.md`), every number they said and nothing they didn't.
   - The floor is `starters/floor.md`, always, plus the organization's own if there is one. Never list it
     in `policy`.
4. **One read-back, one question.** At most ten short lines: what it does; when, in their time zone; where
   its items come from; that only their yes makes it do more; what it never does; each document's
   clauses as written (not a summary) with its version; where results go. Then one question that also
   carries anything you couldn't default: a missing limit ("what's the most per bill?"), or where items
   come from ("Where do receipts arrive: photos you send me, a folder, your mail?"). Stop.
5. **On their yes** (a correction instead: change, read back again):
   - Write `auto/<name>.md` from the template, with the template's two lines under the front matter.
   - Put this skill's folder in the repository where agents read project skills (`.claude/skills/` for
     Claude Code, `.agents/skills/` for Codex), asking once before writing there.
   - Commit both on a branch and open a pull request. Push to the default branch only if they say so.
   - **Pin it** ([`round.md`](round.md) step 0 says how): in their own context, record their approval of
     this file, its documents and the skill, by content.
   - Set the schedule: [`schedule.md`](schedule.md). If it waits for a merge, say so.
6. **Run the first round now** ([`round.md`](round.md)) unless they said not to. If it finds no items, say
   once where it looked and how items get there; then one line on where they'll see results.

No repository: keep the file in Mem (`mem.md`). No Mem and no repository: ask which one to use.
