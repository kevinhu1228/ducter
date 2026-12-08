// D869 (research/292): `ducter import <ChatGPT export>` shows what it would bring and writes nothing.
import { expect, test } from "bun:test";
import { mkdirSync, readdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { cmdImport, isExportPath } from "../src/import.ts";
import { translator } from "../src/i18n.ts";
import { tempDir } from "../../core/test/helpers.ts";
import { fakeClaudeZip } from "../../core/test/fake-claude-export.ts";

const conv = {
  title: "Dinner ideas",
  create_time: Date.parse("2025-03-02T10:00:00Z") / 1000,
  update_time: Date.parse("2025-03-02T10:05:00Z") / 1000,
  current_node: "b",
  mapping: {
    a: { id: "a", parent: null, children: ["b"], message: { author: { role: "system" }, content: { content_type: "text", parts: [""] }, metadata: { user_context_message_data: { about_user_message: "I teach chemistry.", about_model_message: "Keep it short." } } } },
    b: { id: "b", parent: "a", children: [], message: { author: { role: "assistant" }, recipient: "bio", create_time: Date.parse("2025-03-02T10:01:00Z") / 1000, content: { content_type: "text", parts: ["Is vegetarian."] } } },
  },
};

test("a folder export: the proposal in the person's language, and nothing written", async () => {
  const d = tempDir();
  const folder = join(d.dir, "chatgpt");
  mkdirSync(folder);
  writeFileSync(join(folder, "conversations.json"), JSON.stringify([conv]));
  const data = join(d.dir, "data");
  for (const [lang, head] of [["zh", "从 ChatGPT 带进来"], ["en", "From ChatGPT"]] as const) {
    const out: string[] = [];
    const code = await cmdImport({ t: translator(lang), target: { kind: "local", port: 1 }, dataDir: data, json: false, check: false, path: folder, lang, tz: "UTC", print: (s) => out.push(s) });
    expect(code).toBe(0);
    expect(out[0]).toBe(head);
    expect(out.join("\n")).toContain("Is vegetarian.");
    expect(out.at(-1)).toBe(translator(lang)("import.moveIn.notYet"));
  }
  expect(() => readdirSync(data)).toThrow(); // never created
  d.cleanup();
});

test("not an export, and a missing zip, say so", async () => {
  const d = tempDir();
  const out: string[] = [];
  const t = translator("en");
  expect(await cmdImport({ t, target: { kind: "local", port: 1 }, dataDir: d.dir, json: false, check: false, path: d.dir, lang: "en", print: (s) => out.push(s) })).toBe(1);
  expect(out[0]).toBe(t("import.moveIn.notExport"));
  expect(isExportPath(join(d.dir, "gone.zip"))).toBe(true);
  expect(isExportPath(join(d.dir, "stream.jsonl"))).toBe(false);
  d.cleanup();
});

// D-PENDING-CLAUDEAIIN: a Claude.ai export through the same command.
test("a Claude.ai zip: Claude.ai named, its memory and projects, nothing written", async () => {
  const d = tempDir();
  const zip = join(d.dir, "data-2026-12-08.zip");
  writeFileSync(zip, fakeClaudeZip());
  const data = join(d.dir, "data");
  const t = translator("en");
  const out: string[] = [];
  expect(await cmdImport({ t, target: { kind: "local", port: 1 }, dataDir: data, json: false, check: false, path: zip, lang: "en", tz: "UTC", print: (s) => out.push(s) })).toBe(0);
  expect(out[0]).toBe("From Claude.ai");
  expect(out.join("\n")).toContain("2 projects: what you asked it to do there");
  const json: string[] = [];
  await cmdImport({ t, target: { kind: "local", port: 1 }, dataDir: data, json: true, check: false, path: zip, lang: "en", tz: "UTC", print: (s) => json.push(s) });
  expect(JSON.parse(json[0]!)).toMatchObject({ from: "claude", memories: 4, projects: 2, tasks: 0 });
  expect(() => readdirSync(data)).toThrow();
  d.cleanup();
});
