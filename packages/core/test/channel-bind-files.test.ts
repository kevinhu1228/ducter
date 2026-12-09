// D893: a file posted in a bound channel always reaches the Auto's task as something it can open
// (the home's media store: image input for a picture, the files line for a file, the way a person's
// own do), or is named unread with why. Never a bare name (2026-12-09: a colleague's screenshot of a
// failed job in the mem-release thread reached its task as `{"name":"Screenshot …png"}` and nothing
// else, because Mem's file save was the only way and it wasn't there). Against the fake Slack only.
import { afterEach, expect, test } from "bun:test";
import { existsSync } from "node:fs";
import type { Bodies, Helper, MediaRef } from "@ducter/protocol";
import { createChannelBind } from "../src/channel-bind.ts";
import { createHandoffs, type Handoffs } from "../src/handoffs.ts";
import { createMediaStore } from "../src/media.ts";
import { channelRig, waitFor } from "./channels-rig.ts";

const CLAIM = "C0RELEASE";
const helper: Helper = { id: "h_rel", name: "mem-release", about: "Mem releases", brief: "", persona: "default", agentId: "a1", state: "on", createdAt: "2026-12-07T00:00:00Z", mem: "ready" };

let rig: ReturnType<typeof channelRig> | undefined;
afterEach(() => {
  rig?.stop();
  rig = undefined;
});

/** A real PNG header (sniffed as image/png, 640×480) and a few bytes after it. */
const png = () => {
  const b = new Uint8Array(64);
  b.set([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 13, 0x49, 0x48, 0x44, 0x52, 0, 0, 2, 128, 0, 0, 1, 224]);
  return b;
};
const SHOT = "Screenshot 2026-12-09 at 18.06.04.png";

function setup(o: { store?: "ok" | "broken" | "none"; mem?: "ok" | "fail" | "none"; remote?: boolean } = {}) {
  rig = channelRig({ slackChannels: { [CLAIM]: "release" }, slackList: [{ id: CLAIM, name: "release", member: true }] });
  const media = createMediaStore(rig.dir);
  const handoffs: Handoffs = createHandoffs({ log: rig.log, helper: (id) => (id === helper.id ? helper : undefined), now: () => rig!.clock.now() });
  const told: { taskId: string; text: string; media?: MediaRef[] }[] = [];
  const store = o.store ?? "ok";
  const mem = o.mem ?? "none";
  const bind = createChannelBind({
    dataDir: rig.dir,
    log: rig.log,
    now: () => 1_700_000_000_000,
    lang: () => "en",
    handoffs,
    local: (inbox) => (!o.remote && inbox === helper.name ? { helper: helper.id, title: "Mem release" } : undefined),
    tellTask: async (taskId, text, m) => (told.push({ taskId, text, ...(m ? { media: m } : {}) }), true),
    atWork: () => true,
    post: (chat, text, thread, as) => rig!.hub.postAs("slack", chat, text, thread, as),
    chatName: (chat) => rig!.hub.chatName("slack", chat),
    ...(store === "none"
      ? {}
      : {
          keep: (bytes: Uint8Array, name: string) => {
            if (store === "broken") throw new Error("disk full");
            return media.put(bytes, { name, sent: true });
          },
        }),
    ...(mem === "none" ? {} : { saveFile: async (_b: Uint8Array, name: string) => (mem === "fail" ? Promise.reject(new Error("mem down")) : `nowledgemem://artifact/${name}`) }),
  } as Parameters<typeof createChannelBind>[0]);
  const mailed: string[] = [];
  bind.setMail(async (_inbox, text) => (mailed.push(text), { ok: true as const, messageId: `m${mailed.length}` }));
  rig.hub.setBinding(bind);
  bind.connect({ chat: CLAIM, channel: "#release", inbox: helper.name, owner: "Wey" });
  return { rig, bind, handoffs, told, media, mailed };
}
const boundMsgs = () => rig!.log.read({ stream: "channel", kinds: ["bridge_msg"], limit: 200 }).map((e) => e.body as Bodies["bridge_msg"]).filter((b) => b.binding);
const envOf = (text: string) => JSON.parse(/```json\n([\s\S]*)\n```/.exec(text)![1]!);
/** Every attachment carries something its task can open, or why it can't: never neither. */
const neverBare = (atts: { ref?: string; media?: string; unread?: string }[]) => {
  for (const a of atts) expect(!!(a.media || a.ref) !== !!a.unread).toBe(true);
};

