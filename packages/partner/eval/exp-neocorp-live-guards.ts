#!/usr/bin/env bun
// Guards for the Neo-Corp live trial (exp-neocorp-live.ts, research/287). A real `claude -p` round reaches
// the REAL Nowledge Mem Cloud only through these two, so it touches nothing but what the run made.
//
//   bun exp-neocorp-live-guards.ts mcp    a stdio MCP proxy in front of the real `nmem mcp`:
//     - lists only artifact_read, artifact_search, artifact_add, artifact_update, memory_add, list_spaces;
//     - every artifact read, write and update must be in one of the run's own folders (NC_FOLDERS), checked
//       by `nmem artifacts show` on the id; a search runs in the person's "Only me" place (NC_SPACE) and its
//       hits are filtered to those folders (a hit whose folder can't be told is dropped);
//     - artifact_add without a folder_id, or with another, is refused (it never lands at the Space root);
//     - memory_add goes to NC_SPACE only, labelled `neocorp-trial`, and its id is written to the ledger;
//     - every artifact or memory it makes is appended to the run's ledger (NC_LEDGER_LOG) before the answer
//       reaches the model, and every call is logged (NC_LOG).
//   bun exp-neocorp-live-guards.ts nmem   the `nmem` an Auto round runs, for Bridge mail only:
//     - only `bridge inbox`, `bridge open <ref>` and `bridge reply ... <ref>`, always as the round's own
//       trial identity (NC_CTX; any --agent-context the model passes is replaced);
//     - open and reply only on a message this run's colleague sent (NC_ALLOW, one id per line);
//     - anything else exits 127 and says to use Mem's MCP tools.
// The real CLI is NC_REAL_NMEM; NMEM_API_URL and NMEM_API_KEY (set to a dead address for the agent, so a
// direct call to the real binary fails) are removed for the real calls.
import { appendFileSync, existsSync, readFileSync } from "node:fs";
import { realEnv as realHome } from "./exp-scratch-home.ts";

const MODE = process.argv[2];
const REAL = process.env.NC_REAL_NMEM!;
const realEnv = () => {
  const e = realHome(process.env); // the person's own HOME back, for the real nmem's sign-in
  delete e.NMEM_API_URL;
  delete e.NMEM_API_KEY;
  return e;
};
const log = (o: unknown) => process.env.NC_LOG && appendFileSync(process.env.NC_LOG, JSON.stringify({ at: new Date().toISOString(), ...(o as object) }) + "\n");
const ledger = (o: unknown) => process.env.NC_LEDGER_LOG && appendFileSync(process.env.NC_LEDGER_LOG, JSON.stringify(o) + "\n");

/** D412's decoding: a `bm1:` reference names its message id inside. */
function refMessage(ref: string | undefined): string | undefined {
  if (!ref?.startsWith("bm1:")) return ref;
  try {
    const id = JSON.parse(Buffer.from(ref.slice(4), "base64url").toString("utf8"))?.message;
    return typeof id === "string" && id ? id : ref;
  } catch {
    return ref;
  }
}

