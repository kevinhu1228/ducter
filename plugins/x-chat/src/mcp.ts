// A stdio MCP server with no dependencies: the plugin runs in Ducter's sandbox from its own folder, so
// it can't load the MCP SDK from Ducter's packages. One JSON-RPC message per line both ways:
// initialize, ping, tools/list and tools/call in; answers and notifications out. When its stdin ends
// (Ducter stopped it, or Ducter is gone) the process ends with it.

export interface ToolDef {
  name: string;
  title?: string;
  description: string;
  inputSchema: Record<string, unknown>;
  annotations: { readOnlyHint: boolean; destructiveHint?: boolean; openWorldHint?: boolean; title?: string };
}

/** What a tool answers: data (sent as JSON text), or a plain sentence saying why it didn't. */
export type ToolAnswer = { data: unknown } | { error: string };

export interface McpServer {
  /** One line in; the lines to write back (none for a notification). */
  handle(line: string): Promise<string[]>;
  /** A notification line to write (the caller writes it). */
  notice(method: string, params: Record<string, unknown>): string;
}

export function mcpServer(o: { name: string; version: string; instructions?: string; tools: ToolDef[]; call: (name: string, args: Record<string, unknown>) => Promise<ToolAnswer> }): McpServer {
  const reply = (id: unknown, result: unknown) => JSON.stringify({ jsonrpc: "2.0", id, result });
  const fail = (id: unknown, code: number, message: string) => JSON.stringify({ jsonrpc: "2.0", id, error: { code, message } });
  return {
    async handle(line) {
      let m: { id?: unknown; method?: string; params?: Record<string, unknown> };
      try {
        m = JSON.parse(line);
      } catch {
        return [fail(null, -32700, "parse error")];
      }
      if (m.id === undefined || m.id === null) return []; // a notification (initialized, cancelled)
      switch (m.method) {
        case "initialize":
          return [
            reply(m.id, {
              protocolVersion: typeof m.params?.protocolVersion === "string" ? m.params.protocolVersion : "2025-06-18",
              capabilities: { tools: {} },
              serverInfo: { name: o.name, version: o.version },
              ...(o.instructions ? { instructions: o.instructions } : {}),
            }),
          ];
        case "ping":
          return [reply(m.id, {})];
        case "tools/list":
          return [reply(m.id, { tools: o.tools })];
        case "tools/call": {
          const name = typeof m.params?.name === "string" ? m.params.name : "";
          const args = m.params?.arguments && typeof m.params.arguments === "object" ? (m.params.arguments as Record<string, unknown>) : {};
          if (!o.tools.some((t) => t.name === name)) return [reply(m.id, { isError: true, content: [{ type: "text", text: `no tool ${name}` }] })];
          let a: ToolAnswer;
          try {
            a = await o.call(name, args);
          } catch (e) {
            a = { error: (e as Error).message || String(e) };
          }
          if ("error" in a) return [reply(m.id, { isError: true, content: [{ type: "text", text: a.error }] })];
          return [reply(m.id, { content: [{ type: "text", text: JSON.stringify(a.data) }] })];
        }
        default:
          return [fail(m.id, -32601, `no method ${m.method}`)];
      }
    },
    notice(method, params) {
      return JSON.stringify({ jsonrpc: "2.0", method, params });
    },
  };
}

/** Runs a server on this process's stdin and stdout; the process ends when stdin does. */
export function serveStdio(server: McpServer): { notify: (method: string, params: Record<string, unknown>) => void } {
  const write = (line: string) => void process.stdout.write(line + "\n");
  let buf = "";
  process.stdin.setEncoding("utf8");
  process.stdin.on("data", (d: string) => {
    buf += d;
    let i: number;
    while ((i = buf.indexOf("\n")) >= 0) {
      const line = buf.slice(0, i).trim();
      buf = buf.slice(i + 1);
      if (!line) continue;
      // Each call answers on its own (JSON-RPC ids pair them): a slow send never holds up a read.
      void server.handle(line).then((out) => out.forEach(write), () => {});
    }
  });
  process.stdin.on("end", () => process.exit(0));
  process.stdin.on("close", () => process.exit(0));
  return { notify: (method, params) => write(server.notice(method, params)) };
}
