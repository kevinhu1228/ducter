// D1155: "this session no longer exists" is said by the harness layer as a type, from what it knows,
// and stays one over the link: never read from an error's words.
import { afterEach, beforeEach, expect, test } from "bun:test";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { scriptedRuntime } from "@botiverse/oar/testing";
import { heardError, isGone, isNotNow, NO_SESSION, NotNowError, saidError, SessionGoneError } from "@ducter/protocol/src/internal.ts";
import { createOarHarnessPort, createWorkerHost } from "../src/index.ts";
import { Normalizer } from "../src/normalize.ts";

let dir: string;
beforeEach(() => void (dir = mkdtempSync(join(tmpdir(), "ducter-gone-"))));
afterEach(() => rmSync(dir, { recursive: true, force: true }));
const thrown = (p: Promise<unknown>) => p.then(() => undefined, (e: unknown) => e);

test("OAR's rejection code says whether the session is over or only this input is refused", async () => {
  let release!: () => void;
  const hold = new Promise<void>((r) => (release = r));
  const port = createOarHarnessPort({ loadRuntime: async () => scriptedRuntime({ id: "claude", turn: () => hold }) as never });
  const s = await port.start({ harness: "claude-code", cwd: dir, env: {}, mcp: [] } as never);
  await s.send("first");
  // Another prompt in a running turn is refused; the session is fine.
  const busy = await thrown(s.send("second"));
  expect(String(busy)).toContain("prompt rejected");
  expect(isGone(busy)).toBe(false);
  release();
  await s.close();
  for (const mode of ["turn", "steer"] as const) expect(isGone(await thrown(s.send("third", mode)))).toBe(true);
});

test("a computer that has no such session says it as a type, on the wire too; one from before says it in its own words", async () => {
  const sent: any[] = [];
  const host = createWorkerHost({ dataDir: dir, harness: {} as never, mainBase: "http://127.0.0.1", deviceToken: "t", send: (f: any) => void sent.push(f) } as never);
  for (const op of ["send", "interrupt", "tune"]) await host.handle({ t: "req", id: 1, op, args: { key: "nobody", text: "hi" } });
  expect(sent.map((f) => [f.ok, f.gone])).toEqual([[false, true], [false, true], [false, true]]);
  expect(isGone(heardError(sent[0]))).toBe(true);
  expect(isGone(heardError({ error: NO_SESSION }))).toBe(true);
  expect(isGone(heardError({ error: "prompt rejected: busy" }))).toBe(false);
  expect(saidError(new Error("x"))).toEqual({ ok: false, error: "x" });
  expect(saidError(new SessionGoneError("x"))).toEqual({ ok: false, error: "x", gone: true });
  // "Not into this turn" too: the words are still the home's.
  expect(isNotNow(heardError(saidError(new NotNowError("x"))))).toBe(true);
});

test("an input the agent hands back (dropped by a Stop, or refused) is named by its id", () => {
  const out = new Normalizer(() => undefined).push({ kind: "input_dropped", reason: "turn_interrupted", inputId: "i1", seq: 1, agentPath: [] } as never);
  expect(out.at(-1)?.raw).toEqual({ kind: "input_dropped", reason: "turn_interrupted", inputId: "i1" });
});
