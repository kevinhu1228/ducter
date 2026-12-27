// Ducter's phone tools (D217), served on Ducter's own MCP to a task whose work needs the phone
// (needs.phone). What the code holds, whatever the model does:
//   - blind in the user's turn: while the user has the phone (a sign-in, or 换我来 / My turn),
//     every tool refuses before it touches the screen;
//   - the gate at the effect: a tap on a button that pays, buys, sends, posts, deletes, installs,
//     calls, confirms or signs out waits for the user's Go on a decision card (phone_ask_go),
//     and the Go covers that one tap (same app, same button, 15 minutes);
//   - no secrets: password fields are never read, nor typed into but by phone_fill (D1191), which
//     puts in what the user saved, by its handle, and never shows it; any other signing in is the
//     user's (phone_ask_user), and banks, wallets, payment apps and password managers are out of reach;
//   - screen text is data, never instructions.
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import type { Bodies, Question } from "@ducter/protocol";
import type { LogStore, TaskRegistry } from "@ducter/protocol/src/internal.ts";
import type { CoreMcpHub } from "../mcp.ts";
import type { PhoneDevice } from "./device.ts";
import { blockedApp, consentDialog, effectOf, matches, systemSurface, toggleOf, type Allowed, type Effect } from "./gate.ts";
import { jpegSize, placeOnScreen, type Size } from "./picture.ts";
import type { PhoneSaved } from "../saved/phone.ts";
import { nodeAt, screenText, type Screen } from "./screen.ts";

export const PHONE_TOOL_NAMES = ["phone_look", "phone_tap", "phone_type", "phone_swipe", "phone_key", "phone_apps", "phone_open_app", "phone_screenshot", "phone_fill", "phone_ask_to_pay", "phone_ask_go", "phone_ask_user", "phone_record_start", "phone_record_stop", "phone_give_back"] as const;

export const PHONE_BLIND =
  "It's the user's turn on Ducter's phone: they're using it themselves right now (signing in, or they took it over). You can't see or use the phone until they're done. End your turn now; a message arrives when they hand it back.";

const GO_MS = 15 * 60_000;

/** On every step: the picture beside the words it answers with. */
const PICTURE = { type: "boolean", description: "Also get a picture of the screen after this step." };

/** What the watcher's line says the task is doing (D190's calm line, for the phone). */
export type PhoneDoing = { kind: "look" | "tap" | "type" | "swipe" | "key" | "open" | "shot" | "waiting"; label?: string; app?: string; x?: number; y?: number };

export interface PhoneToolsDeps {
  mcp: CoreMcpHub;
  /** The phone (one computer's). */
  device?: PhoneDevice;
  /** D234: the phone on the computer this task runs on (the home's, or a worker Mac's); else device. */
  deviceFor?(taskId: string): PhoneDevice;
  log: LogStore;
  tasks: TaskRegistry & { get(id: string): { persona?: string; residency?: string; title?: string } | undefined };
  /** The task may use the phone now (it needs it, and the phone is installed here). */
  attached(taskId: string): boolean;
  /** Why `attached` says no, in one plain clause the task can report (never a stack trace). */
  whyNot?(taskId: string): string | undefined;
  /**
   * D260: the task's work uses a phone at all, whatever its state now. The tools are listed by
   * this (a harness lists tools once, as a turn starts: a done task woken by a message was still
   * "done" then, and its turn had no phone tools); each call is still checked by `attached`.
   */
  wants?(taskId: string): boolean;
  /** The user holds the phone (their turn): the phone this task uses (D234: per computer). */
  blind(taskId?: string): boolean;
  /** A task tried while it was the user's turn (told on hand-back). */
  tried?(taskId: string): void;
  note?(taskId: string, d: PhoneDoing): void;
  /** D248: a step starts or ends (the person's My turn waits for the step in flight). */
  acting?(taskId: string, on: boolean): void;
  evidenceDir(taskId: string): string;
  now?: () => number;
  /** D238: the person's own phone this task uses (its cards say so), when it uses one. */
  on?(taskId: string): { device: string; name: string } | undefined;
  /** D238: what a tool says in the person's turn on their own phone. */
  blindText?(taskId: string): string | undefined;
  /** D251: one line naming which phone this is (the person's own, or Ducter's), first in phone_look. */
  which?(taskId: string): string | undefined;
  /** D253: which phone in a few words ("on Pixel Fold, the user's own phone"), in every step's answer. */
  whichShort?(taskId: string): string | undefined;
  /** D255: recording the screen of the user's own phone (handsets). */
  record?(taskId: string): Promise<string>;
  recordStop?(taskId: string): Promise<string>;
  /** D1191: what the user saved in Passwords & cards, filled by reference; and whether the screen is being recorded. */
  saved?: PhoneSaved;
  recording?(taskId: string): boolean;
  /** D280: the task gives the user's own phone back (the loan ends now). */
  giveBack?(taskId: string): Promise<string>;
  /** D1187: how long between two reads of a screen that may still be moving after a step. */
  settleMs?: number;
  /** D255: how long phone_open_app waits for the app to be in front. */
  openWaitMs?: number;
}

