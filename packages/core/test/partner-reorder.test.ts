// Partner drag-to-reorder: canonical order normalization, persistent storage in partners.json,
// non-destructive reads on corrupt/stale order arrays, external-write safety, and multi-socket sync.
import { afterEach, describe, expect, test } from "bun:test";
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import type { Bodies, ServerFrame } from "@ducter/protocol";
import { DEFAULT_PARTNER, movePartnerId, normalizePartnerOrder } from "@ducter/protocol";
import { startCore, type Core } from "../src/core.ts";
import { openLog } from "../src/log.ts";
import { openPartners, PARTNERS_FILE } from "../src/partners.ts";
import { tempDir } from "./helpers.ts";

let stops: (() => Promise<void> | void)[] = [];
afterEach(async () => {
  for (const s of stops.reverse()) {
    try {
      await s();
    } catch {
      // Windows SQLite WAL handle cleanup can briefly return EBUSY; test root is swept on next run.
    }
  }
  stops = [];
});

function rig(on = true) {
  const t = tempDir();
  stops.push(t.cleanup);
  const log = openLog({ path: join(t.dir, "ducter.db"), persona: "default" });
  stops.push(() => log.close());
  const persona = { id: "default", name: "Ducter" };
  return { dir: t.dir, log, persona, partners: openPartners({ dataDir: t.dir, log, persona, on }) };
}

async function client(core: Core, hello: object = {}) {
  const frames: ServerFrame[] = [];
  const ws = new WebSocket(core.url);
  ws.onmessage = (m) => frames.push(JSON.parse(String(m.data)));
  await new Promise<void>((res, rej) => ((ws.onopen = () => res()), (ws.onerror = rej)));
  stops.push(() => ws.close());
  const until = async (pred: (f: ServerFrame) => boolean, from = 0) => {
    for (let i = 0; i < 300; i++) {
      const hit = frames.slice(from).find(pred);
      if (hit) return hit;
      await Bun.sleep(10);
    }
    throw new Error(`timeout; got ${frames.map((f) => f.t)}`);
  };
  ws.send(JSON.stringify({ t: "hello", ...hello }));
  await until((f) => f.t === "on_hand", 0);
  return { send: (f: object) => ws.send(JSON.stringify(f)), until, frames };
}

describe("protocol partner order helpers", () => {
  test("normalizePartnerOrder keeps valid order, deduplicates, drops unknown ids, and appends missing ids", () => {
    const all = ["default", "p2", "p3", "p4"];
    expect(normalizePartnerOrder(undefined, all)).toEqual(all);
    expect(normalizePartnerOrder([], all)).toEqual(all);
    expect(normalizePartnerOrder(["p3", "default", "p3", "ghost", "p2"], all)).toEqual(["p3", "default", "p2", "p4"]);
  });

  test("movePartnerId moves within clamped bounds and leaves invalid or single lists unchanged", () => {
    expect(movePartnerId(["default"], "default", 0)).toEqual(["default"]);
    expect(movePartnerId(["default", "p2", "p3"], "default", 2)).toEqual(["p2", "p3", "default"]);
    expect(movePartnerId(["default", "p2", "p3"], "p3", -5)).toEqual(["p3", "default", "p2"]);
    expect(movePartnerId(["default", "p2", "p3"], "p2", 99)).toEqual(["default", "p3", "p2"]);
    expect(movePartnerId(["default", "p2", "p3"], "missing", 0)).toEqual(["default", "p2", "p3"]);
  });
});

