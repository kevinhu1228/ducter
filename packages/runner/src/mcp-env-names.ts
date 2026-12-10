// D940 (the open call, research/304 row 11): which secret-shaped login-shell variables a task
// started from untrusted content (D780) may still carry: only those the person's own harness
// config names for one of their MCP servers. Without them that server never mounts in such a task
// (hel 2026-12-09: the Prow MCP read `bearer_token_env_var = "STI_MCP_API_KEY"`), yet handing an
// untrusted task every token in .zshrc is what D780 refuses.
//
// Only the variable NAMES are read from the config, never a value from it (a literal value in the
// config is the person's own and reaches the server through the harness as before). Sources:
//   - Codex `config.toml`: `mcp_servers.<name>.bearer_token_env_var`, `.env_vars` (names Codex
//     passes on to a stdio server) and `.env_http_headers` (header -> variable name);
//   - Claude Code's user-scope MCP servers (`<CLAUDE_CONFIG_DIR or ~>/.claude.json`, top-level
//     `mcpServers`): every `${NAME}` / `${NAME:-default}` its command, args, env, url or headers
//     refer to. A project's `.mcp.json` is never read: in a task that is the task's own folder,
//     which untrusted content may have written.
// Other agents: none (they keep D940's rule: no secret-shaped name at all).

const NAME = /^[A-Za-z_][A-Za-z0-9_]*$/;
const REF = /\$\{([A-Za-z_][A-Za-z0-9_]*)(?::-[^}]*)?\}/g;

const isRecord = (v: unknown): v is Record<string, unknown> => !!v && typeof v === "object" && !Array.isArray(v);

/** The variable names Codex's own config routes into the person's MCP servers. */
export function codexMcpEnvNames(config: unknown): string[] {
  const servers = isRecord(config) && isRecord(config.mcp_servers) ? config.mcp_servers : {};
  const out = new Set<string>();
  const add = (v: unknown) => typeof v === "string" && NAME.test(v) && out.add(v);
  for (const s of Object.values(servers)) {
    if (!isRecord(s)) continue;
    add(s.bearer_token_env_var);
    if (Array.isArray(s.env_vars)) for (const n of s.env_vars) add(n);
    if (isRecord(s.env_http_headers)) for (const n of Object.values(s.env_http_headers)) add(n);
  }
  return [...out];
}

/** The `${NAME}` references in Claude Code's user-scope MCP servers (`.claude.json` `mcpServers`). */
export function claudeMcpEnvNames(json: unknown): string[] {
  const servers = isRecord(json) && isRecord(json.mcpServers) ? json.mcpServers : {};
  const out = new Set<string>();
  const walk = (v: unknown, depth: number): void => {
    if (depth > 4) return;
    if (typeof v === "string") for (const m of v.matchAll(REF)) out.add(m[1]!);
    else if (Array.isArray(v)) for (const x of v) walk(x, depth + 1);
    else if (isRecord(v)) for (const x of Object.values(v)) walk(x, depth + 1);
  };
  for (const s of Object.values(servers)) if (isRecord(s)) for (const k of ["command", "args", "env", "url", "headers"]) walk(s[k], 0);
  return [...out];
}
