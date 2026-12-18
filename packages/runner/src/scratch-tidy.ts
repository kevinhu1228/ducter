// D1000 (the author's Mac, 2026-12-11): a task's own scratch folder (`<data>/scratch/<id>`) was
// never tidied. Mem release runs left full clones there with Rust `target/` (10 GB a build) and
// `node_modules`: 151 GB and about 1.9 million files on one Mac, which Spotlight indexed and
// fseventsd tracked. Once a task is past its tidy horizon (D514's windows and keep-rules, decided
// by the runner), what a build or an install made again from the source goes:
//   - a `target` folder that carries Cargo's CACHEDIR.TAG (Cargo writes it; nothing else does);
//   - a `node_modules` folder.
// Sources, files the task wrote, its clones' git data and anything uncommitted stay: Continue on
// the task builds again. A marker file keeps the next sweep from walking a tidied folder again.
// Spotlight: the data folder is hidden (~/.ducter), which Spotlight leaves alone (VERIFIED with
// mdfind on the author's Mac); a `.metadata_never_index` file in an ordinary folder is NOT honored
// (VERIFIED: a probe folder with one was indexed; a folder named `*.noindex` was not).
import { chmodSync, existsSync, lstatSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync } from "node:fs";
import { join } from "node:path";

const MARK = ".ducter-tidied";
const DEPTH = 7;

function sizeOf(dir: string): number {
  let n = 0;
  const stack = [dir];
  while (stack.length) {
    const d = stack.pop()!;
    let names: string[];
    try {
      names = readdirSync(d);
    } catch {
      continue;
    }
    for (const name of names) {
      const p = join(d, name);
      try {
        const s = lstatSync(p);
        if (s.isDirectory()) stack.push(p);
        else n += s.size;
      } catch {}
    }
  }
  return n;
}

/** D1078: what a build makes again. Cargo's tagged target; node_modules; a Bazel output base (its
 *  DO_NOT_BUILD_HERE or execroot), and a Bazel disk cache (cas and ac side by side). */
function rebuildable(p: string, name: string): boolean {
  if (name === "node_modules") return true;
  if (name === "target" && existsSync(join(p, "CACHEDIR.TAG"))) return true;
  if (existsSync(join(p, "DO_NOT_BUILD_HERE")) || existsSync(join(p, "execroot"))) return true;
  return existsSync(join(p, "cas")) && existsSync(join(p, "ac"));
}

/** Bazel leaves its trees read-only: a removal that fails is made writable, never following a link, and tried once more. */
function remove(p: string) {
  try {
    rmSync(p, { recursive: true, force: true });
    return;
  } catch {}
  const stack = [p];
  while (stack.length) {
    const d = stack.pop()!;
    try {
      const s = lstatSync(d);
      if (!s.isDirectory()) continue;
      chmodSync(d, 0o755);
      for (const n of readdirSync(d)) stack.push(join(d, n));
    } catch {}
  }
  rmSync(p, { recursive: true, force: true });
}

/** Removes the rebuildable folders in one task's scratch; what went and its size. Never follows a link.
 *  `since` (D1078): the task's last change; a scratch tidied before it (the task built again) is looked at again. */
export function tidyScratch(dataDir: string, taskId: string, since?: string): { removed: string[]; bytes: number } {
  if (!/^[A-Za-z0-9_-]+$/.test(taskId)) return { removed: [], bytes: 0 };
  const root = join(dataDir, "scratch", taskId);
  try {
    if (!statSync(root).isDirectory()) return { removed: [], bytes: 0 };
    if (existsSync(join(root, MARK))) {
      const at = readFileSync(join(root, MARK), "utf8").trim();
      if (!since || at >= since) return { removed: [], bytes: 0 };
    }
  } catch {
    return { removed: [], bytes: 0 };
  }
  const removed: string[] = [];
  let bytes = 0;
  const walk = (d: string, depth: number) => {
    let names: string[];
    try {
      names = readdirSync(d);
    } catch {
      return;
    }
    for (const name of names) {
      const p = join(d, name);
      let s;
      try {
        s = lstatSync(p);
      } catch {
        continue;
      }
      if (!s.isDirectory() || name === ".git") continue;
      if (rebuildable(p, name)) {
        const b = sizeOf(p);
        try {
          remove(p);
          removed.push(p.slice(root.length + 1));
          bytes += b;
        } catch {}
        continue;
      }
      if (depth < DEPTH) walk(p, depth + 1);
    }
  };
  walk(root, 1);
  try {
    writeFileSync(join(root, MARK), new Date().toISOString());
  } catch {}
  return { removed, bytes };
}
