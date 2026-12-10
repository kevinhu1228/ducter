// D941 (design/plugins.md): `ducter plugin add <folder|git-url>` for a connector plugin, and
// `ducter plugin remove <id>` for one. A connector is a connection the running home adds through its
// broker, so these talk to this computer's home (as `plugin dev` does) and never write its files
// themselves. A key (`auth: token`) is read from stdin with `--with-token` (as `git login` does), so
// it never sits in the shell's history; `auth: oauth` prints the provider's page and code and waits
// for the sign-in to finish, as `git login` does.
import type { ServerFrame } from "@ducter/protocol";
import { readInstalledLedger } from "@ducter/core/src/plugins/ledger.ts";
import { connect, type Conn } from "./client.ts";
import type { T } from "./i18n.ts";

type Answer = Extract<ServerFrame, { t: "connector_answer" }>;
type SignIn = Extract<ServerFrame, { t: "connection_signin" }>;

export interface ConnectorCmdCtx {
  t: T;
  json: boolean;
  port: number;
  print: (s: string) => void;
  /** `--with-token`: the key comes on stdin. */
  withToken?: boolean;
  stdin?: () => Promise<string>;
  /** Tests: how long to wait for a sign-in (default: until it ends, at most 15 minutes). */
  signInMs?: number;
}

const isAnswer = (f: ServerFrame): f is Answer => f.t === "connector_answer";
const isSignIn = (f: ServerFrame): f is SignIn => f.t === "connection_signin";

async function home(c: ConnectorCmdCtx): Promise<Conn | undefined> {
  // The address dialed, as the socket's Origin: a server that signs in only in the browser sends
  // the person back to this home (D955), on this computer.
  const conn = await connect({ kind: "local", port: c.port }, { timeoutMs: 3000, origin: `http://127.0.0.1:${c.port}` });
  if (!conn) c.print(c.t("plugin.dev.noHome"));
  return conn;
}

function say(c: ConnectorCmdCtx, a: Answer | undefined, name: string): number {
  if (c.json) c.print(JSON.stringify(a ?? { ok: false, error: "no_answer" }, null, 2));
  else if (!a?.ok) c.print(c.t("plugin.error", { code: a?.error ?? "no_answer", detail: a?.detail ?? "" }));
  else if (a.op === "remove") c.print(c.t("plugin.removed", { id: a.id }));
  else c.print(c.t("plugin.connector.added", { name }));
  return a?.ok ? 0 : 1;
}

/** Installs a connector plugin from its manifest (already read and checked by the caller). */
/** `dir` (phase 2): the folder of a connector that ships its own server; the home reads and copies it. */
export async function addConnector(c: ConnectorCmdCtx, manifest: { id: string; name: { en: string }; connector?: { auth: string; mcp: { url: string } | { command: string[] } } }, raw: unknown, dir?: string): Promise<number> {
  let token: string | undefined;
  if (manifest.connector?.auth === "token") {
    if (!c.withToken) {
      c.print(c.t("plugin.connector.needsToken"));
      return 2;
    }
    token = (await (c.stdin ?? (() => Bun.stdin.text()))()).trim();
    if (!token) {
      c.print(c.t("plugin.connector.needsToken"));
      return 2;
    }
  }
  const conn = await home(c);
  if (!conn) return 1;
  try {
    // Subscribed to connections, so an OAuth sign-in's code and end reach this terminal.
    conn.send({ t: "connections" });
    const signIns: SignIn["signIn"][] = [];
    const off = conn.on((f) => void (isSignIn(f) && signIns.push(f.signIn)));
    const local = !!manifest.connector && "command" in manifest.connector.mcp;
    conn.send({ t: "connector_install", ...(local && dir ? { dir } : { manifest: raw }), ...(token ? { token } : {}) });
    const a = await conn.next(isAnswer, 60_000);
    if (!a?.ok || !a.signingIn) {
      off();
      return say(c, a, manifest.name.en);
    }
    // OAuth: the provider's own page, then wait for the end.
    const first = signIns.at(-1) ?? (await conn.next(isSignIn, 10_000))?.signIn;
    off();
    if (first && !c.json) {
      const url = first.verifyUrlComplete ?? first.verifyUrl ?? "";
      c.print(first.userCode ? c.t("plugin.connector.signIn", { url, code: first.userCode }) : c.t("plugin.connector.signInBrowser", { url }));
    }
    const until = c.signInMs ?? Math.min(15 * 60_000, first?.expiresAt ? Math.max(1000, Date.parse(first.expiresAt) - Date.now()) : 15 * 60_000);
    const end = first && first.state !== "waiting" ? first : (await conn.next((f): f is SignIn => isSignIn(f) && f.signIn.state !== "waiting", until))?.signIn;
    const ok = end?.state === "done";
    if (c.json) c.print(JSON.stringify({ ...a, signIn: end?.state ?? "waiting", ...(end?.id ? { connectionId: end.id } : {}) }, null, 2));
    else c.print(ok ? c.t("plugin.connector.added", { name: manifest.name.en }) : c.t("plugin.error", { code: end?.state ?? "sign_in_open", detail: "" }));
    return ok ? 0 : 1;
  } finally {
    conn.close();
  }
}

/** Whether `id` is an installed connector plugin (read from the ledger; the home removes it). */
export function isConnector(dataDir: string, id: string): boolean {
  return readInstalledLedger(dataDir)[id]?.pluginKind === "connector";
}

/** Removes a connector plugin through the home: its connection (its token revoked) and its record. */
export async function removeConnector(c: ConnectorCmdCtx, id: string): Promise<number> {
  const conn = await home(c);
  if (!conn) return 1;
  try {
    conn.send({ t: "connector_remove", id });
    return say(c, await conn.next(isAnswer, 15_000), id);
  } finally {
    conn.close();
  }
}
