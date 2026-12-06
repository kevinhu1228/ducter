// D840 (issue #433): 出口 / Exit — Ducter's own browser through a proxy, per site, per computer.
// The PAC that routes only the listed sites, the flags (never a password), the CDP auth answer
// that hands a proxy its password, the computer's own file that holds the setting, and the
// refusals: a socks5 proxy with a password, or password words in an address.
import { expect, test } from "bun:test";
import { join } from "node:path";
import type { WorkerLink, WorkerSessionFrame } from "@ducter/protocol/src/internal.ts";
import { checkExit, exitFlags, exitView, pacDataUrl, pacText, parseExitAddress, type ExitProxy } from "@ducter/protocol/src/browser-exit.ts";
import { readExitSettings, writeExitSettings } from "@ducter/protocol/src/browser-exit-file.ts";
import { chromeArgs } from "../src/browser/chrome.ts";
import { createBrowserHost } from "../src/browser/host.ts";
import { remoteBrowserHost, workerBrowserOps } from "../src/browser/remote.ts";
import { openSaved } from "../src/saved/store.ts";
import { startCore } from "../src/core.ts";
import type { ServerFrame } from "@ducter/protocol";
import { fakeChrome } from "./fake-chrome.ts";
import { tempDir } from "./helpers.ts";

/** The browser's own shExpMatch: a glob, the whole host. */
function shExpMatch(host: string, pattern: string): boolean {
  const re = new RegExp(`^${pattern.replace(/[.+^${}()|[\]\\]/g, "\\$&").replace(/\*/g, ".*").replace(/\?/g, ".")}$`);
  return re.test(host);
}

/** Run the PAC text Chrome would run, the way Chrome runs it. */
function pacResolve(pac: string, url: string): string {
  const u = new URL(url);
  const fn = new Function("url", "host", "shExpMatch", `${pac}\nreturn FindProxyForURL(url, host);`) as (url: string, host: string, m: typeof shExpMatch) => string;
  return fn(u.href, u.hostname, shExpMatch);
}

const listed: ExitProxy = { scheme: "http", host: "proxy.example.com", port: 8080, scope: "listed", sites: ["github.com", "news.ycombinator.com"] };

test("the PAC text sends only the listed hosts through the proxy, their subdomains too", () => {
  const pac = pacText(listed);
  expect(pac).toContain('return "PROXY proxy.example.com:8080";');
  expect(pac).toContain('return "DIRECT";');
  // A listed site and its subdomains go through; everything else is direct.
  expect(pacResolve(pac, "https://github.com/login")).toBe("PROXY proxy.example.com:8080");
  expect(pacResolve(pac, "https://api.github.com/repos")).toBe("PROXY proxy.example.com:8080");
  expect(pacResolve(pac, "https://news.ycombinator.com/")).toBe("PROXY proxy.example.com:8080");
  expect(pacResolve(pac, "https://example.com/")).toBe("DIRECT");
  expect(pacResolve(pac, "https://notgithub.com/")).toBe("DIRECT");
  // A look-alike suffix is not the site.
  expect(pacResolve(pac, "https://github.com.evil.example/")).toBe("DIRECT");
  // socks5 and https keep their own PAC verbs.
  expect(pacResolve(pacText({ ...listed, scheme: "socks5", host: "127.0.0.1", port: 1080 }), "https://github.com/")).toBe("SOCKS5 127.0.0.1:1080");
  expect(pacResolve(pacText({ ...listed, scheme: "https" }), "https://github.com/")).toBe("HTTPS proxy.example.com:8080");
});

