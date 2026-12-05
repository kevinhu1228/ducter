# Set the schedule

Only for the owner, after the pull request is merged and the pin is saved. Two ways; say which in plain
words.

## Gated (any Auto; required for expenses and payment-adjacent work)

The gate is `gate/neo-corp-gate` in the neo-corp release, one shell script. Install it once from the
same release as this skill (`~/.local/bin/neo-corp-gate`), outside the repository. The pin goes in
`~/.config/neo-corp/pins` (one line per Auto; `chmod 600`).

- **Their own computer** (it must be on at that time). macOS or Linux, one crontab line, in their zone:
  ```text
  CRON_TZ=Asia/Shanghai
  7 9 * * 1  cd ~/src/<repo> && git pull -q --ff-only && neo-corp-gate auto/<name>.md && claude -p "Run one round of auto/<name>.md with the neo-corp-auto skill."
  ```
  For Codex, end with `codex exec "Run one round of auto/<name>.md with the neo-corp-auto skill."`. The
  agent never starts when the gate fails (`&&`).
- **An organization's managed hook** (Claude Code server-managed settings, Codex `requirements.toml`),
  set by its admin: a `UserPromptSubmit` hook that runs the gate on any prompt naming `auto/`.
- **Ducter** gates its own runs.

## Model-checked (tier 1 only: read, draft, comment, push to their own branches, records)

Claude Code's cloud scheduled tasks run while the computer is off, but nothing runs before the model in
each session, so the check is yours (`round.md` step 0). Use `/schedule` (or the scheduled-task tool):
name, the file's `when` (at least an hour apart; `CRON_TZ=<zone>`, a few minutes past the hour), this
repository, only the connectors it needs, and the prompt `Run one round of auto/<name>.md with the
neo-corp-auto skill.` Save the pin in a variable of their **own** cloud environment (never a shared one):
`NEO_CORP_PINS=<the pin line>`. Never set this up for an expense Auto.

## Credentials and permission rules

The guard is what the credentials can do. A GitHub token with only contents and pull requests on the one
repository and no admin; branch protection so it can't merge; a read-only bank view; no deploy keys. Then
remove the tools it never needs. Command patterns come last: they catch the usual spelling, not every
spelling ("isn't a security boundary", Claude Code's own docs). Add them in the owner's settings, never
only in the repository's.

Claude Code (`~/.claude/settings.json`, or the repository's `.claude/settings.json` for a cloud run):
```json
{ "permissions": { "deny": [
  "Bash(gh pr merge *)", "Bash(gh api * /merge*)", "Bash(gh api *-X PUT*)", "Bash(gh release *)",
  "Bash(git push --force*)", "Bash(git push -f*)", "Bash(git push * --force*)", "Bash(git push * -f*)",
  "Bash(git push origin main*)", "Bash(git push origin HEAD:main*)", "Bash(git push origin master*)",
  "mcp__nowledge-mem__cloud_mailbox_send", "mcp__claude_ai_Gmail__*"
] } }
```
Codex (`~/.codex/rules/neo-corp.rules`):
```text
prefix_rule(pattern=["gh", "pr", "merge"], decision="forbidden", justification="an Auto never merges")
prefix_rule(pattern=["gh", "release"], decision="forbidden", justification="an Auto never releases")
prefix_rule(pattern=["git", "push", ["--force", "-f", "--force-with-lease"]], decision="forbidden", justification="never force-push")
```
Check them with `codex execpolicy check`; match the connector names to the ones their agent shows.
