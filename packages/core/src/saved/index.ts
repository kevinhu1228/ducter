// 密码和银行卡 / Passwords & cards (Autofill in code) (D191): the store, the fill tools for tasks in Ducter's browser, the one
// listing tool (saved_list, for the partner and for those tasks), and the clients' frame.
import type { LogStore } from "@ducter/protocol/src/internal.ts";
import type { SavedFrame } from "@ducter/protocol/src/saved.ts";
import type { CoreMcpHub, Ctx } from "../mcp.ts";
import type { BrowserHost } from "../browser/host.ts";
import { openSaved, SavedError, scrub, type SavedStore } from "./store.ts";
import { hostSeam, registerFillTools, savedListText, type Fill, type FillDecisions, type FillSeam } from "./fill.ts";
import type { Keys } from "./keys.ts";
import { createOnePassword, type OnePassword } from "./onepassword.ts";
import type { Op } from "./op.ts";

export interface Autofill {
  store: SavedStore;
  fill?: Fill;
  /** D233: 密钥 / Keys tasks ask the person for (set by core). */
  keys?: Keys;
  /** D1156: 从 1Password 用 / Use from 1Password. */
  onePassword: OnePassword;
  /** What a client shows (never a secret). */
  frame(extra?: Partial<SavedFrame>): SavedFrame;
  /** Hide every saved value in a text a model is about to read. */
  scrub(text: string): string;
  /** A task's brief names a saved handle that exists ("card:visa-4242"): it fills from Autofill. */
  wants(open: { brief?: string } | undefined): boolean;
  stop(): void;
}

/** Handles as a brief names them. */
export const HANDLE_IN_TEXT = /(?<![\w.:-])((?:signin|card):[a-z0-9][a-z0-9.\-]*(?::\d+)?(?:#\d+)?|me\.[a-z_]+)/g;

export interface AutofillOptions {
  dataDir: string;
  persona: string;
  mcp: CoreMcpHub;
  log: LogStore;
  tasks: Parameters<typeof registerFillTools>[0]["tasks"];
  store?: SavedStore;
  platform?: string;
  /** D1156: a test's fake `op`, and its limits. */
  op?: Op;
  opLimits?: { readMs?: number; listMs?: number; allMs?: number; lookWaitMs?: number };
  /** D1156: folders tasks work in (an `op` there is never run), and this Ducter's version for the report. */
  avoid?: () => string[];
  version?: string;
  /** The cards now open, for one that a fill made needless, and one answered after a restart. */
  decisions?: FillDecisions;
}

export function createAutofill(o: AutofillOptions): Autofill & { attachBrowser(host: BrowserHost, seam?: FillSeam): void } {
  const store = o.store ?? openSaved({ dataDir: o.dataDir, persona: o.persona, ...(o.platform ? { platform: o.platform } : {}) });
  const onePassword = createOnePassword({ store, ...(o.op ? { op: o.op } : {}), ...(o.avoid ? { avoid: o.avoid } : {}), ...(o.version ? { version: o.version } : {}), ...(o.platform ? { platform: o.platform } : {}), ...o.opLimits });
  let list: string[] | undefined;
  store.onChange(() => (list = undefined));
  const any = () => {
    try {
      const v = store.view();
      return v.items.length > 0 || v.details.some((x) => x.kept);
    } catch {
      return false;
    }
  };
  let browserHost: BrowserHost | undefined;
  const hasBrowser = (taskId: string) => !!browserHost?.task(taskId);

  // Listed to the partner only once something is saved, and to a task only in Ducter's browser.
  o.mcp.registerWhen(
    "partner",
    "saved_list",
    "Passwords & cards (sign-ins, cards, the user's details): names and handles, never values. Before a task that books, buys or signs in; put the handle in its brief (\"pay with card:visa-4242 after the user's Go\").",
    { type: "object", properties: {} },
    async () => (await onePassword.fresh(), savedListText(store, "partner", onePassword.view().problem)),
    any,
  );
  o.mcp.registerWhen(
    "task",
    "saved_list",
    "What the user saved for filling in (sign-ins, cards, their details): handles for browser_fill, never the values.",
    { type: "object", properties: {} },
    async () => (await onePassword.fresh(), savedListText(store, "task", onePassword.view().problem)),
    (ctx: Ctx) => !!ctx.taskId && hasBrowser(ctx.taskId) && any(),
  );

  const api: Autofill & { attachBrowser(host: BrowserHost, seam?: FillSeam): void } = {
    store,
    onePassword,
    frame(extra = {}) {
      try {
        return { t: "saved", ...store.view(), onepassword: onePassword.view(), keptIn: store.keptIn, ...extra };
      } catch (err) {
        return { t: "saved", items: [], details: [], uses: [], keptIn: store.keptIn, ok: false, reason: err instanceof SavedError ? err.reason : "failed", message: (err as Error).message };
      }
    },
    scrub(text) {
      if (!text) return text;
      try {
        list ??= store.scrubList();
      } catch {
        list = [];
      }
      let out = onePassword.scrub(scrub(text, list));
      // A held security code is short: hidden as a whole number only, while its payment is open.
      for (const c of api.fill?.codes() ?? []) out = out.replace(new RegExp(`(?<!\\d)${c}(?!\\d)`, "g"), "•••");
      return out;
    },
    wants(open) {
      const brief = open?.brief ?? "";
      if (!brief) return false;
      try {
        return [...brief.matchAll(HANDLE_IN_TEXT)].some((m) => !!store.resolve(m[1]!.replace(/[.\-]+$/, "")));
      } catch {
        return false;
      }
    },
    attachBrowser(host, seam) {
      browserHost = host;
      api.fill = registerFillTools({ mcp: o.mcp, saved: store, log: o.log, seam: seam ?? hostSeam(host), tasks: o.tasks, hasBrowser, onePassword, ...(o.decisions ? { decisions: o.decisions } : {}) });
    },
    stop() {
      api.fill?.stop();
    },
  };
  return api;
}

export { SavedError } from "./store.ts";