test("every site is one --proxy-server; a listed scope is a data: PAC, never a file:// one; WebRTC never skips the proxy", () => {
  const all = exitFlags({ ...listed, scope: "all" });
  expect(all).toContain("--proxy-server=http://proxy.example.com:8080");
  expect(all).toContain("--force-webrtc-ip-handling-policy=disable_non_proxied_udp");
  expect(all.some((f) => f.includes("--proxy-pac-url="))).toBe(false);

  const only = exitFlags(listed);
  const pac = only.find((f) => f.startsWith("--proxy-pac-url="))!;
  expect(pac).toBe(`--proxy-pac-url=${pacDataUrl(listed)}`);
  expect(pac.startsWith("--proxy-pac-url=data:application/x-ns-proxy-autoconfig;base64,")).toBe(true);
  expect(pac).not.toContain("file://");
  const b64 = pac.slice(pac.indexOf("base64,") + 7);
  expect(Buffer.from(b64, "base64").toString("utf8")).toBe(pacText(listed));
  expect(only).toContain("--force-webrtc-ip-handling-policy=disable_non_proxied_udp");

  // Through chromeArgs: the flags land in the real argv, and the address is the computer's own.
  const argv = chromeArgs({ chrome: "c", profileDir: "/p", platform: "linux", exit: { ...listed, scope: "all" } });
  expect(argv).toContain("--proxy-server=http://proxy.example.com:8080");
  expect(argv).toContain("--force-webrtc-ip-handling-policy=disable_non_proxied_udp");
});

test("a password never reaches a Chrome flag: the launch gets the flag, the CDP handler gets the password", async () => {
  const td = tempDir();
  const chrome = fakeChrome();
  let launched: any;
  const host = createBrowserHost({
    dataDir: td.dir,
    find: () => ({ path: "/opt/chrome", version: "157.0.8103.38" }),
    exit: () => ({ mode: "proxy", proxy: { ...listed, username: "me" } }),
    proxyAuth: () => ({ username: "me", password: "s3cr3t-proxy-pw" }),
    launch: async (o) => ((launched = o), chrome.launch()),
    connect: chrome.connect,
  });
  const b = await host.ensure("default");
  // The argv Chrome was started with holds no password.
  expect(JSON.stringify(launched)).not.toContain("s3cr3t-proxy-pw");
  expect(JSON.stringify(chrome.calls)).not.toContain("s3cr3t-proxy-pw");
  // Fetch is on only because an authenticated proxy is set, and only for its challenges.
  expect(chrome.calls.some((c) => c.method === "Fetch.enable" && c.params?.handleAuthRequests === true)).toBe(true);
  // A request Fetch paused is continued; the proxy's challenge is answered with the credentials.
  chrome.emit({ method: "Fetch.requestPaused", params: { requestId: "R1" } } as any);
  chrome.emit({ method: "Fetch.authRequired", params: { requestId: "R2", authChallenge: { source: "Proxy" } } } as any);
  await Bun.sleep(5);
  expect(chrome.calls.find((c) => c.method === "Fetch.continueRequest")?.params.requestId).toBe("R1");
  const answer = chrome.calls.find((c) => c.method === "Fetch.continueWithAuth" && c.params.requestId === "R2");
  expect(answer?.params.authChallengeResponse).toEqual({ response: "ProvideCredentials", username: "me", password: "s3cr3t-proxy-pw" });
  // A page's own sign-in is never answered with the proxy's password.
  chrome.emit({ method: "Fetch.authRequired", params: { requestId: "R3", authChallenge: { source: "Server" } } } as any);
  await Bun.sleep(5);
  expect(chrome.calls.find((c) => c.method === "Fetch.continueWithAuth" && c.params.requestId === "R3")?.params.authChallengeResponse).toEqual({ response: "Default" });
  // The password is nowhere in the profile's log or the setting file either.
  expect(JSON.stringify(b)).not.toContain("s3cr3t-proxy-pw");
  td.cleanup();
});

test("a socks5 proxy with a password is refused, with words that say why; without one it is fine", async () => {
  expect(checkExit({ mode: "proxy", address: "socks5://me@127.0.0.1:1080", scope: "all" })).toEqual({ ok: false, problem: "socks5_password" });
  expect(parseExitAddress("socks5://me:secret@127.0.0.1:1080")).toEqual({ ok: false, problem: "socks5_password" });
  expect(checkExit({ mode: "proxy", address: "socks5://127.0.0.1:1080", scope: "all" })).toMatchObject({ ok: true, exit: { mode: "proxy", proxy: { scheme: "socks5", host: "127.0.0.1", port: 1080 } } });

  const td = tempDir();
  const host = createBrowserHost({
    dataDir: td.dir,
    find: () => ({ path: "/opt/chrome", version: "157.0.8103.38" }),
    // A file edited by hand can still say this: the start refuses it too.
    exit: () => ({ mode: "proxy", proxy: { scheme: "socks5", host: "127.0.0.1", port: 1080, username: "me", scope: "all", sites: [] } }),
    proxyAuth: () => ({ username: "me", password: "x" }),
    launch: async () => {
      throw new Error("must not start");
    },
    connect: (async () => undefined) as any,
  } as any);
  await expect(host.ensure("default")).rejects.toThrow(/socks5/);
  td.cleanup();
});

