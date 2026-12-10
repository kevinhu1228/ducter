// X Chat through Ducter itself (D941 phase 2b), end to end against a stand-in X: the plugin's folder
// added as the person would (`ducter plugin add`), its server started once and kept, reads through the
// broker, a reply only after Go (staged, held until the person's answer, run once), and a new DM on
// X's stream waking the event wait set on it, with no clock moving. The one difference from the
// shipped folder: its entry passes the stand-in cipher (X's SDK can't run without X).
import { afterEach, expect, test } from "bun:test";
import { cpSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { FakeClock } from "../../../packages/core/src/clock.ts";
import { ooSource, openConnections } from "../../../packages/core/src/connections.ts";
import type { PluginRun, SandboxPlan } from "../../../packages/core/src/imports/sandbox.ts";
import { openLog } from "../../../packages/core/src/log.ts";
import { lookOnEvents, openConnectors } from "../../../packages/core/src/plugins/connector.ts";
import { createWaiters } from "../../../packages/core/src/waiters.ts";
import { fakeKey, fakeX, LINA, ME, received, SAM } from "./fakes.ts";

const HERE = join(import.meta.dir, "..");
let stops: (() => void | Promise<void>)[] = [];
afterEach(async () => {
  for (const s of stops.reverse()) await s();
  stops = [];
});
const until = async (pred: () => boolean, what: string, ms = 5000) => {
  const end = Date.now() + ms;
  while (Date.now() < end) {
    if (pred()) return;
    await Bun.sleep(10);
  }
  throw new Error(`timed out waiting for ${what}`);
};

/** The shipped folder's manifest and code, with an entry that passes the stand-in cipher. */
function pluginFolder(root: string): string {
  const d = join(root, "x-chat");
  mkdirSync(join(d, "test"), { recursive: true });
  cpSync(join(HERE, "ducter-plugin.json"), join(d, "ducter-plugin.json"));
  cpSync(join(HERE, "src"), join(d, "src"), { recursive: true });
  cpSync(join(HERE, "test", "fakes.ts"), join(d, "test", "fakes.ts"));
  writeFileSync(join(d, "server.ts"), 'import { run } from "./src/main.ts";\nimport { fakeCipher } from "./test/fakes.ts";\nawait run(async () => fakeCipher());\n');
  return d;
}

test("X Chat in Ducter: added from its folder, kept running, reads freely, a reply only on Go, and a new DM wakes its wait", async () => {
  const root = mkdtempSync(join(tmpdir(), "x-chat-ducter-"));
  stops.push(() => rmSync(root, { recursive: true, force: true }));
  const x = fakeX();
  stops.push(() => x.stop());
  x.conversations.set(`${ME}-${LINA}`, [{ type: "message", id: "m1", senderId: LINA, text: "Saw your launch thread. Can we talk pricing?", createdAt: Date.parse("2026-12-10T08:00:00Z") }]);
  x.conversations.set(`${ME}-${SAM}`, [{ type: "message", id: "s1", senderId: ME, text: "Hi Sam" }]);

  const dataDir = join(root, "home");
  mkdirSync(dataDir);
  const log = openLog({ path: join(dataDir, "ducter.db"), persona: "default" });
  stops.push(() => log.close());
  const runs: PluginRun[] = [];
  const plan = (run: PluginRun): SandboxPlan => (runs.push(run), { platform: "darwin", command: run.argv[0]!, args: run.argv.slice(1) });
  let cs: ReturnType<typeof openConnectors> | undefined;
  const c = openConnections({ dataDir, log, oo: ooSource({ env: {}, dir: "/nonexistent-oo", which: () => null }), linker: (url, token) => cs!.link(url, token) ?? Promise.reject(new Error("http")) });
  cs = openConnectors({ dataDir, connections: c, plan, backoffMs: 20 });
  stops.push(() => cs!.stop());

  const added = await cs.install(undefined, { dir: pluginFolder(root), token: fakeKey(x.url) });
  expect(added).toMatchObject({ ok: true, id: "x-chat" });
  const id = (added as { connectionId: string }).connectionId;
  expect(c.view()).toEqual([expect.objectContaining({ name: "X Chat", url: "ducter-plugin://x-chat", via: "plugin", state: "ok" })]);
  expect(runs).toHaveLength(1);
  expect(runs[0]).toMatchObject({ network: true, tempDir: join(dataDir, "plugin-state", "x-chat") });
  await until(() => x.streams.length === 1, "the stream to open");

  // Reads: no card, straight through.
  const read = await c.read({ role: "partner" }, id, "conversation_read", { conversation_id: `${ME}-${LINA}` });
  expect(read).toMatchObject({ ok: true, op: "read", result: { messages: [{ from: "@lina", text: "Saw your launch thread. Can we talk pricing?" }] } });
  // A send is a write: never through read(), only staged on a card and run on Go.
  expect(await c.read({ role: "partner" }, id, "message_send", { conversation_id: `${ME}-${LINA}`, text: "Hi" })).toMatchObject({ ok: false, op: "write" });
  expect(x.sent).toEqual([]);
  expect(c.stage("X Chat", "message_send", { conversation_id: `${ME}-${LINA}`, text: "Happy to: 20 seats is $400 a month." }, "d_1").ok).toBe(true);
  expect(await c.runApproved("d_1")).toMatchObject({ ok: false, error: expect.stringContaining("hasn't answered") });
  expect(x.sent).toEqual([]);
  log.append({ stream: "channel", origin: "user", kind: "decision_resolved", body: { decisionId: "d_1", option: "go", by: "user" } });
  expect(await c.runApproved("d_1")).toMatchObject({ ok: true, op: "write", result: { sent: true, conversation_id: `${ME}-${LINA}` } });
  expect(x.sent).toHaveLength(1);
  expect(await c.runApproved("d_1")).toMatchObject({ ok: true, result: { recorded: true } }); // never twice
  expect(x.sent).toHaveLength(1);
  // A first message to someone who never wrote: the Go doesn't make it go; X's rule is said.
  expect(c.stage("X Chat", "message_send", { conversation_id: `${ME}-${SAM}`, text: "Following up!" }, "d_2").ok).toBe(true);
  log.append({ stream: "channel", origin: "user", kind: "decision_resolved", body: { decisionId: "d_2", option: "go", by: "user" } });
  expect(await c.runApproved("d_2")).toMatchObject({ ok: false });
  expect(x.sent).toHaveLength(1);

  // Live: a wait on "Lina wrote back" looks the moment X's stream brings a DM.
  const waiters = createWaiters({ log, clock: new FakeClock(Date.parse("2026-12-11T09:00:00Z")), readEvent: (spec, cp) => c.readTrigger(spec.connection, spec.service, spec.trigger, spec.config, cp), minEveryMs: 1000 });
  stops.push(() => waiters.stop());
  lookOnEvents(cs, c, waiters);
  const w = waiters.arm({ reason: "Lina 在 X 上回了", event: { connection: "X Chat", service: "x-chat", trigger: "chat.received", contains: "lina" }, everyMs: 5 * 60_000 });
  await waiters.look(w.waiterId); // its first look sets where to start
  x.push(received({ uuid: "u9", from: SAM, text: "Is the API open yet?" }));
  x.push(received({ uuid: "u10", from: LINA, text: "Also: do you have an invoice option?" }));
  await until(() => !waiters.views().some((v) => v.waiterId === w.waiterId), "the wait to be met by the stream");
  const ended = log.read().filter((e) => e.kind === "waiter" && (e.body as { waiterId?: string }).waiterId === w.waiterId).at(-1);
  expect(JSON.stringify(ended?.body)).toContain("@lina: Also: do you have an invoice option?");

  expect((await c.read({ role: "partner" }, id, "spend_today", {})) as unknown).toMatchObject({ ok: true, result: { sends: 1, received: 2 } });
  expect(runs).toHaveLength(1); // every call above went to the one server

  // Removed: the server stops (the stream closes) and its folder and saved sign-in go.
  expect(cs.remove("x-chat").ok).toBe(true);
  await until(() => cs!.kept().length === 0, "the server to stop");
});
