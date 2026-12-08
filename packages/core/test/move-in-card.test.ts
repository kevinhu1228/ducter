// D869 phase 2: 从 ChatGPT 带进来 in the conversation, over a home with a fake Mem (never the real
// one) and a fake export: the sent zip read into one card before the partner's turn, Go writing
// notes and instructions to Mem once however often it is brought, each scheduled task its own
// routine draft, nothing found said under the message, a zip that isn't an export saying nothing,
// and memory off writing nothing with the card offered again.
import { afterAll, beforeAll, describe, expect, test } from "bun:test";
import { join } from "node:path";
import type { Bodies, LogEvent, MediaRef } from "@ducter/protocol";
import { startCore, type Core } from "../src/core.ts";
import { doneLine } from "../src/imports/move-in-card.ts";
import { tempDir } from "./helpers.ts";
import { emptyChatGptConversations, fakeChatGptConversations, fakeChatGptZip, storedZip } from "./fake-chatgpt-export.ts";
import { fakeClaudeConversations, fakeClaudeMemories, fakeClaudeProjects, fakeClaudeZip } from "./fake-claude-export.ts";

type Add = Parameters<import("../src/imports/move-in.ts").MoveInMemoryAdd["add"]>[0];

let t: ReturnType<typeof tempDir>;
let core: Core;
const woke: LogEvent[] = [];
const mem = { on: true, saved: new Map<string, Add>(), writes: 0 };
const fakeMem = {
  async add(m: Add) {
    if (!mem.on) return { ok: false as const, reason: "not_configured", message: "Memory is off for this partner.", why: "off" };
    mem.writes++;
    mem.saved.set(m.id ?? m.title, m);
    return { ok: true as const };
  },
};

beforeAll(() => {
  t = tempDir();
  core = startCore({ dataDir: join(t.dir, "data"), port: 0, push: false, batchMs: 5, moveIn: { mem: fakeMem, readDelayMs: 0 }, work: { defaultZone: "Asia/Shanghai" } });
  core.setPartner({ onTrigger: (e: LogEvent) => void woke.push(e) } as never);
  core.settings.set({ language: "en" } as never);
});
afterAll(async () => {
  await core.stop();
  t.cleanup();
});

const send = (bytes: Uint8Array, name: string, text = "") => {
  const ref: MediaRef = core.media.put(bytes, { sent: true, name });
  return core.log.append({ stream: "channel", origin: "user", kind: "user_msg", body: { text, media: [ref] } });
};
const moveIns = (msgSeq: number) => core.log.read({ kinds: ["move_in"], limit: 500 }).map((e) => e.body as Bodies["move_in"]).filter((b) => b.msgSeq === msgSeq);
const card = (id: string) => core.log.read({ kinds: ["decision"], limit: 500 }).map((e) => e.body as Bodies["decision"]).find((d) => d.decisionId === id)!;
const drafts = () => core.log.read({ kinds: ["decision"], limit: 500 }).map((e) => e.body as Bodies["decision"]).filter((d) => d.routineId);