test("the setting is that computer's own file, and never rides the home's flags to a worker", async () => {
  const td = tempDir();
  const workerDir = join(td.dir, "worker");
  const homeDir = join(td.dir, "home");
  // The worker's own Exit, in its own settings file.
  writeExitSettings(workerDir, { mode: "proxy", proxy: { ...listed, scope: "all" } });
  expect(readExitSettings(workerDir).proxy?.host).toBe("proxy.example.com");
  // The home's is different, and stays home.
  writeExitSettings(homeDir, { mode: "proxy", proxy: { scheme: "socks5", host: "127.0.0.1", port: 1080, scope: "listed", sites: ["example.com"] } });
  expect(readExitSettings(homeDir).proxy?.host).toBe("127.0.0.1");

  let launched: any;
  const chrome = fakeChrome();
  const worker = workerBrowserOps({
    dataDir: workerDir,
    send: () => {},
    env: { DUCTER_CHROME_FLAGS: "--test-hook" },
    find: () => ({ path: "/opt/worker-chrome", version: "157.0.8103.38" }),
    launch: async (o) => ((launched = o), chrome.launch()),
    connect: chrome.connect,
  });
  await worker.ops.chromeLaunch!({ profile: "default", lang: "en-US" });
  // The worker started with its own Exit, not the home's (which never came down at all).
  expect(launched.exit).toMatchObject({ scheme: "http", host: "proxy.example.com", port: 8080, scope: "all" });
  // Its own test hook applies here; the home's never does.
  expect(launched.extra).toEqual(["--test-hook"]);
  expect(ja(launched)).not.toContain("127.0.0.1");

  // The home's launch of a worker: none of the home's flags, no Exit of the home's, only the
  // password the worker's own Exit needs and the home keeps.
  const calls: { op: string; args: any }[] = [];
  const link: WorkerLink = {
    id: "w1",
    name: "hel",
    online: () => true,
    call: async (op, args) => (calls.push({ op, args }), op === "chromeLaunch" ? ({ key: "k1" } as any) : ({} as any)),
    onSession: (_k: string, _f: (f: WorkerSessionFrame) => void) => () => {},
    onOnline: () => () => {},
  };
  const remote = remoteBrowserHost(link, {
    dataDir: homeDir,
    env: { DUCTER_CHROME_FLAGS: "--proxy-server=http://127.0.0.1:1080" },
    exitOf: () => ({ mode: "proxy", proxy: { ...listed, address: "http://me@proxy.example.com:8080", username: "me", passwordKept: true } }),
    proxyAuth: () => ({ username: "me", password: "worker-pw" }),
  });
  await remote.ensure("@w1:default");
  const call = calls.find((c) => c.op === "chromeLaunch")!;
  expect(call.args.password).toBe("worker-pw");
  expect(call.args.extra).toBeUndefined();
  expect(call.args.exit).toBeUndefined();
  expect(call.args.proxy).toBeUndefined();
  // Nothing of the home's Exit was written anywhere for the worker.
  expect(ja(readExitSettings(workerDir))).not.toContain("worker-pw");
  td.cleanup();
});

test("a proxy password lives in Passwords & cards: never in its view, and only handed out by its key", () => {
  const td = tempDir();
  const saved = openSaved({ dataDir: td.dir, persona: "default", platform: "linux" });
  const put = saved.put({ kind: "proxy", address: "http://me@proxy.example.com:8080", password: "pw-123456" }) as { id: string };
  expect(saved.view().proxies).toEqual([expect.objectContaining({ address: "http://me@proxy.example.com:8080", username: "me" })]);
  expect(JSON.stringify(saved.view())).not.toContain("pw-123456");
  expect(saved.proxyKept("proxy.example.com:8080")).toBe(true);
  expect(saved.proxyPassword("proxy.example.com:8080")).toBe("pw-123456");
  expect(saved.proxyPassword("elsewhere.example.com:8080")).toBeUndefined();
  // Editing with an empty password keeps it; a socks5 address is refused here too.
  saved.put({ kind: "proxy", id: put.id, address: "http://me@proxy.example.com:8081", password: "" });
  expect(saved.proxyPassword("proxy.example.com:8081")).toBe("pw-123456");
  expect(() => saved.put({ kind: "proxy", address: "socks5://me@127.0.0.1:1080", password: "x" })).toThrow(/socks5/);
  // Every saved proxy password is scrubbed from words a model reads.
  expect(saved.scrubList()).toContain("pw-123456");
  saved.remove(put.id);
  expect(saved.view().proxies).toEqual([]);
  td.cleanup();
});

