// D301: the partner in the person's own WeChat, through WeChat's ClawBot, against a fake iLink.
import { afterEach, expect, test } from "bun:test";
import { readFileSync, statSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { WECHAT_WINDOW_SENDS } from "../src/channels/index.ts";
import { parseLossless } from "../src/channels/wechat.ts";
import { channelRig, waitFor } from "./channels-rig.ts";
import { OTHER, SCANNER } from "./fake-wechat.ts";
import { png } from "./fixtures-media.ts";

let rig: ReturnType<typeof channelRig> | undefined;
afterEach(() => {
  rig?.stop();
  rig = undefined;
});

const wechat = () => rig!.hub.view().find((v) => v.kind === "wechat")!;

test("Connect puts up a QR; the scan says how far it got; Confirm on the phone links the one who scanned", async () => {
  rig = channelRig();
  const { hub, wx } = rig;
  expect(wechat().state).toBe("off");
  expect((await hub.connect("wechat", {})).ok).toBe(true);
  const v = wechat();
  expect(v.state).toBe("scan");
  expect(v.scan!.step).toBe("wait");
  expect(v.scan!.link).toContain("qrcode=qr-1");
  expect(v.scan!.qr.length).toBeGreaterThan(20);
  expect(v.scan!.qr.every((r) => /^[01]+$/.test(r))).toBe(true);
  wx.scan({ status: "scaned" });
  await waitFor(() => wechat().scan?.step === "scanned");
  wx.confirm();
  await waitFor(() => wechat().state === "linked");
  const linked = wechat();
  expect(linked.bot).toEqual({ name: "ClawBot" });
  expect(linked.linked?.name).toBe("");
  // It hasn't heard from them yet: nothing it may say on its own.
  expect(linked.openUntil).toBeUndefined();
  // No code to type: the scan was the pairing.
  expect(hub.code("wechat")).toEqual({ ok: false, reason: "busy" });
  // The token is in the 0600 file only; the client frame has neither it nor the scanner's id.
  const path = join(rig.dir, "channels.json");
  expect(statSync(path).mode & 0o777).toBe(0o600);
  expect(readFileSync(path, "utf8")).toContain(wx.token);
  expect(JSON.stringify(hub.frame())).not.toContain(wx.token);
  expect(JSON.stringify(hub.frame())).not.toContain(SCANNER);
  // It says who it is, on every call.
  const start = wx.calls.find((c) => c.path === "msg/notifystart")!;
  expect(start.headers["ilink-app-id"]).toBe("bot");
  expect(start.body.base_info.bot_agent).toMatch(/^Ducter\//);
  expect(start.body.base_info.channel_version).toBe("2.4.10-ducter");
});

test("WeChat's number is passed on; a QR that keeps running out ends back at Connect, saying so", async () => {
  rig = channelRig();
  const { hub, wx } = rig;
  await hub.connect("wechat", {});
  wx.scan({ status: "need_verifycode" });
  await waitFor(() => wechat().scan?.step === "verify");
  expect((await hub.connect("wechat", { verifyCode: "12 34" })).ok).toBe(true);
  await waitFor(() => wx.sent("get_qrcode_status").some((q) => q.verify_code === "1234"));
  wx.scan({ status: "expired" }, { status: "expired" }, { status: "expired" }, { status: "expired" });
  await waitFor(() => wechat().state === "off");
  expect(wechat().reason).toBe("expired");
  expect(wx.sent("get_bot_qrcode").length).toBe(4); // the first and three fresh ones
  // Disconnect during a scan takes the QR down.
  await hub.connect("wechat", {});
  expect(wechat().state).toBe("scan");
  hub.forget("wechat");
  expect(wechat()).toEqual({ kind: "wechat", state: "off" });
});

test("their words come into the one conversation; the answer goes back with their context; anyone else is ignored", async () => {
  rig = channelRig();
  const { wx, hub } = rig;
  await rig.linked("wechat");
  wx.says(SCANNER, "明天上午有什么会？");
  const u = await waitFor(() => rig!.userMsgs()[0]);
  expect(u.text).toBe("明天上午有什么会？");
  expect(u.via).toBe("wechat");
  // The uint64 message id survived JSON.
  expect(u.clientId).toMatch(/^wechat:.+:7000000000000000\d{3}$/);
  expect(hub.lastRoute()).toBe("wechat");
  expect(Date.parse(wechat().openUntil!)).toBeGreaterThan(rig.clock.now()); // the rig's clock, not the real one (it went past the fixture's day)
  // Typing showed while it thought: the answer is held until WeChat was told (its typing takes a
  // getconfig round trip first, so an answer said at once could land before it under load).
  await waitFor(() => wx.sent("sendtyping").length > 0);
  expect(wx.texts()).toHaveLength(0);
  rig.say("十点一个，和设计组。", u.seq);
  await waitFor(() => wx.texts().includes("十点一个，和设计组。"));
  const sent = wx.sent("sendmessage").at(-1)!;
  expect(sent.msg.to_user_id).toBe(SCANNER);
  expect(sent.msg.context_token).toMatch(/^ctx-/);
  expect(sent.msg.message_type).toBe(2);
  // Someone else, a group: nothing logged, nothing answered.
  const before = wx.texts().length;
  wx.says(OTHER, "我是他朋友，帮我查一下");
  wx.inGroup(SCANNER, "群里说一句");
  await new Promise((r) => setTimeout(r, 300));
  await hub.idle();
  expect(rig.userMsgs().length).toBe(1);
  expect(wx.texts().length).toBe(before);
  expect(wechat().strangerAt).toBeDefined();
});

test("it writes on its own only inside the window: not before their words, not after a day, not past its few messages", async () => {
  rig = channelRig();
  const { wx, hub, clock, log } = rig;
  await rig.linked("wechat");
  // Never heard from: a find stays in the app (and its push is not claimed).
  log.append({ stream: "channel", origin: "partner", kind: "finds", body: { noteId: "n1", opening: "看了一眼你的邮件。", finds: [{ text: "周五的机票还没值机。" }] } as never });
  await new Promise((r) => setTimeout(r, 50));
  await hub.idle();
  expect(wx.texts()).toEqual([]);
  expect(hub.claimed("n:n1")).toBe(false);
  // They speak: the window opens.
  wx.says(SCANNER, "在吗");
  const u = await waitFor(() => rig!.userMsgs()[0]);
  expect(hub.lastRoute()).toBe("wechat");
  clock.advance(20 * 60_000); // the turn is over: what comes now is its own
  log.append({ stream: "channel", origin: "partner", kind: "finds", body: { noteId: "n2", opening: "又看了一眼。", finds: [{ text: "房东回信了。" }] } as never });
  await waitFor(() => wx.texts().some((t) => t.startsWith("又看了一眼。")));
  expect(hub.claimed("n:n2")).toBe(true);
  // Its few messages for this window: then it stops, and says so to Settings.
  for (let i = 0; i < WECHAT_WINDOW_SENDS + 3; i++) rig.say(`第 ${i} 个`, u.seq);
  await waitFor(() => wx.texts().length >= WECHAT_WINDOW_SENDS);
  await new Promise((r) => setTimeout(r, 50));
  await hub.idle();
  expect(wx.texts().length).toBe(WECHAT_WINDOW_SENDS);
  expect(Date.parse(wechat().openUntil!)).toBeLessThanOrEqual(clock.now());
  // Their next words open it again; a day later it is closed again.
  wx.says(SCANNER, "继续");
  await waitFor(() => rig!.userMsgs().length === 2);
  rig.say("好的。", rig.userMsgs()[1]!.seq);
  await waitFor(() => wx.texts().includes("好的。"));
  clock.advance(24 * 3600_000);
  const n = wx.texts().length;
  log.append({ stream: "channel", origin: "partner", kind: "finds", body: { noteId: "n3", opening: "早上好。", finds: [{ text: "今天下雨。" }] } as never });
  await new Promise((r) => setTimeout(r, 50));
  await hub.idle();
  expect(wx.texts().length).toBe(n);
  expect(hub.claimed("n:n3")).toBe(false);
});

test("WeChat refusing for the window closes it until they speak", async () => {
  rig = channelRig();
  const { wx, hub } = rig;
  await rig.linked("wechat");
  wx.says(SCANNER, "说两句");
  const u = await waitFor(() => rig!.userMsgs()[0]);
  wx.sendAnswers(-2);
  rig.say("第一句。", u.seq);
  await waitFor(() => wx.calls.some((c) => c.path === "sendmessage"));
  await hub.idle();
  rig.say("第二句。", u.seq);
  await new Promise((r) => setTimeout(r, 50));
  await hub.idle();
  expect(wx.texts()).toEqual(["第一句。"]); // the refused one, and nothing after it
  expect(Date.parse(wechat().openUntil!)).toBeLessThanOrEqual(Date.now() + 1000);
});

test("no buttons there: a question says which words answer it, and a typed 好 does; the rest is Open in Ducter with its address", async () => {
  rig = channelRig({ openUrl: "https://home.example.com/" });
  const { wx, decisions, clock, log } = rig;
  await rig.linked("wechat");
  wx.says(SCANNER, "把这个分支合进去");
  const u = await waitFor(() => rig!.userMsgs()[0]);
  const id = (rig.ask().body as { decisionId: string }).decisionId;
  const card = await waitFor(() => wx.texts().find((t) => t.startsWith("要把它合进 main 吗")));
  expect(card).toContain("回「好」就合进去，回「先等等」就先放着。");
  wx.says(SCANNER, "好");
  await waitFor(() => !decisions.isPending(id));
  expect(rig.userMsgs().length).toBe(1);
  // D1033: a phone is read in Ducter, with its address written out.
  const send = (rig.ask({ question: "借用你的手机？", goLabel: "借", reversible: false, defaultAt: undefined, defaultOption: "hold", phone: true as never }).body as { decisionId: string }).decisionId;
  const open = await waitFor(() => wx.texts().find((t) => t.startsWith("借用你的手机")));
  expect(open).toBe(`借用你的手机？\n\n在 Ducter 里看看：https://home.example.com/app#d=${send}`);
  // A long job gets no status line there (it couldn't be brought up to date).
  log.append({ stream: "channel", origin: "partner", kind: "ack", body: { jobId: "job_1", text: "我去跑全部测试。", replyTo: u.seq } });
  await waitFor(() => wx.texts().includes("我去跑全部测试。"));
  clock.advance(61_000);
  await new Promise((r) => setTimeout(r, 50));
  expect(wx.texts().some((t) => t.startsWith("还在做"))).toBe(false);
});

test("a picture and a voice message come in; a picture goes out through WeChat's encrypted CDN", async () => {
  rig = channelRig();
  const { wx, media } = rig;
  await rig.linked("wechat");
  const pic = png(8, 8);
  wx.picture(SCANNER, pic);
  const m = await waitFor(() => rig!.userMsgs().find((x) => x.media?.length));
  expect(m.media![0]!.type).toBe("image/png");
  expect(new Uint8Array(readFileSync(media.path(m.media![0]!.id)!))).toEqual(pic);
  wx.voice(SCANNER, "帮我记一下，周五交房租");
  await waitFor(() => rig!.userMsgs().some((x) => x.text === "帮我记一下，周五交房租"));
  const ref = media.put(png(6, 6), { name: "chart.png" });
  rig.say("这是图。", m.seq, { media: [ref] });
  const sent = await waitFor(() => wx.sent("sendmessage").find((b) => b.msg.item_list[0].type === 2));
  expect(sent.msg.item_list[0].image_item.media.encrypt_type).toBe(1);
  expect(new Uint8Array(wx.opened(sent.msg.item_list[0].image_item)!)).toEqual(png(6, 6));
  const up = wx.sent("getuploadurl").at(-1)!;
  expect(up.media_type).toBe(1);
  expect(up.to_user_id).toBe(SCANNER);
});

test("a stale token reads as Can't connect, and Connect scans again", async () => {
  rig = channelRig();
  const { wx } = rig;
  await rig.linked("wechat");
  wx.goStale();
  await waitFor(() => wechat().state === "cant_connect");
  expect(wechat().reason).toBe("token");
  // No error a client could see carries the token.
  expect(JSON.stringify(rig.hub.frame())).not.toContain(wx.token);
});

test("uint64 ids are read without losing digits or rewriting quoted digits", () => {
  expect(parseLossless<{ message_id: string; n: number }>('{"message_id":7000000000000000123,"n":5}')).toEqual({ message_id: "7000000000000000123", n: 5 });
  expect(parseLossless<{ text: string; message_id: string }>('{"text":"9007199254740993","message_id":9007199254740993}')).toEqual({ text: "9007199254740993", message_id: "9007199254740993" });
});

test("context tokens and typing tickets stay with their chat, and typing stops before the answer", async () => {
  rig = channelRig();
  const { wx } = rig;
  await rig.linked("wechat");
  wx.says(SCANNER, "first", { context_token: "ctx-scanner" });
  const first = await waitFor(() => rig!.userMsgs()[0]);
  wx.says(OTHER, "other", { context_token: "ctx-other" });
  await new Promise((r) => setTimeout(r, 100));
  await rig.hub.idle();
  const saved = JSON.parse(readFileSync(join(rig.dir, "channels.json"), "utf8")).wechat;
  expect(saved.contexts?.[OTHER]).toBeUndefined();
  rig.say("scanner reply", first.seq);
  await waitFor(() => wx.texts().includes("scanner reply"));
  const send = wx.calls.find((c) => c.path === "sendmessage")!;
  expect(send.body.msg.context_token).toBe("ctx-scanner");
  expect(wx.sent("getconfig")).toHaveLength(1);
  const stop = wx.calls.find((c) => c.path === "sendtyping" && c.body.status === 2)!;
  expect(stop).toBeDefined();
  expect(wx.calls.indexOf(stop)).toBeLessThan(wx.calls.indexOf(send));
  wx.says(SCANNER, "second", { context_token: "ctx-scanner-2" });
  await waitFor(() => wx.sent("sendtyping").filter((b) => b.status === 1).length >= 2);
  expect(wx.sent("getconfig")).toHaveLength(1);
});

test("a delayed typing start still stops before the answer", async () => {
  rig = channelRig();
  const { wx } = rig;
  await rig.linked("wechat");
  wx.delayConfig(100);
  wx.says(SCANNER, "在吗");
  const u = await waitFor(() => rig!.userMsgs()[0]);
  rig.say("马上看", u.seq);
  await waitFor(() => wx.texts().includes("马上看"));
  const start = wx.calls.find((c) => c.path === "sendtyping" && c.body.status === 1)!;
  const stop = wx.calls.find((c) => c.path === "sendtyping" && c.body.status === 2)!;
  const send = wx.calls.find((c) => c.path === "sendmessage")!;
  expect(wx.calls.indexOf(start)).toBeLessThan(wx.calls.indexOf(stop));
  expect(wx.calls.indexOf(stop)).toBeLessThan(wx.calls.indexOf(send));
});

test("outbound plain text drops markdown decoration", async () => {
  rig = channelRig();
  const { wx } = rig;
  await rig.linked("wechat");
  wx.says(SCANNER, "在吗");
  const u = await waitFor(() => rig!.userMsgs()[0]);
  rig.say("**hello** [说明](https://example.com)", u.seq);
  await waitFor(() => wx.texts().includes("hello 说明 (https://example.com)"));
  expect(wx.texts()).not.toContain("**hello**");
  rig.say(`**${"a".repeat(4005)}**`, u.seq);
  await waitFor(() => wx.texts().join("").includes("a".repeat(4005)));
  expect(wx.texts().join("")).not.toContain("**");
  rig.say("Use `**literal**` and `[x](y)`", u.seq);
  await waitFor(() => wx.texts().includes("Use **literal** and [x](y)"));
});

test("keyless files are omitted instead of storing ciphertext", async () => {
  rig = channelRig();
  const { wx } = rig;
  await rig.linked("wechat");
  wx.document(SCANNER, new TextEncoder().encode("secret"), false);
  const first = await waitFor(() => rig!.userMsgs()[0]);
  expect(first.media ?? []).toHaveLength(0);
  wx.document(SCANNER, new TextEncoder().encode("readable"), true);
  const second = await waitFor(() => rig!.userMsgs()[1]);
  expect(second.media).toHaveLength(1);
});

test("a transient CDN upload failure is retried", async () => {
  rig = channelRig();
  const { wx, media } = rig;
  await rig.linked("wechat");
  wx.says(SCANNER, "发张图");
  const u = await waitFor(() => rig!.userMsgs()[0]);
  wx.failUploads(500);
  rig.say("这是图。", u.seq, { media: [media.put(png(6, 6), { name: "chart.png" })] });
  await waitFor(() => wx.sent("getuploadurl").length >= 2);
  const sent = await waitFor(() => wx.sent("sendmessage").find((b) => b.msg.item_list[0].type === 2));
  expect(new Uint8Array(wx.opened(sent.msg.item_list[0].image_item)!)).toEqual(png(6, 6));
});

test("a sent picture can be replied to after a restart", async () => {
  rig = channelRig();
  const { wx, media } = rig;
  await rig.linked("wechat");
  wx.says(SCANNER, "发张图");
  const u = await waitFor(() => rig!.userMsgs()[0]);
  const before = wx.ids().length;
  const answer = rig.say("", u.seq, { media: [media.put(png(6, 6), { name: "chart.png" })] });
  await waitFor(() => wx.sent("sendmessage").some((b) => b.msg.item_list[0].type === 2));
  await waitFor(() => wx.ids().length > before);
  const id = wx.lastId()!;
  expect(id).toBeDefined();
  await rig.hub.idle(); // the ids of what it sent are kept
  rig.hub.stop();
  await new Promise((r) => setTimeout(r, 350));
  rig.hub = rig.make(rig.dir);
  await rig.hub.start();
  wx.quote(SCANNER, "就是这张", { svr_id: id, title: "chart.png" });
  const quoted = await waitFor(() => rig!.userMsgs().find((m) => m.text === "就是这张"));
  expect(quoted.reply?.seq).toBe(answer.seq);
  expect((quoted as any).externalQuote).toBeUndefined();
});

test("text and media ids from one answer both survive a restart", async () => {
  rig = channelRig();
  const { wx, media } = rig;
  await rig.linked("wechat");
  wx.says(SCANNER, "发来看看");
  const u = await waitFor(() => rig!.userMsgs()[0]);
  const before = wx.ids();
  const answer = rig.say("看图", u.seq, { media: [media.put(png(6, 6), { name: "chart.png" })] });
  await waitFor(() => wx.sent("sendmessage").some((b) => b.msg.item_list[0].type === 2));
  await waitFor(() => wx.ids().length >= before.length + 2);
  const parts = wx.sent("sendmessage");
  expect(parts.findIndex((b) => b.msg.item_list[0].text_item?.text === "看图")).toBeLessThan(parts.findIndex((b) => b.msg.item_list[0].type === 2));
  const textId = wx.idOf("看图")!;
  const mediaId = wx.ids().find((id) => !before.includes(id) && id !== textId)!;
  expect(mediaId).not.toBe(textId);
  await rig.hub.idle(); // the ids of what it sent are kept
  rig.hub.stop();
  await new Promise((r) => setTimeout(r, 350));
  rig.hub = rig.make(rig.dir);
  await rig.hub.start();
  for (const [id, words] of [[textId, "引用文字"], [mediaId, "引用图片"]] as const) {
    wx.quote(SCANNER, words, { svr_id: id, title: "原回复" });
    const quoted = await waitFor(() => rig!.userMsgs().find((m) => m.text === words));
    expect(quoted.reply?.seq).toBe(answer.seq);
  }
});

test("every long-text part is sent before the answer's media", async () => {
  rig = channelRig();
  const { wx, media } = rig;
  await rig.linked("wechat");
  wx.says(SCANNER, "写长一点并附图");
  const u = await waitFor(() => rig!.userMsgs()[0]);
  const text = "长".repeat(5000);
  rig.say(text, u.seq, { media: [media.put(png(6, 6), { name: "chart.png" })] });
  await waitFor(() => wx.sent("sendmessage").some((b) => b.msg.item_list[0].type === 2));
  const parts = wx.sent("sendmessage");
  const mediaAt = parts.findIndex((b) => b.msg.item_list[0].type === 2);
  const textParts = parts.filter((b) => b.msg.item_list[0].type === 1);
  expect(textParts.length).toBeGreaterThan(1);
  expect(parts.findLastIndex((b) => b.msg.item_list[0].type === 1)).toBeLessThan(mediaAt);
  expect(textParts.map((b) => b.msg.item_list[0].text_item!.text).join("")).toBe(text);
});

test("a resolved quote does not download a duplicate of its media", async () => {
  rig = channelRig();
  const { wx } = rig;
  await rig.linked("wechat");
  wx.says(SCANNER, "在吗");
  const u = await waitFor(() => rig!.userMsgs()[0]);
  const answer = rig.say("原回复", u.seq);
  await waitFor(() => wx.texts().includes("原回复"));
  wx.quotedPicture(SCANNER, "继续", "原回复", wx.idOf("原回复")!);
  const quoted = await waitFor(() => rig!.userMsgs().find((m) => m.text === "继续"));
  expect(quoted.reply?.seq).toBe(answer.seq);
  expect((quoted as any).externalQuote).toBeUndefined();
  expect(wx.sent("cdn/download")).toHaveLength(0);
});

test("forgetting WeChat invalidates old reply ids even after relinking", async () => {
  rig = channelRig();
  const { wx } = rig;
  await rig.linked("wechat");
  const oldId = wx.says(SCANNER, "旧消息");
  await waitFor(() => rig!.userMsgs()[0]);
  await rig.hub.idle();
  rig.hub.forget("wechat");
  await rig.linked("wechat");
  wx.quote(SCANNER, "还引用旧消息", { svr_id: oldId, title: "旧消息" });
  const quoted = await waitFor(() => rig!.userMsgs().find((m) => m.text === "还引用旧消息"));
  expect(quoted.reply).toBeUndefined();
  expect((quoted as any).externalQuote?.title).toBe("旧消息");
});

test("a send already in flight cannot refill a forgotten account's reply map", async () => {
  rig = channelRig();
  const { wx } = rig;
  await rig.linked("wechat");
  wx.says(SCANNER, "在吗");
  const u = await waitFor(() => rig!.userMsgs()[0]);
  wx.delaySend(100);
  const answer = rig.say("迟到的回复", u.seq);
  await waitFor(() => wx.texts().includes("迟到的回复"));
  rig.hub.forget("wechat");
  await rig.linked("wechat");
  await new Promise((r) => setTimeout(r, 150));
  const saved = JSON.parse(readFileSync(join(rig.dir, "channels.json"), "utf8")).wechat;
  expect(saved.messageRefs?.some((r: { seq: number }) => r.seq === answer.seq)).toBeFalsy();
});

test("an unresolvable quote keeps its title and picture", async () => {
  rig = channelRig();
  const { wx, media } = rig;
  await rig.linked("wechat");
  const picture = wx.quotedPicture(SCANNER, "继续", "康康：原始回复");
  const u = await waitFor(() => rig!.userMsgs()[0]);
  const quote = (u as any).externalQuote;
  expect(quote.title).toBe("康康：原始回复");
  expect(quote.text ?? "").toBe("");
  expect(quote.media).toHaveLength(1);
  expect(new Uint8Array(readFileSync(media.path(quote.media[0].id)!))).toEqual(picture);
});

test("re-confirming the same account preserves the reply window", async () => {
  rig = channelRig();
  const { wx, hub } = rig;
  await rig.linked("wechat");
  wx.says(SCANNER, "在吗");
  const u = await waitFor(() => rig!.userMsgs()[0]);
  rig.say("在", u.seq);
  await waitFor(() => wx.texts().includes("在"));
  const before = JSON.parse(readFileSync(join(rig.dir, "channels.json"), "utf8")).wechat;
  expect(before.sentSince).toBeGreaterThan(0);
  await hub.connect("wechat", {});
  wx.confirm();
  await waitFor(() => wechat().state === "linked");
  const after = JSON.parse(readFileSync(join(rig.dir, "channels.json"), "utf8")).wechat;
  expect(after.heardAt).toBe(before.heardAt);
  expect(after.sentSince).toBe(before.sentSince);
  expect(after.ctx).toBeUndefined();
});

test("forgetting another channel does not invalidate an in-flight WeChat send", async () => {
  rig = channelRig();
  const { wx, hub } = rig;
  await rig.linked("wechat");
  wx.says(SCANNER, "在吗");
  const u = await waitFor(() => rig!.userMsgs()[0]);
  wx.delaySend(100);
  const answer = rig.say("仍然会记住", u.seq);
  await waitFor(() => wx.texts().includes("仍然会记住"));
  hub.forget("telegram");
  await waitFor(() => wx.idOf("仍然会记住") !== undefined);
  await hub.idle();
  const saved = JSON.parse(readFileSync(join(rig.dir, "channels.json"), "utf8")).wechat;
  expect(saved.messageRefs?.some((r: { seq: number }) => r.seq === answer.seq)).toBe(true);
});

test("a send uses the latest context token after typing has stopped", async () => {
  rig = channelRig();
  const { wx } = rig;
  await rig.linked("wechat");
  wx.delayConfig(100);
  wx.says(SCANNER, "第一句", { context_token: "ctx-old" });
  const u = await waitFor(() => rig!.userMsgs()[0]);
  rig.say("回复", u.seq);
  await waitFor(() => wx.sent("getconfig").length > 0);
  wx.says(SCANNER, "第二句", { context_token: "ctx-new" });
  await waitFor(() => wx.texts().includes("回复"));
  expect(wx.sent("sendmessage")[0]!.msg.context_token).toBe("ctx-new");
});

test("a quote still resolves when the id map was lost after the Log write", async () => {
  rig = channelRig();
  const { wx } = rig;
  await rig.linked("wechat");
  const id = wx.says(SCANNER, "原消息");
  const original = await waitFor(() => rig!.userMsgs()[0]);
  await rig.hub.idle(); // the ids of what it sent are kept
  rig.hub.stop();
  await new Promise((r) => setTimeout(r, 350));
  const path = join(rig.dir, "channels.json");
  const saved = JSON.parse(readFileSync(path, "utf8"));
  saved.wechat.messageRefs = [];
  writeFileSync(path, JSON.stringify(saved), { mode: 0o600 });
  rig.hub = rig.make(rig.dir);
  await rig.hub.start();
  wx.quote(SCANNER, "引用原消息", { svr_id: id, title: "原消息" });
  const quoted = await waitFor(() => rig!.userMsgs().find((m) => m.text === "引用原消息"));
  expect(quoted.reply?.seq).toBe(original.seq);
  expect((quoted as any).externalQuote).toBeUndefined();
});

test("an old account's delayed inbound media cannot log after relinking", async () => {
  rig = channelRig();
  const { wx, hub } = rig;
  await rig.linked("wechat");
  wx.delayDownload(150);
  wx.quotedPicture(SCANNER, "旧账号的引用", "旧账号");
  await waitFor(() => wx.sent("cdn/download").length > 0);
  hub.forget("wechat");
  await rig.linked("wechat");
  await new Promise((r) => setTimeout(r, 250));
  await hub.idle();
  expect(rig.userMsgs().some((m) => m.text === "旧账号的引用")).toBe(false);
});
