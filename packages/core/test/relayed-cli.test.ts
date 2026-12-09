// D943: words that come through the CLI (`ducter say`) may be another program's, relayed for
// the person (hel 2026-12-09: "（Claude 按 Wey 的批准转达）…"). The home marks the user_msg
// `relayed: "cli"`; the app's own messages are never marked.
import { afterEach, expect, test } from "bun:test";
import type { Bodies } from "@ducter/protocol";
import { startCore, type Core } from "../src/core.ts";
import { tempDir } from "./helpers.ts";

let stops: (() => Promise<void> | void)[] = [];
afterEach(async () => {
  for (const s of stops.reverse()) await s();
  stops = [];
});

function boot(): Core {
  const t = tempDir();
  const core = startCore({ dataDir: t.dir, port: 0, push: false, platform: "darwin" });
  stops.push(t.cleanup, () => core.stop());
  return core;
}

async function sendAs(core: Core, client: "cli" | "web", text: string) {
  const ws = new WebSocket(core.url);
  await new Promise<void>((res) => (ws.onopen = () => res()));
  ws.send(JSON.stringify({ t: "hello", client }));
  ws.send(JSON.stringify({ t: "send", text, clientId: `c_${client}` }));
  const said = () => core.log.read({ stream: "channel", kinds: ["user_msg"], limit: 50 }).find((e) => (e.body as Bodies["user_msg"]).text === text);
  for (let i = 0; i < 100 && !said(); i++) await Bun.sleep(20);
  ws.close();
  return said()!.body as Bodies["user_msg"];
}

test("a message through the CLI is marked relayed; one from the app is not", async () => {
  const core = boot();
  expect((await sendAs(core, "cli", "（Claude 按 Wey 的批准转达）可以推 tag")).relayed).toBe("cli");
  expect((await sendAs(core, "web", "可以推 tag")).relayed).toBeUndefined();
});
