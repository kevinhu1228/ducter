# Set the schedule

Use the scheduler your agent has, one that runs when the person's computer is off. In Claude Code it is
`/schedule` (or the scheduled-task tool), which makes a cloud scheduled task under the person's own
account.

**First:** only for the owner, signed in as themselves (`round.md` step 0), and only after the pin.

- **Name:** the title. **When:** the file's `when`, at least an hour apart (the cloud's limit), in the
  owner's zone with `CRON_TZ=<zone>`, a few minutes past the hour (`CRON_TZ=Asia/Shanghai 7 9 * * 1`).
  More often asked for: say hourly is the most; for pull requests offer a pull-request trigger too.
- **Repository:** this one (none for a file kept in Mem).
- **Connectors and credentials:** Mem, plus only what the file's work needs, each as narrow as it comes
  (below).
- **Prompt, one line:** `Run one round of auto/<name>.md with the neo-corp-auto skill.` Without Mem, add
  the pin: `Pinned: <the content ids from the pin>.` Kept in Mem with no repository: `Run one round of
  the file saved in Mem as Autos/<name>.md with the neo-corp-auto skill at commit <commit>; if you don't
  have it, read
  https://raw.githubusercontent.com/nowledge-co/neo-corp/<commit>/auto/neo-corp-auto/SKILL.md`, always a
  commit, never a branch name. Never copy the rules into the prompt.
- **Budget:** no more often than `when`; an inbox at most 20 items a day unless the owner said a number.

**Narrow credentials (say this once, in plain words).** A GitHub token that can push to their PR branches
and can't merge or change settings (a fine-grained token with only contents and pull requests on the one
repository); a bank or card view that is read-only; no deploy keys. Where the harness has deny rules, add
them with the Auto, for example in `.claude/settings.json`:

```json
{ "permissions": { "deny": ["Bash(gh pr merge:*)", "Bash(git push --force:*)", "Bash(git push -f:*)", "Bash(gh release create:*)"] } }
```

**If no scheduler works:** never say it's scheduled. One line with the prompt to paste, for Claude Code:
"Open claude.ai/code/routines → New task, paste `Run one round of auto/<name>.md with the neo-corp-auto
skill.`, pick this repository, weekdays at 09:07."
