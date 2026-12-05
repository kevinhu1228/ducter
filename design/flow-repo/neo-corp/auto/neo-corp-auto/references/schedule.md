# Set the schedule

Use the scheduler your agent has, one that runs when the person's computer is off. In Claude Code it is
the `/schedule` command (or the scheduled-task tool you have), which makes a cloud scheduled task.

- **Name:** the title.
- **When:** the file's `when`, at least an hour apart (the cloud's limit), in the owner's zone with
  `CRON_TZ=<zone>` before the cron, a few minutes past the hour: `CRON_TZ=Asia/Shanghai 7 9 * * 1`, not
  `0 9`. More often than hourly asked for: say hourly is the most a cloud run can wake, and for pull
  requests offer a GitHub pull-request trigger as well.
- **Repository:** this one (none for a file kept in Mem).
- **Connectors:** Mem, plus only what the file's `accounts` names.
- **Prompt, this one line and nothing more:** `Run one round of auto/<name>.md with the neo-corp-auto skill.`
  (kept in Mem, with no repository to carry the skill: `Run one round of the file saved in Mem as
  Autos/<name>.md with the neo-corp-auto skill; if you don't have it, read and follow
  https://raw.githubusercontent.com/nowledge-co/neo-corp/auto/auto/neo-corp-auto/SKILL.md first.`).
  Never copy the rules into the prompt: the file and its documents are the one place they live, so a
  change to them reaches the next run.

**If no scheduler works** (no tool, not signed in, no cloud plan, the organization turned scheduled tasks
off): never say it's scheduled. One line, with the prompt to paste, for Claude Code: "Open
claude.ai/code/routines → New task, paste `Run one round of auto/<name>.md with the neo-corp-auto skill.`, pick
this repository, weekdays at 09:07."
