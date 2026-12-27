// Principle 16: a semantic check runs on the cheapest capable model, read from the one registry
// (protocol/src/harnesses.ts cheapModel), on every harness that has one (research/48 F3).
import { expect, test } from "bun:test";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { HARNESSES, HARNESS_IDS } from "@ducter/protocol";
import type { HarnessEvent, HarnessPort, SessionSpec } from "@ducter/protocol/src/internal.ts";
import { createHarnessAsk, judgeModel, weightedTokens } from "../src/judge.ts";

/** A harness that answers "[]" with a usage report and records each session's spec. */
function answering(usage: HarnessEvent["usage"]) {
  const specs: SessionSpec[] = [];
  const port: HarnessPort = {
    async start(spec) {
      specs.push(spec);
      let sent = false;
      return {
        id: "s",
        canSteer: false,
        busy: () => false,
        send: async () => void (sent = true),
        interrupt: async () => {},
        close: async () => {},
        async *events() {
          while (!sent) await new Promise((r) => setTimeout(r, 1));
          yield { role: "assistant", text: "[]", usage, turnEnd: true } as HarnessEvent;
        },
      };
    },
    available: async () => [],
  };
  return { port, specs };
}

test("proactive triage runs on the registry's cheap model; the bar on the partner's own (research/48 P1)", async () => {
  const dir = mkdtempSync(join(tmpdir(), "ducter-ask-"));
  try {
    for (const h of ["claude-code", "codex"] as const) {
      const a = answering({ inputTokens: 1_000, outputTokens: 100, cacheRead: 10_000 });
      const pick = () => ({ harness: h, model: "brain-model" });
      const triage = await createHarnessAsk({ harness: () => a.port, pick, dataDir: dir, cheap: true, dir: "triage" })("x");
      await createHarnessAsk({ harness: () => a.port, pick, dataDir: dir, cheap: false, dir: "judge" })("x");
      expect(a.specs.map((s) => s.model)).toEqual([HARNESSES[h].cheapModel!, "brain-model"]);
      expect(a.specs.every((s) => s.noTools)).toBe(true); // D175 (3): no tools at all
      // Cache reads count at a tenth (P4): 1,000 + 100 + 10,000 x 0.1.
      expect(triage.tokens).toBe(2_100);
    }
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
  expect(weightedTokens({ cacheRead: 50_000, cacheWrite: 2_000 })).toBe(7_000);
});

test("the judge runs on each harness's registered cheap model, else the brain's own", () => {
  expect(judgeModel("claude-code", "opus")).toBe("haiku");
  expect(judgeModel("codex", "gpt-6.1-sol")).toBe(HARNESSES.codex.cheapModel!);
  expect(judgeModel("pi", "anthropic/claude-sonnet")).toBe("anthropic/claude-sonnet"); // none registered
  expect(judgeModel("pi", undefined)).toBeUndefined();
  for (const h of HARNESS_IDS) if (HARNESSES[h].cheapModel) expect(judgeModel(h, "x")).toBe(HARNESSES[h].cheapModel!);
});

// D1200: the read a person waits on has its session opened ahead; each question still has one of its own.
test("a session opened ahead takes the next question, once; one that died, or another model's, is not used", async () => {
  const dir = mkdtempSync(join(tmpdir(), "ducter-ready-"));
  try {
    const opened: { model?: string; sent: number; closed: number; dead: boolean }[] = [];
    let model = "a";
    const port = {
      async start(spec: SessionSpec) {
        const s = { model: spec.model, sent: 0, closed: 0, dead: false };
        opened.push(s);
        return {
          id: "s",
          canSteer: false,
          busy: () => false,
          send: async () => void s.sent++,
          interrupt: async () => {},
          close: async () => void s.closed++,
          async *events() {
            while (!s.sent && !s.dead) await Promise.resolve();
            if (!s.dead) yield { role: "assistant", text: `from ${opened.indexOf(s) + 1}`, turnEnd: true } as HarnessEvent;
          },
        };
      },
      available: async () => [],
    } as unknown as HarnessPort;
    const ask = createHarnessAsk({ harness: () => port, pick: () => ({ harness: "codex", model }), dataDir: dir, cheap: false });
    ask.ready();
    ask.ready(); // asked for twice: still one
    expect(opened).toHaveLength(1);
    expect((await ask("q")).text).toBe("from 1");
    expect((await ask("q")).text).toBe("from 2"); // none waiting: as before
    ask.ready();
    opened[2]!.dead = true;
    expect((await ask("q")).text).toBe("from 4");
    ask.ready();
    model = "b";
    expect((await ask("q")).text).toBe("from 6");
    expect(opened.map((s) => s.model)).toEqual(["a", "a", "a", "a", "a", "b"]);
    ask.ready();
    ask.rest();
    await Promise.resolve();
    await new Promise((r) => setTimeout(r, 0));
    expect(opened.every((s) => s.closed === 1)).toBe(true); // nothing left open
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