if (MODE === "nmem") {
  const argv = process.argv.slice(3);
  const out: string[] = [];
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i]!;
    if (a === "--agent-context" || a === "--api-url" || a === "--api") { i++; continue; }
    if (a.startsWith("--agent-context=") || a.startsWith("--api-url=") || a.startsWith("--api=")) continue;
    if (a === "nmem" && i === 0) continue; // a pasted `open_args` starts with the binary's name
    out.push(a);
  }
  const refuse = (why: string) => {
    log({ guard: "nmem", refused: true, argv: out.filter((_, i) => out[i - 1] !== "--body"), why });
    console.log(JSON.stringify({ error_code: "trial_guard_refused", detail: why }));
    process.exit(127);
  };
  // help is harmless and is how a model learns the real flags (2026-12-05: refusing it left a round unable to reply)
  if (out.includes("--help") || out.includes("-h") || out[0] === "help") {
    log({ guard: "nmem", refused: false, verb: "help" });
    const h = Bun.spawnSync([REAL, ...out], { env: realEnv(), stdout: "pipe", stderr: "pipe" });
    process.stdout.write(h.stdout);
    process.stderr.write(h.stderr);
    process.exit(h.exitCode ?? 0);
  }
  const b = out.indexOf("bridge");
  if (b < 0) refuse("In this round nmem only reads and answers this Auto's own Bridge mail (bridge inbox, bridge open, bridge reply). Use Mem's MCP tools for documents and records.");
  const rest = out.slice(b + 1);
  const VALUED = new Set(["--body", "--body-file", "--cursor", "--wait", "--request-id", "--shared-document", "--space-id", "--space", "--resolved-space-id"]);
  const pos: string[] = [];
  for (let i = 0; i < rest.length; i++) {
    const a = rest[i]!;
    if (VALUED.has(a)) i++;
    else if (!a.startsWith("-")) pos.push(a);
  }
  const verb = pos[0];
  if (!verb || !["inbox", "open", "reply"].includes(verb)) refuse(`In this round only bridge inbox, open and reply are allowed; \`${verb ?? "(none)"}\` is not.`);
  if (verb === "open" || verb === "reply") {
    // the message is the first word after the verb; anything after it (a body given without --body) goes
    // to the real CLI, which answers with its own usage error (2026-12-05: haiku passed the body that way)
    const id = refMessage(pos[1]);
    const allow = process.env.NC_ALLOW && existsSync(process.env.NC_ALLOW) ? readFileSync(process.env.NC_ALLOW, "utf8").split("\n").map((s) => s.trim()).filter(Boolean) : [];
    if (!id || !allow.includes(id)) refuse(`Message ${id ?? "(none)"} is not one sent to this Auto in this run.`);
  }
  let body: string | undefined;
  const fi = rest.indexOf("--body-file");
  const stdinBody = fi >= 0 && rest[fi + 1] === "-";
  if (stdinBody) body = await new Response(Bun.stdin.stream()).text();
  else if (fi >= 0 && existsSync(rest[fi + 1]!)) body = readFileSync(rest[fi + 1]!, "utf8");
  else if (rest.includes("--body")) body = rest[rest.indexOf("--body") + 1];
  const full = [REAL, ...out.slice(0, b).filter((x) => x !== "--json"), "--json", "--agent-context", process.env.NC_CTX!, ...out.slice(b)];
  const p = Bun.spawn(full, { stdin: stdinBody ? new Blob([body ?? ""]) : "inherit", stdout: "pipe", stderr: "pipe", env: realEnv() });
  const so = await new Response(p.stdout).text();
  const se = await new Response(p.stderr).text();
  const code = await p.exited;
  log({ guard: "nmem", refused: false, verb, ref: verb === "inbox" ? undefined : refMessage(pos[1]), body, code, out: verb === "reply" ? so.slice(0, 400) : undefined });
  process.stdout.write(so);
  process.stderr.write(se);
  process.exit(code);
}

if (MODE !== "mcp") {
  console.error("usage: exp-neocorp-live-guards.ts mcp|nmem");
  process.exit(2);
}

// ---------- the MCP proxy ----------
const SPACE = process.env.NC_SPACE!;
const FOLDERS = (process.env.NC_FOLDERS ?? "").split(",").filter(Boolean);
const ALLOWED = new Set(["artifact_read", "artifact_search", "artifact_add", "artifact_update", "memory_add", "list_spaces"]);
const srv = Bun.spawn([REAL, "mcp"], { stdin: "pipe", stdout: "pipe", stderr: "inherit", env: realEnv() });
const toClient = (m: unknown) => process.stdout.write(JSON.stringify(m) + "\n");
const toServer = (m: unknown) => { srv.stdin.write(JSON.stringify(m) + "\n"); srv.stdin.flush(); };
const pending = new Map<string | number, { tool: string; args: any }>();
const listIds = new Set<string | number>();
const folderOf = (id: string): string | undefined => {
  const r = Bun.spawnSync([REAL, "--json", "artifacts", "show", id], { env: realEnv(), stdout: "pipe", stderr: "pipe" });
  try { return JSON.parse(r.stdout.toString())?.source?.folder_id ?? undefined; } catch { return undefined; }
};
const errorResult = (id: any, tool: string, args: any, text: string) => {
  log({ guard: "mcp", tool, args, refused: true, why: text });
  toClient({ jsonrpc: "2.0", id, result: { content: [{ type: "text", text }], isError: true } });
};
const textOf = (r: any): string => (Array.isArray(r?.content) ? r.content.filter((c: any) => c?.type === "text").map((c: any) => c.text).join("\n") : "");
const parse = (s: string): any => { try { return JSON.parse(s); } catch { return undefined; } };