describe("a ChatGPT export sent in the conversation", () => {
  let decisionId = "";
  test("read into one card before the partner's turn", async () => {
    const msg = send(fakeChatGptZip(), "chatgpt-export.zip", "我以前用 ChatGPT");
    // The turn waits for the read.
    expect(woke.some((e) => e.seq === msg.seq)).toBe(false);
    await core.moveInIdle!();
    const states = moveIns(msg.seq).map((b) => b.state);
    expect(states).toEqual(["reading", "ready"]);
    decisionId = moveIns(msg.seq).at(-1)!.decisionId!;
    const d = card(decisionId);
    expect(d.moveIn!.head).toBe("From ChatGPT");
    expect(d.moveIn!.sections.map((s) => s.kind)).toEqual(["memories", "instructions", "tasks", "conversations"]);
    expect(d.moveIn!.sections[0]!.examples.length).toBeLessThanOrEqual(3);
    expect(d.goLabel).toBe("Bring them in");
    expect(d.holdLabel).toBe("Not now");
    expect(d.defaultOption).toBe("hold");
    expect(d.defaultAt).toBeUndefined();
    // Never the made-up key, anywhere.
    expect(JSON.stringify(core.log.read({ limit: 500 }))).not.toContain("Xq7vR2mP9kLw4tZb");
    // Then the turn, with the card already in the Log.
    const turn = woke.find((e) => e.seq === msg.seq);
    expect(turn).toBeDefined();
    expect(core.log.read({ kinds: ["decision"], limit: 500 }).find((e) => (e.body as Bodies["decision"]).decisionId === decisionId)!.seq).toBeGreaterThan(msg.seq);
  });

  test("Go: notes and instructions to Mem, each task a draft with its own Go; nobody woken", async () => {
    const before = woke.length;
    core.decisions.decide(decisionId, "go");
    await Bun.sleep(5);
    await core.moveInIdle!();
    const done = core.log.read({ kinds: ["move_in"], limit: 500 }).map((e) => e.body as Bodies["move_in"]).filter((b) => b.decisionId === decisionId).at(-1)!;
    expect(done.state).toBe("done");
    expect(done.kept).toMatchObject({ memories: 4, instructions: true, drafts: 2, askAgain: ["Water the plants"] });
    expect(done.line).toContain("In your memory now: 4 things it noted about you, and how you like things done.");
    expect(done.line).toContain("2 scheduled tasks are drafts waiting for their own Go.");
    expect(done.line).toContain("Water the plants");
    const kept = [...mem.saved.values()];
    expect(kept.filter((m) => m.unitType === "fact").every((m) => m.labels?.includes("from-chatgpt"))).toBe(true);
    expect(kept.find((m) => m.unitType === "preference")!.labels).toEqual(["from-chatgpt", "custom-instructions"]);
    const ds = drafts();
    expect(ds.map((d) => d.question).join("\n")).toContain("Morning news");
    expect(ds).toHaveLength(2);
    expect(woke.slice(before).some((e) => e.kind === "decision_resolved")).toBe(false);
  });

  test("the same export again writes each thing once and proposes no task twice", async () => {
    const keys = new Set(mem.saved.keys());
    const msg = send(fakeChatGptZip(), "chatgpt-export.zip");
    await core.moveInIdle!();
    const id = moveIns(msg.seq).at(-1)!.decisionId!;
    core.decisions.decide(id, "go");
    await Bun.sleep(5);
    await core.moveInIdle!();
    expect(new Set(mem.saved.keys())).toEqual(keys);
    expect(drafts()).toHaveLength(2);
    const done = core.log.read({ kinds: ["move_in"], limit: 500 }).map((e) => e.body as Bodies["move_in"]).filter((b) => b.decisionId === id).at(-1)!;
    expect(done.line).toContain("2 scheduled tasks were already here.");
  });

  test("nothing to bring: one line under the message, no card", async () => {
    const msg = send(fakeChatGptZip(emptyChatGptConversations()), "export.zip");
    await core.moveInIdle!();
    const last = moveIns(msg.seq).at(-1)!;
    expect(last).toMatchObject({ state: "empty", line: "That export holds no notes, instructions or scheduled tasks to bring in." });
    expect(last.decisionId).toBeUndefined();
    expect(woke.some((e) => e.seq === msg.seq)).toBe(true);
  });

  test("a conversations file sent on its own reads the same", async () => {
    const msg = send(new TextEncoder().encode(JSON.stringify(fakeChatGptConversations())), "conversations.json");
    await core.moveInIdle!();
    expect(moveIns(msg.seq).at(-1)!.state).toBe("ready");
  });

  test("a zip that isn't an export, and a picture: nothing said, the turn not held", () => {
    const zip = send(storedZip({ "notes.txt": "hi" }), "photos.zip");
    expect(moveIns(zip.seq)).toEqual([]);
    expect(woke.some((e) => e.seq === zip.seq)).toBe(true);
  });

  test("memory off: nothing written, the line says why, and the card again", async () => {
    mem.on = false;
    const writes = mem.writes;
    core.settings.set({ language: "zh" } as never);
    const msg = send(fakeChatGptZip(), "chatgpt-export.zip");
    await core.moveInIdle!();
    const id = moveIns(msg.seq).at(-1)!.decisionId!;
    expect(card(id).moveIn!.head).toBe("从 ChatGPT 带进来");
    core.decisions.decide(id, "go");
    await Bun.sleep(5);
    await core.moveInIdle!();
    expect(mem.writes).toBe(writes);
    const all = moveIns(msg.seq);
    const done = all.find((b) => b.decisionId === id && b.state === "done")!;
    expect(done.noMem).toBe(true);
    expect(done.line).toBe("还什么都没放进去：记忆是关着的。在 设置 › 记忆 里打开，再在下面的卡片上带进来。");
    const again = all.at(-1)!;
    expect(again.state).toBe("ready");
    expect(again.decisionId).not.toBe(id);
    expect(core.decisions.isPending(again.decisionId!)).toBe(true);
    mem.on = true;
    core.settings.set({ language: "en" } as never);
  });
});

