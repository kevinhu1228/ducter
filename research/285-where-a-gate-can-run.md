# 285: Where a check can run before the agent acts, out of a teammate's reach

2026-12-05, for the Neo-Corp standard (D-PENDING-STD). Documentation read, nothing signed in, no harness
run. The question: an Auto's round must not start unless the owner's pin matches the file, its policy and
the skill (`design/flow-repo/neo-corp/auto/gate/neo-corp-gate`). Where can that check run **before the
model acts**, configured **somewhere a teammate's commit cannot change**?

## The check itself

`neo-corp-gate auto/<name>.md`: POSIX sh and git, nmem optional. It computes `git rev-parse HEAD:<path>`
for the Auto file, each repository document in its `policy:`, the skill folder and the agent settings
files (`.claude/settings.json`, `.mcp.json`, `.codex/config.toml`, `.codex/hooks.json`, `.codex/rules`),
reads the pin from outside the repository (a variable, a file in the owner's home, or a private Mem
memory), and exits 1 with one line on any difference, a missing pin or an owner change. Identity is
whoever can read the pin: another account has none. VERIFIED by `gate/test.sh` (12 cases, 0 fail): a
committed or uncommitted policy edit, a skill edit, an added `.claude/settings.json`, an owner change, a
missing pin store, and the reverted cases passing again.

## Per place

| Place | Runs before the model? | Out of a teammate's commit? | Verdict |
|---|---|---|---|
| **The owner's own scheduler** (cron, launchd, systemd timer, Task Scheduler) running `neo-corp-gate auto/x.md && claude -p "…"` or `&& codex exec "…"` | Yes: the agent never starts on a non-zero exit (shell `&&`) | Yes: the crontab and the pin file live in the owner's account | **Real gate.** INFERRED from shell semantics; not run live |
| **Ducter's runtime** | Yes: a file applies only at the blob its owner said yes to (D829, D831) | Yes: the owner's Log | **Real gate**, Ducter's own way. VERIFIED in Ducter's tests |
| **Claude Code, user `~/.claude/settings.json` hook** (local) | Yes: `UserPromptSubmit` exit 2 "Blocks the prompt"; `PreToolUse` exit 2 "Blocks the tool call". `SessionStart` cannot block ("the session … proceeds") | **No.** "a `"disableAllHooks": false` in a project's `.claude/settings.json` overrides a `true` in your user settings": precedence lets a project file turn user hooks off with `disableAllHooks: true` | **Defeatable** by one committed line, unless `.claude/` is owner-reviewed (CODEOWNERS plus branch protection). DOCUMENTED (code.claude.com/docs/en/hooks) |
| **Claude Code, managed settings** (Team/Enterprise, server-managed) | Yes, as above | Yes: "Only `disableAllHooks` set at the managed settings level can disable managed hooks"; `allowManagedHooksOnly` blocks user and project hooks | **Real gate**, set by the organization's Owner for every member. DOCUMENTED; not tried |
| **Claude Code cloud scheduled tasks** (Anthropic-hosted) | The setup script runs "before Claude Code launches" and a non-zero exit makes the session fail to start, **but** it is "skipped when a cached environment exists", so it doesn't run per session. User-level hooks don't apply: "If you have SessionStart hooks in your user-level `~/.claude/settings.json`, don't expect them in the cloud"; Anthropic-hosted sessions run hooks from server-managed settings and the repository | Repository hooks: no. Managed: yes | **Model-checked**, unless the organization sets a managed hook. DOCUMENTED (cloud-environments, claude-code-on-the-web) |
| **Codex, user `~/.codex/hooks.json` or `[hooks]`** (local, `codex` and probably `codex exec`) | `PreToolUse` and `UserPromptSubmit` block with exit 2 | Hooks load additively; "user and system hooks can still load in untrusted projects"; project hooks need trust. Whether a project `config.toml` `[features] hooks = false` turns user hooks off is **not documented** | **Probably real, unverified.** Whether hooks run under `codex exec` is not documented either. Use the scheduler pre-step instead |
| **Codex, managed `requirements.toml`** | Yes | Yes: `allow_managed_hooks_only` | **Real gate** for organizations. DOCUMENTED |
| **CI** (a scheduled GitHub Actions workflow that runs the gate, then the agent) | Yes | **No**: the workflow file is in the repository | **Defeatable**, unless `.github/` is owner-reviewed. A *required check* on pull requests can stop a policy or skill change from merging without review, which is a different, useful control |

## Permission rules: what they hold

Claude Code: "A Bash rule matches the command text Claude writes … It doesn't match the same program invoked
in a different form, so a deny or ask rule covers the invocation Claude usually produces and isn't a
security boundary around the program." Compound commands are split, and deny applies "when any subcommand
matches". A **tool-name** deny (`"mcp__nowledge-mem__cloud_mailbox_send"`, `"mcp__*"`) removes the tool
from the model's context, which is a real boundary for that tool. DOCUMENTED (code.claude.com/docs/en/permissions).
Codex `prefix_rule(pattern=[…], decision="forbidden")` in `~/.codex/rules/*.rules` matches a command prefix;
"the most restrictive wins". DOCUMENTED (learn.chatgpt.com/docs/agent-configuration/rules); experimental.

So the order of trust is: credentials that cannot do the act (a token without merge, a read-only bank
view) > a removed tool > a Bash pattern > words.

## Implications for Ducter

- The standard says, per path, whether its gate is real, and calls the rest **model-checked**.
- Tier 2 work (expense checking and anything payment-adjacent) runs only where the gate is real: the
  owner's own scheduler, Ducter, or an organization's managed hook. Plain cloud scheduled tasks keep to
  tier 1 (read, draft, comment, write records).
- The gate pins the agent settings files too, which closes the `disableAllHooks` commit for every place
  where the gate runs before the agent.
- Owed: a live run of the scheduler pre-step with `claude -p` and `codex exec`, and a check whether a
  Codex project config can turn user hooks off.

**Summary.** A real gate exists today in three places: the owner's own scheduler (gate, then agent), Ducter,
and an organization's managed hooks. A user-level Claude Code hook can be switched off by one committed line,
cloud scheduled tasks run no per-session pre-step, and CI workflows live in the repository they guard.
Those paths are model-checked and keep to low-stakes work.
