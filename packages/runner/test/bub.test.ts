// D996: Bub is OAR's community runtime: `createBubRuntime` from @botiverse/oar/community, exported
// since OAR 0.148.0, driven through `bub acp`. Like Dim's, the loader feature-detects the export.
// No `bub` process is started and no BUB_HOME is touched.
import { afterEach, beforeEach, expect, test } from "bun:test";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { scriptedRuntime } from "@botiverse/oar/testing";
import { HARNESSES, HARNESS_KEYS } from "@ducter/protocol";
import type { HarnessEvent, SessionSpec } from "@ducter/protocol/src/internal.ts";
import { BUB_COMING, adaptSpec, bubRuntimeFrom, createOarHarnessPort } from "../src/oar.ts";
import { allowedFor } from "../src/child-env.ts";

let dir: string;
beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), "ducter-bub-"));
});
afterEach(() => rmSync(dir, { recursive: true, force: true }));

const ducterMcp = { name: "ducter", url: "http://127.0.0.1:7777/mcp?task=t1", headers: { Authorization: "Bearer dtk.test.sig" } };
const spec = (over: Partial<SessionSpec> = {}): SessionSpec => ({
  harness: "bub",
  cwd: join(dir, "repo"),
  appendSystemPrompt: "Brief: fix the flaky test.",
  mcp: [ducterMcp],
  permissionMode: "bypass",
  ...over,
});

test("this OAR exports Bub: the community entry yields a runtime with its own refusals, which move the prompt to the first message", async () => {
  const rt = bubRuntimeFrom(await import("@botiverse/oar/community"));
  expect(rt?.id).toBe("bub");
  for (const k of ["systemPrompt", "appendSystemPrompt", "disallowedTools", "launchArgs", "userConfiguration"]) expect(typeof (rt?.refusedSessionOptions as Record<string, unknown> | undefined)?.[k]).toBe("string");
  const a = adaptSpec(spec({ systemPrompt: "You are Ducter.", disallowedTools: ["WebFetch"], launchArgs: ["--verbose"] }), { dataDir: dir, refused: rt!.refusedSessionOptions });
  expect(a.options.systemPrompt).toBeUndefined();
  expect(a.options.appendSystemPrompt).toBeUndefined();
  expect(a.options.disallowedTools).toBeUndefined();
  expect(a.options.launchArgs).toBeUndefined();
  expect(a.preamble).toBe("You are Ducter.\n\nBrief: fix the flaky test.");
  // Ducter's endpoint rides the stdio bridge: no headers or env in the entry Bub sees.
  const [m] = a.options.mcpServers as { name: string; command: string; args: string[] }[];
  expect("url" in m! || "headers" in m! || "env" in m!).toBe(false);
  expect(JSON.parse(readFileSync(m!.args.at(-1)!, "utf8"))).toEqual({ url: ducterMcp.url, headers: ducterMcp.headers });
});

test("feature detection: no createBubRuntime means unavailable, its own words, never an exception", async () => {
  expect(bubRuntimeFrom(undefined)).toBeUndefined();
  expect(bubRuntimeFrom({ createDimRuntime: () => ({}) })).toBeUndefined();
  const port = createOarHarnessPort({ dataDir: dir, community: async () => ({}) });
  await expect(port.start(spec())).rejects.toThrow(BUB_COMING);
});

test("a factory that is there runs a scripted turn through the shared path", async () => {
  const inputs: string[] = [];
  const rt = scriptedRuntime({ id: "bub", turn: (t) => void (inputs.push(t.input), t.say("Bub here.")) });
  const port = createOarHarnessPort({ dataDir: dir, community: async () => ({ createBubRuntime: () => rt }) });
  const session = await port.start(spec());
  try {
    const events: HarnessEvent[] = [];
    const it = session.events()[Symbol.asyncIterator]();
    await session.send("hello");
    for (;;) {
      const step = await it.next();
      if (step.done) break;
      events.push(step.value);
      if (step.value.turnEnd) break;
    }
    expect(inputs).toEqual(["hello"]);
    expect(events.some((e) => e.role === "assistant" && (e.text ?? "").includes("Bub here."))).toBe(true);
  } finally {
    await session.close();
  }
});

test("Bub is a task agent, never the partner; it gets its own BUB_* settings and keys, no one else's", () => {
  expect(HARNESSES.bub).toMatchObject({ id: "bub", partner: false, task: true, command: "bub", mcp: "stdio-bridge", systemPrompt: "none", taskInstructions: "first-turn", noWebTasks: true });
  expect(HARNESS_KEYS.bub).toContain("BUB_DEEPSEEK_API_KEY");
  expect(HARNESS_KEYS.bub).not.toContain("DEEPSEEK_API_KEY");
  expect(allowedFor("bub", "BUB_MODEL")).toBe(true);
  expect(allowedFor("bub", "BUB_HOME")).toBe(true);
  // Secret-shaped names pass only as granted keys, never through the settings prefix.
  expect(allowedFor("bub", "BUB_OPENAI_API_KEY")).toBe(false);
  expect(allowedFor("codex", "BUB_MODEL")).toBe(false);
});
