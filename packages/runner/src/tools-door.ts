// D1100 (design/link.md, part 3): the address on this computer where its agents reach Ducter's tools.
// It passes each call to the home. While the home is away it waits, then answers the call itself, so
// an agent's connection never breaks and it never gives the tools up (D1040). The device key is added
// here: it is no longer in an agent's configuration.
export interface ToolsDoor {
  /** http://127.0.0.1:<port> */
  base: string;
  stop(): void;
}

/** How long a call waits for a home that is away (agents give a tool call 60 s or more). */
export const TOOLS_HOLD_MS = 45_000;
const RETRY_MS = 1000;

const AWAY = "Error: Ducter can't be reached right now, and nothing was recorded. Carry on with the work, and make this call again later.";

export function openToolsDoor(o: { home(): string; deviceToken(): string; holdMs?: number; retryMs?: number; fetch?: typeof fetch }): ToolsDoor {
  const go = o.fetch ?? fetch;
  const hold = o.holdMs ?? TOOLS_HOLD_MS;
  const server = Bun.serve({
    hostname: "127.0.0.1",
    port: 0,
    idleTimeout: 0,
    async fetch(req) {
      const url = new URL(req.url);
      if (url.pathname !== "/mcp") return new Response("not found", { status: 404 });
      const body = req.method === "POST" ? await req.text() : undefined;
      const headers = new Headers(req.headers);
      for (const h of ["host", "connection", "content-length", "accept-encoding"]) headers.delete(h);
      if (o.deviceToken()) headers.set("X-Ducter-Device", o.deviceToken()); // none on the home itself
      // One id for this call however often it is sent: the home answers a repeat, never runs it again.
      headers.set("X-Ducter-Call", crypto.randomUUID());
      for (const end = Date.now() + hold; ; ) {
        try {
          const r = await go(o.home().replace(/\/+$/, "") + url.pathname + url.search, { method: req.method, headers, ...(body === undefined ? {} : { body }) });
          // A gateway in front of a home that is restarting.
          if (r.status !== 502 && r.status !== 503 && r.status !== 504) {
            const out = new Headers(r.headers);
            for (const h of ["content-encoding", "content-length", "transfer-encoding", "connection"]) out.delete(h);
            return new Response(await r.arrayBuffer(), { status: r.status, headers: out });
          }
        } catch {
          /* away: once more until the hold is over */
        }
        if (Date.now() >= end || req.signal.aborted) return away(body);
        await Bun.sleep(o.retryMs ?? RETRY_MS);
      }
    },
  });
  return { base: `http://127.0.0.1:${server.port}`, stop: () => void server.stop(true) };
}

/** A tool call gets an ordinary failed result; anything else, a plain 503. */
function away(body: string | undefined): Response {
  try {
    const m = JSON.parse(body ?? "") as { id?: unknown; method?: string };
    if (m.method === "tools/call" && m.id !== undefined) return Response.json({ jsonrpc: "2.0", id: m.id, result: { content: [{ type: "text", text: AWAY }], isError: true } });
  } catch {
    /* not one JSON-RPC message */
  }
  return new Response("Ducter can't be reached right now", { status: 503 });
}