describe("core partners.reorder persistence & boundaries", () => {
  test("refuses reorder when only 1 partner exists or payload matches no known partner", () => {
    const { dir, partners } = rig();
    expect(partners.reorder(["default"])).toEqual({ ok: false, error: "unknown" });
    partners.add({ name: "Home" });
    expect(partners.reorder([])).toEqual({ ok: false, error: "unknown" });
    expect(partners.reorder(["ghost"])).toEqual({ ok: false, error: "unknown" });
    const raw = JSON.parse(readFileSync(join(dir, PARTNERS_FILE), "utf8"));
    expect(raw.order).toBeUndefined();
  });

  test("reorders partners including default, persists across restarts, and preserves order on add/remove", () => {
    const { dir, log, persona, partners } = rig();
    partners.add({ name: "Home" });
    partners.add({ name: "Research" });
    partners.add({ name: "Studio" });
    expect(partners.list().map((p) => p.id)).toEqual(["default", "p2", "p3", "p4"]);

    // Move default to slot 2 and Research to slot 0.
    const r = partners.reorder(["p3", "p2", "default", "p4"]);
    expect(r.ok).toBe(true);
    expect(partners.list().map((p) => p.id)).toEqual(["p3", "p2", "default", "p4"]);
    // Default partner identity stays intact (still non-removable, still default stream).
    expect(partners.get(DEFAULT_PARTNER)?.name).toBe("Ducter");
    expect(partners.remove(DEFAULT_PARTNER)).toEqual({ ok: false, error: "unknown" });

    // Cold reload from disk preserves the exact order.
    const reloaded = openPartners({ dataDir: dir, log, persona, on: true });
    expect(reloaded.list().map((p) => p.id)).toEqual(["p3", "p2", "default", "p4"]);

    // Adding a partner appends it after the custom order.
    expect(reloaded.add({ name: "Ops" }).ok).toBe(true);
    expect(reloaded.list().map((p) => p.id)).toEqual(["p3", "p2", "default", "p4", "p5"]);

    // Removing a partner drops it without scrambling the remaining order.
    expect(reloaded.remove("p2").ok).toBe(true);
    expect(reloaded.list().map((p) => p.id)).toEqual(["p3", "default", "p4", "p5"]);

    // Restoring natural order omits `order` cleanly from partners.json.
    expect(reloaded.reorder(["default", "p3", "p4", "p5"]).ok).toBe(true);
    const saved = JSON.parse(readFileSync(join(dir, PARTNERS_FILE), "utf8"));
    expect(saved.order).toBeUndefined();
  });

  test("non-destructive read: corrupt or partial order on disk never rewrites partners.json", () => {
    const { dir, log, persona, partners } = rig();
    partners.add({ name: "Home" });
    partners.add({ name: "Research" });
    const file = join(dir, PARTNERS_FILE);
    const disk = JSON.parse(readFileSync(file, "utf8"));
    disk.order = ["p3", "stale-id", "p3", 42];
    const injected = JSON.stringify(disk, null, 2);
    writeFileSync(file, injected, "utf8");

    const reader = openPartners({ dataDir: dir, log, persona, on: true });
    expect(reader.list().map((p) => p.id)).toEqual(["p3", "default", "p2"]);
    // Reading must never mutate the user's file on disk.
    expect(readFileSync(file, "utf8")).toBe(injected);
  });

  test("external writer sync: reorder reloads external additions before saving", () => {
    const { dir, partners } = rig();
    partners.add({ name: "Home" });
    const file = join(dir, PARTNERS_FILE);
    const disk = JSON.parse(readFileSync(file, "utf8"));
    disk.others.push({ id: "p9", name: "External", look: "sky", createdAt: new Date().toISOString() });
    writeFileSync(file, JSON.stringify(disk, null, 2), "utf8");

    // Reorder before calling list(): must sync first and keep p9 instead of clobbering it.
    expect(partners.reorder(["p2", "default"]).ok).toBe(true);
    expect(partners.list().map((p) => p.id)).toEqual(["p2", "default", "p9"]);
  });

  test("questions() follows custom partner order", () => {
    const { log, partners } = rig();
    partners.add({ name: "Home" });
    partners.add({ name: "Research" });
    log.append({ stream: "channel", origin: "partner", kind: "decision", body: { decisionId: "d1", question: "Q1?", reversible: true } as Bodies["decision"] });
    log.append({ stream: "channel:p3", origin: "partner", kind: "decision", body: { decisionId: "d3", question: "Q3?", reversible: true } as Bodies["decision"] });
    expect(partners.reorder(["p3", "default", "p2"]).ok).toBe(true);
    expect(partners.questions().map((q) => q.persona)).toEqual(["p3", "default"]);
  });
});

describe("websocket partner_reorder broadcast & restart recovery", () => {
  test("broadcasts reordered partners to all sockets and survives core restart", async () => {
    const t = tempDir();
    stops.push(t.cleanup);
    const core1 = startCore({ dataDir: t.dir, port: 0, batchMs: 5, partners: true });
    stops.push(() => core1.stop());
    core1.setPartner({ onTrigger() {} });
    expect(core1.partners.add({ name: "Home", look: "sage" }).ok).toBe(true);
    expect(core1.partners.add({ name: "Research", look: "sky" }).ok).toBe(true);

    const a = await client(core1);
    const b = await client(core1);
    const na = a.frames.length;
    const nb = b.frames.length;

    a.send({ t: "partner_reorder", ids: ["p3", "default", "p2"], clientId: "ord-1" });
    const ackA = (await a.until((f) => f.t === "partners" && f.clientId === "ord-1", na)) as Extract<ServerFrame, { t: "partners" }>;
    expect(ackA.error).toBeUndefined();
    expect(ackA.partners.map((p) => p.id)).toEqual(["p3", "default", "p2"]);

    const pushB = (await b.until((f) => f.t === "partners" && f.partners[0]?.id === "p3", nb)) as Extract<ServerFrame, { t: "partners" }>;
    expect(pushB.partners.map((p) => p.id)).toEqual(["p3", "default", "p2"]);

    // Invalid payload reports error to requester only and preserves order.
    const na2 = a.frames.length;
    a.send({ t: "partner_reorder", ids: ["nope"], clientId: "ord-bad" });
    const bad = (await a.until((f) => f.t === "partners" && f.clientId === "ord-bad", na2)) as Extract<ServerFrame, { t: "partners" }>;
    expect(bad.error).toBe("unknown");
    expect(bad.partners.map((p) => p.id)).toEqual(["p3", "default", "p2"]);

    // Restart core on the same dataDir: order persists cleanly.
    await core1.stop();
    const core2 = startCore({ dataDir: t.dir, port: 0, batchMs: 5, partners: true });
    stops.push(() => core2.stop());
    core2.setPartner({ onTrigger() {} });
    const c = await client(core2);
    const snap = c.frames.find((f) => f.t === "partners") as Extract<ServerFrame, { t: "partners" }>;
    expect(snap.partners.map((p) => p.id)).toEqual(["p3", "default", "p2"]);
  });
});
