// D1000: past a task's horizon, only what a build or install makes again leaves its scratch.
import { expect, test } from "bun:test";
import { existsSync, mkdirSync, mkdtempSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { tidyScratch } from "../src/scratch-tidy.ts";

test("Cargo's target and node_modules go; sources, an untagged target, git data and links stay; once only", () => {
  const data = mkdtempSync(join(tmpdir(), "ducter-scratch-"));
  const t = join(data, "scratch", "dvi3a8f4");
  const mk = (p: string, file = "x") => (mkdirSync(join(t, p), { recursive: true }), writeFileSync(join(t, p, file), "1234"));
  mk("mem/nmem-rs/target/debug");
  writeFileSync(join(t, "mem/nmem-rs/target/CACHEDIR.TAG"), "Signature: 8a477f597d28d172789f06886806bc55");
  mk("mem/nowledge-graph/node_modules/react");
  mk("mem/nowledge-graph/packages/a/node_modules/b");
  mk("notes/target"); // a folder the task named target: no Cargo tag, stays
  mk("mem/nmem-rs/src", "lib.rs");
  mk("mem/.git/objects");
  const outside = join(data, "elsewhere");
  mkdirSync(join(outside, "node_modules"), { recursive: true });
  symlinkSync(outside, join(t, "link"));
  const r = tidyScratch(data, "dvi3a8f4");
  expect(r.removed.sort()).toEqual(["mem/nmem-rs/target", "mem/nowledge-graph/node_modules", "mem/nowledge-graph/packages/a/node_modules"]);
  expect(r.bytes).toBeGreaterThan(0);
  expect(existsSync(join(t, "notes/target/x"))).toBe(true);
  expect(existsSync(join(t, "mem/nmem-rs/src/lib.rs"))).toBe(true);
  expect(existsSync(join(t, "mem/.git/objects"))).toBe(true);
  expect(existsSync(join(outside, "node_modules"))).toBe(true);
  mk("mem/nowledge-graph/node_modules/again");
  expect(tidyScratch(data, "dvi3a8f4").removed).toEqual([]); // tidied once: the marker
  expect(tidyScratch(data, "../etc").removed).toEqual([]);
  rmSync(data, { recursive: true, force: true });
});