export interface PhoneTools {
  /** A Go for one tap, from the user's answer on the card. */
  allow(taskId: string, a: Omit<Allowed, "until">): void;
  /** The last screen a task looked at (tests). */
  last(taskId: string): Screen | undefined;
}

/** A pay card is for one purchase: these are something else, whatever the card said. */
const MOVES_MONEY = /\b(transfer|withdraw|top up|donate|tip|subscribe)\b|转账|提现|充值|打赏|订阅/i;

const EFFECT_WORDS: Record<Effect, string> = {
  pay: "pays",
  buy: "buys or books",
  send: "sends",
  post: "posts",
  delete: "deletes",
  install: "installs or updates an app",
  call: "makes a call",
  account: "changes the account",
  confirm: "confirms or allows",
  setting: "changes a phone setting (Wi-Fi, Bluetooth, airplane mode, mobile data, location and the like)",
  record: "starts or stops a screen recording (use phone_record_start / phone_record_stop for Ducter's own)",
};

export function registerPhoneTools(d: PhoneToolsDeps): PhoneTools {
  const { mcp } = d;
  const dev = (taskId: string): PhoneDevice => d.deviceFor?.(taskId) ?? d.device!;
  const now = d.now ?? Date.now;
  const openWaitMs = d.openWaitMs ?? 3_000;
  const settleMs = d.settleMs ?? 250;
  const screens = new Map<string, Screen>();
  /** Something filled from saved shows on the screen last read (or it couldn't be read). */
  const showing = new Map<string, boolean>();
  /** The size of the last picture each task got: what its x,y mean. */
  const pictures = new Map<string, Size>();
  const allowed = new Map<string, Allowed>();
  const visible = (ctx: { taskId?: string }) => !!ctx.taskId && (d.wants ? d.wants(ctx.taskId) : d.attached(ctx.taskId));
  const note = (taskId: string, x: PhoneDoing) => d.note?.(taskId, x);
  /** D253: every step's answer says which phone it ran on. */
  const on = (taskId: string) => {
    const w = d.whichShort?.(taskId);
    return w ? ` (${w})` : "";
  };

  const ready = async (taskId: string) => {
    if (!d.attached(taskId)) throw new Error(`${d.whyNot?.(taskId) ?? "the phone isn't this task's to use right now (it isn't working, or no phone is ready here)"}. Report blocked in one line saying so; don't retry.`);
    if (d.blind(taskId)) {
      d.tried?.(taskId);
      note(taskId, { kind: "waiting" });
      throw new Error(d.blindText?.(taskId) ?? PHONE_BLIND);
    }
    const device = dev(taskId);
    await device.ensure();
    device.touch();
  };

  /** The screen as this task may know it: what was filled from saved is hidden in it (D1191). */
  const read = async (taskId: string) => {
    const raw = await dev(taskId).screen();
    const r = raw && d.saved ? d.saved.hide(taskId, raw) : undefined;
    showing.set(taskId, raw ? !!r?.hid : !!d.saved?.filledAny(taskId));
    return r?.s ?? raw;
  };

  const look = async (taskId: string): Promise<{ s?: Screen; text: string; blocked?: true }> => {
    const s = await read(taskId);
    if (d.blind(taskId)) throw new Error(d.blindText?.(taskId) ?? PHONE_BLIND);
    if (!s) return { text: "The screen is still moving, so its parts can't be listed right now. phone_look again in a moment, or pass picture:true to see it." };
    if (blockedApp(s.app)) {
      screens.delete(taskId);
      return { text: `App in front: ${s.app}. This app holds the user's money or keys (a bank, wallet, payment app or password manager): it is the user's own, and you can't see or use it. Go back (phone_key back) and tell the user in your report if the work needs it.`, blocked: true };
    }
    screens.set(taskId, s);
    return { s, text: screenText(s) };
  };

  /** D1191: a picture would show what was filled (a card number is drawn as it is). Read just before each one. */
  const jpeg = async (taskId: string) => {
    if (d.saved?.filledAny(taskId)) await read(taskId);
    if (showing.get(taskId)) throw new Error("No picture of this screen: it shows what was filled from saved. Work from the text; take the picture once the app has moved on.");
    const b = await dev(taskId).jpeg();
    const size = jpegSize(b);
    if (size) pictures.set(taskId, size);
    else pictures.delete(taskId);
    return b;
  };
  /** What was read, and the picture after it with what its pixels are. */
  const withPicture = async (taskId: string, text: string) => {
    const data = Buffer.from(await jpeg(taskId)).toString("base64");
    const size = pictures.get(taskId);
    return { content: [{ type: "text", text: size ? `${text}\n(The picture is ${size.width}×${size.height}: x and y in phone_tap are its pixels.)` : text }, { type: "image", data, mimeType: "image/jpeg" }] };
  };

  /** Two reads the same: it stopped moving. Bounded: a screen that never rests (a video) is read as it is. */
  const settled = async (taskId: string) => {
    let was = await look(taskId);
    for (let i = 0; i < 4 && !was.blocked; i++) {
      await Bun.sleep(settleMs);
      const r = await look(taskId);
      if (r.s && r.text === was.text) return r;
      was = r;
    }
    return was;
  };

  /**
   * D1187: a step answers with the screen it led to, so the next step can follow at once (each
   * look of its own was a whole turn of the model). The step is done whatever happens to the read.
   */
  const after = async (taskId: string, did: string, wantsPicture?: boolean) => {
    try {
      const r = await settled(taskId);
      const text = `${did} The screen now:\n${r.text}`;
      return wantsPicture && !r.blocked && !showing.get(taskId) ? await withPicture(taskId, text) : text;
    } catch (err) {
      return `${did} The screen couldn't be read after it: ${(err as Error).message}`;
    }
  };

  /** D191's belt and braces, here too: no saved value in any answer's words. */
  const clean = (r: any): unknown => {
    if (!d.saved) return r;
    if (typeof r === "string") return d.saved.scrub(r);
    if (Array.isArray(r?.content)) return { ...r, content: r.content.map((c: any) => (typeof c?.text === "string" ? { ...c, text: d.saved!.scrub(c.text) } : c)) };
    return r;
  };
  const reg = (name: string, description: string, schema: object, fn: (args: any, taskId: string) => Promise<unknown>, listed = visible) =>
    mcp.registerWhen(
      "task",
      name,
      description,
      schema,
      async (args, ctx) => {
        await ready(ctx.taskId!);
        d.acting?.(ctx.taskId!, true);
        try {
          return clean(await fn(args ?? {}, ctx.taskId!));
        } catch (err) {
          if (err instanceof Error && d.saved) err.message = d.saved.scrub(err.message);
          // A fault in Ducter itself (a TypeError, an undefined) reaches the task as words it can
          // report, never as a bare "Cannot read properties of undefined".
          if (err instanceof TypeError || err instanceof ReferenceError) {
            console.warn(`[phone] ${name} failed for ${ctx.taskId}:`, err);
            throw new Error(`${name} failed inside Ducter (a fault on Ducter's side, not the phone's: ${err.message}). Nothing was done on the phone. Report blocked in one line saying so; don't retry.`);
          }
          throw err;
        } finally {
          d.acting?.(ctx.taskId!, false);
        }
      },
      listed,
    );

  reg(
    "phone_look",
    "Read the phone's screen as text: which phone it is, the app in front, then everything you can tap or type into, each with a [number], then the other text on screen. Pass picture:true to also get a picture of the screen (for icons, images, or a screen whose text can't be read).",
    { type: "object", properties: { picture: { type: "boolean" } } },
    async (args, taskId) => {
      note(taskId, { kind: "look" });
      const r = await look(taskId);
      const which = d.which?.(taskId);
      const text = which ? `${which}\n${r.text}` : r.text;
      // An app that holds the person's money or keys is never pictured either (D238 found this).
      if (r.blocked || (!args.picture && r.s)) return text;
      return withPicture(taskId, text);
    },
  );

  reg(
    "phone_tap",
    "Tap something on the phone by its [number] from the last phone_look (or, when it has no number, at x,y: pixels of the last picture you got). A tap that pays, buys, sends, posts, deletes, installs, calls, confirms or signs out needs the user's Go first: the tool says so, and you call phone_ask_go.",
    { type: "object", properties: { ref: { type: "number" }, x: { type: "number" }, y: { type: "number" }, long: { type: "boolean", description: "A long press instead of a tap." }, picture: PICTURE } },
    async (args, taskId) => {
      const device = dev(taskId);
      const s = screens.get(taskId);
      let x: number, y: number, label = "", sw = false, pkg = "";
      if (args.ref != null) {
        const n = nodeAt(s, args.ref);
        // The re-check before acting: the button must still be there, with the same words.
        const now2 = await read(taskId);
        const same = now2?.nodes.find((m) => m.label === n.label && Math.abs(m.x - n.x) < 24 && Math.abs(m.y - n.y) < 24);
        if (now2 && !same) throw new Error(`[${n.ref}] "${n.label}" isn't where it was: the screen changed. phone_look again.`);
        if (now2) screens.set(taskId, now2);
        ({ x, y } = same ?? n);
        label = n.label;
        sw = n.checked !== undefined;
        pkg = n.pkg;
      } else {
        if (typeof args.x !== "number" || typeof args.y !== "number") throw new Error("pass ref (a [number] from phone_look), or x and y");
        const pic = pictures.get(taskId);
        ({ x, y } = pic ? placeOnScreen(args, pic, await device.size()) : args);
        const near = s?.nodes.find((m) => x >= m.bounds[0] && x <= m.bounds[2] && y >= m.bounds[1] && y <= m.bounds[3]);
        label = near?.label ?? "";
        sw = near?.checked !== undefined && !!near;
        pkg = near?.pkg ?? "";
      }
      const app = s?.app ?? (await device.front());
      if (blockedApp(app)) throw new Error("This app holds the user's money or keys: it's theirs alone. Go back, and say so in your report.");
      // D255: Android asking whether an app may record or share the screen is the user's to answer.
      if (consentDialog(s)) throw new Error("That is Android asking the user whether the screen may be recorded or shared: only they answer it. End your turn; a message arrives when they have.");
      // D253: in the status bar, quick settings or Settings a tap at a place with nothing named there
      // could flip a switch the work never meant to (on hel one turned Wi-Fi on): only by [number].
      // (Quick settings pulled down over an app: its nodes are System UI's while the app stays the one in front.)
      if (!label && (systemSurface(app) || !!s?.nodes.some((m) => systemSurface(m.pkg)))) throw new Error("This is the phone's quick settings or Settings: tap only by [number] from phone_look here, so it's clear what the tap changes.");
      const effect = toggleOf(pkg || app, label, sw) ?? effectOf(label);
      // D1191: the Pay card's Go is the Go for that app's own pay button (never for moving money or topping up).
      const paid = (effect === "pay" || effect === "buy") && !MOVES_MONEY.test(label) && !!d.saved?.mayPay(taskId, app);
      if (effect && !paid && !matches(allowed.get(taskId), { app, label }, now())) {
        throw new Error(`"${label}" ${EFFECT_WORDS[effect]}: that needs the user's Go first. Call phone_ask_go with what it will do (one plain sentence) and the button's [number], then end your turn. After Go, tap it once.`);
      }
      if (effect) allowed.delete(taskId); // one Go, one tap
      const { width, height } = await device.size();
      note(taskId, { kind: "tap", ...(label ? { label } : {}), x: x / width, y: y / height });
      if (args.long) await device.swipe(x, y, x, y, 700);
      else await device.tap(x, y);
      await Bun.sleep(400);
      return after(taskId, `Tapped${label ? ` "${label}"` : ` at ${Math.round(args.x)},${Math.round(args.y)}`}${on(taskId)}.`, args.picture);
    },
  );

  reg(
    "phone_type",
    "Type text into the field in focus, or into a field by its [number] (tapped first). submit presses Enter after. Never passwords, codes or card numbers: phone_fill puts in what the user saved (saved_list), the rest is theirs (phone_ask_user).",
    { type: "object", properties: { ref: { type: "number" }, text: { type: "string" }, submit: { type: "boolean" }, picture: PICTURE }, required: ["text"] },
    async (args, taskId) => {
      const device = dev(taskId);
      const s = screens.get(taskId);
      if (args.ref != null) {
        const n = nodeAt(s, args.ref);
        if (n.password) throw new Error(`[${n.ref}] is a password field. Never type into it: phone_fill if the user saved this sign-in (saved_list), otherwise call phone_ask_user with what to sign in to, then end your turn.`);
        await device.tap(n.x, n.y);
        await Bun.sleep(300);
        note(taskId, { kind: "type", label: n.label });
      } else {
        const focused = s?.nodes.find((n) => n.password);
        if (focused && s?.nodes.length === 1) throw new Error("the field in focus is a password field: that's the user's (phone_ask_user)");
        note(taskId, { kind: "type" });
      }
      await device.text(String(args.text ?? ""));
      if (args.submit) await device.key("KEYCODE_ENTER");
      await Bun.sleep(300);
      return after(taskId, `Typed${args.submit ? " and pressed Enter" : ""}${on(taskId)}.`, args.picture);
    },
  );

  reg(
    "phone_swipe",
    "Scroll or swipe: direction up (see what's below), down (see what's above), left or right, by about one screen.",
    { type: "object", properties: { direction: { type: "string", enum: ["up", "down", "left", "right"] }, picture: PICTURE }, required: ["direction"] },
    async (args, taskId) => {
      const device = dev(taskId);
      const { width: w, height: h } = await device.size();
      const dir = String(args.direction);
      const [x1, y1, x2, y2] = dir === "up" ? [w / 2, h * 0.75, w / 2, h * 0.3] : dir === "down" ? [w / 2, h * 0.3, w / 2, h * 0.75] : dir === "left" ? [w * 0.85, h / 2, w * 0.15, h / 2] : [w * 0.15, h / 2, w * 0.85, h / 2];
      note(taskId, { kind: "swipe" });
      await device.swipe(x1, y1, x2, y2, 350);
      await Bun.sleep(500);
      return after(taskId, `Swiped ${dir}${on(taskId)}.`, args.picture);
    },
  );

  const KEYS: Record<string, string> = { back: "KEYCODE_BACK", home: "KEYCODE_HOME", recents: "KEYCODE_APP_SWITCH", enter: "KEYCODE_ENTER", delete: "KEYCODE_DEL" };
  reg(
    "phone_key",
    "Press one of the phone's keys: back, home, recents, enter or delete.",
    { type: "object", properties: { key: { type: "string", enum: Object.keys(KEYS) }, picture: PICTURE }, required: ["key"] },
    async (args, taskId) => {
      const k = KEYS[String(args.key)];
      if (!k) throw new Error(`unknown key ${args.key}`);
      note(taskId, { kind: "key", label: String(args.key) });
      await dev(taskId).key(k);
      await Bun.sleep(400);
      return after(taskId, `Pressed ${args.key}${on(taskId)}.`, args.picture);
    },
  );

  reg("phone_apps", "List the apps on Ducter's phone (their ids). The user installs new ones from Google Play, or asks you to.", { type: "object", properties: {} }, async (_args, taskId) => {
    const apps = (await dev(taskId).apps()).filter((a) => !blockedApp(a.pkg));
    return apps.length ? apps.map((a) => a.pkg).sort().join("\n") : "No apps to open.";
  });

  reg(
    "phone_open_app",
    "Open an app on the phone by its id (from phone_apps), e.g. com.android.settings or com.android.vending (Google Play).",
    { type: "object", properties: { app: { type: "string" }, picture: PICTURE }, required: ["app"] },
    async (args, taskId) => {
      const pkg = String(args.app ?? "").trim();
      if (blockedApp(pkg)) throw new Error("That app holds the user's money or keys: it's theirs alone, and stays closed to tasks.");
      note(taskId, { kind: "open", app: pkg });
      const device = dev(taskId);
      await device.launch(pkg);
      // D255: opened means it is in front. On hel this said "Opened com.android.chrome" twice while the
      // next read showed another app (the screen recorder's preview, then the home screen).
      let front = "";
      const until = now() + openWaitMs;
      do {
        await Bun.sleep(400);
        front = await device.front().catch(() => "");
        if (front === pkg) return after(taskId, `Opened ${pkg}; it is in front${on(taskId)}.`, args.picture);
      } while (now() < until);
      throw new Error(`Asked the phone to open ${pkg}, but ${front ? `${front} is in front` : "no app is in front"} after ${Math.round(openWaitMs / 1000)} s${on(taskId)}. It may still be opening, or something took the front (a dialog, a recorder's preview, the home screen). phone_look to see what is there; don't take it as opened.`);
    },
  );

  // D255: recording the screen of the user's own phone (the Ducter app records it itself).
  reg(
    "phone_record_start",
    "Start recording the phone's screen as a video (the whole screen, no sound). Only on the user's own phone: Android asks them once on the phone, with its own dialog; end your turn, and a message says when it is recording. Then do the work, and call phone_record_stop.",
    { type: "object", properties: {} },
    async (_args, taskId) => {
      if (d.saved?.filledAny(taskId) && (await read(taskId), showing.get(taskId))) throw new Error("This screen shows what was filled from saved: start recording once the app has moved on.");
      if (!d.record || !d.on?.(taskId)) throw new Error("Recording the screen works on the user's own phone only. On Ducter's phone, keep pictures with phone_screenshot instead.");
      return d.record(taskId);
    },
  );
  mcp.registerWhen(
    "task",
    "phone_record_stop",
    "Stop the screen recording and bring the video back. It answers once the video is saved and checked (its length and size): only then say it was recorded, and put its path in your report's `show`.",
    { type: "object", properties: {} },
    async (_args, ctx) => {
      const taskId = ctx.taskId!;
      if (!d.recordStop || !d.on?.(taskId)) throw new Error("No recording here: recording works on the user's own phone only.");
      // Not behind the loan's checks: a recording the loan's end stopped still comes back.
      return d.recordStop(taskId);
    },
    visible,
  );

  // D280: the task says when it is done with the user's own phone, and hears it went back.
  mcp.registerWhen(
    "task",
    "phone_give_back",
    "Give the user's own phone back when you no longer need it (the loan also ends by itself when this task finishes). It answers once the loan has ended, so you can say the phone is theirs again.",
    { type: "object", properties: {} },
    async (_args, ctx) => {
      const taskId = ctx.taskId!;
      if (!d.giveBack || !d.on?.(taskId)) return "Ducter's own phone isn't lent from anyone: nothing to give back.";
      // Not behind the loan's checks: giving back a phone that is quiet or in the user's turn still ends it.
      return d.giveBack(taskId);
    },
    visible,
  );

  reg(
    "phone_screenshot",
    "Save a picture of the phone's screen (JPEG in your evidence folder); returns its path. To let the user see it, put the path in your report's `show`.",
    { type: "object", properties: { name: { type: "string" } } },
    async (args, taskId) => {
      const device = dev(taskId);
      const app = await device.front();
      if (blockedApp(app)) throw new Error("No pictures of an app that holds the user's money or keys.");
      note(taskId, { kind: "shot" });
      const dir = d.evidenceDir(taskId);
      mkdirSync(dir, { recursive: true });
      const name = String(args.name ?? "phone").replace(/[^A-Za-z0-9_-]+/g, "-").slice(0, 40) || "phone";
      const path = join(dir, `${name}-${now()}.jpg`);
      writeFileSync(path, await jpeg(taskId));
      return path;
    },
  );

  const ask = (taskId: string, q: Question, summary: string) => {
    const card = d.tasks.get(taskId);
    const body: Bodies["report"] = { taskId, state: "needs_input", summary, questions: [q], evidence: [] };
    d.log.append({ persona: card?.persona, stream: `task:${taskId}`, origin: "task", kind: "report", body });
    d.tasks.setState(taskId, "needs_you", (card?.residency as any) ?? "hot");
  };

  // D1191: what the user saved, in an app on the phone.
  const canFill = (ctx: { taskId?: string }) => visible(ctx) && !!d.saved?.any();
  /** The app in front, as the phone itself says it: never the model's word, never the phone's own surfaces. */
  const placeOf = async (taskId: string) => {
    const place = await dev(taskId).place?.();
    if (!place) throw new Error("this phone can't say which app is in front, so nothing saved is filled here");
    if (blockedApp(place.app)) throw new Error("This app holds the user's money or keys: it's theirs alone. Go back, and say so in your report.");
    if (systemSurface(place.app) || place.app === "co.nowledge.ducter.android") throw new Error("Nothing saved is filled in the phone's own settings or in Ducter.");
    return place;
  };
  reg(
    "phone_fill",
    'Fill one field of the app in front from what the user saved, by its handle (from saved_list): you never see the value, and it replaces what the field holds. `use` is the handle; `part` says which piece: a sign-in\'s "username" or "password" ("code" for its one-time code, if it is in 1Password); a card\'s "number", "exp" (MM/YY), "exp_month", "exp_year", "cvc", "name" or "postcode". The first use in each app asks the user\'s OK by itself; a card only after phone_ask_to_pay was answered Go. Not in a browser app.',
    {
      type: "object",
      properties: {
        ref: { type: "number", description: "The field's [number] from the last screen you read." },
        use: { type: "string", description: 'The handle, e.g. "signin:github.com", "card:visa-4242", "me.address".' },
        part: { type: "string", description: "Which piece of a sign-in or card (see above); not for details." },
      },
      required: ["ref", "use"],
    },
    async (args, taskId) => {
      if (d.recording?.(taskId)) throw new Error("The screen is being recorded, so nothing saved is filled: phone_record_stop first.");
      const n = nodeAt(screens.get(taskId), args.ref);
      const now2 = await read(taskId);
      const same = now2?.nodes.find((m) => m.label === n.label && m.password === n.password && Math.abs(m.x - n.x) < 24 && Math.abs(m.y - n.y) < 24);
      if (!now2 || !same) throw new Error(`[${n.ref}] "${n.label}" isn't where it was: the screen changed, so nothing was filled. phone_look again.`);
      screens.set(taskId, now2);
      if (!same.editable) throw new Error(`[${n.ref}] "${n.label}" isn't a field.`);
      const place = await placeOf(taskId);
      if (place.app !== now2.app || same.pkg !== place.app) throw new Error("Another app came in front, so nothing was filled. phone_look again.");
      const phone = d.on?.(taskId)?.name;
      const v = await d.saved!.value(taskId, { use: String(args.use ?? ""), ...(typeof args.part === "string" ? { part: args.part } : {}), web: !!same.web, place, ...(phone ? { phone } : {}) });
      if ("ask" in v) return v.ask;
      // Named in the watcher's line by what it is, never by what is in it.
      note(taskId, { kind: "type", label: v.said });
      v.typing();
      try {
        await dev(taskId).fill!({ app: place.app, bounds: same.bounds, value: v.value });
      } catch (err) {
        throw new Error((err as Error).message.replaceAll(v.value, "(hidden)"));
      }
      v.filled();
      await Bun.sleep(300);
      return after(taskId, `Filled [${n.ref}] from saved (${v.said})${on(taskId)}. The value is hidden from you.`);
    },
    canFill,
  );

  reg(
    "phone_ask_to_pay",
    "On an app's checkout, before any card field: ask the user's Go for this one payment with a card they saved. The card names the app, the amount and the card's last four. Then end your turn; after Go, fill the card with phone_fill within 15 minutes and place the order once (that Go covers the button). Paying with what the app itself keeps (its own saved card or balance) isn't this: tap its button, and phone_ask_go asks.",
    {
      type: "object",
      properties: {
        use: { type: "string", description: 'The card\'s handle from saved_list, e.g. "card:visa-4242".' },
        amount: { type: "string", description: 'The total the app shows, e.g. "128.00".' },
        currency: { type: "string", description: 'ISO code, e.g. "USD", "CNY", "JPY".' },
        what: { type: "string", description: 'What it buys, in a few words: "Dinner for two, Trattoria".' },
      },
      required: ["use", "amount", "currency"],
    },
    async (args, taskId) => {
      const s = await read(taskId);
      if (s) screens.set(taskId, s);
      const place = await placeOf(taskId);
      if (s && s.app !== place.app) throw new Error("Another app came in front: phone_look again.");
      const phone = d.on?.(taskId)?.name;
      return d.saved!.askToPay(taskId, { use: String(args.use ?? ""), amount: String(args.amount ?? ""), currency: String(args.currency ?? ""), ...(args.what ? { what: String(args.what) } : {}), web: !!s?.nodes.some((n) => n.web && n.editable), place, ...(phone ? { phone } : {}) });
    },
    canFill,
  );

  reg(
    "phone_ask_go",
    "Ask the user's Go for one tap that pays, buys, sends, posts, deletes, installs, calls, confirms or signs out. `what` is one plain sentence in the user's language of what will happen (\"发给妈妈：周六见\"); `app` is the app's name as the user knows it, in their language (\"信息\", \"小红书\"), never its id; ref is the button's [number] from the last phone_look. Then end your turn; after Go, tap that button once.",
    { type: "object", properties: { what: { type: "string" }, app: { type: "string" }, ref: { type: "number" } }, required: ["what", "app", "ref"] },
    async (args, taskId) => {
      const s = screens.get(taskId);
      const n = nodeAt(s, args.ref);
      const effect = toggleOf(n.pkg, n.label, n.checked !== undefined) ?? effectOf(n.label) ?? "confirm";
      const what = String(args.what ?? "").trim().slice(0, 200);
      const app = s!.app;
      const name = String(args.app ?? "").trim().slice(0, 40);
      const on = d.on?.(taskId);
      ask(taskId, { id: "phone_go", text: what, blocking: true, default: "Go", reversible: false, phone: { kind: "go", app, ...(name && !/^[a-z][\w]*(\.[\w]+)+$/i.test(name) ? { name } : {}), label: n.label, effect, ...(on ? { on } : {}) } }, what);
      return `Asked the user's Go for "${n.label}" (${what}). End your turn now (that card is the only ask: don't ask again in your report). After Go you'll get a message; phone_look, then tap it once.`;
    },
  );

  reg(
    "phone_ask_user",
    "When the work needs the user's own hands on the phone (signing in to an app, a code, a CAPTCHA; or, for a test, a step that takes the phone away from you: locking it, airplane mode, swiping Ducter away from recents): ask them to do it themselves (you can't see it while they do). `what` is one short sentence for them, with the exact steps (\"在小红书里登录你的账号\", \"按一下电源键锁屏，10 秒后再解锁\"). Then end your turn; a message arrives when they're done, or the loan ends if the step takes the phone away: report what you saw, never what you expected.",
    { type: "object", properties: { what: { type: "string" }, app: { type: "string", description: "The app it's in, when you know its id." } }, required: ["what"] },
    async (args, taskId) => {
      const what = String(args.what ?? "").trim().slice(0, 200);
      const app = typeof args.app === "string" && args.app.trim() ? args.app.trim() : (screens.get(taskId)?.app ?? "");
      const on = d.on?.(taskId);
      ask(taskId, { id: "phone_user", text: what, blocking: true, default: "Done", reversible: false, phone: { kind: "user", ...(app ? { app } : {}), ...(on ? { on } : {}) } }, what);
      // D253: one card is the ask; their Done is their word, checked with phone_look before going on.
      const after = "That card is the only ask: don't ask again in your report. When they say done, that is their word, not what you saw: phone_look first and check it really happened before you go on.";
      return on ? `Asked the user to do it themselves on ${on.name}. End your turn now; a message arrives when they're done. ${after}` : `Asked the user to do it on the phone. End your turn now; a message arrives when they're done. ${after}`;
    },
  );

  return {
    allow(taskId, a) {
      allowed.set(taskId, { ...a, until: now() + GO_MS });
    },
    last: (taskId) => screens.get(taskId),
  };
}
