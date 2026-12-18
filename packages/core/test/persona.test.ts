// L1 identity loading: memory off never reads Mem (review 2 #14).
import { expect, test } from "bun:test";
import { chmodSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { DEFAULT_IDENTITY, loadPersona } from "../src/persona.ts";

test("memory off: the default identity, source 'off', and nmem is never run", async () => {
  const p = await loadPersona({ off: true, bin: "/nonexistent/nmem-must-not-run" });
  expect(p).toMatchObject({ source: "off", identity: DEFAULT_IDENTITY });
});

test("memory on but nmem missing: the default identity, source 'default'", async () => {
  const p = await loadPersona({ off: false, bin: "/nonexistent/nmem", timeoutMs: 500 });
  expect(p.source).toBe("default");
});

test("D141: a bound identity's own bundle is read (--agent-id, its Space), still without ensuring a profile", async () => {
  const dir = mkdtempSync(join(tmpdir(), "ducter-persona-"));
  const bin = join(dir, "nmem");
  writeFileSync(bin, `#!/bin/sh\nprintf '%s\\n' "$@" > "${dir}/args"\necho '{"agent_profile":{"display_name":"小鸭"}}'\n`);
  chmodSync(bin, 0o755);
  const p = await loadPersona({ off: false, bin, mem: { agentId: "ducter", space: "ducter-scratch" } });
  expect(p).toMatchObject({ name: "小鸭", source: "nowledge-mem" });
  expect(readFileSync(join(dir, "args"), "utf8").trim().split("\n")).toEqual(["--json", "context", "--no-ensure", "--no-working-memory", "--source-app", "ducter", "--agent-id", "ducter", "--space", "ducter-scratch"]);
});

test("D948: Mem's object-shaped rule_stack reaches the identity, most specific first, active only", async () => {
  const dir = mkdtempSync(join(tmpdir(), "ducter-persona-rules-"));
  const bin = join(dir, "nmem");
  const bundle = {
    agent_profile: { display_name: "小鸭" },
    rule_stack: {
      agent: [
        { title: "paused", body: "Never mention the old plan.", status: "paused", priority: 100 },
        { title: "low", body: "Answer in Chinese.", status: "active", priority: 10 },
        { title: "high", body: "Keep replies short.", status: "active", priority: 90 },
      ],
      space: [{ title: "space", text: "Remember the release checklist.", status: "active", priority: 80 }],
      owner: [{ title: "owner", content: "Use the person's timezone.", status: "active", priority: 70 }],
      global: [{ title: "global", body: "Prefer metric units.", status: "active", priority: 50 }],
    },
  };
  writeFileSync(bin, `#!/bin/sh\ncat <<'BUNDLE'\n${JSON.stringify(bundle)}\nBUNDLE\n`);
  chmodSync(bin, 0o755);

  const p = await loadPersona({ off: false, bin, mem: { agentId: "ducter" } });
  const rules = p.identity!.split("\n").filter((line) => line.startsWith("- "));
  expect(rules).toEqual([
    "- Keep replies short.",
    "- Answer in Chinese.",
    "- Remember the release checklist.",
    "- Use the person's timezone.",
    "- Prefer metric units.",
  ]);
  expect(p.identity).not.toContain("Never mention the old plan.");
});

test("D948: an array of rule strings still reaches the identity", async () => {
  const dir = mkdtempSync(join(tmpdir(), "ducter-persona-rules-array-"));
  const bin = join(dir, "nmem");
  writeFileSync(bin, `#!/bin/sh\ncat <<'BUNDLE'\n${JSON.stringify({ rule_stack: ["First old rule.", "Second old rule."] })}\nBUNDLE\n`);
  chmodSync(bin, 0o755);

  const p = await loadPersona({ off: false, bin });
  expect(p.identity).toContain("- First old rule.");
  expect(p.identity).toContain("- Second old rule.");
});