/** A launch's options as text, for "does any of it hold the password" checks. */
const ja = (x: unknown) => JSON.stringify(x);

test("over the client socket: the card reads this computer's Exit, sets it, and refuses a socks5 password", async () => {
  const td = tempDir();
  writeExitSettings(td.dir, { mode: "proxy", proxy: { scheme: "http", host: "proxy.example.com", port: 8080, scope: "listed", sites: ["github.com"] } });
  const core = startCore({
    dataDir: td.dir,
    port: 0,
    batchMs: 5,
    sweepMs: 50,
    platform: "linux",
    browser: { find: () => ({ path: "/opt/chrome", version: "157.0.8103.38", source: "ducter" as const }) },
    deviceProbes: {
      cua: async () => ({ missing: "no browser driver on a server" }),
      native: async () => undefined,
      harnesses: async () => [{ harness: "claude-code", installed: true, loggedIn: true }],
      kind: async () => "server",
    },
  });
  core.setPartner({ onTrigger: () => {} });
  try {
    const frames: Extract<ServerFrame, { t: "browser_exit" }>[] = [];
    let devices: Extract<ServerFrame, { t: "devices" }> | undefined;
    const ws = new WebSocket(`ws://127.0.0.1:${core.port}/ws`);
    ws.onmessage = (m) => {
      const f = JSON.parse(String(m.data)) as ServerFrame;
      if (f.t === "browser_exit") frames.push(f);
      if (f.t === "devices") devices = f;
    };
    await new Promise<void>((res, rej) => ((ws.onopen = () => res()), (ws.onerror = rej)));
    ws.send(JSON.stringify({ t: "hello" }));
    ws.send(JSON.stringify({ t: "devices" }));
    for (let i = 0; i < 300 && !devices; i++) await Bun.sleep(10);
    // The card's own copy of the setting, in the same devices frame.
    expect(devices!.devices.find((d) => d.home)?.exit).toMatchObject({ mode: "proxy", proxy: { address: "http://proxy.example.com:8080", scope: "listed", sites: ["github.com"] } });
    // Ask, then change it: the answer is the new view, read back from this computer's file.
    ws.send(JSON.stringify({ t: "browser_exit", device: "local" }));
    ws.send(JSON.stringify({ t: "browser_exit", device: "local", exit: { mode: "proxy", address: "http://me@proxy.example.com:8080", scope: "all", sites: [] } }));
    for (let i = 0; i < 300 && frames.length < 2; i++) await Bun.sleep(10);
    expect(frames[0]).toMatchObject({ t: "browser_exit", device: "local", exit: { mode: "proxy" } });
    expect(frames[1]).toMatchObject({ t: "browser_exit", device: "local", ok: true, exit: { mode: "proxy", proxy: { scope: "all", username: "me" } } });
    expect(readExitSettings(td.dir).proxy).toMatchObject({ scope: "all", username: "me" });
    // A socks5 proxy with a password is refused, with the code the card words; nothing is written.
    ws.send(JSON.stringify({ t: "browser_exit", device: "local", exit: { mode: "proxy", address: "socks5://me@127.0.0.1:1080", scope: "all" } }));
    for (let i = 0; i < 300 && frames.length < 3; i++) await Bun.sleep(10);
    expect(frames[2]).toMatchObject({ t: "browser_exit", device: "local", ok: false, problem: "socks5_password" });
    expect(readExitSettings(td.dir).proxy?.scheme).toBe("http");
    ws.close();
  } finally {
    await core.stop();
    td.cleanup();
  }
});
