// D950: a worker's gate_pin op writes the owner's pin line in its own account's pins file, and
// nothing else: a scratch home and an empty environment, never the real ~/.config/neo-corp.
import { afterEach, expect, test } from "bun:test";
import { mkdtempSync, readFileSync, rmSync, statSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createWorkerHost } from "../src/index.ts";

const dirs: string[] = [];
afterEach(() => {
  for (const d of dirs.splice(0)) rmSync(d, { recursive: true, force: true });
});

test("gate_pin: one pin line in this computer's pins file, 600; anything else is refused", async () => {
  const home = mkdtempSync(join(tmpdir(), "ducter-pin-"));
  dirs.push(home);
  const sent: { id?: number; ok?: boolean; result?: unknown }[] = [];
  const host = createWorkerHost({ dataDir: join(home, ".ducter"), harness: {} as never, mainBase: "http://main", deviceToken: "dvc", send: (f) => sent.push(f), home, env: {} });
  let n = 0;
  const call = async (args: object) => {
    const id = ++n;
    await host.handle({ t: "req", id, op: "gate_pin", args } as never);
    return sent.find((f) => f.id === id)!.result as { ok: boolean; path?: string };
  };
  const line = `auto/mem-release.md owner=wey-gu commit=${"c".repeat(40)} surface=${"d".repeat(40)}`;
  const pins = join(home, ".config", "neo-corp", "pins");
  expect(await call({ line })).toEqual({ ok: true, path: pins });
  expect(readFileSync(pins, "utf8")).toBe(`${line}\n`);
  expect(statSync(pins).mode & 0o777).toBe(0o600);
  expect((await call({ line: "rm -rf ~" })).ok).toBe(false);
  expect(readFileSync(pins, "utf8")).toBe(`${line}\n`);
});
