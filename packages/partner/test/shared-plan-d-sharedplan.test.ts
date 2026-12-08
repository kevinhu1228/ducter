// D-PENDING-SHAREDPLAN: a shared plan another agent hands over on a Bridge card is read on the home,
// read only (`nmem collab read --online --document-json`, "without creating a writer": VERIFIED in
// nmem 0.10.131's help), at most once per document generation in ten minutes, and never joined, edited
// or synced. The partner gets its title and words (clipped) and whether it changed since an earlier
// message handed it over. Fakes only: nothing here reaches Mem.
import { expect, test } from "bun:test";
import { chmodSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { Bodies } from "../../protocol/src/index.ts";
import { createNmemBridge, docRefOf, lookAlias, planViewOf, refsIn, PLAN_CHARS, PLAN_LOOK_MS, type BridgeClient, type BridgeMessage, type DocumentRef, type PlanView } from "../src/bridge.ts";
import { createPartner } from "../src/index.ts";
import { refsLine } from "../src/render.ts";
import { FakeClock, fakeCore, fakeMemory, fakeRunner } from "./fakes.ts";

const tmp = () => mkdtempSync(join(tmpdir(), "ducter-shared-plan-"));
const DOC: DocumentRef = {
  scope: { backend: "cloud", authority: { store_id: "st-1", store_incarnation: "si-1", space_id: "ws-team", workspace_id: null }, space_incarnation: "sp-1" },
  team_id: "team-1",
  document_id: "6f1c2d3e-4a5b-4c6d-8e9f-0a1b2c3d4e5f",
  generation: 2,
};

test("a card's DocumentRef is kept whole to read it; a card with a title alone is still named only", () => {
  const refs = refsIn({ shared_document: DOC }, "Plan for the 0.9 release is in the shared doc.");
  expect(refs).toEqual([{ kind: "plan", doc: DOC }]);
  expect(refsIn({ message: { shared_document: { document: DOC, title: "Release 0.9" } } }, "")).toEqual([{ kind: "plan", title: "Release 0.9", doc: DOC }]);
  expect(refsIn({ shared_document: { title: "Release plan" } }, "")).toEqual([{ kind: "plan", title: "Release plan" }]);
  // the same plan on the message and inside it: once
  expect(refsIn({ shared_document: DOC, message: { shared_document: DOC } }, "")).toHaveLength(1);
  // anything less than a whole reference never goes to Mem
  expect(docRefOf({ ...DOC, generation: 0 })).toBeUndefined();
  expect(docRefOf({ team_id: "t", document_id: "d", generation: 1 })).toBeUndefined();
  expect(lookAlias(DOC)).toBe("ducter-look-6f1c2d3e-4a5b-4c6d-8e9f-0a1b2c3d4e5f-g2");
});

test("Mem's view of a plan: title, body, items and notes, clipped, with its version", () => {
  const view = { kind: "plan", title: "HawDB 0.9 release", admitted_version: 7, body: { text: "Ship 0.9 on Friday after the bench rerun.", styles: [] }, items: [{ id: "i1", attributes: { text: "Bump Cargo.toml", status: "done" } }, { id: "i2", attributes: { text: "Rerun the TPC-C bench on haswell" } }], annotations: [{ text: "Bench box is busy until noon" }], view_token: "vt-7" };
  expect(planViewOf(JSON.stringify({ result: { view } }))).toEqual({
    title: "HawDB 0.9 release",
    text: "Ship 0.9 on Friday after the bench rerun.\n\n- [done] Bump Cargo.toml\n- Rerun the TPC-C bench on haswell\n\nNotes: Bench box is busy until noon",
    version: "7",
  });
  expect(planViewOf(JSON.stringify(view))?.title).toBe("HawDB 0.9 release");
  expect(planViewOf(JSON.stringify({ title: "x", body: "y".repeat(5000) }))!.text!.length).toBe(PLAN_CHARS);
  expect(planViewOf("{}")).toBeUndefined();
});

test("the nmem client reads it read only, with the plan's own Space's Context, and never joins", async () => {
  const dir = tmp();
  const bin = join(dir, "nmem");
  const argvLog = join(dir, "argv.log");
  writeFileSync(bin, `#!/bin/sh\nprintf '%s\\n' "$*" >> '${argvLog}'\ncase "$*" in *"collab read"*) echo '{"result":{"view":{"kind":"plan","title":"HawDB 0.9 release","admitted_version":3,"body":{"text":"Ship Friday."},"items":[],"annotations":[]}}}';; *) exit 2;; esac\n`);
  chmodSync(bin, 0o755);
  const b = createNmemBridge({ context: "ducter-main", places: [{ context: "ducter-team", spaceId: "ws-team" }], bin });
  expect(await b.sharedPlan!(DOC)).toEqual({ title: "HawDB 0.9 release", text: "Ship Friday.", version: "3" });
  const argv = readFileSync(argvLog, "utf8").trim().split("\n");
  expect(argv).toHaveLength(1);
  expect(argv[0]).toStartWith("--json --agent-context ducter-team collab read --online --document-json ");
  expect(argv[0]).toEndWith(` ${lookAlias(DOC)}`);
  expect(argv[0]).toContain(JSON.stringify(DOC));
  expect(argv[0]).not.toMatch(/\b(join|edit|sync|create|remove)\b/);
  // a Space the home doesn't read: its own Context asks (Mem decides); Mem refusing it: unread, never a throw
  const other = createNmemBridge({ context: "ducter-main", bin });
  expect(await other.sharedPlan!({ ...DOC, scope: { backend: "cloud", authority: { space_id: "ws-x" } } })).toBeDefined();
  expect(readFileSync(argvLog, "utf8").trim().split("\n")[1]).toContain("--agent-context ducter-main collab read");
  const refusing = join(dir, "nmem-no");
  writeFileSync(refusing, "#!/bin/sh\necho 'Local Bridge does not support Cloud shared-document descriptors' >&2\nexit 1\n");
  chmodSync(refusing, 0o755);
  expect(await createNmemBridge({ context: "c", bin: refusing, retryDelaysMs: [] }).sharedPlan!(DOC)).toBeUndefined();
});

function world(views: (PlanView | undefined)[]) {
  const looks: DocumentRef[] = [];
  let pending: BridgeMessage[] = [];
  const bridge: BridgeClient = {
    async check(known) {
      const out = pending.filter((m) => !known.has(m.messageId));
      pending = [];
      return { ok: true, messages: out };
    },
    async reply() {
      return { ok: true, messageId: "r1" };
    },
    async sharedPlan(doc) {
      looks.push(doc);
      return views[Math.min(looks.length - 1, views.length - 1)];
    },
  };
  const inputs: string[] = [];
  const clock = new FakeClock();
  const fc = fakeCore(clock, tmp());
  const fr = fakeRunner(async (input, s) => (inputs.push(input), s.end()));
  fr.bindCards(fc.cards);
  const partner = createPartner(fc.core, fr.runner, { now: clock.now, persistState: false, settleMs: 0, onError: () => {}, memory: fakeMemory([]).memory, bridge, bridgeIntervalMs: 0 });
  const send = async (id: string, doc: DocumentRef = DOC) => {
    pending = [{ messageId: id, from: "terminal-claude", mine: true, text: "I updated the release plan, take a look.", refs: [{ kind: "plan", doc }] }];
    await partner.checkBridge();
    await partner.idle();
  };
  const bodies = () => fc.events.filter((e) => e.kind === "bridge_msg").map((e) => e.body as Bodies["bridge_msg"]);
  return { looks, inputs, clock, send, bodies, partner };
}

test("the partner reads the plan, once a generation in ten minutes, and hears when it changed", async () => {
  const w = world([
    { title: "HawDB 0.9 release", text: "Ship Friday.\n\n- Rerun the bench", version: "3" },
    { title: "HawDB 0.9 release", text: "Ship Monday: the bench box is busy.\n\n- Rerun the bench", version: "4" },
  ]);
  await w.send("bm-1");
  expect(w.looks).toEqual([DOC]);
  expect(w.bodies()[0]!.refs).toEqual([{ title: "HawDB 0.9 release", kind: "plan", text: "Ship Friday.\n\n- Rerun the bench", doc: { id: DOC.document_id, generation: 2, version: "3" } }]);
  expect(w.inputs.at(-1)).toContain('a shared plan titled "HawDB 0.9 release", read just now (read only), which says:\nShip Friday.');
  expect(w.inputs.at(-1)).toContain("say in one line what it is, or what changed");
  // the same plan again within ten minutes: not read again, not called changed
  w.clock.advance(60_000);
  await w.send("bm-2");
  expect(w.looks).toHaveLength(1);
  expect(w.bodies()[1]!.refs![0]!.changed).toBeUndefined();
  // later, Mem's version moved: read once more, and changed
  w.clock.advance(PLAN_LOOK_MS);
  await w.send("bm-3");
  expect(w.looks).toHaveLength(2);
  expect(w.bodies()[2]!.refs![0]).toMatchObject({ changed: true, doc: { version: "4" }, text: "Ship Monday: the bench box is busy.\n\n- Rerun the bench" });
  expect(w.inputs.at(-1)).toContain("(changed since an earlier message handed it to you)");
  // a new generation of the same document is read at once, and is a change
  await w.send("bm-4", { ...DOC, generation: 3 });
  expect(w.looks).toHaveLength(3);
  expect(w.bodies()[3]!.refs![0]!.changed).toBe(true);
  await w.partner.close();
});

test("Mem didn't open the plan: still named, unread, and the partner is told", async () => {
  const w = world([undefined]);
  await w.send("bm-1");
  expect(w.bodies()[0]!.refs).toEqual([{ title: "", kind: "plan", read: false, doc: { id: DOC.document_id, generation: 2 } }]);
  expect(w.inputs.at(-1)).toContain("a shared plan (their memory app didn't open it just now)");
  expect(refsLine([{ title: "Release plan", kind: "plan" }])).toContain('a shared plan (only its card; you can\'t open it) titled "Release plan"');
  await w.partner.close();
});