test("a picture with Mem files unavailable: kept in the home's media store and handed to the task as a picture, said plainly", async () => {
  const { rig, handoffs, told, media } = setup();
  await rig.linked("slack");
  const root = rig.sl.fileInChannel("UCOL00001", "<@UBOT> this job failed", { id: "F0SHOT001", name: SHOT, bytes: png() }, CLAIM);
  const b = await waitFor(() => boundMsgs()[0]);
  const att = envOf(b.text).attachments;
  neverBare(att);
  expect(att).toHaveLength(1);
  expect(att[0]).toMatchObject({ name: SHOT, type: "image/png" });
  // The task gets it as a person's own picture: a media ref the runner hands over as image input.
  expect(b.media).toHaveLength(1);
  expect(b.media![0]!.id.slice(0, 12)).toBe(att[0].media);
  expect(existsSync(media.path(b.media![0]!.id)!)).toBe(true);
  expect(b.text.split("\n")[0]).toContain(`(a picture is attached: ${SHOT}, picture ${att[0].media}; it comes with this message: look at it)`);

  // A follow-up in the thread with a picture goes into the task with it.
  handoffs.claim(b.messageId, "t_rel");
  rig.sl.fileInChannel("UCOL00001", "and this one", { id: "F0SHOT002", name: "second.png", bytes: png().fill(7, 30) }, CLAIM, { thread_ts: root });
  await waitFor(() => told.length === 1);
  expect(told[0]!.taskId).toBe("t_rel");
  expect(told[0]!.media).toHaveLength(1);
  expect(told[0]!.media![0]!.type).toBe("image/png");
  neverBare(envOf(told[0]!.text).attachments);
  expect(told[0]!.text.split("\n")[0]).toContain("(a picture is attached: second.png");
});

test("Mem's save failing changes nothing for the task: the picture is still kept and handed over", async () => {
  const { rig } = setup({ mem: "fail" });
  await rig.linked("slack");
  rig.sl.fileInChannel("UCOL00001", "<@UBOT> look", { id: "F0SHOT001", name: SHOT, bytes: png() }, CLAIM);
  const b = await waitFor(() => boundMsgs()[0]);
  const att = envOf(b.text).attachments;
  neverBare(att);
  expect(att[0].ref).toBeUndefined();
  expect(att[0].media).toHaveLength(12);
  expect(b.media).toHaveLength(1);
});

test("with Mem too, its reference is an extra beside the media", async () => {
  const { rig } = setup({ mem: "ok" });
  await rig.linked("slack");
  rig.sl.fileInChannel("UCOL00001", "<@UBOT> the log", { id: "F0LOG0001", name: "job.log", bytes: new TextEncoder().encode("error: exit 1\n") }, CLAIM);
  const b = await waitFor(() => boundMsgs()[0]);
  const att = envOf(b.text).attachments;
  expect(att[0]).toMatchObject({ ref: "nowledgemem://artifact/job.log", name: "job.log" });
  expect(att[0].media).toHaveLength(12);
  // A file (not a picture) is said as one; the runner's files line names where to read it.
  expect(b.text.split("\n")[0]).toContain(`(a file is attached: job.log, file ${att[0].media}; where to read it comes with this message)`);
});

test("kept nowhere (the store fails, no Mem): unread with its reason, and the unread line said", async () => {
  const { rig } = setup({ store: "broken", mem: "fail" });
  await rig.linked("slack");
  rig.sl.fileInChannel("UCOL00001", "<@UBOT> look", { id: "F0SHOT001", name: SHOT, bytes: png() }, CLAIM);
  const b = await waitFor(() => boundMsgs()[0]);
  expect(envOf(b.text).attachments).toEqual([{ name: SHOT, unread: "not_saved" }]);
  expect(b.media).toBeUndefined();
  expect(b.text.split("\n")[0]).toContain(`(couldn't read the attachment ${SHOT}; ask in the thread for it another way)`);
});

test("too large: unread too_large, never fetched", async () => {
  const { rig } = setup();
  await rig.linked("slack");
  rig.sl.event({ type: "message", subtype: "file_share", channel: CLAIM, channel_type: "channel", user: "UCOL00001", text: "<@UBOT> the dump", ts: "1700000999.000100", files: [{ id: "F0BIG0001", name: "core.dump", size: 30 * 1024 * 1024, url_private: "http://127.0.0.1:1/never" }] });
  const b = await waitFor(() => boundMsgs()[0]);
  expect(envOf(b.text).attachments).toEqual([{ name: "core.dump", unread: "too_large" }]);
  expect(b.text.split("\n")[0]).toContain("couldn't read the attachment core.dump");
});

test("an Auto on another runtime: only Mem's reference can travel in its mail; without one the file is unread", async () => {
  const { rig, mailed } = setup({ remote: true });
  await rig.linked("slack");
  rig.sl.fileInChannel("UCOL00001", "<@UBOT> look", { id: "F0SHOT001", name: SHOT, bytes: png() }, CLAIM);
  await waitFor(() => mailed[0]);
  expect(envOf(mailed[0]!).attachments).toEqual([{ name: SHOT, unread: "not_saved" }]);
});

test("an Auto on another runtime with Mem: its mail carries Mem's reference, never a home media id", async () => {
  const { rig, mailed } = setup({ remote: true, mem: "ok" });
  await rig.linked("slack");
  rig.sl.fileInChannel("UCOL00001", "<@UBOT> look", { id: "F0SHOT001", name: SHOT, bytes: png() }, CLAIM);
  await waitFor(() => mailed[0]);
  expect(envOf(mailed[0]!).attachments).toEqual([{ ref: `nowledgemem://artifact/${SHOT}`, name: SHOT }]);
});
