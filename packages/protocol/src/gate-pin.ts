// D950: one yes, not two. An Auto file whose words say "start each item only through
// `neo-corp-gate run …`" is checked by that gate against a pin line in the owner's own account
// (`${NEO_CORP_HOME:-~/.config/neo-corp}/pins`, chmod 600). The owner's yes in Ducter (a Go on a
// file change, a Start, an apply) is the same yes, so Ducter writes that line itself, on the
// computer the Auto runs on.
//
// `gatePinLine` is `neo-corp-gate print --ref <commit> auto/<name>.md`, computed from the commit's
// tree as GitHub lists it (no checkout): the same owner, the same commit, the same surface id (every
// path an agent reads as instructions, hashed as `git hash-object` hashes the script's list).
// `protocol/test/gate-pin.test.ts` runs the script itself (a copy, `test/gate/neo-corp-gate`) on a
// fixture repository and checks the two lines are equal. Only the one-file form, `auto/<name>.md`:
// Ducter applies no folder Auto (D909). Where the script would refuse, this refuses too (no line).
//
// `writeGatePin` is the one writer, on the home and on a worker (its `gate_pin` op): only a line of
// that exact shape, replacing an older line for the same Auto and leaving every other line as it was;
// the folder 700, the file 600, written whole by a rename.
import { createHash, randomBytes } from "node:crypto";
import { chmodSync, existsSync, lstatSync, mkdirSync, readFileSync, renameSync, rmSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";

/** One entry of a commit's tree, as `git ls-tree -r -t` or GitHub's recursive tree lists it. */
export interface GateTreeEntry {
  path: string;
  mode: string;
  type: "blob" | "tree" | "commit";
  sha: string;
}

export type GatePin = { ok: true; auto: string; owner: string; line: string } | { ok: false; why: string; owner?: string };

/** The only line Ducter writes (and a worker accepts). */
export const GATE_PIN_LINE = /^auto\/[A-Za-z0-9._-]*\.md owner=[A-Za-z0-9._@-]+ commit=[0-9a-f]{40} surface=[0-9a-f]{40}$/;
const ONE_FILE = /^auto\/[A-Za-z0-9._-]*\.md$/;
const SHA = /^[0-9a-f]{40}$/;
const P = "[A-Za-z0-9_-][A-Za-z0-9._/-]*";
const OWNER = /^[A-Za-z0-9._@-]+$/;
const POLICY = new RegExp(`^(?:${P}|mem:[A-Za-z0-9_-]+@[A-Za-z0-9._-]+)$`);
const RECORDS = new RegExp(`^(?:${P}|mem:[^\\]\\s#,{}"*?|&;<>$\`'\\\\]+)$`);
const NAMES = new Set(["claude.md", "claude.local.md", "agents.md", "agents.override.md", "gemini.md", ".mcp.json", ".gitattributes", ".gitmodules"]);
const DIRS = new Set([".claude", ".agents", ".codex", ".cursor"]);

class Refused extends Error {}
const no = (why: string): never => {
  throw new Refused(why);
};
/** awk's tolower on the paths that matter (ASCII only: every class name and accepted path is ASCII). */
const lower = (s: string) => s.replace(/[A-Z]/g, (c) => c.toLowerCase());

/** The script's `fm`: the front matter's lines, carriage returns removed, or nothing it can read. */
function frontMatter(text: string): string[] {
  const out: string[] = [];
  let started = false;
  for (const l of text.replace(/\r/g, "").split("\n")) {
    if (!started && /^[ \t]*$/.test(l)) continue;
    if (!started) {
      if (l !== "---") break;
      started = true;
      continue;
    }
    if (l === "---") return out;
    out.push(l);
  }
  return no("it has no front matter the gate can read");
}

/** The script's `one`: the key at most once, its value one plain value matching `re`, or "" when absent. */
function one(fm: string[], key: string, re: RegExp): string {
  const at = new RegExp(`^${key}[ \\t]*:`, "i");
  const hits = fm.filter((l) => at.test(l));
  if (!hits.length) return "";
  if (hits.length > 1) no(`${key} appears more than once`);
  const v = hits[0]!.replace(/^[^:]*:[ \t]*/, "").replace(/[ \t]*$/, "").replace(/^["'](.*)["']$/, "$1");
  if (!re.test(v)) no(`'${key}: ${v}' is not one plain value the gate accepts`);
  return v;
}

const dotted = (v: string) => /\/\.\.\/|\/\.\/|\/\//.test(`/${v}/`);

/** The script's `surface`: "mode oid path" for every path agents read as instructions, in ls-tree's order. */
function surface(tree: GateTreeEntry[], pol: string): string[] {
  const out: string[] = [];
  const leaves = tree.filter((e) => e.type !== "tree").sort((a, b) => Buffer.compare(Buffer.from(a.path), Buffer.from(b.path)));
  for (const e of leaves) {
    const path = e.path.replace(/\n/g, "\u0001");
    const lp = lower(path);
    const c = lp.split("/");
    const n = c.length;
    let hit = c[0] === "auto";
    if (pol && (lp === pol || pol.startsWith(`${lp}/`))) hit = true;
    for (let k = 0; k < n; k++) {
      if (DIRS.has(c[k]!)) hit = true;
      if (c[k] === ".github" && k < n - 1 && c[k + 1]!.startsWith("copilot")) hit = true;
    }
    if (NAMES.has(c[n - 1]!)) hit = true;
    if (!hit) continue;
    if (e.mode === "120000" || e.mode === "160000") no(`a symlink or submodule in what agents read: ${e.path}`);
    out.push(`${e.mode} ${e.sha} ${path}`);
  }
  return out;
}

/** `git hash-object` of a text: its blob id. */
export function gitBlobId(text: string): string {
  const body = Buffer.from(text, "utf8");
  return createHash("sha1").update(Buffer.concat([Buffer.from(`blob ${body.length}\0`), body])).digest("hex");
}

/** Only the owner the file names, as the gate reads it (undefined when it names none the gate accepts). */
export function gateOwner(text: string): string | undefined {
  try {
    return one(frontMatter(text), "owner", OWNER) || undefined;
  } catch {
    return undefined;
  }
}

/**
 * `neo-corp-gate print --ref <commit> <auto>` for a one-file Auto: `text` is the file at that commit,
 * `tree` the commit's whole tree (blobs, trees and submodules; any order).
 */
export function gatePinLine(a: { auto: string; commit: string; text: string; tree: GateTreeEntry[] }): GatePin {
  let owner: string | undefined;
  try {
    const { auto, commit, tree } = a;
    if (!SHA.test(commit)) no("no full commit to pin");
    if (!ONE_FILE.test(auto)) no("an Auto the gate checks here is one file, auto/<name>.md");
    const at = new Map(tree.map((e) => [e.path, e]));
    if (at.has(`${auto}/AUTO.md`)) no(`${auto} is a folder Auto`);
    if (at.get(auto)?.type !== "blob") no(`${auto} is not committed at ${commit.slice(0, 7)}`);
    const fm = frontMatter(a.text);
    owner = one(fm, "owner", OWNER) || undefined;
    const policy = one(fm, "policy", POLICY);
    const records = one(fm, "records", RECORDS);
    // The script's `whencheck`: `check:` lines under a top-level `when:` block.
    let inWhen = false;
    const checks: string[] = [];
    for (const l of fm) {
      if (/^[^ \t#]/.test(l)) inWhen = /^when[ \t]*:/i.test(l);
      if (inWhen && /^[ \t]+check[ \t]*:/.test(l)) checks.push(l);
    }
    if (!owner) no(`${auto} has no owner`);
    for (const v of [policy, records]) if (v && dotted(v)) no("a path with . or .. or // is refused");
    const pol = policy && !policy.startsWith("mem:") ? policy : "";
    if (pol && !at.has(pol)) no(`policy ${pol} is not committed`);
    if (checks.length > 1) no("when's check appears more than once");
    if (checks.length) {
      const chk = checks[0]!.replace(/^[^:]*:[ \t]*/, "").replace(/[ \t]#.*$/, "").replace(/[ \t]*$/, "").replace(/^["'](.*)["']$/, "$1").replace(/^\.\//, "");
      if (!/^auto\/[A-Za-z0-9._/-]+$/.test(chk)) no(`when's check '${chk}' is not one script under auto/`);
      if (dotted(chk)) no("a path with . or .. or // is refused");
      const m = at.get(chk)?.mode;
      if (m !== "100755" && m !== "100644") no(`check ${chk} is not a committed file`);
    }
    const lines = surface(tree, lower(pol));
    const sid = gitBlobId(`${lines.join("\n")}\n`);
    return { ok: true, auto, owner: owner!, line: `${auto} owner=${owner} commit=${commit} surface=${sid}` };
  } catch (err) {
    if (err instanceof Refused) return { ok: false, why: err.message, ...(owner ? { owner } : {}) };
    throw err;
  }
}

/** The pins file with `line` for its Auto: an older line for the same Auto goes, every other line stays. */
export function pinsWith(existing: string, line: string): string {
  const auto = line.split(" ")[0]!;
  const kept = existing.split("\n");
  if (kept.length && kept[kept.length - 1] === "") kept.pop();
  const others = kept.filter((l) => l.trim().split(/[ \t]+/)[0] !== auto);
  return [...others, line].join("\n") + "\n";
}

/** Where the gate reads the pins on this computer. */
export function gatePinsPath(o: { env?: Record<string, string | undefined>; home?: string } = {}): string {
  const env = o.env ?? process.env;
  return join(env.NEO_CORP_HOME || join(o.home ?? homedir(), ".config", "neo-corp"), "pins");
}

/** Write one pin line on this computer (the home's own, or a worker's `gate_pin` op). */
export function writeGatePin(line: unknown, o: { env?: Record<string, string | undefined>; home?: string } = {}): { ok: true; path: string } | { ok: false; error: string } {
  if (typeof line !== "string" || !GATE_PIN_LINE.test(line)) return { ok: false, error: "that isn't a pin line" };
  const path = gatePinsPath(o);
  const dir = join(path, "..");
  try {
    mkdirSync(dir, { recursive: true, mode: 0o700 });
    chmodSync(dir, 0o700);
    if (lstatSync(path, { throwIfNoEntry: false })?.isSymbolicLink()) return { ok: false, error: `${path} is a link, so Ducter leaves it alone` };
    const before = existsSync(path) ? readFileSync(path, "utf8") : "";
    const next = pinsWith(before, line);
    if (next === before) {
      chmodSync(path, 0o600);
      return { ok: true, path };
    }
    const tmp = join(dir, `.pins-${process.pid}-${randomBytes(4).toString("hex")}`);
    try {
      writeFileSync(tmp, next, { mode: 0o600 });
      chmodSync(tmp, 0o600);
      renameSync(tmp, path);
    } finally {
      if (existsSync(tmp)) rmSync(tmp, { force: true });
    }
    return { ok: true, path };
  } catch (err) {
    return { ok: false, error: (err as Error).message.split("\n")[0]!.slice(0, 200) };
  }
}
