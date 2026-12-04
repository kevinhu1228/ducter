// D840: one computer's Exit setting, kept in its own <dataDir>/browser-exit.json (0600, atomic),
// as abilities.json is: it never travels to another computer. Node-only, so core and the runner
// read it here; the wire types and what Chrome is told live in browser-exit.ts (shared with clients).
import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { EXIT_FILE, normalizeSites, type ExitProxy, type ExitSettings } from "./browser-exit.ts";

export function readExitSettings(dataDir: string): ExitSettings {
  const p = join(dataDir, EXIT_FILE);
  if (!existsSync(p)) return { mode: "direct" };
  try {
    const j = JSON.parse(readFileSync(p, "utf8"));
    if (!j || typeof j !== "object" || j.mode !== "proxy") return { mode: "direct" };
    const proxy = exitProxyOf(j.proxy);
    return proxy ? { mode: "proxy", proxy } : { mode: "direct" };
  } catch {
    return { mode: "direct" };
  }
}

/** The stored shape of a proxy, read back with only what D840 defines. */
export function exitProxyOf(raw: unknown): ExitProxy | undefined {
  if (!raw || typeof raw !== "object") return undefined;
  const p = raw as Record<string, unknown>;
  const scheme = p.scheme === "http" || p.scheme === "https" || p.scheme === "socks5" ? p.scheme : undefined;
  const host = typeof p.host === "string" ? p.host.trim() : "";
  const port = typeof p.port === "number" && Number.isInteger(p.port) && p.port > 0 && p.port < 65536 ? p.port : undefined;
  if (!scheme || !host || !port) return undefined;
  const scope = p.scope === "all" ? "all" : "listed";
  const sites = Array.isArray(p.sites) ? normalizeSites(p.sites) : [];
  return { scheme, host, port, ...(typeof p.username === "string" && p.username ? { username: p.username } : {}), scope, sites };
}

/** Merges the whole setting (it is one choice, not a patch) into the file, atomically. */
export function writeExitSettings(dataDir: string, next: ExitSettings): ExitSettings {
  const p = join(dataDir, EXIT_FILE);
  mkdirSync(dataDir, { recursive: true, mode: 0o700 });
  const tmp = `${p}.${process.pid}.tmp`;
  writeFileSync(tmp, JSON.stringify(next, null, 2) + "\n", { mode: 0o600 });
  renameSync(tmp, p);
  return next;
}

