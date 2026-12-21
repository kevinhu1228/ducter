// D1087 (#782): a never-rule removed on its card's Go is said under it with Undo, as a removal said in
// words is; the rules frame says how many rules are kept at most, for the quiet line near it.
import { afterAll, beforeAll, expect, test } from "bun:test";
import { join } from "node:path";
import type { Bodies } from "@ducter/protocol";
import { startCore, type Core } from "../src/core.ts";
import { MAX_RULES } from "../src/rules.ts";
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

test("a never-rule's Go removes it and says so with Undo that puts it back", async () => {
  const n = core.rules.add({ text: "跑腿的事 → 不用 Codex", harness: "codex", match: [], kinds: ["errand"], never: true });
  core.settingTalk.removeRules({ ids: [n.id] });
  expect(lines().length).toBe(0);
  core.decisions.decide(cards().at(-1)!.decisionId, "go");
  await Bun.sleep(30);
  expect(core.rules.list().some((x) => x.id === n.id)).toBe(false);
  const said = lines().at(-1)!;
  expect(said).toMatchObject({ id: "rules", did: "removed", rules: ["跑腿的事 → 不用 Codex"] });
  expect(core.settingTalk.undo(said.seq)).toBe(true);
  expect(core.rules.list().find((x) => x.id === n.id)).toMatchObject({ never: true, kinds: ["errand"] });
});

test("a rule already gone by the time of the Go is not said again", async () => {
  const n = core.rules.add({ text: "订机票 → 不用 Claude Code", harness: "claude-code", match: ["机票"], never: true });
  core.settingTalk.removeRules({ ids: [n.id] });
  core.rules.remove(n.id);
  const before = lines().length;
  core.decisions.decide(cards().at(-1)!.decisionId, "go");
  await Bun.sleep(30);
  expect(lines().length).toBe(before);
});

test("the cap the clients show the line against is the store's own", () => {
  expect(MAX_RULES).toBe(50);
});
