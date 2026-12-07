// D887 (hel, 0.1.194): 「帮我照看报销，名字叫「报销核对」，收件地址用 expense-claims（等会儿我会把
// Slack 的 #claim 交给它）」 made a helper whose identity was `ducter-helper-helper` and dropped the address
// the person said. keep_make now carries that address (inbox) and the channel they said will feed it.
import { afterEach, expect, test } from "bun:test";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { startCore, type Core } from "../../core/src/core.ts";
import { createPartner } from "../src/partner.ts";
import { fakeRunner } from "./fakes.ts";

let stops: (() => Promise<void> | void)[] = [];
afterEach(async () => {
  for (const s of stops.reverse()) await s();
  stops = [];
});

test("keep_make keeps the address the person named and the channel they said feeds it", async () => {
  const dir = mkdtempSync(join(tmpdir(), "ducter-helper-inbox-"));
  const core: Core = startCore({ dataDir: dir, port: 0, push: false, platform: "darwin" });
  stops.push(() => rmSync(dir, { recursive: true, force: true }), () => core.stop());
  const partner = createPartner(core as never, fakeRunner(() => {}).runner, { prewarm: false, spine: false, persistState: false, onError: () => {} });
  stops.push(() => partner.close());

  const made = (await core.mcp.call({ role: "partner" }, "keep_make", {
    title: "报销核对",
    said: "帮我照看报销，名字叫「报销核对」，收件地址用 expense-claims（等会儿我会把 Slack 的 #claim 交给它）",
    brief: "核对每笔交来的报销。",
    address: true,
    inbox: "expense-claims",
    channel: "#claim",
  })) as { ok: boolean; id: string; note: string };
  expect(made.ok).toBe(true);
  const k = core.keeps!.get(made.id)!;
  expect(k.title).toBe("报销核对");
  const h = core.helpers!.get((k.from as { helperId: string }).helperId)!;
  expect(h).toMatchObject({ name: "expense-claims", agentId: "ducter-helper-expense-claims", channel: "#claim" });
  // The partner is told to speak of the channel, not of how agents find it.
  expect(made.note).toContain("#claim");
  expect(made.note).toContain('"expense-claims"');
  expect(made.note).not.toContain("find it in Nowledge Mem");

  // Without an address name, a Chinese title is its name, under an identity of its own.
  const plain = (await core.mcp.call({ role: "partner" }, "keep_make", { title: "发票归档", said: "开个帮手，我的 agent 把发票交给它归档", brief: "归档发票。", address: true })) as { ok: boolean; id: string; note: string };
  expect(plain.ok).toBe(true);
  const h2 = core.helpers!.list().find((x) => x.name === "发票归档")!;
  expect(h2.agentId).not.toBe("ducter-helper-helper");
  expect(plain.note).toContain('find it in Nowledge Mem as "发票归档"');
});

// D-PENDING-TWOWAKES: the same sentence's monthly export is the same Auto's own time, in one call.
test("keep_make with an address and at makes one Auto with both wakes", async () => {
  const dir = mkdtempSync(join(tmpdir(), "ducter-helper-two-wakes-"));
  const core: Core = startCore({ dataDir: dir, port: 0, push: false, platform: "darwin" });
  stops.push(() => rmSync(dir, { recursive: true, force: true }), () => core.stop());
  const partner = createPartner(core as never, fakeRunner(() => {}).runner, { prewarm: false, spine: false, persistState: false, onError: () => {} });
  stops.push(() => partner.close());
  const before = core.keeps!.all().length;
  const made = (await core.mcp.call({ role: "partner" }, "keep_make", {
    title: "报销核对",
    said: "帮我照看报销，收件地址用 expense-claims。每月 1 日把上个月的记录导出成 CSV 给我。",
    brief: "核对每笔交来的报销。",
    address: true,
    inbox: "expense-claims",
    at: { every: "month", dayOfMonth: 1, time: "09:00" },
    at_does: "把上个月的记录导出成 CSV",
  })) as { ok: boolean; id: string; note: string };
  expect(made.ok).toBe(true);
  expect(core.keeps!.all().length).toBe(before + 1);
  const k = core.keeps!.get(made.id)!;
  expect(k.from.kind).toBe("helper");
  expect(k.clock?.does).toBe("把上个月的记录导出成 CSV");
  expect(k.wakes.some((w) => w.kind === "at")).toBe(true);
  // The partner hears it is one Auto with both wakes on its card.
  expect(made.note).toContain("no second one");
});
