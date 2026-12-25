// D1156: sign-ins that stay in 1Password, through the real core (decisions, Log, MCP, the clients'
// socket) with a fake `op` and a fake browser seam. What must hold: the token and the password are in
// no Log event, client frame, tool answer, error or argument; the wrong site gets nothing; each way
// it can fail is a sign-in card that says which; a restart in between changes nothing.
import { afterEach, beforeEach, describe, expect, test } from "bun:test";
import { chmodSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import type { Bodies, SavedFrame, ServerFrame } from "@ducter/protocol";
import { startCore, type Core } from "../src/core.ts";
import type { FillSeam } from "../src/saved/fill.ts";
import { createOnePassword, Fingerprints, installLine, itemSites, opEnv, problemOf, realOp, type Op, type OpResult } from "../src/saved/onepassword.ts";
import { openSaved } from "../src/saved/store.ts";
import { tempDir } from "./helpers.ts";

// Not a real token's shape beyond its prefix (nothing here ever reached 1Password).
const TOKEN = "ops_" + "fake-token-for-tests-".repeat(3);
const TOKEN2 = "ops_" + "another-fake-token-".repeat(3);
const PASSWORD = "tr0ub4dor-and-a-long-tail";
const CODE = "492817";
const VAULT = "vaultaaaaaaaaaaaaaaaaaaaaa";

interface Item {
  id: string;
  title: string;
  user?: string;
  urls: string[];
  password?: string;
  code?: string;
}

/** A 1Password with one vault: what `op` would print, and every call it got. */
class FakeOp implements Op {
  installed = true;
  version = "2.31.0";
  tokens = new Set([TOKEN]);
  items: Item[] = [
    { id: "itemgithub", title: "GitHub", user: "ada@example.com", urls: ["https://github.com/login"], password: PASSWORD, code: CODE },
    { id: "itemair", title: "ANA", user: "ada", urls: ["https://ana.co.jp", "https://ana-mileage.example"], password: "another-password-1" },
    { id: "itemwifi", title: "Home router", user: "admin", urls: [], password: "x" },
  ];
  /** Set: every call but --version answers this. */
  fails?: Partial<OpResult>;
  hang = false;
  calls: { args: string[]; token?: string }[] = [];
  before?: (args: string[]) => void | Promise<void>;
  here = () => this.installed;
  async run(args: string[], o: { token?: string; timeoutMs: number }): Promise<OpResult> {
    this.calls.push({ args, ...(o.token ? { token: o.token } : {}) });
    const ok = (out: string): OpResult => ({ code: 0, out, err: "" });
    // As `op` does, an error names what was asked: it must never leave onepassword.ts.
    const no = (err: string): OpResult => ({ code: 1, out: "", err: `[ERROR] 2026/12/25 10:00:00 ${err}` });
    if (!this.installed) return { code: null, out: "", err: "", missing: true };
    if (args[0] === "--version") return ok(`${this.version}\n`);
    await this.before?.(args);
    if (this.hang) return Bun.sleep(o.timeoutMs).then(() => ({ code: null, out: "", err: "", timedOut: true }));
    if (this.fails) return { code: 1, out: "", err: "", ...this.fails };
    if (!o.token || !this.tokens.has(o.token)) return no(`error initializing client: Service Account Deleted ${o.token}`);
    if (args[0] === "vault") return ok(JSON.stringify([{ id: VAULT, name: "Ducter" }]));
    if (args[0] === "item" && args[1] === "list")
      return ok(JSON.stringify(this.items.map((x) => ({ id: x.id, title: x.title, vault: { id: VAULT }, category: "LOGIN", additional_information: x.user ?? "—", urls: x.urls.map((href, i) => ({ href, primary: i === 0 })) }))));
    if (args[0] === "item" && args[1] === "get") {
      const it = this.items.find((x) => x.id === args[2]);
      return it?.code && args.includes("--otp") ? ok(`${it.code}\n`) : no(`nothing for ${args[2]} ${PASSWORD}`);
    }
    const m = /^op:\/\/([^/]+)\/([^/]+)\/(\w+)$/.exec(args.at(-1) ?? "");
    const it = this.items.find((x) => x.id === m?.[2]);
    const v = m?.[1] === VAULT ? (m[3] === "password" ? it?.password : it?.user) : undefined;
    return v ? ok(v) : no(`could not read secret ${args.at(-1)} ${PASSWORD}`);
  }
}

let core: Core;
let td: ReturnType<typeof tempDir>;
let op: FakeOp;
let page = { url: "https://github.com/login", host: "github.com" };
let typed: { ref: number; value: string }[] = [];
let heard: string[] = []; // every tool answer, error and client frame of a test
const seam: FillSeam = { where: async () => page, fill: async (_t, ref, value) => void typed.push({ ref, value }) };

const boot = () => {
  core = startCore({ dataDir: td.dir, port: 0, push: false, browser: false, op, opLimits: { readMs: 60, listMs: 60, lookWaitMs: 500 } });
  core.autofill.attachBrowser({ task: (id: string) => (id === "t1" ? ({} as never) : undefined) } as never, seam);
};
const call = async (name: string, args: object = {}) => {
  try {
    const out = (await core.mcp.call({ role: "task", taskId: "t1" }, name, args)) as string;
    heard.push(out);
    return out;
  } catch (e) {
    heard.push(String((e as Error).stack), JSON.stringify(e));
    throw e;
  }
};
const cards = () => core.log.read({ fromSeq: 0, limit: 10_000, kinds: ["decision"] }).map((e) => e.body as Bodies["decision"]);
const answer = async (option: "go" | "hold", d = cards().at(-1)!) => {
  core.log.append({ stream: "channel", origin: "user", kind: "decision_resolved", body: { decisionId: d.decisionId, option, by: "user" } });
  await Bun.sleep(5);
};
const fill = (part: string, use = "signin:github.com", ref = 2) => call("browser_fill", { ref, use, part });

async function socket() {
  const ws = new WebSocket(core.url);
  const frames: ServerFrame[] = [];
  ws.onmessage = (m) => (heard.push(String(m.data)), void frames.push(JSON.parse(String(m.data))));
  await new Promise((r) => (ws.onopen = r));
  ws.send(JSON.stringify({ t: "hello" }));
  const saved = async (frame: object, pred: (f: SavedFrame) => boolean = (f) => f.ok !== undefined) => {
    const from = frames.length;
    ws.send(JSON.stringify(frame));
    for (let i = 0; i < 300; i++) {
      const f = frames.slice(from).find((x) => x.t === "saved" && pred(x as SavedFrame));
      if (f) return f as SavedFrame;
      await Bun.sleep(10);
    }
    throw new Error("no saved frame");
  };
  return { ws, saved };
}

/** Nothing read or pasted anywhere a person, a model or a file of Ducter's could show it. */
function nothingLeaked() {
  const log = JSON.stringify(core.log.read({ fromSeq: 0, limit: 100_000 }));
  const args = JSON.stringify(op.calls.map((c) => c.args));
  const files = readdirSync(td.dir, { recursive: true, withFileTypes: true })
    .filter((f) => f.isFile())
    .map((f) => readFileSync(join(f.parentPath, f.name)).toString("latin1"))
    .join("\n");
  for (const s of [TOKEN, TOKEN2, PASSWORD, "another-password-1"]) {
    expect(log).not.toContain(s);
    expect(heard.join("\n")).not.toContain(s);
    expect(args).not.toContain(s);
    expect(files).not.toContain(s);
  }
  expect(heard.join("\n")).not.toContain(CODE);
}

beforeEach(async () => {
  td = tempDir();
  typed = [];
  heard = [];
  op = new FakeOp();
  page = { url: "https://github.com/login", host: "github.com" };
  boot();
  core.log.append({ stream: "task:t1", origin: "partner", kind: "task_open", body: { taskId: "t1", title: "Star the repo", project: "", place: { kind: "browser", device: "local", profile: "default" }, harness: "codex", brief: "Star it." } });
});
afterEach(async () => {
  await core.stop();
  td.cleanup();
});
const connect = () => core.autofill.onePassword.connect(TOKEN);
const connected = async () => {
  await connect();
  core.autofill.store.allow("signin:github.com", "github.com");
};

describe("connecting", () => {
  test("a pasted token: its vault's sign-ins show as pointers, and neither it nor a password comes back", async () => {
    const s = await socket();
    const f = await s.saved({ t: "saved_onepassword", do: "connect", token: `  ${TOKEN}\n` });
    expect(f.ok).toBe(true);
    expect(f.onepassword).toMatchObject({ on: true, op: true, vaults: ["Ducter"], count: 2, noSite: 1 });
    expect(f.items.map((x) => [x.handle, x.label, x.username, x.in])).toEqual([
      ["signin:github.com", "GitHub", "ada@example.com", "onepassword"],
      ["signin:ana.co.jp", "ANA", "ada", "onepassword"],
    ]);
    expect(op.calls.every((c) => c.args.join(" ") !== "" && !c.args.includes("read"))).toBe(true); // a list reads no value
    // Removing it takes the token and every pointer.
    const gone = await s.saved({ t: "saved_onepassword", do: "remove" });
    expect(gone.items).toEqual([]);
    expect(gone.onepassword?.on).toBe(false);
    expect(core.autofill.store.onePassword()).toBeUndefined();
    s.ws.close();
    nothingLeaked();
  });

  test("what can't be kept says why, and keeps nothing", async () => {
    const s = await socket();
    const tryIt = async (token: string) => {
      const f = await s.saved({ t: "saved_onepassword", do: "connect", token });
      expect(f.ok).toBe(false);
      expect(f.onepassword?.on).toBe(false);
      return f.code;
    };
    expect(await tryIt("")).toBe("op_token_missing");
    expect(await tryIt("my password")).toBe("op_token_shape");
    expect(op.calls).toEqual([]); // neither reached 1Password
    expect(await tryIt(TOKEN2)).toBe("op_token");
    op.version = "2.17.0";
    expect(await tryIt(TOKEN)).toBe("op_old");
    op.version = "2.18.0";
    op.fails = { err: "dial tcp: lookup my.1password.com: no such host" };
    expect(await tryIt(TOKEN)).toBe("op_unreachable");
    op.fails = undefined;
    op.hang = true;
    expect(await tryIt(TOKEN)).toBe("op_slow");
    op.hang = false;
    op.installed = false;
    expect(await tryIt(TOKEN)).toBe("op_not_installed");
    s.ws.close();
    nothingLeaked();
  });

  test("the list follows the vault: a new item, a renamed one, a gone one; an OK is kept only while the site is", async () => {
    await connected();
    const store = core.autofill.store;
    op.items[0]!.title = "GitHub (work)";
    op.items.splice(1, 1, { id: "itemnew", title: "Second", user: "bob", urls: ["github.com"], password: "p" });
    await core.autofill.onePassword.look();
    expect(store.view().items.map((x) => [x.handle, x.label])).toEqual([["signin:github.com", "GitHub (work)"], ["signin:github.com#2", "Second"]]);
    expect(store.okOn("signin:github.com", "github.com")).toBe(true);
    op.items[0]!.urls = ["https://gitlab.com"];
    await core.autofill.onePassword.look();
    expect(store.view().items[0]).toMatchObject({ handle: "signin:gitlab.com", okSites: [] });
  });

  test("a sign-in saved here for the same site and user name stays its own; one in 1Password isn't changed here", async () => {
    await connected();
    const store = core.autofill.store;
    expect(() => store.secret("signin:github.com", "password")).toThrow(/1Password/);
    const own = store.put({ kind: "signin", site: "github.com", username: "ada@example.com", password: "kept-here-1" }) as { id: string; handle: string };
    expect(own.handle).toBe("signin:github.com#2");
    const there = store.view().items.find((x) => x.in)!;
    expect(() => store.put({ kind: "signin", id: there.id, site: "github.com", username: "x", password: "y" })).toThrow(/1Password/);
    expect(() => store.remove(there.id)).toThrow(/1Password/);
    core.autofill.onePassword.remove();
    expect(store.view().items.map((x) => x.id)).toEqual([own.id]);
    expect(store.secret("signin:github.com#2", "password")).toBe("kept-here-1");
  });
});

describe("filling", () => {
  test("the first use asks; then the password and the code are read one at a time, typed, and nowhere else", async () => {
    await connect();
    const before = op.calls.length;
    expect(await fill("password")).toMatch(/first time/);
    expect(op.calls.length).toBe(before); // nothing is read before the OK
    await answer("go");
    expect(await fill("username", undefined, 1)).toMatch(/Filled \[1\]/);
    const said = await fill("password");
    expect(said).toMatch(/part "code"/);
    await fill("code", undefined, 3);
    expect(typed).toEqual([{ ref: 1, value: "ada@example.com" }, { ref: 2, value: PASSWORD }, { ref: 3, value: CODE }]);
    expect(op.calls.slice(before).map((c) => c.args)).toEqual([
      ["read", "--no-newline", `op://${VAULT}/itemgithub/password`],
      ["item", "get", "itemgithub", "--vault", VAULT, "--otp"],
    ]);
    // A page that echoes what was typed: hidden, wherever a saved password is.
    heard.push(core.autofill.scrub(`you typed ${PASSWORD}, then ${CODE}. ${PASSWORD}${PASSWORD}`));
    expect(heard.at(-1)).toBe("you typed ••••••, then ••••••. ••••••••••••");
    expect(core.autofill.scrub(`order 1${CODE}9`)).toBe(`order 1${CODE}9`);
    expect(core.autofill.store.view().uses.map((u) => u.what)).toEqual(["filled", "ok"]);
    nothingLeaked();
  });

  test("the wrong site, a look-alike or a plain http page gets nothing, and 1Password isn't asked", async () => {
    await connected();
    const before = op.calls.length;
    for (const [url, host] of [["https://github.com.login-verify.io/", "github.com.login-verify.io"], ["https://ana.co.jp/", "ana.co.jp"], ["http://github.com/login", "github.com"]] as const) {
      page = { url, host };
      await expect(fill("password")).rejects.toThrow(/own site|secure/);
    }
    // The first one is a site of another item: that one may, on each of its own websites, after its OK there.
    page = { url: "https://ana-mileage.example/", host: "ana-mileage.example" };
    expect(await fill("password", "signin:ana.co.jp")).toMatch(/first time.*ana-mileage\.example/);
    expect(typed).toEqual([]);
    expect(op.calls.length).toBe(before);
  });

  test("the page that changed while 1Password was answering gets nothing", async () => {
    await connected();
    op.before = (args) => void (args[0] === "read" && (page = { url: "https://evil.example/", host: "evil.example" }));
    await expect(fill("password")).rejects.toThrow(/page changed/);
    expect(typed).toEqual([]);
    nothingLeaked();
  });

  test("removed while 1Password was answering: nothing is typed", async () => {
    await connected();
    op.before = (args) => void (args[0] === "read" && core.autofill.onePassword.remove());
    expect(await fill("password")).toMatch(/Nothing was filled/);
    expect(typed).toEqual([]);
  });

  test("a restart in between: the token and the pointers are there, an OK given after it counts, and the fill goes on", async () => {
    await connect();
    expect(await fill("password")).toMatch(/first time/);
    await core.stop();
    boot();
    await answer("go");
    expect(await fill("password")).toMatch(/Filled/);
    expect(typed).toEqual([{ ref: 2, value: PASSWORD }]);
    expect(cards().length).toBe(1);
    nothingLeaked();
  });
});

describe("when it can't", () => {
  const says = async (part = "password") => {
    const out = await fill(part);
    expect(out).toMatch(/^Nothing was filled/);
    expect(typed).toEqual([]);
    const d = cards().at(-1)!;
    expect(d.signIn).toMatchObject({ site: "github.com", url: "https://github.com/login" }); // the live view, as ever
    return d.signIn!.onePassword;
  };

  test("a token revoked in the middle of a task: its sign-in card says so, Settings too; a new one mends it", async () => {
    await connected();
    await fill("password");
    typed = [];
    op.tokens = new Set([TOKEN2]);
    expect(await says()).toBe("token");
    expect(core.autofill.onePassword.view()).toMatchObject({ on: true, problem: "token" });
    expect(core.autofill.store.view().items.length).toBe(2); // still listed: the vault didn't say they went
    await core.autofill.onePassword.connect(TOKEN2);
    expect(core.autofill.onePassword.view().problem).toBeUndefined();
    expect(await fill("password")).toMatch(/Filled/); // the OK on github.com is kept
    nothingLeaked();
  });

  test("each other way it fails is named", async () => {
    await connected();
    op.hang = true;
    expect(await says()).toBe("slow");
    op.hang = false;
    op.fails = { err: "Too Many Requests: You've reached the maximum number of this type of requests" };
    expect(await says()).toBe("limit");
    op.fails = { err: `connection refused ${PASSWORD}` };
    expect(await says()).toBe("unreachable");
    op.fails = { err: "something new" };
    expect(await says()).toBe("failed");
    op.fails = undefined;
    op.installed = false;
    expect(await says()).toBe("not_installed");
    op.installed = true;
    op.items[0]!.code = undefined;
    expect(await says("code")).toBe("no_code");
    op.items[0]!.password = undefined;
    expect(await says()).toBe("no_password");
    op.items.shift();
    expect(await says()).toBe("moved");
    nothingLeaked();
  });

  test("a site the vault has no sign-in for: the card a task asks for says so, but not when one is saved here", async () => {
    const why = (site: string) => core.autofill.fill!.signInWhy("t1", site);
    expect(await why("example.org")).toBeUndefined(); // not connected: nothing to say
    await connected();
    expect(await why("example.org")).toBe("none");
    expect(await why("gist.github.com")).toBeUndefined();
    core.autofill.store.put({ kind: "signin", site: "example.org", username: "a", password: "kept-here-1" });
    expect(await why("example.org")).toBeUndefined();
  });

  test("an item put in the vault after a miss is found by the next look, without waiting for its hour", async () => {
    await connected();
    const [first] = op.items.splice(0, 1);
    expect(await says()).toBe("moved");
    op.items.push(first!);
    expect(await call("saved_list")).toContain("signin:github.com: sign-in for github.com, user ada@example.com, in 1Password");
  });

  test("Try 1Password again reaches the task as what to do", async () => {
    const { forwardText } = await import("../src/decisions.ts");
    const d = { decisionId: "d", question: "q", goLabel: "g", signIn: { site: "github.com", onePassword: "slow" } } as unknown as Bodies["decision"];
    expect(forwardText(d, { decisionId: "d", option: "reply", text: "Try 1Password again", by: "user" } as Bodies["decision_resolved"])).toMatch(/Try 1Password again\n.*browser_fill/s);
  });
});

describe("the pieces", () => {
  test("how often 1Password is asked: a fresh list is kept, a lost network tried again after 30 s, a limit left alone", async () => {
    let at = Date.parse("2026-12-26T00:00:00Z");
    const fake = new FakeOp();
    const store = openSaved({ dataDir: join(td.dir, "alone"), persona: "default", platform: "linux" });
    const p = createOnePassword({ store, op: fake, now: () => at });
    const lists = () => fake.calls.filter((c) => c.args[0] === "vault").length;
    const later = async (s: number) => ((at += s * 1000), await p.fresh());
    await p.connect(TOKEN);
    const n = lists();
    await later(60);
    expect(lists()).toBe(n);
    fake.fails = { err: "dial tcp: no such host" };
    await later(601);
    expect([lists(), p.view().problem]).toEqual([n + 1, "unreachable"]);
    await later(10);
    expect(lists()).toBe(n + 1);
    fake.fails = undefined;
    await later(31);
    expect([lists(), p.view().problem]).toEqual([n + 2, undefined]);
    fake.fails = { err: "Too Many Requests: You've reached the maximum number of this type of requests" };
    await later(601);
    expect([lists(), p.view().problem]).toEqual([n + 3, "limit"]);
    await later(300);
    expect(lists()).toBe(n + 3);
    fake.fails = undefined;
    await later(301);
    expect([lists(), p.view().problem]).toEqual([n + 4, undefined]);
  });

  test("the real runner: the token is in that process's environment only, with none of the person's OP_*, and it is stopped at its limit", async () => {
    const bin = join(td.dir, "bin");
    mkdirSync(bin);
    writeFileSync(join(bin, "op"), `#!/bin/sh\n[ "$1" = wait ] && exec sleep 30\necho "$#:$*"\nenv | sort\n`);
    chmodSync(join(bin, "op"), 0o755);
    const real = realOp({ PATH: `${bin}:/usr/bin:/bin`, HOME: td.dir, OP_CONNECT_TOKEN: "x", OP_DEBUG: "true", SECRET_THING: "y" });
    const r = await real.run(["vault", "list"], { token: TOKEN, timeoutMs: 5000 });
    expect(r.out).toContain("2:vault list\n");
    expect(r.out).toContain(`OP_SERVICE_ACCOUNT_TOKEN=${TOKEN}`);
    expect(r.out).toContain("OP_CACHE=false");
    expect(r.out).not.toMatch(/OP_CONNECT|OP_DEBUG|SECRET_THING/);
    expect(process.env.OP_SERVICE_ACCOUNT_TOKEN).not.toBe(TOKEN);
    const at = Date.now();
    expect((await real.run(["wait"], { timeoutMs: 80 })).timedOut).toBe(true);
    expect(Date.now() - at).toBeLessThan(5000);
    expect((await realOp({ PATH: "/nowhere" }).run(["x"], { timeoutMs: 50 })).missing).toBe(true);
    expect(opEnv({ OP_CONNECT_HOST: "h" })).not.toHaveProperty("OP_CONNECT_HOST");
  });

  test("which websites count, which error is which, and the line that installs op", () => {
    expect(itemSites([{ href: "b.example" }, { href: "https://www.A.example/x", primary: true }, { href: "androidapp://com.x" }, { href: "com" }, { href: "" }, {}])).toEqual(["a.example", "b.example"]);
    expect(itemSites(undefined)).toEqual([]);
    expect(problemOf({ code: 0, out: "", err: "a warning: credentials" })).toBeUndefined();
    expect(problemOf({ code: 1, out: "", err: "Signin credentials are not compatible with the provided user auth from server" })).toBe("token");
    expect(installLine({ platform: "darwin" })).toBe("brew install 1password-cli");
    expect(installLine({ platform: "linux", arch: "x64", which: (c) => c === "apt" })).toContain("1password-cli-amd64-latest.deb");
    expect(installLine({ platform: "linux", arch: "riscv64", which: () => true })).toBeUndefined();
  });

  test("fingerprints hide a value anywhere in a long text, and keep no copy of it", () => {
    const f = new Fingerprints();
    f.add(PASSWORD);
    f.add("密码也可以是中文的");
    f.add("short");
    const filler = "lorem ipsum ".repeat(5000);
    expect(f.scrub(`${PASSWORD}${filler}密码也可以是中文的${filler}${PASSWORD}`)).toBe(`••••••${filler}••••••${filler}••••••`);
    expect(f.scrub("short tr0ub4dor")).toBe("short tr0ub4dor");
    expect(Bun.inspect(f, { depth: 9 })).not.toContain(PASSWORD);
  });
});
