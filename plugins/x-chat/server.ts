// X Chat's own MCP server (D941 phase 2b): Ducter starts it once in its sandbox and keeps it running
// (`mcp.stays`). It reads the person's encrypted DMs, hears new ones on X's activity stream, and sends
// a reply only when a tool call asks (each message_send is a Go card in Ducter first). research/315.
import { run } from "./src/main.ts";
import { xdkCipher } from "./src/xdk.ts";

await run(xdkCipher);
