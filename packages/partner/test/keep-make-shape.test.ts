// D1043 (hel, 2026-12-15): "every 30 minutes on haswell, a summary at 08:00" was made twice as one
// round a day at 08:00 on no computer: keep_make had no rhythm and no computer. It has both now, and
// its answer names the next round and the computer for the one line the partner says.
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

const boot = async () => {
  const dir = mkdtempSync(join(tmpdir(), "ducter-keep-shape-"));
  const workers = [{ id: "w2", name: "haswell", online: true }];
  const core: Core = startCore({
    dataDir: dir,
    port: 0,
    push: false,
    platform: "linux",
    partners: true,
    newTaskComputers: { homeName: () => "hel", nameOf: (d: string) => workers.find((w) => w.id === d)?.name, workers: () => workers, folderInfo: async () => ({ exists: false }) } as never,
    deviceProbes: { harnesses: async () => [{ harness: "codex", loggedIn: true, installed: true }] as never },
  });
  stops.push(() => rmSync(dir, { recursive: true, force: true }), () => core.stop());
  const r = fakeRunner(async (_i, s) => s.end());
  let up = false;
  core.setPartner({ onTrigger() {} });
  core.setPartnerFactory((view, _id, o) => {
    const p = createPartner(view, r.runner, { dir: o.dir, prewarm: false, spine: false, persistState: false });
    stops.push(() => p.close());
    up = true;
    return p;
  });
  // A second partner (the factory's), whose tools come up on its first word.
  expect(core.partners.add({ name: "小家" }).ok).toBe(true);
  core.log.append({ stream: "channel:p2", origin: "user", kind: "user_msg", body: { text: "hi" } } as never);
  for (let i = 0; i < 300 && !up; i++) await Bun.sleep(10);
  return core;
};

test("a rhythm with a window, on the computer they named: the routine runs so, and the answer names both", async () => {
  const core = await boot();
  const made = (await core.mcp.call({ role: "partner", persona: "p2" }, "keep_make", {
    title: "Mem 本周维护",
    said: "每 30 分钟一轮，9 点到 19 点，在 haswell 上，早上 8 点总结等我继续",
    brief: "Take the next issue assigned to wey-gu in this week's maintain root issue.",
    at: { every: "minutes", minutes: 30, time: "09:00", window: { from: "09:00", to: "19:00" } },
    computer: "haswell",
    speaks: "每天 8:00 总结，等我说继续",
  })) as { ok: boolean; id: string; note: string; error?: string };
  expect(made.error).toBeUndefined();
  expect(made.ok).toBe(true);
  const k = core.keeps!.get(made.id)!;
  expect(k.from.kind).toBe("routine");
  const routine = core.work.routines.get((k.from as { routineId: string }).routineId)!;
  expect(routine.trigger).toMatchObject({ kind: "time", every: "minutes", minutes: 30, window: { from: "09:00", to: "19:00" } });
  expect(routine.place?.device).toBe("w2");
  // The line it says names the next round and the computer; the report time stays speaks, never the wake.
  expect(made.note).toContain("next round");
  expect(made.note).toContain("haswell");
  expect(k.speaks).toBe("每天 8:00 总结，等我说继续");
});

test("a computer that isn't one of theirs is refused, never dropped", async () => {
  const core = await boot();
  const made = (await core.mcp.call({ role: "partner", persona: "p2" }, "keep_make", {
    title: "x",
    said: "每小时看一次",
    brief: "Look.",
    at: { every: "hours", hours: 1, time: "09:00" },
    computer: "nowhere-box",
  })) as { ok: boolean; error?: string };
  expect(made.ok).toBe(false);
  expect(made.error).toContain("nowhere-box");
});
