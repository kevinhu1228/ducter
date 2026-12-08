// D-PENDING-WHEREWHOAMI: an inbox Auto's items start where its file says (its binding's computer and
// agent, core/src/auto-where.ts), whatever the partner wrote; what can't hold falls back and is said
// once on the item. Fakes only: an in-process Bridge, fake machines in core's autoWhere.
import { describe, expect, test } from "bun:test";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { Bodies, DeviceHarness } from "../../protocol/src/index.ts";
import { autoWhere } from "../../core/src/auto-where.ts";
import type { Computer } from "../../core/src/candidates.ts";
import { createHelpers } from "../../core/src/helpers.ts";
import { createPartner, type BridgeClient, type BridgeMessage } from "../src/index.ts";
import { FakeClock, fakeCore, fakeMemory, fakeRunner } from "./fakes.ts";

const agent = (harness: string): DeviceHarness => ({ harness, installed: true, loggedIn: true, canBePartner: false });
const machines = (m3: Computer["state"]): Computer[] => [
  { id: "local", name: "hel", home: true, state: "awake", alwaysOn: true, mac: false, harnesses: [agent("claude-code"), agent("codex")] },
  { id: "d1f365f665", name: "Macbook Pro M3", home: false, state: m3, alwaysOn: false, mac: true, harnesses: [agent("codex"), agent("claude-code")] },
];
const REQ: BridgeMessage = { messageId: "bm-rel", from: "codex-mem (Weyl)", agent: "codex-mem", mine: true, text: "Release mem 0.10.132: add the ledger row." };

async function run(file: { computer?: string; agent?: string }, m3: Computer["state"] = "awake") {
  const clock = new FakeClock();
  const fc = fakeCore(clock, mkdtempSync(join(tmpdir(), "ducter-auto-where-")));
  const r: any[] = [];
  const fr = fakeRunner(async (_input, s, n) => {
    // The partner's own pick (claude-code, no computer) never wins over the file's.
    if (n === 0) r.push(await fc.callTool("task_open", { title: "mem 0.10.132 release row", brief: "Add the ledger row for mem 0.10.132.", harness: "claude-code" }));
    s.end();
  });
  fr.bindCards(fc.cards);
  const replies: string[] = [];
  const mail = [REQ];
  const hb: BridgeClient = {
    async check(known) {
      return { ok: true, messages: mail.filter((m) => !known.has(m.messageId)) };
    },
    async reply(_id, text) {
      replies.push(text);
      return { ok: true, messageId: `r-${replies.length}`, operation: "op" };
    },
  };
  const helpers = createHelpers({ dataDir: fc.core.dataDir, partnerName: () => "Ducter", home: () => "hel", link: () => ({ async connectAs(id) { return { ok: true, context: `${id}-on-hel`, connectionId: `c-${id}`, spaceId: "p" }; }, async revokeConnection() { return true; } }) });
  (fc.core as { helpers?: unknown }).helpers = helpers;
  const made = helpers.make({ name: "mem-release", about: "Mem releases", brief: "Add a ledger row per release." });
  const asked: string[] = [];
  (fc.core as { autoWhere?: unknown }).autoWhere = async (id: string) => (asked.push(id), autoWhere(file, machines(m3), { title: "mem-release", lang: "en", settings: { brain: { harness: "claude-code" } } as never }));
  const partner = createPartner(fc.core, fr.runner, { now: clock.now, persistState: false, settleMs: 0, onError: (e: unknown) => console.error(e), memory: fakeMemory([]).memory, bridge: { async check() { return { ok: true, messages: [] }; }, async reply() { return { ok: true, messageId: "x", operation: "x" }; } }, helperBridge: () => hb, bridgeIntervalMs: 0, bridgeRecoverMs: 0 });
  await helpers.tick();
  await partner.checkBridge();
  await partner.idle();
  const said = (taskId: string) => fc.events.filter((e) => e.stream === `task:${taskId}` && e.kind === "task_event" && (e.body as Bodies["task_event"]).from === "ducter").map((e) => (e.body as Bodies["task_event"]).text);
  return { r, fr, asked, made, said };
}

describe("an inbox Auto's item starts where its file says", () => {
  test("on the named computer (Macbook Pro M3, spaces and all) with the named agent", async () => {
    const { r, fr, asked, made, said } = await run({ computer: "Macbook Pro M3", agent: "codex" });
    expect(asked).toEqual([made.ok ? made.helper.id : ""]);
    expect(r[0]).toMatchObject({ ok: true });
    expect(fr.opened).toHaveLength(1);
    expect(fr.opened[0]).toMatchObject({ harness: "codex", place: { kind: "none", device: "d1f365f665" } });
    expect(said(r[0].taskId)).toEqual([]);
  }, 20_000);

  test("its computer offline: said once on the item, and it runs where Ducter picks, with the file's agent", async () => {
    const { r, fr, said } = await run({ computer: "Macbook Pro M3", agent: "codex" }, "unreachable");
    expect(fr.opened).toHaveLength(1);
    expect(fr.opened[0]!.harness).toBe("codex");
    expect((fr.opened[0]!.place as { device?: string }).device ?? "local").not.toBe("d1f365f665");
    expect(said(r[0].taskId)).toEqual(["mem-release's file asks for Macbook Pro M3, which can't be reached now, so this one runs where Ducter picks."]);
    expect(r[0].autoWhere).toContain("can't be reached");
  }, 20_000);

  test("no computer and no agent named: the partner's own pick, as before", async () => {
    const { fr, r, said } = await run({});
    expect(fr.opened).toHaveLength(1);
    expect(fr.opened[0]).toMatchObject({ harness: "claude-code" });
    expect((fr.opened[0]!.place as { device?: string }).device ?? "local").toBe("local");
    expect(said(r[0].taskId)).toEqual([]);
  }, 20_000);
});