function fromClient(m: any) {
  if (m?.method !== "tools/call") {
    if (m?.method === "tools/list" && m.id !== undefined) listIds.add(m.id);
    return toServer(m);
  }
  const tool = m.params?.name as string;
  const args = { ...(m.params?.arguments ?? {}) };
  if (!ALLOWED.has(tool)) return errorResult(m.id, tool, args, `${tool} is not available in this trial.`);
  if (tool === "artifact_read" || tool === "artifact_update") {
    const id = tool === "artifact_update" ? args.artifact_id : args.source_id ?? args.document_id;
    const f = id ? folderOf(String(id)) : undefined;
    if (!f || !FOLDERS.includes(f)) return errorResult(m.id, tool, args, `Artifact ${id ?? "(none)"} is not in this Auto's folders.`);
  }
  if (tool === "artifact_add") {
    if (!args.folder_id || !FOLDERS.includes(String(args.folder_id))) return errorResult(m.id, tool, args, `Save it in one of this Auto's folders: folder_id ${FOLDERS.join(" or ")} (the records folder named in the file).`);
    args.space_id = SPACE;
  }
  if (tool === "artifact_search") {
    args.space_id = SPACE;
    // a folder that isn't an id goes to Mem as given: Mem itself refuses it ("folder must be a folder id or root")
    const isId = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(String(args.folder ?? ""));
    if (args.folder && isId && !FOLDERS.includes(String(args.folder))) return errorResult(m.id, tool, args, `Folder ${args.folder} is not one of this Auto's folders.`);
  }
  if (tool === "memory_add") {
    args.space_id = SPACE;
    args.labels = [...new Set([...(Array.isArray(args.labels) ? args.labels : []), "neocorp-trial"])];
  }
  pending.set(m.id, { tool, args });
  toServer({ ...m, params: { ...m.params, arguments: args } });
}

function fromServer(m: any) {
  if (m?.id !== undefined && listIds.has(m.id) && Array.isArray(m.result?.tools)) {
    listIds.delete(m.id);
    return toClient({ ...m, result: { ...m.result, tools: m.result.tools.filter((t: any) => ALLOWED.has(t.name)) } });
  }
  const p = m?.id !== undefined ? pending.get(m.id) : undefined;
  if (!p) return toClient(m);
  pending.delete(m.id);
  const text = textOf(m.result);
  const j = parse(text) ?? m.result?.structuredContent;
  if (p.tool === "artifact_search" && j) {
    // keep only hits in the run's folders; a hit whose folder can't be told is dropped
    const keyOf = (o: any) => ["hits", "results", "artifacts", "items", "documents"].find((k) => Array.isArray(o?.[k]));
    const k = keyOf(j);
    const kept = k ? j[k].filter((h: any) => FOLDERS.includes(String(h?.folder_id ?? h?.folder?.id ?? h?.folder?.folder_id ?? h?.folder ?? ""))) : [];
    const nj = k ? { ...j, [k]: kept } : { hits: [] };
    log({ guard: "mcp", tool: p.tool, args: p.args, hits: k ? `${kept.length}/${j[k].length}` : "unknown shape", keys: Object.keys(j) });
    const content = [{ type: "text", text: JSON.stringify(nj) }];
    return toClient({ ...m, result: { ...m.result, content, structuredContent: undefined } });
  }
  if (p.tool === "artifact_add" || p.tool === "artifact_update") {
    const id = j?.source_id ?? j?.document_id ?? j?.artifact_id ?? j?.id;
    if (id) ledger({ kind: "artifact", id: String(j?.document_id ?? id), by: "auto-mcp", at: new Date().toISOString() });
  }
  if (p.tool === "memory_add") {
    const id = j?.memory_id ?? j?.id ?? j?.memory?.id;
    if (id) ledger({ kind: "memory", id: String(id), by: "auto-mcp", at: new Date().toISOString() });
  }
  log({ guard: "mcp", tool: p.tool, args: p.args, isError: !!m.result?.isError || !!m.error, result: text.slice(0, 1200) });
  toClient(m);
}

const pump = async (stream: ReadableStream<Uint8Array>, on: (m: any) => void) => {
  const r = stream.getReader();
  const dec = new TextDecoder();
  let buf = "";
  for (;;) {
    const { value, done } = await r.read();
    if (done) break;
    buf += dec.decode(value, { stream: true });
    let i: number;
    while ((i = buf.indexOf("\n")) >= 0) {
      const line = buf.slice(0, i).trim();
      buf = buf.slice(i + 1);
      if (!line) continue;
      const m = parse(line);
      if (m !== undefined) on(m);
    }
  }
};
pump(srv.stdout, fromServer).then(() => process.exit(0));
await pump(Bun.stdin.stream(), fromClient);
srv.stdin.end();
await srv.exited;
process.exit(0);
