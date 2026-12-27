// One Claude Code session in the repository, with its own prompt and nothing of Ducter's.
import { createOarHarnessPort } from "../../../runner/src/index.ts";
import { join } from "node:path";
import { WINDOW_DEFAULTS } from "../../../protocol/src/harness-facts.ts";
import type { Start } from "./arm.ts";
import { watch } from "./port.ts";

export const plain: Start = async (w) => {
  const port = watch(createOarHarnessPort({ dataDir: join(w.dir, "data") }), w.trace, w.now, w.model, () => "maker", { keep: w.sittings, onText: (text) => void w.trace.heard.push({ at: w.now(), by: "maker", text }) });
  const s = await port.start({
    harness: "claude-code", model: w.model, cwd: w.repo, mcp: [], permissionMode: "bypass", isolateUserConfig: true,
    contextWindow: WINDOW_DEFAULTS.tasks.window, harnessCompactAt: WINDOW_DEFAULTS.tasks.compactAt,
    ...(w.kept.session ? { resumeSessionId: w.kept.session } : {}),
  });
  let over = false;
  const reading = (async () => { for await (const _ of s.events()); })().catch(() => {}).finally(() => (over = true));
  return {
    say: async (text) => void (await s.send(text, s.busy() ? "steer" : "turn")),
    compact: async () => void (await s.send("/compact", "turn")),
    atWork: () => port.atWork(),
    resting: () => over || !s.busy(),
    answer() {},
    places: () => [w.repo],
    async stop() {
      w.kept.session = s.id;
      await s.close().catch(() => {});
      await Promise.race([reading, Bun.sleep(3_000)]);
    },
  };
};
