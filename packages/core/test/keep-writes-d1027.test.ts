// D1027: whether an Auto's rounds change code is a setting, not its words. Narrowing applies at
// once; a widening waits for the person's Go on one card, and until then its rounds only read.
import { afterEach, expect, test } from "bun:test";
import type { Bodies } from "@ducter/protocol";
import { startCore, type Core } from "../src/core.ts";
import { tempDir } from "./helpers.ts";

let stops: (() => Promise<void> | void)[] = [];
afterEach(async () => {
  for (const s of stops.reverse()) await s();
  stops = [];
});

function boot(dir: string): Core {
  const core = startCore({
    dataDir: dir,
    port: 0,
    batchMs: 5,
    keeps: { endAsk: async () => ({}) },
    deviceProbes: { cua: async () => ({ missing: "test" }), harnesses: async () => [{ harness: "claude-code", installed: true, loggedIn: true }], kind: async () => "laptop" },
  });
  core.setPartner({ onTrigger() {} });
  stops.push(() => core.stop());
  return core;
}

const at = { kind: "time", every: "day", time: "08:00", zone: "personal", tz: "Asia/Singapore" } as const;
const until = async (f: () => boolean) => {
  for (let i = 0; i < 100 && !f(); i++) await new Promise((r) => setTimeout(r, 10));
};

test("a routine's rounds change code only after the person's Go; reading again applies at once", async () => {
  const t = tempDir();
  stops.push(t.cleanup);
  const core = boot(t.dir);
  const made = await core.keeps!.make({ title: "Mem Vault/App 持续维护", said: "长期修 bug，每天 8 点总结", brief: "Fix assigned bugs.", wake: { at } });
  if (!made.ok) throw new Error(made.error);
  const rid = (made.keep.from as { routineId: string }).routineId;
  const effect = () => core.work.routines.get(rid)!.effect;
  expect(effect()).toBe("read_only");

  // Its words changing never changes what it may touch.
  await core.keeps!.change(made.keep.keepId, { also: "这个任务不是只读的，要做开发和验证" }, { by: "partner", personSaid: true });
  expect(effect()).toBe("read_only");

  const asked = await core.keeps!.change(made.keep.keepId, { writes: true }, { by: "partner", personSaid: true });
  expect(asked.ok && asked.asked).toBeTruthy();
  expect(effect()).toBe("read_only");
  const card = core.log.read({ stream: "channel", kinds: ["decision"], limit: 50 }).map((e) => e.body as Bodies["decision"]).find((d) => d.keep?.ask === "writes")!;
  expect(card.question).toContain("Mem Vault/App 持续维护");
  expect(card.defaultOption).toBe("hold");
  // Asking again doesn't make a second card.
  const again = await core.keeps!.change(made.keep.keepId, { writes: true }, { by: "partner", personSaid: true });
  expect(again.ok && again.asked).toBe(card.decisionId);

  core.log.append({ stream: "channel", origin: "user", kind: "decision_resolved", body: { decisionId: card.decisionId, option: "go", by: "user" } } as never);
  await until(() => effect() === "local_writes");
  expect(effect()).toBe("local_writes");

  const back = await core.keeps!.change(made.keep.keepId, { writes: false }, { by: "partner", personSaid: true });
  expect(back.ok).toBe(true);
  expect(effect()).toBe("read_only");
});

test("Not now leaves its rounds reading", async () => {
  const t = tempDir();
  stops.push(t.cleanup);
  const core = boot(t.dir);
  const made = await core.keeps!.make({ title: "周报", said: "每周一给我周报", brief: "Write it.", wake: { at } });
  if (!made.ok) throw new Error(made.error);
  const rid = (made.keep.from as { routineId: string }).routineId;
  const asked = await core.keeps!.change(made.keep.keepId, { writes: true }, { by: "partner", personSaid: true });
  if (!asked.ok || !asked.asked) throw new Error("no card");
  core.log.append({ stream: "channel", origin: "user", kind: "decision_resolved", body: { decisionId: asked.asked, option: "hold", by: "user" } } as never);
  await new Promise((r) => setTimeout(r, 60));
  expect(core.work.routines.get(rid)!.effect).toBe("read_only");
});
