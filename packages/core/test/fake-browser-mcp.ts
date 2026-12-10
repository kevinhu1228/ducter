// D955: a fake remote MCP server that signs in only in the browser (authorization code with PKCE
// S256, dynamic registration, no device endpoint: Linear/Notion-like), over real HTTP on loopback.
import { Server } from "@modelcontextprotocol/sdk/server/index.js";
import { WebStandardStreamableHTTPServerTransport } from "@modelcontextprotocol/sdk/server/webStandardStreamableHttp.js";
import { ListToolsRequestSchema } from "@modelcontextprotocol/sdk/types.js";
import { challengeOf } from "../src/mcp-oauth.ts";

export interface FakeBrowserMcp {
  url: string;
  origin: string;
  registered: Record<string, unknown>[];
  tokenCalls: Record<string, string>[];
  /** The person signs in on the page: the redirect it would send the browser to. */
  approve(authorizeUrl: string): string;
  stop(): void;
}

/** A server with authorization_endpoint and registration, no device endpoint (Linear/Notion-like). */
export function fakeBrowserMcp(opts: { registration?: boolean } = {}): FakeBrowserMcp {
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
