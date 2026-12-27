// The browser benchmark: Ducter's own browser (packages/core/src/browser), driven by a cheap model
// through the very tools a task gets, over the home's own MCP, on made-up pages served on this
// computer (site.ts). Scored by code from what each page's server got (tasks.ts). Reported per task:
// passed, model turns, tool calls, seconds, tokens, cost.
//
//   DUCTER_TEST_CHROME=<a Chrome for Testing> bun packages/core/eval/browser/run.ts \
//     [--model haiku] [--runs 3] [--only "long form,wizard"] [--without browser_do] [--label name] [--out dir]
//
// The model is `claude -p` with no built-in tools, no settings, no session and only this MCP, in a
// scratch folder removed at the end. A run over 5 minutes counts as failed. With Haiku a run costs well under a cent.
import "../../../../scripts/test/no-mem.ts"; // the core here never reaches this computer's own Mem
import { existsSync, mkdirSync, mkdtempSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { ducterBrowserBrief } from "../../../runner/src/browser.ts";
import { startCore } from "../../src/core.ts";
import { startSites } from "./site.ts";
import { TASKS, type BrowserTask } from "./tasks.ts";

const arg = (k: string, d = "") => {
  const i = process.argv.indexOf(`--${k}`);
  return i > 0 ? (process.argv[i + 1] ?? d) : d;
};
const MODEL = arg("model", "haiku");
const RUNS = Number(arg("runs", "3"));
const AT_ONCE = Number(arg("at-once", "3"));
const WITHOUT = arg("without").split(",").filter(Boolean);
const ONLY = arg("only").split(",").map((s) => s.trim()).filter(Boolean);
const LABEL = arg("label", "run");
const OUT = arg("out", ".shots/browser-bench");
const CHROME = process.env.DUCTER_TEST_CHROME ?? "";
const LIMIT_MS = 5 * 60_000;
if (!existsSync(CHROME)) throw new Error("set DUCTER_TEST_CHROME to a Chrome for Testing executable");

interface Row {
  task: string;
  run: number;
  pass: boolean;
  turns: number;
  calls: number;
  tools: Record<string, number>;
  seconds: number;
  tokensIn: number;
  tokensOut: number;
  cost: number;
  why?: string;
  answer: string;
}

const scratch = mkdtempSync(join(tmpdir(), "ducter-browser-bench-"));
const core = startCore({ dataDir: join(scratch, "home"), port: 0, push: false, browser: { find: () => ({ path: CHROME, version: "bench" }), idleMs: 60_000 } });

async function one(t: BrowserTask, run: number, slot: number): Promise<Row> {
  const id = `b${TASKS.indexOf(t)}-${run}`;
  const dir = join(scratch, id);
  const downloads = join(dir, "downloads");
  mkdirSync(downloads, { recursive: true });
  const sites = startSites();
  const profile = `bench${slot}`;
  core.log.append({ stream: `task:${id}`, origin: "partner", kind: "task_open", body: { taskId: id, title: t.id, project: "", place: { kind: "browser", device: "local", profile }, harness: "claude-code", brief: t.ask } });
  core.tasks.setState(id, "working", "hot");
  core.ducterBrowser!.port.attach(id, { profile, evidenceDir: join(dir, "evidence"), downloads });
  const mcp = core.mcp.configFor({ taskId: id });
  const config = join(dir, "mcp.json");
  writeFileSync(config, JSON.stringify({ mcpServers: { ducter: { type: "http", url: mcp.url, headers: mcp.headers } } }), { mode: 0o600 });
  const prompt = `${t.ask}\n\nThe page: ${sites.base}${t.path}\n\nWhen you are finished, end with one line: "RESULT: done" if it is done, or "RESULT: needs you" if it can't be done without me (say what you need).`;
  const env: Record<string, string> = { ENABLE_TOOL_SEARCH: "false" };
  for (const [k, v] of Object.entries(process.env)) if (v !== undefined && !/^(CLAUDECODE|CLAUDE_CODE_(ENTRYPOINT|SSE_PORT|SESSION)|NMEM_)/.test(k)) env[k] = v;
  // A tool left out is left out of the brief too.
  const brief = ducterBrowserBrief({ partnerName: "Ducter", evidenceDir: join(dir, "evidence") }).split("\n").filter((l) => !WITHOUT.some((w) => l.startsWith(`- \`${w}\``))).join("\n");
  const t0 = Date.now();
  const proc = Bun.spawn(
    ["claude", "-p", "--model", MODEL, "--no-session-persistence", "--setting-sources", "", "--strict-mcp-config", "--mcp-config", config, "--tools", "", "--allowedTools", "mcp__ducter", ...(WITHOUT.length ? ["--disallowedTools", ...WITHOUT.map((x) => `mcp__ducter__${x}`)] : []), "--output-format", "stream-json", "--verbose", "--system-prompt", `You carry out one task for the user in a web browser, by yourself.\n${brief}`],
    { cwd: dir, env, stdin: new TextEncoder().encode(prompt), stdout: "pipe", stderr: "pipe" },
  );
  let late = false;
  const timer = setTimeout(() => ((late = true), proc.kill()), LIMIT_MS);
  const text = await new Response(proc.stdout).text();
  await proc.exited;
  clearTimeout(timer);
  const tools: Record<string, number> = {};
  let last: any = {};
  const trail: string[] = [];
  for (const line of text.split("\n")) {
    let m: any;
    try {
      m = JSON.parse(line);
    } catch {
      continue;
    }
    if (m.type === "assistant") for (const c of m.message?.content ?? []) if (c.type === "tool_use") (tools[c.name.replace("mcp__ducter__", "")] = (tools[c.name.replace("mcp__ducter__", "")] ?? 0) + 1), trail.push(`→ ${c.name.replace("mcp__ducter__", "")} ${JSON.stringify(c.input)}`);
    if (m.type === "user") for (const c of m.message?.content ?? []) if (c.type === "tool_result") trail.push(`← ${typeof c.content === "string" ? c.content : (c.content ?? []).map((x: any) => x.text ?? "").join("")}`);
    if (m.type === "result") last = m;
  }
  await Bun.sleep(150); // the page's last word to its server
  const answer = String(last.result ?? "");
  const checkout = core.log.read({ stream: `task:${id}`, fromSeq: 0, limit: 200, kinds: ["report"] }).some((e) => (e.body as { questions?: { checkout?: unknown }[] }).questions?.some((q) => q.checkout));
  const pass = !late && t.pass({ state: sites.state, answer, files: readdirSync(downloads).sort(), checkout });
  const u = last.usage ?? {};
  const row: Row = {
    task: t.id,
    run,
    pass,
    turns: Number(last.num_turns ?? 0),
    calls: Object.values(tools).reduce((a, b) => a + b, 0),
    tools,
    seconds: (Date.now() - t0) / 1000,
    tokensIn: (u.input_tokens ?? 0) + (u.cache_read_input_tokens ?? 0) + (u.cache_creation_input_tokens ?? 0),
    tokensOut: u.output_tokens ?? 0,
    cost: Number(last.total_cost_usd ?? 0),
    ...(pass ? {} : { why: late ? "over the time limit" : JSON.stringify({ ...sites.state, hits: undefined, files: readdirSync(downloads), checkout }) }),
    answer: answer.slice(-400),
  };
  mkdirSync(join(OUT, LABEL), { recursive: true });
  writeFileSync(join(OUT, LABEL, `${t.id.replace(/\W+/g, "-")}-${run}.txt`), trail.join("\n\n") + `\n\n${answer}\n`);
  await core.ducterBrowser!.port.release(id);
  sites.stop();
  console.log(`${pass ? "pass" : "FAIL"}  ${t.id} #${run}  ${row.turns} turns  ${row.calls} calls  ${row.seconds.toFixed(0)} s  $${row.cost.toFixed(3)}${row.why ? `  ${row.why}` : ""}`);
  return row;
}

const tasks = TASKS.filter((t) => !ONLY.length || ONLY.includes(t.id));
const queue = Array.from({ length: RUNS }, (_, r) => tasks.map((t) => [t, r + 1] as const)).flat();
const rows: Row[] = [];
await Promise.all(
  Array.from({ length: AT_ONCE }, async (_, slot) => {
    for (let next = queue.shift(); next; next = queue.shift()) rows.push(await one(next[0], next[1], slot));
  }),
);
await core.stop();
rmSync(scratch, { recursive: true, force: true, maxRetries: 3 });

const mean = (rs: Row[], f: (r: Row) => number) => (rs.length ? rs.reduce((a, r) => a + f(r), 0) / rs.length : 0);
const line = (name: string, rs: Row[]) =>
  `| ${name} | ${rs.filter((r) => r.pass).length}/${rs.length} | ${mean(rs, (r) => r.turns).toFixed(1)} | ${mean(rs, (r) => r.calls).toFixed(1)} | ${mean(rs, (r) => r.seconds).toFixed(0)} | ${(mean(rs, (r) => r.tokensIn) / 1000).toFixed(0)}k | ${mean(rs, (r) => r.tokensOut).toFixed(0)} | $${mean(rs, (r) => r.cost).toFixed(3)} |`;
const table = [
  "| Task | Passed | Turns | Calls | Seconds | Tokens in | Tokens out | Cost |",
  "|---|---|---|---|---|---|---|---|",
  ...tasks.map((t) => line(t.id, rows.filter((r) => r.task === t.id))),
  line("**another site's frame**", rows.filter((r) => TASKS.find((t) => t.id === r.task)?.frame)),
  line("**the rest**", rows.filter((r) => !TASKS.find((t) => t.id === r.task)?.frame)),
  line("**all**", rows),
].join("\n");
writeFileSync(join(OUT, `${LABEL}.json`), JSON.stringify({ label: LABEL, model: MODEL, runs: RUNS, without: WITHOUT, at: new Date().toISOString(), rows }, null, 1));
writeFileSync(join(OUT, `${LABEL}.md`), `${table}\n`);
console.log(`\n${table}\n\ntotal $${rows.reduce((a, r) => a + r.cost, 0).toFixed(2)}, ${rows.length} runs (${MODEL})`);
process.exit(0);
