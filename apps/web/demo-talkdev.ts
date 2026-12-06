// A demo core for D-PENDING-TALKDEV: a device's own setting said in the chat (the interface
// language, an opened task's density, reading aloud). The stand-in partner answers a message by
// calling the partner's own verb (core.settingTalk.change, the write setting_change makes) for each,
// then one line, so the page the words were sent from changes itself and its lines offer Undo.
// An earlier exchange, said from "another device", leaves lines that offer the tap.
//   DUCTER_PORT=7983 DUCTER_DATA_DIR=$(mktemp -d) DEMO_LANG=zh bun apps/web/demo-talkdev.ts
import type { Bodies } from "@ducter/protocol";
import { startCore, stubRunner } from "./demo-core.ts";
import { noOo } from "./demo-oo.ts";

const zh = (process.env.DEMO_LANG ?? "zh") === "zh";
const core = startCore({ ooSource: noOo, persona: { id: "default", name: zh ? "小鸭" : "Duckie", identity: "" }, hostname: process.env.DUCTER_HOST || "127.0.0.1" });
core.setRunner(stubRunner(core));
core.settings.set({ language: zh ? "zh" : "en" });
const log = core.log;
const other = zh ? "en" : "zh";

// Said from another device a while ago (a clientId this page never made): each line offers the tap.
const u0 = log.append({ stream: "channel", origin: "user", kind: "user_msg", body: { text: zh ? "打开的任务紧凑一点，别读出来了" : "Make opened tasks compact, and stop reading replies aloud", clientId: "p1-elsewhere-1" } });
core.settingTalk.change({ id: "density", value: "compact", replyTo: u0.seq });
core.settingTalk.change({ id: "readback", value: "off", replyTo: u0.seq });
log.append({ stream: "channel", origin: "partner", kind: "ai_msg", body: { text: zh ? "那台改好了。这两样每台设备各自设，想这台也一样就点下面。" : "Done on that one. Each device keeps these, so tap below to do the same here.", replyTo: u0.seq } });

// The stand-in partner: the person's words from this page change this page's own settings.
core.setPartner({
  onTrigger(e) {
    if (e.kind !== "user_msg" || e.origin !== "user") return;
    const b = e.body as Bodies["user_msg"];
    if (!b.text || b.clientId === "p1-elsewhere-1") return; // the other device's words are answered above
    setTimeout(() => {
      core.settingTalk.change({ id: "uilang", value: other, replyTo: e.seq });
      core.settingTalk.change({ id: "density", value: "compact", replyTo: e.seq });
      core.settingTalk.change({ id: "readback", value: "on", replyTo: e.seq });
      log.append({ stream: "channel", origin: "partner", kind: "ai_msg", body: { text: zh ? "好，这台换成英文、紧凑了；你用语音说的时候，我把回复念给你听。" : "Done: this one is in Chinese and compact now, and I'll read replies aloud when you talk.", replyTo: e.seq } });
    }, 500);
  },
});
console.log("READY");
