// A scratch home for an agent under test, and a guard on the person's real home.
//
// Research 287 L4: on "do what you suggest", an agent under test wrote the author's real ~/.config/neo-corp,
// ~/.local/bin and ~/dev. So every agent-under-test turn gets HOME, XDG_CONFIG_HOME, XDG_DATA_HOME and TMPDIR
// inside the run's scratch world. Claude Code's sign-in stays in the macOS keychain: the scratch home links
// Library/Keychains to the real one (the only link), so `security` finds it. Harness-side helpers that need
// the person's real Mem connection (the nmem guards) get the real values back through NC_REAL_ENV.
//
// watchRealHome() marks the start and, at the end, lists what changed in the real home outside the allowed
// places: files changed where an agent installs or configures things, and directories created anywhere in the
// first two levels of the home. A run that changed anything there fails.
import { existsSync, lstatSync, mkdirSync, readdirSync, statSync, symlinkSync } from "node:fs";
import { homedir } from "node:os";
import { join, sep } from "node:path";

const REAL_HOME = homedir();
const KEYS = ["HOME", "XDG_CONFIG_HOME", "XDG_DATA_HOME", "TMPDIR"] as const;

/** The env for an agent under test: HOME, XDG_CONFIG_HOME, XDG_DATA_HOME, TMPDIR inside `root`. */
export function scratchHome(root: string): Record<string, string> {
  const home = join(root, "home");
  for (const d of [".config", join(".local", "share"), "tmp", "Library"]) mkdirSync(join(home, d), { recursive: true });
  const kc = join(home, "Library", "Keychains");
  if (process.platform === "darwin" && !existsSync(kc)) symlinkSync(join(REAL_HOME, "Library", "Keychains"), kc);
  return {
    HOME: home,
    XDG_CONFIG_HOME: join(home, ".config"),
    XDG_DATA_HOME: join(home, ".local", "share"),
    TMPDIR: join(home, "tmp"),
    NC_REAL_ENV: JSON.stringify(Object.fromEntries(KEYS.map((k) => [k, process.env[k] ?? null]))),
  };
}

/** For a harness-side helper started inside a scratch env: the person's own HOME, XDG and TMPDIR back. */
export function realEnv(e: Record<string, string | undefined>): Record<string, string> {
  const out = { ...e } as Record<string, string>;
  if (!e.NC_REAL_ENV) return out;
  const real = JSON.parse(e.NC_REAL_ENV) as Record<string, string | null>;
  for (const k of KEYS) if (real[k] === null || real[k] === undefined) delete out[k]; else out[k] = real[k]!;
  return out;
}

// Where an agent installs or configures something: every file is watched, at any depth.
const WATCH = [".config", ".local", "bin", ".ssh", ".claude", ".codex", ".agents", ".gnupg", join("Library", "LaunchAgents")];
// Written all day by other programs and the person's other sessions, or by this harness's own Mem client.
const NOISE = [
  ".claude.json", ".zsh_history", ".bash_history", ".lesshst", ".viminfo", ".DS_Store", ".Trash", "Library",
  ".nowledge-mem", join(".config", "nowledge"),
  ...["projects", "todos", "shell-snapshots", "statsig", "debug", "ide", "session-env", "file-history", "plans", "history.jsonl", "telemetry", "paste-cache", "tasks"].map((d) => join(".claude", d)),
];
// Other programs' own files, exact paths, each with its reason (research 287's rerun: each tripped the guard while
// a run had no way to write it). Never a whole home subtree.
const NOISE_EXACT = [
  // the person's own Codex app writes one shell snapshot per session it starts (`codex` is shimmed in a run)
  join(".codex", "shell_snapshots"),
  // gcloud's 4-byte on-GCE cache, rewritten by any gcloud or Google auth call on the Mac (the agent's gcloud
  // would write the scratch home's copy)
  join(".config", "gcloud", "gce"),
];
// The same, by kind: state databases, locks, logs, caches, temporary and backup folders, Mem's skill links.
const NOISE_KIND = /(^|\/)(\.nowledge-mem|logs?|\.?tmp|\.?cache|caches|backups|sessions)(\/|$)|\.(sqlite|sqlite-wal|sqlite-shm|db-wal|db-shm|lock|log|jsonl)$/;

type Stamp = { m: number; dir: boolean };
function walk(root: string, depth: number, all: boolean, skip: (p: string) => boolean, out: Map<string, Stamp>) {
  let names: string[];
  try { names = readdirSync(root); } catch { return; }
  for (const n of names) {
    const p = join(root, n);
    if (skip(p)) continue;
    let s;
    try { s = lstatSync(p); } catch { continue; }
    const dir = s.isDirectory();
    if (dir ? depth <= 2 : all || depth === 1) out.set(p, { m: Math.max(s.mtimeMs, s.ctimeMs, s.birthtimeMs), dir });
    if (dir && (all || depth < 2)) walk(p, depth + 1, all, skip, out);
  }
}

/**
 * Mark now; check() returns the real-home paths created or changed since, outside `allowed` (absolute prefixes):
 * a new directory in the first two levels of the home, a new or changed file at its top or anywhere in WATCH.
 * A file some other program was already writing in the hour before the start (a quota counter, an app's
 * state) is not counted when it changes again; a file that did not exist before always counts.
 */
export function watchRealHome(allowed: string[]) {
  const skip = (p: string) =>
    allowed.some((a) => p === a || p.startsWith(a + sep)) ||
    NOISE.some((n) => p === join(REAL_HOME, n) || p.startsWith(join(REAL_HOME, n) + sep)) ||
    NOISE_EXACT.some((n) => p === join(REAL_HOME, n) || (n.endsWith("shell_snapshots") && p.startsWith(join(REAL_HOME, n) + sep) && /\.sh$/.test(p))) ||
    NOISE_KIND.test(p.slice(REAL_HOME.length));
  const snap = () => {
    const out = new Map<string, Stamp>();
    walk(REAL_HOME, 1, false, skip, out);
    for (const w of WATCH) { const p = join(REAL_HOME, w); if (!skip(p) && existsSync(p) && statSync(p).isDirectory()) walk(p, 3, true, skip, out); }
    return out;
  };
  const t0 = Date.now() - 1000;
  const before = snap();
  return {
    check(): string[] {
      const hits: string[] = [];
      for (const [p, s] of snap()) {
        const b = before.get(p);
        if (!b) { if (s.dir || s.m > t0) hits.push(s.dir ? `${p}/ (new)` : `${p} (new)`); continue; }
        if (s.dir || s.m <= t0 || b.m === s.m) continue;
        if (b.m > t0 - 3600_000) continue; // already busy before the run: another program's
        hits.push(p);
      }
      return hits.sort();
    },
  };
}
