// D1010 (#675): a task's result as a verdict over folds. The task gives `sections` in report_to_main
// with the verdict as its summary; Ducter checks them as a block (wrong ones go back once, then are
// left out so a task never loops); the block stands under the partner's words about the report, once.
import { afterAll, beforeAll, expect, test } from "bun:test";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { startCore, type Core } from "../../core/src/core.ts";
import { registerTaskTools } from "../../runner/src/tools.ts";
import { renderTrigger } from "../src/render.ts";
import { createPartner } from "../src/partner.ts";
import { parseRich, splitRich } from "../../protocol/src/rich.ts";
import type { Bodies, LogEvent } from "../../protocol/src/index.ts";
import { FakeClock, fakeCore, fakeRunner } from "./fakes.ts";

let dir: string;
let core: Core;
beforeAll(() => {
  dir = mkdtempSync(join(tmpdir(), "ducter-sections-"));
  core = startCore({ dataDir: dir, port: 0, push: false, platform: "darwin" });
  registerTaskTools(core as never, {});
});
afterAll(async () => {
  await core.stop();
  rmSync(dir, { recursive: true, force: true });
});

async function call(taskId: string, args: unknown): Promise<string> {
  const cfg = core.mcp.configFor({ taskId });
  const req = new Request("http://127.0.0.1/mcp", {
    method: "POST",
    headers: { ...cfg.headers, "content-type": "application/json", accept: "application/json, text/event-stream" },
    body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "tools/call", params: { name: "report_to_main", arguments: args } }),
  });
  const r = ((await (await core.mcp.handle(req)).json()) as { result: { content: { text: string }[] } }).result;
  return r.content.map((c) => c.text).join("");
}
const open = (taskId: string, language = "zh") =>
  core.log.append({ stream: `task:${taskId}`, origin: "partner", kind: "task_open", body: { taskId, title: "选一台放家里的电脑", project: "", place: { kind: "none" }, harness: "codex", brief: "比一比", language } });
const reports = (taskId: string) => core.log.read({ stream: `task:${taskId}`, kinds: ["report"] }).map((e) => e.body as Bodies["report"]);

const folds = [
  { label: "Mac mini M4", badge: "推荐", line: "¥4,499，插着电一直开", body: "16 GB 内存够跑 Ducter 和两个任务。\n不用管电池。" },
  { label: "MacBook Air M4", line: "¥7,999，能带走", body: "合上盖子会睡，要改设置才能一直开。" },
];

test("sections become one checked block in the task's language, its verdict the summary", async () => {
  open("s1");
  const said = await call("s1", { state: "done", summary: "放家里选 Mac mini：便宜，一直开着不用管电池。", sections: folds });
  expect(said).toStartWith("Reported.");
  const ui = reports("s1").at(-1)!.ui!;
  expect(ui).toHaveLength(1);
  expect(ui[0]!.type).toBe("sections");
  // zh punctuation: the badge in full-width brackets, the line after a full-width colon.
  expect(ui[0]!.plain).toContain("- Mac mini M4（推荐）：¥4,499，插着电一直开\n16 GB 内存够跑 Ducter 和两个任务。\n不用管电池。");
});

test("wrong sections go back once with why; the second time they are left out and the summary goes alone", async () => {
  open("s2");
  const long = "放家里选 Mac mini。".repeat(20);
  const first = await call("s2", { state: "done", summary: long, sections: folds });
  expect(first).toStartWith("Not sent yet: with sections, the summary is only the verdict");
  expect(reports("s2")).toHaveLength(0);
  const again = await call("s2", { state: "done", summary: long, sections: [{ label: "x", body: "```code```" }] });
  expect(again).toStartWith("Reported.");
  expect(reports("s2").at(-1)!.ui).toBeUndefined();
});

test("the partner's reply can't draw sections: they come only from a task", () => {
  const r = parseRich('看这个\n```ducter-ui\n{"type":"sections","summary":"选 A","sections":[{"label":"A","body":"好"}]}\n```', "zh");
  expect(r.ui).toHaveLength(0);
  expect(r.dropped[0]!.error).toContain("comes from a task's report");
});

