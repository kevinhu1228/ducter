// D1015: a computer whose own `node` is too old, first on PATH, and the pi Ducter installed in its
// tools folder, last on PATH. Real files and real processes: the old node is a script that refuses.
import { afterEach, beforeEach, expect, test } from "bun:test";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { realMemUpdateSys, runMemPluginUpdate } from "@ducter/core/src/mem-plugin-update.ts";
import { whichNow } from "@ducter/protocol/src/which.ts";
import { piOnPath } from "../src/oar.ts";

let dir: string;
beforeEach(() => (dir = mkdtempSync(join(tmpdir(), "ducter-pi-node-"))));
afterEach(() => rmSync(dir, { recursive: true, force: true }));

function computer() {
  const system = join(dir, "system");
  const tools = join(dir, "data", "tools", "node", "bin");
  for (const d of [system, tools]) mkdirSync(d, { recursive: true });
  const script = (p: string, body: string) => writeFileSync(p, `#!/bin/sh\n${body}\n`, { mode: 0o755 });
  script(join(system, "node"), 'echo "SyntaxError: no export named enableCompileCache" >&2; exit 1');
  script(join(tools, "node"), 'shift; echo "ran: $*"');
  writeFileSync(join(tools, "pi"), "#!/usr/bin/env node\n", { mode: 0o755 });
  const env = { PATH: `${system}:/usr/bin:/bin:${tools}`, HOME: dir };
  return { system, tools, dataDir: join(dir, "data"), env, which: (c: string) => whichNow(c, env) };
}

test.skipIf(process.platform === "win32")("D1015: the pi Ducter installed starts under Ducter's Node, whatever node is first on PATH; run as it is, it fails", async () => {
  const c = computer();
  const cmd = piOnPath(c.dataDir, c.which)!;
  expect(cmd).toEqual({ command: join(c.tools, "node"), args: [join(c.tools, "pi")] });
  const run = (argv: string[]) => Bun.spawnSync(argv, { env: c.env });
  expect(run([cmd.command, ...cmd.args, "--version"]).stdout.toString()).toBe("ran: --version\n");
  expect(run([join(c.tools, "pi"), "--version"]).exitCode).toBe(1);
});

test.skipIf(process.platform === "win32")("D1015: the person's own pi, first on PATH, is started as it is", () => {
  const c = computer();
  const theirs = join(c.system, "pi");
  writeFileSync(theirs, "#!/usr/bin/env node\n", { mode: 0o755 });
  expect(piOnPath(c.dataDir, c.which)).toEqual({ command: theirs, args: [] });
});

test.skipIf(process.platform === "win32")("D1015: pi's plugin update runs under Ducter's Node too", async () => {
  const c = computer();
  const r = await runMemPluginUpdate("pi", realMemUpdateSys(c.dataDir, () => c.env));
  expect(r).toEqual({ ok: true, steps: [{ cmd: "pi update npm:nowledge-mem-pi", code: 0, tail: "ran: update npm:nowledge-mem-pi" }] });
});
