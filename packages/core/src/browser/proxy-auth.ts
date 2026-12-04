// D840 (issue #433): a proxy's password, answered where the proxy asks for it. Chrome's command
// line can't carry credentials (they would show in `ps`), so the password is handed only to the
// computer that runs Chrome, at launch, and answered over CDP: `Fetch.enable({handleAuthRequests})`
// once, then every `Fetch.authRequired` from the proxy gets `Fetch.continueWithAuth` with the
// credentials. It stays in this closure (and Chrome's own memory); it is never written to a
// settings file, a flag or a log. Fetch pauses other requests while it is on, so every
// `Fetch.requestPaused` that isn't an auth challenge is continued as it was.
//
// A challenge from a page (source "Server") is never answered with the proxy's password.
import type { CdpConn } from "./cdp.ts";

export interface ProxyAuth {
  username: string;
  password: string;
}

/** How many auth answers is one proxy allowed? Chrome caches them; a wrong one would loop. */
const MAX_ANSWERS = 20;

/**
 * Turn on Fetch auth handling on one CDP connection and answer every proxy challenge. Returns a
 * function that stops answering (the connection closing does the same).
 */
export async function attachProxyAuth(cdp: CdpConn, auth: ProxyAuth): Promise<() => void> {
  let answers = 0;
  const off = cdp.on((e) => {
    if (e.method === "Fetch.requestPaused") {
      const requestId = e.params?.requestId;
      if (typeof requestId === "string") void cdp.send("Fetch.continueRequest", { requestId }).catch(() => {});
      return;
    }
    if (e.method !== "Fetch.authRequired") return;
    const requestId = e.params?.requestId;
    if (typeof requestId !== "string") return;
    const source = e.params?.authChallenge?.source;
    if (source !== "Proxy") {
      // A page's own sign-in is not ours to answer: leave it as Chrome would.
      void cdp.send("Fetch.continueWithAuth", { requestId, authChallengeResponse: { response: "Default" } }).catch(() => {});
      return;
    }
    if (answers++ >= MAX_ANSWERS) {
      void cdp.send("Fetch.continueWithAuth", { requestId, authChallengeResponse: { response: "CancelAuth" } }).catch(() => {});
      return;
    }
    void cdp
      .send("Fetch.continueWithAuth", { requestId, authChallengeResponse: { response: "ProvideCredentials", username: auth.username, password: auth.password } })
      .catch(() => {});
  });
  await cdp.send("Fetch.enable", { handleAuthRequests: true });
  return off;
}
