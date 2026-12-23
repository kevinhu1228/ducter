// D1101: a PR that changes only files in scripts/ci/desktop-unread.txt doesn't run the desktop app's
// tests (ci.yml, "what changed"). That holds only while the app's Go code reads none of them.
import { expect, test } from "bun:test";
import { existsSync, readFileSync, statSync } from "node:fs";
import { dirname, join, relative, resolve } from "node:path";
import { Glob } from "bun";

const root = resolve(import.meta.dir, "..");
const unread = readFileSync(join(root, "scripts/ci/desktop-unread.txt"), "utf8").trim().split("\n").map((l) => new RegExp(l));

test("nothing the desktop app's Go code reads outside its folder is called unread", () => {
  const read = new Set<string>();
  for (const f of new Glob("apps/desktop/**/*.go").scanSync(root)) {
    const src = readFileSync(join(root, f), "utf8").replace(/^\s*\/\/.*$/gm, "");
    const at = (p: string) => {
      const full = resolve(root, dirname(f), p);
      const rel = relative(root, full);
      if (!rel.startsWith("..") && !rel.startsWith("apps/desktop") && !rel.startsWith(".") && rel && existsSync(full)) read.add(rel);
    };
    for (const m of src.matchAll(/"((?:\.\.\/)+[^"\n]*)"/g)) at(m[1]!);
    for (const m of src.matchAll(/Join\(((?:"[^"\n]*"(?:,\s*)?)+)/g)) at([...m[1]!.matchAll(/"([^"]*)"/g)].map((x) => x[1]).join("/"));
  }
  expect(read.size).toBeGreaterThan(20); // the scan still finds what it reads
  // A folder is read for what is in it.
  const bad = [...read].filter((p) => unread.some((r) => r.test(statSync(join(root, p)).isDirectory() ? `${p}/x` : p)));
  expect(bad).toEqual([]);
});
