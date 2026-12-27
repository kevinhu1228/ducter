// D-PENDING-BROWSER without a browser: which frame session belongs to which tab (another tab's frame is
// never reached), what a frame starts goes to the task whose page it is on, and which frames are an
// "are you human" check. The rest needs a real Chrome: browser-frames-chrome.test.ts.
import { expect, test } from "bun:test";
import { join } from "node:path";
import { createBrowserHost } from "../src/browser/host.ts";
import { frameSessions, humanCheck } from "../src/browser/page.ts";
import { fakeChrome } from "./fake-chrome.ts";
import { tempDir } from "./helpers.ts";

test("a frame's session is its own tab's, nested ones too, and goes when Chrome lets it go", async () => {
  const td = tempDir();
  const chrome = fakeChrome();
  const host = createBrowserHost({ dataDir: td.dir, find: () => ({ path: "/opt/chrome" }), launch: chrome.launch, connect: chrome.connect });
  // The fake's browser says it has exited at once: hold the running one here.
  for (const id of ["t1", "t2"]) host.attach(id, { profile: "default", evidenceDir: join(td.dir, "ev"), downloads: join(td.dir, id) });
  const { b, targetId: one, sessionId } = await host.tab("t1");
  const two = await host.newTab("t2");
  // Frames only: a page's workers are never attached.
  expect(chrome.calls.find((c) => c.method === "Target.setAutoAttach" && c.sessionId === sessionId)?.params).toEqual({ autoAttach: true, waitForDebuggerOnStart: false, flatten: true, filter: [{ type: "iframe" }, { exclude: true }] });
  const attached = (on: string, frame: string, s: string, type = "iframe") => chrome.emit({ method: "Target.attachedToTarget", sessionId: on, params: { sessionId: s, targetInfo: { targetId: frame, type } } });
  attached(sessionId, "F1", "SF1");
  attached("SF1", "F2", "SF2"); // a frame in that frame
  attached(sessionId, "W", "SW", "worker");
  attached("nobody", "F3", "SF3");
  const mine = frameSessions(b, one);
  expect([mine("F1"), mine("F2"), mine("W"), mine("F3")]).toEqual(["SF1", "SF2", undefined, undefined]);
  expect(frameSessions(b, two.targetId)("F1")).toBeUndefined();
  // The nested frame's own frames are asked for as well.
  expect(chrome.calls.some((c) => c.method === "Target.setAutoAttach" && c.sessionId === "SF2")).toBe(true);
  // It went to another process: attached anew before the old session is let go.
  attached(sessionId, "F1", "SF1b");
  chrome.emit({ method: "Target.detachedFromTarget", params: { sessionId: "SF1" } });
  expect(mine("F1")).toBe("SF1b");
  chrome.emit({ method: "Target.detachedFromTarget", params: { sessionId: "SF1b" } });
  expect(mine("F1")).toBeUndefined();
  td.cleanup();
});

test("an \"are you human\" check is known by its address; a card form or a sign-in widget is not one", () => {
  for (const u of [
    "https://www.google.com/recaptcha/api2/anchor?k=x",
    "https://www.recaptcha.net/recaptcha/enterprise/bframe",
    "https://newassets.hcaptcha.com/captcha/v1/x/static/hcaptcha.html",
    "https://challenges.cloudflare.com/cdn-cgi/challenge-platform/h/b/turnstile/x",
    "https://client-api.arkoselabs.com/fc/gc/",
    "https://geo.captcha-delivery.com/captcha/?x=1",
    "https://shop.example/captcha/slide",
  ])
    expect([u, humanCheck(u)]).toEqual([u, true]);
  for (const u of ["https://js.stripe.com/v3/elements-inner-card.html", "https://accounts.google.com/gsi/button", "https://shop.example/pay", "https://www.google.com/maps/embed", "about:srcdoc", ""]) expect([u, humanCheck(u)]).toEqual([u, false]);
});
