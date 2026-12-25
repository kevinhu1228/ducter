// D1160, D1161: a demo core for quoting lines of a change and for carrying a task on in the person's
// own terminal. A real git repository in a temporary folder (its workbench reads are the runner's own
// code), one task that works on it, and a runner that only takes the words.
//   DUCTER_PORT=7996 DUCTER_DATA_DIR=/tmp/x DEMO_LANG=zh bun apps/web/demo-line-notes.ts
// Prints READY; the driver visits #task=t_pay/full. POST /move changes the file as the task would.
import { mkdirSync, mkdtempSync, realpathSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { Place, Runner, WbRequest } from "@ducter/protocol";
import { wbOp } from "../../packages/runner/src/workbench.ts";
import { startCore, stubRunner } from "./demo-core.ts";
import { noOo } from "./demo-oo.ts";

const zh = (process.env.DEMO_LANG ?? "zh") === "zh";
const title = zh ? "结账金额按汇率折算" : "Convert checkout totals by rate";
const repo = realpathSync(mkdtempSync(join(tmpdir(), "line-notes-")));
const git = (...a: string[]) => Bun.spawnSync(["git", "-c", "user.name=demo", "-c", "user.email=demo@example.invalid", ...a], { cwd: repo });
mkdirSync(join(repo, "src/checkout"), { recursive: true });
const before = `import { sum } from "../lib/math";
import type { Item } from "./types";

/** What the cart comes to. */
export function total(items: Item[]): number {
  const raw = sum(items.map((i) => i.price * i.count));
  return raw;
}

export function shipping(items: Item[]): number {
  if (items.length === 0) return 0;
  return items.some((i) => i.heavy) ? 1200 : 600;
}

export function label(cents: number): string {
  return \`¥\${(cents / 100).toFixed(2)}\`;
}
`;
const after = before
  .replace(`import type { Item } from "./types";\n`, `import type { Item } from "./types";\nimport { rateOf, type Currency } from "../lib/rates";\n`)
  .replace(`export function total(items: Item[]): number {\n  const raw = sum(items.map((i) => i.price * i.count));\n  return raw;\n}`, `export async function total(items: Item[], to: Currency): Promise<number> {\n  const raw = sum(items.map((i) => i.price * i.count));\n  const rate = await rateOf("CNY", to);\n  return Math.round(raw * rate);\n}`)
  .replace("  if (items.length === 0) return 0;\n", "");
const file = join(repo, "src/checkout/total.ts");
writeFileSync(file, before);
writeFileSync(join(repo, "README.md"), "# fika-site\n");
git("init", "-q", "-b", "main");
git("add", ".");
git("commit", "-qm", "start");
writeFileSync(file, after);
mkdirSync(join(repo, "src/lib"), { recursive: true });
writeFileSync(join(repo, "src/lib/rates.ts"), `export type Currency = "CNY" | "EUR" | "USD";\n\nconst cache = new Map<string, number>();\n\nexport async function rateOf(from: Currency, to: Currency): Promise<number> {\n  if (from === to) return 1;\n  const key = \`\${from}-\${to}\`;\n  if (!cache.has(key)) cache.set(key, await fetchRate(from, to));\n  return cache.get(key)!;\n}\n`);

const core = startCore({
  ooSource: noOo,
  persona: { id: "default", name: "Ducter", identity: "" },
  hostname: "127.0.0.1",
  deviceProbes: { cua: async () => ({ missing: "demo" }), harnesses: async () => [{ harness: "claude-code", installed: true, loggedIn: true, canBePartner: true, billing: "plan" }], kind: async () => "laptop" },
});
const append = (kind: string, body: object) => core.log.append({ stream: "task:t_pay", origin: "task", kind, body } as never);
const place: Place = { kind: "repo", device: "local", repoPath: repo, path: repo, branch: "ducter/t_pay", baseBranch: "main" };
const runner = stubRunner(core) as Runner;
runner.send = async (_taskId, text, _mode, _from, clientId) => {
  append("task_event", { taskId: "t_pay", role: "user", from: "user", text, ...(clientId ? { clientId } : {}), raw: { delivered: "turn" } });
  return { delivered: "prompted" as const };
};
runner.workbench = async (_taskId: string, req: WbRequest) => wbOp({ taskId: "t_pay", cwd: repo, place, dataDir: process.env.DUCTER_DATA_DIR ?? "/nonexistent" }, req);
core.setRunner(runner);
core.setPartner({ onTrigger() {} });

core.log.append({
  stream: "task:t_pay",
  origin: "partner",
  kind: "task_open",
  body: { taskId: "t_pay", title, project: "fika-site", place, harness: "claude-code", model: "opus", brief: title, origin: "partner" },
});
append("task_event", { taskId: "t_pay", text: "session started", raw: { sessionId: "3f6c2c1e-8a44-4c1b-9d57-0b1f6f2a7e10", cwd: repo } });
append("task_event", { taskId: "t_pay", role: "assistant", text: zh ? "合计现在按实时汇率折算，运费没动。" : "Totals now convert at the live rate. Shipping is unchanged." });

Bun.serve({
  hostname: "127.0.0.1",
  port: Number(process.env.DUCTER_PORT ?? 7996) + 1000,
  fetch: (r) => {
    if (r.method === "POST" && new URL(r.url).pathname === "/move") {
      writeFileSync(file, `// Money in cents, always.\n${after.replace("  return Math.round(raw * rate);", "  return roundCents(raw * rate);")}`);
      append("task_event", { taskId: "t_pay", role: "assistant", text: zh ? "取整改成了 roundCents。" : "Rounding is now roundCents." });
    }
    return new Response("ok");
  },
});
console.log("READY");
