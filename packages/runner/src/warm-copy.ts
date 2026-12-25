// D1148 (research/323): a new working copy holds only what git tracks. The person's own checkout beside
// it also has what git ignores: a `.env`, the packages installed, what was built. Two things are done:
//  - `.worktreeinclude` in the repository (one pattern a line, as in .gitignore; the file other agent
//    tools read) names what a new copy gets. Those files are copied, never linked, never over a file
//    that is there, and only what git ignores: nothing tracked, nothing the person forgot to add.
//  - What else is there at the top of the checkout is a fact the task is told once, with where it is.
//    Whether the work needs it is the task's to judge.
import { existsSync, lstatSync, mkdirSync, readdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { git } from "./places.ts";
import { gitEnv } from "@ducter/protocol/src/tool-env.ts";

export const INCLUDE_FILE = ".worktreeinclude";
/** Copying stops here: the task starts with what it has, and hears the rest wasn't copied. */
export const COPY_MS = 60_000;
/** Names nobody works with. */
const NOISE = /^(\.git|\.DS_Store|\.ducter|\.worktrees|Thumbs\.db|\.idea|\.claude|\.codex)$|\.(log|tmp|swp|pid)$/i;
const MOST_NAMED = 12;

export interface Warmed {
  /** The checkout it was read from. */
  from: string;
  copied: string[];
  /** Named by `.worktreeinclude`, and not copied: the time ran out, or the copy failed. */
  failed: string[];
  /** Ignored by git, there in the checkout and not here. */
  there: string[];
}

/** Several lines through git's own stdin (`check-ignore`), so names with any character are safe. */
async function ignored(repo: string, names: string[]): Promise<Set<string>> {
  if (!names.length) return new Set();
  const p = Bun.spawn(["git", "-C", repo, "check-ignore", "-z", "--stdin"], { env: { ...gitEnv(), GIT_OPTIONAL_LOCKS: "0" }, stdin: new Blob([names.join("\0") + "\0"]), stdout: "pipe", stderr: "ignore" });
  const out = await new Response(p.stdout).text();
  await p.exited;
  return new Set(out.split("\0").filter(Boolean));
}

/** One path, copied whole. A disk that can clone (APFS, btrfs, xfs) shares the bytes until one side writes. */
async function copyOne(from: string, to: string, ms: number): Promise<boolean> {
  if (ms <= 0) return false;
  mkdirSync(dirname(to), { recursive: true });
  const args = process.platform === "darwin" ? ["/bin/cp", "-cRp", from, to] : ["cp", "-a", "--reflink=auto", from, to];
  const run = async (cmd: string[], left: number) => {
    const p = Bun.spawn(cmd, { stdin: "ignore", stdout: "ignore", stderr: "ignore" });
    const timer = setTimeout(() => p.kill(), left);
    const code = await p.exited;
    clearTimeout(timer);
    return code === 0;
  };
  const start = Date.now();
  if (await run(args, ms)) return true;
  // Another disk: `cp -c` refuses there, a plain copy doesn't. What the first try left goes first.
  if (process.platform !== "darwin" || Date.now() - start >= ms) return false;
  const { rm } = await import("node:fs/promises");
  await rm(to, { recursive: true, force: true });
  return run(["/bin/cp", "-Rp", from, to], ms - (Date.now() - start));
}

/**
 * After a worktree is made at `copy` from the checkout `repo`. Never throws: a copy that couldn't be
 * warmed is a working copy all the same.
 */
export async function warmCopy(repo: string, copy: string, o: { ms?: number } = {}): Promise<Warmed | undefined> {
  if (process.platform === "win32" || repo === copy || !existsSync(join(repo, ".git"))) return undefined;
  const until = Date.now() + (o.ms ?? COPY_MS);
  const got: Warmed = { from: repo, copied: [], failed: [], there: [] };
  try {
    // The copy's own list wins (the branch it is on); else the checkout's, not committed yet.
    const list = [join(copy, INCLUDE_FILE), join(repo, INCLUDE_FILE)].find((f) => existsSync(f));
    if (list) {
      const named = await git(repo, ["ls-files", "-o", "-i", "--directory", "-z", `--exclude-from=${list}`]);
      const wanted = named.ok ? named.out.split("\0").filter(Boolean).map((p) => p.replace(/\/$/, "")) : [];
      const ok = await ignored(repo, wanted);
      for (const rel of wanted) {
        if (!ok.has(rel) || rel.split("/").includes("..") || NOISE.test(rel.split("/")[0]!)) continue;
        const to = join(copy, rel);
        if (existsSync(to)) continue;
        if (lstatSync(join(repo, rel)).isSymbolicLink()) continue; // it may lead anywhere
        (await copyOne(join(repo, rel), to, until - Date.now()).catch(() => false)) ? got.copied.push(rel) : got.failed.push(rel);
      }
    }
    const names = readdirSync(repo).filter((n) => !NOISE.test(n) && !existsSync(join(copy, n)));
    const ig = await ignored(repo, names);
    got.there = names.filter((n) => ig.has(n)).sort();
  } catch {}
  return got.copied.length || got.failed.length || got.there.length ? got : undefined;
}

/** What the task is told with its first turn. */
export function warmWords(w: Warmed): string {
  const some = (l: string[]) => (l.length > MOST_NAMED ? `${l.slice(0, MOST_NAMED).join(", ")} and ${l.length - MOST_NAMED} more` : l.join(", "));
  const out = ["Your working copy was just made: it has what git tracks."];
  if (w.copied.length) out.push(`Copied into it too, because ${INCLUDE_FILE} names them: ${some(w.copied)}.`);
  if (w.failed.length) out.push(`${INCLUDE_FILE} also names ${some(w.failed)}, which couldn't be copied.`);
  if (w.there.length) {
    const how = process.platform === "darwin" ? "`cp -cR` copies a folder there almost at once" : "`cp -a --reflink=auto`";
    out.push(`The person's own checkout at ${w.from} has these, which git ignores: ${some(w.there)}. If the work needs one, copy it from there (${how}) instead of making it again. Never link to it, never change anything there, and never commit it or show what a secrets file says.`);
  }
  return out.join(" ");
}