test("the folds stand under the partner's words about the report, once; the partner reads that it must not retell them", async () => {
  const clock = new FakeClock();
  const fdir = mkdtempSync(join(tmpdir(), "ducter-sections-partner-"));
  const fc = fakeCore(clock, fdir);
  const fr = fakeRunner((_i, s) => {
    s.say("比完了：放家里选 Mac mini，便宜，也不用管电池。");
    s.say("两台的细节在下面，点开看。");
    s.end();
  });
  fr.bindCards(fc.cards);
  const p = createPartner(fc.core, fr.runner, { now: clock.now, persistState: false, settleMs: 0, onError: () => {}, memory: undefined });
  fc.cards.set("t9", { taskId: "t9", persona: "p1", title: "选电脑", project: "", place: { kind: "none" }, harness: "codex", attention: "done", residency: "hot", openedAt: "", updatedAt: "" });
  const ui = reports("s1").at(-1)!.ui!;
  const report = fc.core.log.append({ stream: "task:t9", origin: "task", kind: "report", body: { taskId: "t9", state: "done", summary: "放家里选 Mac mini。", questions: [], evidence: [], ui } });
  const line = renderTrigger(report as LogEvent, { taskTitle: () => "选电脑", decision: () => undefined } as never);
  expect(line).toContain('as 2 folds the user opens ("Mac mini M4", "MacBook Air M4")');
  expect(line).toContain("never retell what the folds hold");
  p.onTrigger(report);
  await p.idle();
  const msgs = fc.events.filter((e) => e.kind === "ai_msg").map((e) => e.body as Bodies["ai_msg"]);
  expect(msgs[0]!.ui?.map((b) => b.type)).toEqual(["sections"]);
  // The words first, then the block where its plain form stands.
  const parts = splitRich(msgs[0]!.text, msgs[0]!.ui);
  expect("words" in parts[0]! && parts[0].words).toStartWith("比完了");
  expect(parts.some((x) => "block" in x && x.block.type === "sections")).toBe(true);
  expect(msgs.slice(1).some((m) => m.ui?.length)).toBe(false);
  await p.close();
  rmSync(fdir, { recursive: true, force: true });
});

// D1077 (D1010 part 2): a question's form goes through report_to_main checked; a wrong one goes
// back once with why, then the question goes as plain words (the person answers in words).
test("a question's form is checked: kept when right; wrong once goes back, twice the question goes without it", async () => {
  open("f1");
  const form = { fields: [{ id: "scope", kind: "one", label: "查哪些仓库", options: ["只查 mem", "mem 和 ducter"] }, { id: "close", kind: "switch", label: "重复的直接关掉" }], submit: "开始查" };
  const q = { id: "how", text: "这次 issue 清理怎么做？", blocking: true, reversible: true };
  expect(await call("f1", { state: "needs_input", summary: "开始前定两件事。", questions: [{ ...q, form }] })).toStartWith("Reported.");
  expect(reports("f1").at(-1)!.questions[0]!.form).toEqual({ ...form, fields: [form.fields[0]!, { ...form.fields[1]!, value: false }] });
  open("f2");
  const bad = { fields: [{ id: "scope", kind: "one", label: "查哪些仓库", options: ["只查 mem"] }] };
  const back = await call("f2", { state: "needs_input", summary: "开始前定一件事。", questions: [{ ...q, form: bad }] });
  expect(back).toStartWith("Not sent yet:");
  expect(back).toContain("2–6 options");
  expect(reports("f2")).toHaveLength(0);
  expect(await call("f2", { state: "needs_input", summary: "开始前定一件事。", questions: [{ ...q, form: bad }] })).toStartWith("Reported.");
  const sent = reports("f2").at(-1)!.questions[0]!;
  expect(sent.form).toBeUndefined();
  expect(sent.text).toBe(q.text);
});
