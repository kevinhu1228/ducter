// D997 (nowledge-co/mem#13434): on hel a hot journal in nmem's context database made every inbox
// read fail (`attempt to write a readonly database`) for 30 hours. The partner's own failures went
// unsaid unless Mem named a stuck mailbox, and a helper's were dropped by a `.catch(() => undefined)`:
// a teammate's handoff to the PR Babysitter sat unread and nobody knew. A reader that hasn't read
// for READ_FAILING_MS is now said on Settings' Bridge row, and the next read that works clears it.
import { expect, test } from "bun:test";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createHelpers } from "../../core/src/helpers.ts";
import { createPartner, type BridgeClient } from "../src/index.ts";
import { READ_FAILING_MS } from "../src/bridge-out.ts";
import { FakeClock, fakeCore, fakeMemory, fakeRunner } from "./fakes.ts";

const HOT = "error: attempt to write a readonly database: Error code 776: Database has hot journal that must be rolled back (requires write access)";

function setup() {
  const clock = new FakeClock();
  const fc = fakeCore(clock, mkdtempSync(join(tmpdir(), "ducter-read-failing-")));
  const fr = fakeRunner(async (_i, s) => s.end());
  const said: ({ code: string } | undefined)[] = [];
  (fc.core as { settings?: unknown }).settings = { get: () => ({}), setForgetter() {}, setMemState() {}, setBridgeTrouble: (t: { code: string } | undefined) => said.push(t) };
  const helpers = createHelpers({
    dataDir: fc.core.dataDir,
    partnerName: () => "Ducter",
    home: () => "hel",
    link: () => ({ connectAs: async (agentId) => ({ ok: true, context: `${agentId}-on-hel`, connectionId: `c-${agentId}`, spaceId: "personal-1" }), revokeConnection: async () => true }),
  });
  (fc.core as { helpers?: unknown }).helpers = helpers;
  const state = { main: true, helper: true, helperThrows: false };
  const client = (who: "main" | "helper"): BridgeClient => ({
    async check() {
      if (who === "helper" && state.helperThrows) throw new Error(HOT);
      return state[who] ? { ok: true, messages: [] } : { ok: false, reason: "unavailable", message: HOT };
    },
    async reply() {
      return { ok: true, messageId: "r", operation: "op" };
    },
  });
  const partner = createPartner(fc.core, fr.runner, { now: clock.now, persistState: false, settleMs: 0, onError: () => {}, memory: fakeMemory([]).memory, bridge: client("main"), helperBridge: () => client("helper"), bridgeIntervalMs: 0, bridgeRecoverMs: 0 });
  return { clock, partner, helpers, state, said };
}

test("a helper's inbox that keeps failing is said after READ_FAILING_MS, and cleared by a read that works", async () => {
  const { clock, partner, helpers, state, said } = setup();
  const made = helpers.make({ name: "Nowledge Mem PR Babysitter", about: "PRs", brief: "" });
  if (!made.ok) throw new Error("not made");
  await helpers.tick();
  state.helper = false;
  await partner.checkBridge();
  expect(said.filter(Boolean)).toEqual([]); // one failed read is not news
  clock.advance(READ_FAILING_MS + 1);
  await partner.checkBridge();
  expect(said.at(-1)).toEqual({ code: "read_failed" });
  state.helper = true;
  await partner.checkBridge();
  expect(said.at(-1)).toBeUndefined();
}, 20_000);

test("a helper read that throws counts as a failed read, not as nothing", async () => {
  const { clock, partner, helpers, state, said } = setup();
  const made = helpers.make({ name: "PR babysitter", about: "PRs", brief: "" });
  if (!made.ok) throw new Error("not made");
  await helpers.tick();
  state.helperThrows = true;
  await partner.checkBridge();
  clock.advance(READ_FAILING_MS + 1);
  await partner.checkBridge();
  expect(said.at(-1)).toEqual({ code: "read_failed" });
}, 20_000);

test("the partner's own inbox failing without a stuck code is said too, and a stuck code still wins", async () => {
  const { clock, partner, state, said } = setup();
  state.main = false;
  await partner.checkBridge();
  expect(said.filter(Boolean)).toEqual([]);
  clock.advance(READ_FAILING_MS + 1);
  await partner.checkBridge();
  expect(said.at(-1)).toEqual({ code: "read_failed" });
  state.main = true;
  await partner.checkBridge();
  expect(said.at(-1)).toBeUndefined();
}, 20_000);
