// D893 (design/channels.md §18.2): an Auto's owner connects a Slack channel to their Auto
// from inside Ducter (no flow repository, no `ducter auto apply`). The binding row comes from the app
// (`from: "app"`), is kept in channel-binding.json beside a repository's rows, and is replaced by a
// repository row for the same channel (never two). Against the fake Slack only.
import { afterEach, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import type { Bodies, Helper } from "@ducter/protocol";
import { createChannelBind, CHANNEL_BIND_FILE } from "../src/channel-bind.ts";
import { createHandoffs, type Handoffs } from "../src/handoffs.ts";
import { slackManifest, SLACK_BIND_SCOPES } from "../src/channels/index.ts";
import { channelRig, waitFor } from "./channels-rig.ts";

const CLAIM = "C0CLAIM01";
const RANDOM = "C0RANDOM1";
const helper: Helper = { id: "h_exp", name: "expense-check", about: "Expense claims", brief: "", persona: "default", agentId: "a1", state: "on", createdAt: "2026-12-07T00:00:00Z", mem: "ready" };
const ALL_SCOPES = ["app_mentions:read", "channels:history", "channels:read", "chat:write", "chat:write.customize", "groups:history", "groups:read", "im:history", "im:read", "im:write", "reactions:read", "users:read", "files:read", "files:write"];

let rig: ReturnType<typeof channelRig> | undefined;
afterEach(() => {
  rig?.stop();
  rig = undefined;
});

function setup(o: { scopes?: string[]; saveFile?: boolean } = {}) {
  rig = channelRig({
    slackChannels: { [CLAIM]: "报销", [RANDOM]: "random" },
    slackList: [
      { id: CLAIM, name: "报销", member: true },
      { id: RANDOM, name: "random" },
      { id: "G0FIN0001", name: "finance-private", private: true, member: true },
      { id: "G0HIDDEN1", name: "hidden", private: true },
    ],
    slackScopes: o.scopes ?? ALL_SCOPES,
  });
  const handoffs: Handoffs = createHandoffs({ log: rig.log, helper: (id) => (id === helper.id ? helper : undefined), now: () => rig!.clock.now() });
  const saved: string[] = [];
  const make = () =>
    createChannelBind({
      dataDir: rig!.dir,
      log: rig!.log,
      now: () => 1_700_000_000_000,
      lang: () => "zh",
      handoffs,
      local: (inbox) => (inbox === helper.name ? { helper: helper.id, title: "报销核对" } : undefined),
      tellTask: async () => true,
      atWork: () => true,
      post: (chat, text, thread, as) => rig!.hub.postAs("slack", chat, text, thread, as),
      chatName: (chat) => rig!.hub.chatName("slack", chat),
      notice: (chat, text, kind) => rig!.hub.post(kind ?? "slack", chat, text),
      ...(o.saveFile === false ? {} : { saveFile: async (_b: Uint8Array, name: string) => (saved.push(name), `nowledgemem://artifact/${name}`) }),
    });
  const bind = make();
  rig.hub.setBinding(bind);
  return { rig, bind, handoffs, make, saved };
}
const boundMsgs = () => rig!.log.read({ stream: "channel", kinds: ["bridge_msg"], limit: 200 }).map((e) => e.body as Bodies["bridge_msg"]).filter((b) => b.binding);
const envOf = (b: Bodies["bridge_msg"]) => JSON.parse(/```json\n([\s\S]*)\n```/.exec(b.text)![1]!);
const notices = () => rig!.sl.sent("chat.postMessage").filter((b) => !b.thread_ts && String(b.channel).startsWith("C"));

test("the picker lists the public channels and the private ones the bot is in, each with its link and whether the bot is there", async () => {
  const { rig } = setup();
  await rig.linked("slack");
  const r = await rig.hub.chats("slack");
  expect(r.ok).toBe(true);
  if (!r.ok) return;
  expect(r.list.map((c) => [c.name, c.member, !!c.private])).toEqual([
    ["finance-private", true, true],
    ["random", false, false],
    ["报销", true, false],
  ]);
  expect(r.list.find((c) => c.id === RANDOM)!.url).toBe(`https://slack.com/app_redirect?channel=${RANDOM}&team=T0ACME`);
  // The app's name, for 「In Slack, type /invite @{app} in #{channel} first」.
  expect(r.app).toBe("ducter");
  expect(r.update).toBeUndefined();
});

test("an app without a scope the binding needs says it needs an update, and the manifest Ducter hands out has them all", async () => {
  const { rig } = setup({ scopes: ALL_SCOPES.filter((s) => s !== "files:read") });
  await rig.linked("slack");
  const r = await rig.hub.chats("slack");
  expect(r.ok && r.update).toBe(true);
  const m = JSON.parse(slackManifest("Ducter"));
  for (const s of ["channels:history", "channels:read", "groups:history", "files:read", "groups:read"]) expect(m.oauth_config.scopes.bot).toContain(s);
  expect(SLACK_BIND_SCOPES).toEqual(expect.arrayContaining(["channels:history", "channels:read", "groups:history", "files:read"]));
  // Not connected at all: said so, never a list.
  expect(await rig.hub.chats("telegram")).toEqual({ ok: false, reason: "not_connected" });
});

test("connected from the app: kept beside the file's rows, posts go to the Auto, one notice in the channel, once", async () => {
  const { rig, bind, make } = setup();
  await rig.linked("slack");
  const r = bind.connect({ chat: CLAIM, channel: "#报销", inbox: helper.name, owner: "Wey" });
  expect(r).toMatchObject({ ok: true, fresh: true });
  await waitFor(() => notices().length === 1);
  expect(notices()[0]).toMatchObject({ channel: CLAIM, text: "在这个频道里 @ 我或 @报销核对，就会交给 报销核对（Wey 的 Auto）。" });
  // Connecting it again is the same row, and says nothing again.
  expect(bind.connect({ chat: CLAIM, channel: "#报销", inbox: helper.name, owner: "Wey" })).toMatchObject({ ok: true, fresh: false });
  await rig.hub.idle();
  expect(notices()).toHaveLength(1);
  expect(bind.lines()).toEqual([expect.objectContaining({ channel: "#报销", auto: "报销核对", from: "app" })]);
  const file = JSON.parse(readFileSync(join(rig.dir, CHANNEL_BIND_FILE), "utf8"));
  expect(file.app).toEqual([expect.objectContaining({ from: "app", channelId: CLAIM, inbox: helper.name, channel: "#报销" })]);

  const root = rig.sl.inChannel("UMIA00001", "<@UBOT> 上周出差的打车费 86 元", {}, CLAIM);
  const b = await waitFor(() => boundMsgs()[0]);
  expect(b).toMatchObject({ helper: helper.id, binding: { kind: "act", conversation: `slack:${CLAIM}/${root}` } });
  // The Auto's reply carries the owner's name, as a file's row does.
  expect(await bind.reply(b.messageId, "收到")).toBe(true);
  expect(rig.sl.sent("chat.postMessage").at(-1)).toMatchObject({ channel: CLAIM, thread_ts: root, username: "报销核对（Wey 的 Auto）" });

  // A repository's apply keeps it (it replaces the file's rows only), and a restart reads it back.
  bind.load({ repo: "acme/flow", commit: "c1", channels: "| Channel | Channel id | Feeds inbox |\n|---|---|---|\n| #release | C0RELEASE | mem-release |\n", autos: [] });
  expect(make().lines().map((l) => l.channel).sort()).toEqual(["#release", "#报销"]);
});

test("a repository row for the same channel wins; the app row shows as replaced; never two", async () => {
  const { rig, bind } = setup();
  await rig.linked("slack");
  bind.connect({ chat: CLAIM, channel: "#报销", inbox: helper.name, owner: "Wey" });
  bind.load({ repo: "acme/flow", commit: "c1", channels: `| Channel | Channel id | Feeds inbox |\n|---|---|---|\n| #报销 | ${CLAIM} | ${helper.name} |\n`, autos: [] });
  expect(bind.lines()).toEqual([expect.objectContaining({ channel: "#报销", from: "file" })]);
  expect(bind.groups(helper.name).map((g) => [g.channel, g.from, !!g.replaced])).toEqual([
    ["#报销", "file", false],
    ["#报销", "app", true],
  ]);
  rig.sl.inChannel("UMIA00001", "<@UBOT> 打车 86 元", {}, CLAIM);
  await waitFor(() => boundMsgs().length === 1);
  await new Promise((r) => setTimeout(r, 80));
  expect(boundMsgs()).toHaveLength(1);
  // Connecting it from the app while the file binds it: refused, the file says where it goes.
  expect(bind.connect({ chat: CLAIM, channel: "#报销", inbox: "other", owner: "Wey" })).toEqual({ ok: false, error: "file", auto: "报销核对" });
});

test("one channel feeds one Auto: another Auto can't take a channel already connected", async () => {
  const { rig, bind } = setup();
  await rig.linked("slack");
  bind.connect({ chat: CLAIM, channel: "#报销", inbox: helper.name, owner: "Wey" });
  expect(bind.connect({ chat: CLAIM, channel: "#报销", inbox: "release-notes", owner: "Wey" })).toEqual({ ok: false, error: "taken", auto: "报销核对" });
});

test("removing an app row ends it at once: the channel's posts are its own again", async () => {
  const { rig, bind } = setup();
  await rig.linked("slack");
  const r = bind.connect({ chat: CLAIM, channel: "#报销", inbox: helper.name, owner: "Wey" });
  if (!r.ok) throw new Error("not connected");
  expect(bind.unbind(r.id)).toBe(true);
  expect(bind.lines()).toEqual([]);
  expect(bind.groups(helper.name)).toEqual([]);
  rig.sl.inChannel("UMIA00001", "<@UBOT> 打车 86 元", {}, CLAIM);
  await new Promise((r) => setTimeout(r, 120));
  expect(boundMsgs()).toEqual([]);
});

test("a Slack Connect file (check_file_info) is read through files.info instead of dropped", async () => {
  const { rig, bind, saved } = setup();
  await rig.linked("slack");
  bind.connect({ chat: CLAIM, channel: "#报销", inbox: helper.name, owner: "Wey" });
  rig.sl.fileInChannel("UMIA00001", "<@UBOT> 打车票", { id: "F0TAXI001", name: "taxi.jpg", bytes: new Uint8Array([1, 2, 3]), stub: true }, CLAIM);
  const b = await waitFor(() => boundMsgs()[0]);
  expect(rig.sl.sent("files.info")).toEqual([expect.objectContaining({ file: "F0TAXI001" })]);
  expect(saved).toEqual(["taxi.jpg"]);
  expect(envOf(b).attachments).toEqual([{ ref: "nowledgemem://artifact/taxi.jpg", name: "taxi.jpg" }]);
});

test("a file Slack won't let it read: the Auto is told it exists and couldn't be read, so it can ask in the thread", async () => {
  const { rig, bind, saved } = setup();
  await rig.linked("slack");
  bind.connect({ chat: CLAIM, channel: "#报销", inbox: helper.name, owner: "Wey" });
  rig.sl.fileInChannel("UMIA00001", "<@UBOT> 发票", { id: "F0INV0001", name: "invoice.pdf", bytes: new Uint8Array([1]), stub: true, denied: true }, CLAIM);
  const b = await waitFor(() => boundMsgs()[0]);
  expect(saved).toEqual([]);
  // Slack's stub has no name, and access_denied gives none: it is "an attachment", unread, with its why.
  expect(envOf(b).attachments).toEqual([{ name: "附件", unread: "no_access" }]);
  expect(b.text.split("\n")[0]).toEndWith("在 #报销：发票（读不到附件，可以在帖子里请对方换个方式发）");
});

test("a file it can name but not read (an external link, never sent the token) is named as unread", async () => {
  const { rig, bind } = setup();
  await rig.linked("slack");
  bind.connect({ chat: CLAIM, channel: "#报销", inbox: helper.name, owner: "Wey" });
  rig.sl.event({ type: "message", subtype: "file_share", channel: CLAIM, channel_type: "channel", user: "UMIA00001", text: "<@UBOT> 收据", ts: "1700000999.000100", files: [{ id: "F0EXT0001", name: "receipt.pdf", is_external: true, url_private: "https://drive.example.invalid/receipt.pdf" }] });
  const b = await waitFor(() => boundMsgs()[0]);
  expect(envOf(b).attachments).toEqual([{ name: "receipt.pdf", unread: "external" }]);
  expect(b.text.split("\n")[0]).toContain("读不到附件「receipt.pdf」");
});
