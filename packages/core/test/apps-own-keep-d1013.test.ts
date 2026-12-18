// D1013: an app's own Keep (made with it, to keep it current) rests while the app is deleted: deleting
// pauses it, Undo resumes it. A Keep the app was only given (a helper's, a review loop) is left alone.
import { afterEach, expect, test } from "bun:test";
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

const at = { kind: "time", every: "day", time: "08:00", zone: "personal", tz: "Asia/Shanghai" } as const;
const until = async (f: () => boolean) => {
  for (let i = 0; i < 100 && !f(); i++) await new Promise((r) => setTimeout(r, 10));
};

test("deleting an app pauses its own Keep; Undo resumes it; a given Keep is untouched", async () => {
  const t = tempDir();
  stops.push(t.cleanup);
  const core = boot(t.dir);
  const own = await core.keeps!.make({ title: "静安两居", said: "每天早上帮我看静安的两居新房源", brief: "Read new listings.", wake: { at }, lookNow: true });
  const given = await core.keeps!.make({ title: "周报", said: "每周一给我一份周报", brief: "Write the weekly report.", wake: { at } });
  if (!own.ok || !given.ok) throw new Error("keeps");
  const a = core.apps.make("default", { name: "静安两居", html: "<main class=\"k-app\"></main>" });
  const b = core.apps.make("default", { name: "周报", html: "<main class=\"k-app\"></main>" });
  if (!a.ok || !b.ok) throw new Error("apps");
  core.apps.giveKeep(a.app.id, { id: own.keep.keepId, title: own.keep.title, own: true });
  core.apps.giveKeep(b.app.id, { id: given.keep.keepId, title: given.keep.title });
  const life = (id: string) => core.keeps!.get(id)?.life;

  expect(core.apps.remove(a.app.id)).toBe(true);
  expect(core.apps.remove(b.app.id)).toBe(true);
  await until(() => life(own.keep.keepId) === "paused");
  expect(life(own.keep.keepId)).toBe("paused");
  expect(life(given.keep.keepId)).toBe("on");

  expect(core.apps.restore(a.app.id).ok).toBe(true);
  await until(() => life(own.keep.keepId) === "on");
  expect(life(own.keep.keepId)).toBe("on");
  expect(core.apps.get(a.app.id)?.keep).toEqual({ id: own.keep.keepId, title: "静安两居", own: true });
});
