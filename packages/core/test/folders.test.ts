// D835 (research/271 §4.4) slice 3: the folders the person allowed, read-only. The partner finds a
// file by its name or the words inside it; a path outside the allowed folders is never searched and
// never resolved; attaching one to a send is still a Go card (own-words refuses a write with a
// file, D832 (6)). Fixtures in scratch dirs only, never the author's files.
import { afterEach, expect, test } from "bun:test";
import { mkdirSync, statSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { createFolders, FOLDERS_FILE, FILES_READ_MAX } from "../src/folders.ts";
import { tempDir } from "./helpers.ts";

let stops: (() => Promise<void> | void)[] = [];
afterEach(async () => {
  for (const s of stops.reverse()) await s();
  stops = [];
});

/** One allowed folder ("papers") and one outside it ("elsewhere"). */
function vault() {
  const t = tempDir();
  stops.push(t.cleanup);
  const papers = join(t.dir, "papers");
  mkdirSync(join(papers, "续租"), { recursive: true });
  writeFileSync(join(papers, "续租", "签好的续租合同.pdf"), "%PDF-1.4 signed lease\n");
  writeFileSync(join(papers, "notes.md"), "# 家里\n房东说押金下个月退。\n续租合同已经签好了。\n");
  writeFileSync(join(papers, "photo.jpg"), "not really a jpeg");
  mkdirSync(join(papers, "node_modules", "x"), { recursive: true });
  writeFileSync(join(papers, "node_modules", "x", "续租-依赖.txt"), "dependency\n");
  const elsewhere = join(t.dir, "elsewhere");
  mkdirSync(elsewhere, { recursive: true });
  writeFileSync(join(elsewhere, "签好的续租合同-副本.pdf"), "%PDF-1.4 a copy\n");
  writeFileSync(join(elsewhere, "secret.md"), "押金 和 续租 都在这里\n");
  return { dir: t.dir, papers, elsewhere };
}

test("only the allowed folder is searched: by name and by the words inside a text file", async () => {
  const { papers } = vault();
  const f = createFolders({ dataDir: join(papers, "..", "data"), roots: () => [papers] });
  const byName = await f.find("续租");
  // The file named for it comes first; a text file that says it comes after.
  expect(byName.map((x) => x.name)).toEqual(["签好的续租合同.pdf", "notes.md"]);
  expect(byName[0]).toMatchObject({ in: "papers/续租", where: "续租", ext: "pdf" });
  // A text file by its words, with the line it matched; a dependency folder is never walked.
  const byText = await f.find("押金");
  expect(byText.map((x) => x.name)).toEqual(["notes.md"]);
  expect(byText[0]!.snippet).toContain("押金下个月退");
  expect((await f.find("续租")).map((x) => x.name)).not.toContain("续租-依赖.txt");
  // Nothing outside it, even when the words are there.
  expect(await f.find("secret")).toEqual([]);
  expect(await f.find("副本")).toEqual([]);
});

test("a path outside the allowed folders is refused, for a read and for an attachment", async () => {
  const { papers, elsewhere } = vault();
  const f = createFolders({ dataDir: join(papers, "..", "data"), roots: () => [papers] });
  expect(f.allow(join(elsewhere, "secret.md"))).toBeUndefined();
  expect(await f.read(join(elsewhere, "secret.md"))).toBeUndefined();
  expect(f.allow(join(papers, "..", "elsewhere", "签好的续租合同-副本.pdf"))).toBeUndefined();
  expect(f.allow(join(papers, "续租", "签好的续租合同.pdf"))).toBe(join(papers, "续租", "签好的续租合同.pdf"));
  // A missing file is no path either.
  expect(f.allow(join(papers, "gone.pdf"))).toBeUndefined();
});

test("a text file reads capped; a binary is found, never read out as text", async () => {
  const { papers } = vault();
  const f = createFolders({ dataDir: join(papers, "..", "data"), roots: () => [papers] });
  const doc = await f.read(join(papers, "notes.md"), 12);
  expect(doc!.truncated).toBe(true);
  expect([...doc!.text].length).toBeLessThanOrEqual(12);
  const whole = await f.read(join(papers, "notes.md"));
  expect(whole!.text).toContain("押金");
  expect([...whole!.text].length).toBeLessThanOrEqual(FILES_READ_MAX);
  expect(await f.read(join(papers, "续租", "签好的续租合同.pdf"))).toBeUndefined();
  expect(f.allow(join(papers, "续租", "签好的续租合同.pdf"))).toBeDefined();
});

test("the allowed folders are the person's pick, kept across a restart; a missing one says so", () => {
  const { dir, papers } = vault();
  const dataDir = join(dir, "data");
  const f = createFolders({ dataDir });
  expect(f.sources()).toEqual([]);
  f.setRoots([papers, join(dir, "gone")]);
  expect(statSync(join(dataDir, FOLDERS_FILE)).mode & 0o777).toBe(0o600);
  const again = createFolders({ dataDir });
  expect(again.roots()).toEqual([papers, join(dir, "gone")]);
  expect(again.sources().map((s) => [s.name, s.state, s.count])).toEqual([
    ["papers", "ok", 3],
    ["gone", "missing", 0],
  ]);
  again.setRoots([papers]);
  expect(createFolders({ dataDir }).roots()).toEqual([papers]);
});
