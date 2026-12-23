// D1000: past a task's horizon, only what a build or install makes again leaves its scratch.
import { expect, test } from "bun:test";
import { chmodSync, existsSync, mkdirSync, mkdtempSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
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

test("D1078: Bazel's output base and disk cache go, read-only trees too; a task that built again is looked at again", () => {
  const data = mkdtempSync(join(tmpdir(), "ducter-scratch-"));
  const t = join(data, "scratch", "p6cx87um");
  const mk = (p: string, file = "x") => (mkdirSync(join(t, p), { recursive: true }), writeFileSync(join(t, p, file), "1234"));
  mk("bazel-work/execroot/_main");
  writeFileSync(join(t, "bazel-work/DO_NOT_BUILD_HERE"), "/src");
  mk("mem/.cache/bazel-disk/cas/ab");
  mk("mem/.cache/bazel-disk/ac/cd");
  mk("mem/bazel-notes"); // a folder the task named bazel-*: no output base, stays
  chmodSync(join(t, "bazel-work/execroot/_main"), 0o555);
  const r = tidyScratch(data, "p6cx87um", "2026-12-18T00:00:00.000Z");
  expect(r.removed.sort()).toEqual(["bazel-work", "mem/.cache/bazel-disk"]);
  expect(existsSync(join(t, "mem/bazel-notes/x"))).toBe(true);
  mk("rs/target/debug");
  writeFileSync(join(t, "rs/target/CACHEDIR.TAG"), "Signature: 8a477f597d28d172789f06886806bc55");
  expect(tidyScratch(data, "p6cx87um", "2026-12-18T00:00:00.000Z").removed).toEqual([]); // nothing new since
  expect(tidyScratch(data, "p6cx87um", "2999-01-01T00:00:00.000Z").removed).toEqual(["rs/target"]); // it changed after: again
  rmSync(data, { recursive: true, force: true });
});

test("D1104: a tagged build folder goes whatever its name; a scratch tidied under the older rules is looked at once more", () => {
  const data = mkdtempSync(join(tmpdir(), "ducter-scratch-"));
  const t = join(data, "scratch", "35f7xsa4");
  const mk = (p: string, tag?: string) => (mkdirSync(join(t, p), { recursive: true }), writeFileSync(join(t, p, "x"), "1234"), tag && writeFileSync(join(t, p, "CACHEDIR.TAG"), tag));
  mk("rc3target", "Signature: 8a477f597d28d172789f06886806bc55\n# created by cargo");
  mk("notes", "a file somebody named so");
  writeFileSync(join(t, ".ducter-tidied"), "2026-12-21T00:00:00.000Z");
  expect(tidyScratch(data, "35f7xsa4").removed).toEqual(["rc3target"]);
  expect(existsSync(join(t, "notes/x"))).toBe(true);
  mk("rc4target", "Signature: 8a477f597d28d172789f06886806bc55");
  expect(tidyScratch(data, "35f7xsa4").removed).toEqual([]);
  rmSync(data, { recursive: true, force: true });
});
