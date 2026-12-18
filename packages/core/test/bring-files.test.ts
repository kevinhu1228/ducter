// D1021: 拿文件 / Bring files, through the real core (a task's bring_files, decisions, the Log,
// the clients' socket) over fake computers: the person's Mac holds a skill folder (with a .env in
// it) and a git bundle; the task runs on haswell; hel is the home. The incident it comes from
// (2026-12-14): a task on haswell asked the person "which trusted read-only shared path can haswell
// use to get the skill, the hand-over files and the #8182 git bundle from the Mac? SSH can't verify
// the host", and two rounds later had still brought nothing.
import { afterEach, beforeEach, describe, expect, test } from "bun:test";
import { spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { Bodies, ServerFrame } from "@ducter/protocol";
import type { MediaRef } from "@ducter/protocol/src/media.ts";
import { bringLook, bringPack } from "@ducter/runner/src/bring-files.ts";
import { startCore, type Core } from "../src/core.ts";
import { plainShape } from "../src/decisions.ts";
import { cardPolicy } from "../src/channels/hub.ts";
import { tempDir } from "./helpers.ts";

let core: Core;
let td: ReturnType<typeof tempDir>;
let mac: string;
let frames: ServerFrame[];
let sockets: WebSocket[];
let sends: { taskId: string; text: string; from?: string; media?: MediaRef[] }[];
let wire: { device: string; op: string }[];

/** The Mac's home folder: a skill with a key file inside it, a bundle, and an ssh key. */
function macHome(): string {
  const h = mkdtempSync(join(tmpdir(), "ducter-bring-mac-"));
  mkdirSync(join(h, "skills/cycle-maintenance/references"), { recursive: true });
  writeFileSync(join(h, "skills/cycle-maintenance/SKILL.md"), "# Cycle maintenance\n");
  writeFileSync(join(h, "skills/cycle-maintenance/references/handover.md"), "the hand-over\n");
  writeFileSync(join(h, "skills/cycle-maintenance/.env"), "TOKEN=not-a-real-one\n");
  mkdirSync(join(h, "work"), { recursive: true });
  writeFileSync(join(h, "work/8182.bundle"), "PACK".repeat(100));
  mkdirSync(join(h, ".ssh"), { recursive: true });
  writeFileSync(join(h, ".ssh/id_ed25519"), "not a key");
  return h;
}

const start = () => {
  const workers = [
    { id: "w1", name: "MacBook Pro M3", online: true },
    { id: "w2", name: "haswell", online: true },
    { id: "w3", name: "old-mini", online: true },
    { id: "w4", name: "travel-air", online: false },
  ];
  core = startCore({
    dataDir: td.dir,
    port: 0,
    push: false,
    browser: false,
    newTaskComputers: { homeName: () => "hel", nameOf: (d: string) => workers.find((w) => w.id === d)?.name, workers: () => workers, folderInfo: async () => ({ exists: false }) } as never,
    async bringCall(device, op, args) {
      wire.push({ device, op });
      if (device === "w3") throw new Error(`unknown op ${op}`);
      if (device === "w4") throw Object.assign(new Error("travel-air is not connected"), { offline: true });
      if (device !== "w1") throw new Error("nothing there");
      const a = args as { paths?: string[]; path?: string };
      if (op === "files_look") return { looks: (a.paths ?? []).map((p) => bringLook(p, { home: mac })) };
      if (op === "files_pack") {
        const f = bringPack(String(a.path), { home: mac });
        return { name: f.name, data: Buffer.from(f.bytes).toString("base64") };
      }
      throw new Error(`unknown op ${op}`);
    },
  });
  core.setRunner({ send: async (taskId: string, text: string, _mode?: string, from?: string, _c?: string, media?: MediaRef[]) => void sends.push({ taskId, text, ...(from ? { from } : {}), ...(media ? { media } : {}) }) } as never);
};
const openTask = (taskId: string, title: string, device?: string) =>
  core.log.append({ stream: `task:${taskId}`, origin: "partner", kind: "task_open", body: { taskId, title, project: "", place: { kind: "none", ...(device ? { device } : {}) } as never, harness: "codex", brief: "Carry on the Mem maintenance on haswell." } });
const bring = (taskId: string, args: object) => core.mcp.call({ role: "task", taskId }, "bring_files", args) as Promise<string>;
const cards = () => core.log.read({ fromSeq: 0, limit: 10_000, kinds: ["decision"] }).map((e) => e.body as Bodies["decision"]).filter((d) => d.bring);
const resolutions = () => core.log.read({ fromSeq: 0, limit: 10_000, kinds: ["decision_resolved"] }).map((e) => e.body as Bodies["decision_resolved"]);
const until = async (pred: () => boolean, ms = 5000) => {
  for (const end = Date.now() + ms; Date.now() < end; ) {
    if (pred()) return;
    await Bun.sleep(10);
  }
  throw new Error("timed out");
};
async function socket() {
  const ws = new WebSocket(core.url);
  sockets.push(ws);
  ws.onmessage = (m) => frames.push(JSON.parse(String(m.data)));
  await new Promise((r) => (ws.onopen = r));
  ws.send(JSON.stringify({ t: "hello" }));
  return (f: object) => ws.send(JSON.stringify(f));
}

beforeEach(() => {
  td = tempDir();
  mac = macHome();
  frames = [];
  sockets = [];
  sends = [];
  wire = [];
});
afterEach(async () => {
  for (const s of sockets) s.close();
  await core?.stop();
  td.cleanup();
  rmSync(mac, { recursive: true, force: true });
});

describe("拿文件 / Bring files", () => {
  test("the incident: a task on haswell brings a skill folder and a git bundle from the Mac on one Go; keys stay behind", async () => {
    start();
    openTask("t1", "12月14日的 Mem Vault/App 持续维护", "w2");
    expect(core.mcp.listed({ role: "task", taskId: "t1" })).toContain("bring_files");
    const said = await bring("t1", { from: "MacBook Pro M3", paths: ["~/skills/cycle-maintenance", "~/work/8182.bundle", "~/.ssh/id_ed25519"], why: "carry on the maintenance here" });
    expect(said).toContain("Asked the person on a card");
    expect(said).toContain("Not asked: ~/.ssh/id_ed25519 (never brought");
    const d = cards()[0]!;
    expect(d.taskId).toBe("t1");
    expect(d.bring!.from).toEqual({ device: "w1", name: "MacBook Pro M3" });
    expect(d.bring!.to).toEqual({ device: "w2", name: "haswell" });
    expect(d.bring!.items.map((i) => [i.name, i.kind, i.files])).toEqual([
      ["cycle-maintenance.tar", "dir", 2],
      ["8182.bundle", "file", undefined],
    ]);
    // Only the person's own tap: no countdown, no stand-in, never answered by words.
    expect(d.defaultOption).toBe("hold");
    expect([d.goLabel, d.holdLabel]).toEqual(["Bring them", "Not now"]);
    expect(d.defaultAt).toBeUndefined();
    expect(plainShape(d)).toBe(false);
    expect(cardPolicy(d)).toBe("buttons");
    expect(core.tasks.get("t1")?.attention).toBe("needs_you");
    core.decisions.answeredByMessage("t1", "好的", "user");
    expect(resolutions()).toHaveLength(0);
    // A second call while the card waits doesn't make another.
    expect(await bring("t1", { from: "MacBook Pro M3", paths: ["~/work/8182.bundle"] })).toContain("card open already");
    expect(cards()).toHaveLength(1);

    const send = await socket();
    send({ t: "decide", decisionId: d.decisionId, option: "go" });
    await until(() => sends.length > 0);
    expect(resolutions()[0]).toMatchObject({ decisionId: d.decisionId, option: "go" });
    const msg = sends[0]!;
    expect(msg.taskId).toBe("t1");
    expect(msg.from).toBe("ducter");
    expect(msg.text).toContain("brought these from MacBook Pro M3");
    expect(msg.text).toContain("tar -xf");
    expect(msg.media!.map((m) => m.name)).toEqual(["cycle-maintenance.tar", "8182.bundle"]);
    expect(wire.filter((w) => w.op === "files_pack").map((w) => w.device)).toEqual(["w1", "w1"]);
  });

  test("Not now tells the task to go on without them; nothing is read", async () => {
    start();
    openTask("t1", "Maintenance", "w2");
    await bring("t1", { from: "MacBook Pro M3", paths: ["~/work/8182.bundle"] });
    const d = cards()[0]!;
    const send = await socket();
    send({ t: "decide", decisionId: d.decisionId, option: "hold" });
    await until(() => resolutions().length > 0);
    expect(resolutions()[0]!.option).toBe("hold");
    expect(wire.some((w) => w.op === "files_pack")).toBe(false);
    expect(sends.filter((s) => s.media)).toHaveLength(0);
  });

  test("a Go on any other path than the card's own is refused", async () => {
    start();
    openTask("t1", "Maintenance", "w2");
    await bring("t1", { from: "MacBook Pro M3", paths: ["~/work/8182.bundle"] });
    expect(() => core.decisions.decide(cards()[0]!.decisionId, "go")).toThrow("answered on the card itself");
  });

  test("where it can't: the same computer, a name that isn't one, nothing there, offline, an older Ducter", async () => {
    start();
    openTask("t1", "Maintenance", "w1");
    expect(await bring("t1", { from: "macbook", paths: ["~/work/8182.bundle"] })).toContain("on this computer already");
    openTask("t2", "Maintenance", "w2");
    const unknown = await bring("t2", { from: "the office iMac", paths: ["/x"] });
    expect(unknown).toContain("isn't one of the person's computers");
    expect(unknown).toContain("hel, MacBook Pro M3, haswell");
    expect(await bring("t2", { from: "MacBook Pro M3", paths: ["~/nope.md", "relative/path"] })).toContain("Nothing to bring");
    expect(await bring("t2", { from: "travel-air", paths: ["/x"] })).toContain("isn't connected to Ducter right now");
    expect(await bring("t2", { from: "old-mini", paths: ["/x"] })).toContain("too old to bring files");
    expect(cards()).toHaveLength(0);
  });
});

describe("拿文件 on the computer that has them", () => {
  test("never: keys, sign-ins, the agents' and Ducter's own folders, a whole home", () => {
    const h = mac;
    for (const p of ["~/.ssh/id_ed25519", "~/.ducter/ducter.db", "~/.codex", "~/.claude/settings.json", "~/skills/cycle-maintenance/.env", "~", "/"]) {
      const l = bringLook(p, { home: h });
      expect(l.ok, p).toBe(false);
    }
    expect(bringLook("~/work/8182.bundle", { home: h })).toMatchObject({ ok: true, item: { name: "8182.bundle", kind: "file", bytes: 400 } });
  });

  test("a folder goes as a tar of what may go: its own name at the top, the .env left out", () => {
    const f = bringPack(join(mac, "skills/cycle-maintenance"), { home: mac });
    expect(f.name).toBe("cycle-maintenance.tar");
    const out = mkdtempSync(join(tmpdir(), "ducter-bring-out-"));
    try {
      writeFileSync(join(out, "x.tar"), f.bytes);
      const r = spawnSync("tar", ["-tf", join(out, "x.tar")], { encoding: "utf8" });
      const names = r.stdout.split("\n").filter(Boolean).sort();
      expect(names).toEqual(["cycle-maintenance/SKILL.md", "cycle-maintenance/references/handover.md"]);
    } finally {
      rmSync(out, { recursive: true, force: true });
    }
  });
});
