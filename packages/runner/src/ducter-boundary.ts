// D944: Ducter's own folder is Ducter's data, not a task's (research/304 row 10: on 2026-12-09 a
// task read ~/.ducter/ducter.db with sqlite to find a message it had sent).
//
// Two layers. Every task's brief says it in one line (brief.ts, "Out of scope"), naming the folder
// and the task's own folders inside it (scratch, evidence), which it keeps using. And where the
// harness holds per-session deny rules, Ducter's private files are denied to its file tools:
//   - Claude Code: `--disallowed-tools` permission rules, `Read(//abs/path)` and `Edit(//abs/path)`
//     (`//` is an absolute path; Read rules cover Read, Grep and Glob; Edit rules every file-writing
//     tool). Its Bash is not covered: a deny on `Bash(sqlite3 …)` would only stop the one spelling,
//     so the brief line is what holds there.
//   - Codex: its sandbox has writable roots but no per-path read deny to set for one session
//     (config `sandbox_workspace_write` only widens writes), so only the brief line holds.
//   - pi, DeepSeek Harness and the ACP agents: no per-session path rules either (OAR refuses tool
//     denial for most of them); the brief line only.
// Only Ducter's own files are listed, never the whole folder: a task's scratch, evidence and
// worktree folders, the pictures handed to it and its own key file (task-keys/<task>.env, which
// ask_for_key tells it to source) live under it too. On Windows no rule is set
// (Claude Code's path form differs there): the brief line only.
import { join } from "node:path";

/**
 * Ducter's private files, relative to its data folder (gitignore-style, as Claude Code reads a
 * rule's path): its databases, keys and secrets, settings, logs, kept sign-ins and the partners'
 * own folders. A single `*` never crosses a `/`, so `*.db` is only the top level's.
 */
export const DUCTER_PRIVATE = [
  "*.db",
  "*.db-*",
  "*.env",
  "env",
  "*.secret",
  "*.log",
  "settings.json",
  "key-grants.json",
  "apns.json",
  "channels.json",
  "kept-keys/**",
  "saved/**",
  "browser-profiles/**",
  "partner/**",
  "partners/**",
] as const;

/** Claude Code deny rules for Ducter's private files under `dataDir` (none on Windows or without a folder). */
export function ducterDenyRules(dataDir: string | undefined): string[] {
  // A POSIX absolute path only: a Windows one (C:\…) takes another rule form in Claude Code.
  if (!dataDir || !dataDir.startsWith("/")) return [];
  const root = dataDir.replace(/\/+$/, "");
  return DUCTER_PRIVATE.flatMap((p) => [`Read(/${join(root, p)})`, `Edit(/${join(root, p)})`]);
}
