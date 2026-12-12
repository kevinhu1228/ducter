// How to start the pi Ducter installed itself.
import { existsSync } from "node:fs";
import { join } from "node:path";

/**
 * D1013: the pi Ducter installed with npm runs under Ducter's own Node. Its entry is
 * `#!/usr/bin/env node` and needs Node 22.19 or newer; Ducter's tools folder is last on PATH (D363:
 * the person's own copy of an agent wins), so on a computer whose own `node` is older the entry ran
 * under that one and died at its first import. The same trouble as DeepSeek Harness (D783), without
 * its launcher: OAR takes pi's command with arguments, so the Node is named in the command itself,
 * and a copy that is already installed needs nothing new on disk.
 *
 * The command to start instead of `pi`: the tools Node, then the entry. Only when the first `pi` on
 * PATH is the copy Ducter installed (a copy of the person's own earlier on PATH is theirs to run
 * their way). Undefined on Windows, where npm's own `.cmd` shim prefers the `node.exe` beside it.
 */
export function piOwnCommand(o: { dataDir: string; which: (cmd: string) => string | null; exists?: (p: string) => boolean; platform?: string }): [node: string, entry: string] | undefined {
  if ((o.platform ?? process.platform) === "win32") return undefined;
  const bin = join(o.dataDir, "tools", "node", "bin");
  const pi = join(bin, "pi");
  const node = join(bin, "node");
  return o.which("pi") === pi && (o.exists ?? existsSync)(node) ? [node, pi] : undefined;
}
