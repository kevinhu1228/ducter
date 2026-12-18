// D1073 (#782): a rule dropped because the person said so. Their words are the go: gone at once,
// a line under the reply with Undo that brings it back as it was. A never-rule loosens a limit they
// set: a card (Hold by default), and only their tap removes it.
import { afterAll, beforeAll, expect, test } from "bun:test";
import { join } from "node:path";
import type { Bodies } from "@ducter/protocol";
import { startCore, type Core } from "../src/core.ts";
import { tempDir } from "./helpers.ts";

let t: ReturnType<typeof tempDir>;
let core: Core;
beforeAll(() => {
  t = tempDir();
  core = startCore({ dataDir: join(t.dir, "data"), port: 0, push: false, batchMs: 5 });
});
afterAll(async () => {
  await core.stop();
  t.cleanup();
});

const lines = () => core.log.read({ kinds: ["setting_said"], limit: 100 }).map((e) => ({ seq: e.seq, ...(e.body as Bodies["setting_said"]) }));
const cards = () => core.log.read({ kinds: ["decision"], limit: 100 }).map((e) => e.body as Bodies["decision"]).filter((d) => d.rulesRemove);

test("a rule they said to drop is gone at once, with Undo that puts it back as it was", () => {
  const r = core.rules.add({ text: "后端的事 → Codex", harness: "codex", match: ["后端", "backend"], kinds: ["code"] });
  const out = core.settingTalk.removeRules({ ids: [r.id], replyTo: 9 });
  expect(out).toMatchObject({ ok: true, removed: ["后端的事 → Codex"] });
  expect(core.rules.list().some((x) => x.id === r.id)).toBe(false);
  const said = lines().at(-1)!;
  expect(said).toMatchObject({ id: "rules", did: "removed", rules: ["后端的事 → Codex"], replyTo: 9 });
  expect(core.settingTalk.undo(said.seq)).toBe(true);
  const back = core.rules.list().find((x) => x.id === r.id)!;
  expect(back).toMatchObject({ text: "后端的事 → Codex", harness: "codex", match: ["后端", "backend"], kinds: ["code"] });
  expect(lines().at(-1)).toMatchObject({ id: "rules", did: "undone", of: said.seq });
  expect(core.settingTalk.undo(said.seq)).toBe(false);
});

test("a never-rule stays until their tap: a card, Hold by default, and Go removes it", async () => {
  const n = core.rules.add({ text: "跑腿的事 → 不用 Claude Code", harness: "claude-code", match: [], kinds: ["errand"], never: true });
  const out = core.settingTalk.removeRules({ ids: [n.id] });
  expect(out).toMatchObject({ ok: true, removed: [], card: ["跑腿的事 → 不用 Claude Code"] });
  expect(core.rules.list().some((x) => x.id === n.id)).toBe(true);
  const card = cards().at(-1)!;
  expect(card).toMatchObject({ defaultOption: "hold", rulesRemove: [n.id] });
  core.decisions.decide(card.decisionId, "go");
  await Bun.sleep(30);
  expect(core.rules.list().some((x) => x.id === n.id)).toBe(false);
});

test("an id it doesn't know changes nothing and lists the rules to pick from", () => {
  const before = core.rules.list().length;
  const out = core.settingTalk.removeRules({ ids: ["r_nope"] }) as { ok: boolean; rules: { id: string }[] };
  expect(out.ok).toBe(false);
  expect(out.rules.length).toBe(before);
  expect(core.rules.list().length).toBe(before);
});

test("asking to drop a never-rule is never read as a new never-rule (D401's reader)", async () => {
  const { readSaid } = await import("../src/said.ts");
  expect(readSaid("That rule about never using Claude Code for errands, drop it.")).toEqual([]);
  expect(readSaid("跑腿不用 Claude Code 那条规则不要了")).toEqual([]);
  expect(readSaid("以后跑腿别用 Claude Code").map((p) => [p.harness, p.never])).toEqual([["claude-code", true]]);
});
