# Start one from a sentence

The person said what they want done again and again. All of it happens in this conversation, with one
question.

1. **Who.** The owner is the person you're talking to. Their name comes from Mem (`list_spaces`, their
   working memory) or `git config user.name`; their GitHub login from the repository or Mem. Use the Space
   marked `write_default` unless they named one.
2. **Shape.** Read the closest file in `templates/` and fill it from their sentence. Default everything
   you can and say the default in the read-back ("I took your GitHub login as alex, from your PRs";
   "09:00 to 19:00, since you didn't say"). Ask nothing before the read-back: the read-back's one
   question is the only one, and a default they disagree with is their answer to it.
3. **The rules, saved and read back in this same turn, before the read-back.** Every limit is a
   document, never a line you invent in the file. Don't wait for their yes to save them: the read-back
   must come from what Mem holds.
   - `artifact_search` Mem for a document that already rules this (an expense policy, a release
     runbook). If one exists, use it and note its id and revision.
   - If none: write **their own words** as a short document from `starters/` (`expense-policy.md`,
     `release-runbook.md`, `keeper-words.md`), every number they said and nothing they didn't, and save it
     with `artifact_add` in `Rules/` (`规则/` for a Chinese speaker).
   - The floor: `artifact_search` for the organization's floor (`底线`, `floor`); if none, save
     `starters/floor.md` in the same folder. The floor is always in `policy`.
   - Call `artifact_read` on every document you'll rely on, the ones you just saved included, and take
     the read-back from what it returned.
4. **One read-back, one question.** At most ten short lines: what it does; when, in their time zone; that
   only their yes makes it do more; what it never does; each document with its version and its checkable
   clauses in plain words (amounts, monthly sums, categories, receipts, the last step); where results go;
   where they'll see them. End with one question ("Shall I set it up like this?") and stop.
5. **On their yes** (a correction instead: change, read back again):
   - Write `auto/<name>.md`: front matter as in the template (`owner:` their name, `policy:` the documents
     as `mem:artifact/<id>`, `records:` the ledger folder) and the line "Only {owner}'s yes makes this do
     more." under it.
   - Make sure this skill's folder is **committed** in the repository, where your agent reads project
     skills (Claude Code: `.claude/skills/neo-corp-auto/`; Codex and most others: `.agents/skills/neo-corp-auto/`):
     if it's already there, add it to the commit; if not, copy this folder there (your agent may ask the
     person once before writing). Scheduled runs and teammates then get it from the clone with nothing to
     install. If they decline, go on and say a scheduled run won't know this skill.
   - Scheduled runs read the default branch. If it's the person's own repository and they may push there,
     commit both (the file and the skill folder) to the default branch and push. Otherwise commit on a branch, open a pull request, and
     say the schedule starts reading the file once they merge it. Either way, come back to the branch you
     started on, so the file stays in front of them. If you can't push, say the files are written and need
     committing.
   - Set the schedule: [`schedule.md`](schedule.md).
6. **Run the first round now** ([`round.md`](round.md)) unless they said not to, over whatever is
   already waiting (receipts already there, PRs open now), whatever period their sentence named. Then one line each:
   what it did, and where they'll see it again (the records in Mem, the run in the scheduled task's
   History, the pull request).

No repository: save the file in Mem as `Autos/<name>.md` instead and schedule without a repository.
No Mem: see [`mem.md`](mem.md).