test("the done line in both languages", () => {
  const r = { memories: { saved: 2, waiting: 1, failed: 0 }, instructions: "saved" as const, drafts: 1, askAgain: [], already: 0 };
  expect(doneLine(r, "en")).toBe("In your memory now: 3 things it noted about you, and how you like things done. 1 waits for your memory to answer and goes in then. 1 scheduled task is a draft waiting for its own Go.");
  expect(doneLine(r, "zh")).toBe("已放进你的记忆：它记下的 3 件关于你的事，还有你喜欢的做法。其中 1 件等记忆连上再放进去。1 个定时任务是草稿，各自等你点「好」。");
});

// D-PENDING-CLAUDEAIIN: Claude.ai's export on the same path, named on its card.
describe("a Claude.ai export sent in the conversation", () => {
  test("its zip: read into one card naming Claude.ai; Go writes its memory and projects to Mem as facts", async () => {
    const msg = send(fakeClaudeZip(), "data-2026-12-08-01-02-03.zip", "I used Claude until now");
    expect(woke.some((e) => e.seq === msg.seq)).toBe(false);
    await core.moveInIdle!();
    const bodies = moveIns(msg.seq);
    expect(bodies.map((b) => [b.state, b.from])).toEqual([
      ["reading", "claude"],
      ["ready", "claude"],
    ]);
    const id = bodies.at(-1)!.decisionId!;
    const d = card(id);
    expect(d.moveIn!.from).toBe("claude");
    expect(d.moveIn!.head).toBe("From Claude.ai");
    expect(d.moveIn!.sections.map((s) => s.kind)).toEqual(["memories", "projects", "conversations"]);
    expect(JSON.stringify(core.log.read({ limit: 1000 }))).not.toContain("lin@example.invalid");
    expect(woke.some((e) => e.seq === msg.seq)).toBe(true);

    const before = mem.saved.size;
    core.decisions.decide(id, "go");
    await Bun.sleep(5);
    await core.moveInIdle!();
    const done = core.log.read({ kinds: ["move_in"], limit: 500 }).map((e) => e.body as Bodies["move_in"]).filter((b) => b.decisionId === id).at(-1)!;
    expect(done).toMatchObject({ state: "done", from: "claude" });
    expect(done.kept).toMatchObject({ memories: 4, instructions: false, drafts: 0, projects: 2 });
    expect(done.line).toBe("In your memory now: 4 parts of what it remembered about you, and 2 projects' notes.");
    const added = [...mem.saved.values()].slice(before);
    expect(added).toHaveLength(6);
    expect(added.every((m) => m.unitType === "fact" && m.labels?.[0] === "from-claude")).toBe(true);
  });

  test("its memories.json and projects.json sent together are read together", async () => {
    const enc = (v: unknown) => new TextEncoder().encode(JSON.stringify(v));
    const a: MediaRef = core.media.put(enc(fakeClaudeMemories()), { sent: true, name: "memories.json" });
    const b: MediaRef = core.media.put(enc(fakeClaudeProjects()), { sent: true, name: "projects.json" });
    const msg = core.log.append({ stream: "channel", origin: "user", kind: "user_msg", body: { text: "", media: [a, b] } });
    await core.moveInIdle!();
    const id = moveIns(msg.seq).at(-1)!.decisionId!;
    const d = card(id);
    expect(d.moveIn!.more).toEqual([b.id]);
    expect(d.moveIn!.sections.find((s) => s.kind === "projects")!.examples[1]).toStartWith("Shop redesign: ");
  });

  test("in Chinese, nothing to bring: the Claude.ai line, no card", async () => {
    core.settings.set({ language: "zh" } as never);
    const msg = send(new TextEncoder().encode(JSON.stringify(fakeClaudeConversations())), "conversations.json");
    await core.moveInIdle!();
    expect(moveIns(msg.seq).at(-1)).toMatchObject({ state: "empty", from: "claude", line: "这份导出里没有可以带进来的记忆或项目说明。" });
    core.settings.set({ language: "en" } as never);
  });
});

test("the done line for Claude.ai in both languages", () => {
  const r = { memories: { saved: 1, waiting: 0, failed: 0 }, instructions: "none" as const, drafts: 0, askAgain: [], already: 0, projects: { saved: 1, waiting: 1, failed: 0 } };
  expect(doneLine(r, "en", "claude")).toBe("In your memory now: what it remembered about you, and 2 projects' notes. 1 waits for your memory to answer and goes in then.");
  expect(doneLine(r, "zh", "claude")).toBe("已放进你的记忆：它记得的关于你的事，还有关于 2 个项目的说明和记忆。其中 1 件等记忆连上再放进去。");
});
