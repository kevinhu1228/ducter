// D-PENDING-578 (#578): a remote MCP server that signs in only in the browser (authorization code
// with PKCE S256, the MCP spec's own flow), against a fake server over real HTTP: discovery without
// a device endpoint, the registration with Ducter's real callback, the sign-in page's address, the
// person coming back to /oauth/callback (before the gate), the code exchanged with the verifier,
// and every way it can end. Device-code servers are covered by phone.test.ts and stay as they were.
import { afterEach, beforeEach, describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { Server } from "@modelcontextprotocol/sdk/server/index.js";
import { WebStandardStreamableHTTPServerTransport } from "@modelcontextprotocol/sdk/server/webStandardStreamableHttp.js";
import { ListToolsRequestSchema } from "@modelcontextprotocol/sdk/types.js";
import { startCore, wsOrigin, type Core } from "../src/core.ts";
import { challengeOf, discover, finishBrowser, startBrowser } from "../src/mcp-oauth.ts";
import { callbackPage, langOf } from "../src/oauth-callback.ts";
import { tempDir } from "./helpers.ts";

interface FakeBrowserMcp {
  url: string;
  origin: string;
  registered: Record<string, unknown>[];
  tokenCalls: Record<string, string>[];
  /** The person signs in on the page: the redirect it would send the browser to. */
  approve(authorizeUrl: string): string;
  stop(): void;
}

/** A server with authorization_endpoint and registration, no device endpoint (Linear/Notion-like). */
function fakeBrowserMcp(opts: { registration?: boolean } = {}): FakeBrowserMcp {
  const registered: Record<string, unknown>[] = [];
  const tokenCalls: Record<string, string>[] = [];
  const codes = new Map<string, { challenge: string; redirect: string; clientId: string }>();
  let origin = "";
  let n = 0;
  const server = Bun.serve({
    port: 0,
    hostname: "127.0.0.1",
    async fetch(req) {
      const u = new URL(req.url);
      if (u.pathname.startsWith("/.well-known/oauth-protected-resource")) return Response.json({ resource: `${origin}/mcp`, authorization_servers: [origin], scopes_supported: ["read"], resource_name: "Notes server" });
      if (u.pathname === "/.well-known/oauth-authorization-server")
        return Response.json({
          issuer: origin,
          authorization_endpoint: `${origin}/authorize`,
          token_endpoint: `${origin}/token`,
          ...(opts.registration === false ? {} : { registration_endpoint: `${origin}/register` }),
          code_challenge_methods_supported: ["S256"],
          grant_types_supported: ["authorization_code", "refresh_token"],
        });
      if (u.pathname === "/register") {
        const j = (await req.json()) as Record<string, unknown>;
        registered.push(j);
        return Response.json({ client_id: "cli_browser", redirect_uris: j.redirect_uris }, { status: 201 });
      }
      if (u.pathname === "/token") {
        const f = Object.fromEntries(new URLSearchParams(await req.text()));
        tokenCalls.push(f);
        const c = codes.get(f.code ?? "");
        if (!c || f.grant_type !== "authorization_code") return Response.json({ error: "invalid_grant" }, { status: 400 });
        codes.delete(f.code!);
        if (f.redirect_uri !== c.redirect || f.client_id !== c.clientId || (await challengeOf(f.code_verifier ?? "")) !== c.challenge) return Response.json({ error: "invalid_grant" }, { status: 400 });
        return Response.json({ access_token: "at_browser", refresh_token: "rt_browser", expires_in: 3600, token_type: "Bearer" });
      }
      if (u.pathname !== "/mcp") return new Response("not found", { status: 404 });
      if (req.headers.get("authorization") !== "Bearer at_browser") return Response.json({ error: "invalid_token" }, { status: 401, headers: { "www-authenticate": `Bearer resource_metadata="${origin}/.well-known/oauth-protected-resource/mcp"` } });
      if (req.method !== "POST") return new Response(null, { status: 405 });
      const s = new Server({ name: "notes-fake", version: "1" }, { capabilities: { tools: {} } });
      s.setRequestHandler(ListToolsRequestSchema, async () => ({ tools: [{ name: "notes_search", inputSchema: { type: "object", properties: { q: { type: "string" } } }, annotations: { readOnlyHint: true } }] }));
      const transport = new WebStandardStreamableHTTPServerTransport({ sessionIdGenerator: undefined, enableJsonResponse: true });
      await s.connect(transport);
      try {
        const res = await transport.handleRequest(req);
        return new Response(res.body ? await res.arrayBuffer() : null, { status: res.status, headers: res.headers });
      } finally {
        await s.close().catch(() => {});
      }
    },
  });
  origin = `http://127.0.0.1:${server.port}`;
  return {
    url: `${origin}/mcp`,
    origin,
    registered,
    tokenCalls,
    approve(authorizeUrl) {
      const a = new URL(authorizeUrl);
      const code = `code_${++n}`;
      codes.set(code, { challenge: a.searchParams.get("code_challenge")!, redirect: a.searchParams.get("redirect_uri")!, clientId: a.searchParams.get("client_id")! });
      const back = new URL(a.searchParams.get("redirect_uri")!);
      back.searchParams.set("code", code);
      back.searchParams.set("state", a.searchParams.get("state")!);
      return back.toString();
    },
    stop: () => void server.stop(true),
  };
}

const until = async (cond: () => boolean, ms = 10_000) => {
  const end = Date.now() + ms;
  while (!cond()) {
    if (Date.now() > end) throw new Error("timed out waiting");
    await new Promise((r) => setTimeout(r, 10));
  }
};

describe("PKCE and discovery, as functions", () => {
  test("S256 is BASE64URL(SHA-256(verifier)) with no padding (checked against Python hashlib)", async () => {
    expect(await challengeOf("dBjftJeZ4CVP-mJ92IjCwOXqsYrfzLoaCCs4K4Bq-DCQ")).toBe("mH2jP8VqL5uqiXxfHu7Hmpc5q_0cVPQGHAq0-nVbJbc");
  });

  test("a server with only an authorization endpoint is discovered; the sign-in page carries challenge, state and resource", async () => {
    const f = fakeBrowserMcp();
    try {
      const s = (await discover(f.url))!;
      expect(s.deviceEndpoint).toBeUndefined();
      expect(s.authorizationEndpoint).toBe(`${f.origin}/authorize`);
      const b = await startBrowser(s, "Ducter", "http://127.0.0.1:7777/oauth/callback");
      if ("error" in b) throw new Error(b.error);
      expect(f.registered[0]).toMatchObject({ client_name: "Ducter", redirect_uris: ["http://127.0.0.1:7777/oauth/callback"], grant_types: ["authorization_code", "refresh_token"], token_endpoint_auth_method: "none" });
      const a = new URL(b.authorizeUrl);
      expect(a.searchParams.get("response_type")).toBe("code");
      expect(a.searchParams.get("client_id")).toBe("cli_browser");
      expect(a.searchParams.get("code_challenge_method")).toBe("S256");
      expect(a.searchParams.get("code_challenge")).toBe(await challengeOf(b.verifier));
      expect(a.searchParams.get("resource")).toBe(f.url);
      expect(a.searchParams.get("scope")).toBe("read");
      expect(a.searchParams.get("state")).toBe(b.state);
      // The verifier never leaves Ducter.
      expect(b.authorizeUrl).not.toContain(b.verifier);
      const code = new URL(f.approve(b.authorizeUrl)).searchParams.get("code")!;
      const r = await finishBrowser(s, b, code);
      expect(r.state).toBe("done");
      expect(f.tokenCalls[0]).toMatchObject({ grant_type: "authorization_code", code_verifier: b.verifier, resource: f.url, redirect_uri: "http://127.0.0.1:7777/oauth/callback" });
      // Too late: expired, no request.
      expect((await finishBrowser(s, b, "x", fetch, b.expiresAt + 1)).state).toBe("expired");
    } finally {
      f.stop();
    }
  });

  test("refused: a plain-http address that isn't this computer, and a server with no registration", async () => {
    const f = fakeBrowserMcp({ registration: false });
    try {
      const s = (await discover(f.url))!;
      expect(await startBrowser(s, "Ducter", "http://192.168.1.20:7777/oauth/callback")).toHaveProperty("error");
      expect(await startBrowser(s, "Ducter", "https://home.example.ts.net/oauth/callback")).toEqual({ error: "the server needs a client id made by hand" });
    } finally {
      f.stop();
    }
  });

  test("the socket's origin is a bare http(s) origin, or nothing", () => {
    const r = (o?: string) => new Request("http://127.0.0.1/ws", { headers: o ? { origin: o } : {} });
    expect(wsOrigin(r("https://home.example.ts.net"))).toBe("https://home.example.ts.net");
    expect(wsOrigin(r("http://127.0.0.1:7777"))).toBe("http://127.0.0.1:7777");
    expect(wsOrigin(r("file://x"))).toBeUndefined();
    expect(wsOrigin(r("null"))).toBeUndefined();
    expect(wsOrigin(r())).toBeUndefined();
  });

  test("the page escapes the name and speaks the browser's language", () => {
    expect(callbackPage("done", "<b>x</b>", "en")).toContain("&lt;b&gt;x&lt;/b&gt; is connected");
    expect(langOf("zh-CN,zh;q=0.9")).toBe("zh");
    expect(langOf("en-US")).toBe("en");
    expect(callbackPage("done", "Notes", "zh")).toContain("已连上 Notes");
  });
});

describe("a browser sign-in through the home", () => {
  let t: ReturnType<typeof tempDir>;
  let f: FakeBrowserMcp;
  let core: Core;
  let base: string;
  beforeEach(() => {
    t = tempDir();
    f = fakeBrowserMcp();
    core = startCore({ dataDir: t.dir, port: 0, push: false, persona: { id: "default", name: "Ducter", identity: "x" } });
    base = `http://127.0.0.1:${core.port}`;
  });
  afterEach(async () => {
    await core.stop();
    f.stop();
    t.cleanup();
  });

  test("add → the sign-in page (no code, no QR) → back at /oauth/callback → connected, the token kept only at home", async () => {
    expect(await core.connections.add({ url: f.url, callbackBase: base })).toEqual({ ok: false, reason: "signing_in" });
    const v = core.connections.signInView()!;
    expect(v).toMatchObject({ kind: "browser", state: "waiting", name: "Notes" });
    expect(v.userCode).toBeUndefined();
    expect(v.qr).toBeUndefined();
    expect(new URL(v.verifyUrl!).searchParams.get("redirect_uri")).toBe(`${base}/oauth/callback`);
    const seen: string[] = [];
    core.connections.onSignIn((x) => seen.push(x.state));
    // The browser comes back with no device token: the callback is answered before the gate.
    const res = await fetch(f.approve(v.verifyUrl!), { headers: { "accept-language": "en" } });
    expect(res.status).toBe(200);
    expect(await res.text()).toContain("Notes is connected");
    await until(() => seen.includes("done"));
    const c = core.connections.view().find((x) => x.url === f.url)!;
    expect(c.name).toBe("Notes");
    expect(c.signIn).toBe(true);
    const tok = JSON.parse(readFileSync(join(t.dir, "connection-tokens.json"), "utf8"))[c.id];
    expect(tok).toMatchObject({ kind: "oauth", access: "at_browser", refresh: "rt_browser", clientId: "cli_browser" });
    expect(JSON.stringify(core.connections.view())).not.toContain("at_browser");
    // Used once: the same link again changes nothing.
    const again = await fetch(f.approve(v.verifyUrl!));
    expect(again.status).toBe(400);
    expect(await again.text()).toContain("no longer works");
  });

  test("a forged state is refused and the real sign-in still waits", async () => {
    await core.connections.add({ url: f.url, callbackBase: base });
    const res = await fetch(`${base}/oauth/callback?code=x&state=forged`);
    expect(res.status).toBe(400);
    expect(core.connections.signInView()?.state).toBe("waiting");
    expect(f.tokenCalls.length).toBe(0);
  });

  test("declined on the page: the card says so and nothing is saved", async () => {
    await core.connections.add({ url: f.url, callbackBase: base });
    const state = new URL(core.connections.signInView()!.verifyUrl!).searchParams.get("state")!;
    const seen: string[] = [];
    core.connections.onSignIn((x) => seen.push(x.state));
    const res = await fetch(`${base}/oauth/callback?error=access_denied&state=${state}`, { headers: { "accept-language": "zh-CN" } });
    expect(await res.text()).toContain("你在登录页上没同意");
    expect(seen).toEqual(["denied"]);
    expect(core.connections.view().some((x) => x.url === f.url)).toBe(false);
  });

  test("a client that said no address of its own: the sign-in can't start in the browser", async () => {
    expect(await core.connections.add({ url: f.url })).toEqual({ ok: false, reason: "sign_in_failed" });
    expect(core.connections.signInView()).toBeUndefined();
  });
});
