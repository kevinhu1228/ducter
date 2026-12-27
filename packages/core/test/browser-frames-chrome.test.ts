// D1186 against a real headless Chrome: another site's frame is read and acted on in place
// (a sign-in widget, a card form), every guard of the page holding inside it, and browser_do runs
// several steps with the very checks of the single tools. Only a real Chrome has what this rests on:
// frames in a renderer of their own, sessions Chrome attaches, input routed by where a point falls.
//
// The page is on 127.0.0.1; `far` is on localhost (another site: its own process and session) and
// `near` on 127.0.0.1 with another port (another origin of the same site: the same process).
//
// Needs a Chrome for Testing: DUCTER_TEST_CHROME=<its executable> (never the user's own Chrome; a
// throwaway profile under a temp data dir). Skipped without it.
import { afterAll, beforeAll, beforeEach, describe, expect, test } from "bun:test";
import { existsSync } from "node:fs";
import { join } from "node:path";
import type { Bodies, ServerFrame } from "@ducter/protocol";
import { staysHere } from "../src/browser/remote.ts";
import { startCore, type Core } from "../src/core.ts";
import { tempDir } from "./helpers.ts";

const CHROME = process.env.DUCTER_TEST_CHROME;
const run = CHROME && existsSync(CHROME) ? describe : describe.skip;

const PAN = "4242424242424242"; // Stripe's test Visa, never a real card
const OTP = "918273";
const PASSWORD = "correct-horse-battery-staple-9";

const html = (title: string, body: string) => new Response(`<!doctype html><meta charset="utf-8"><title>${title}</title><style>body{margin:8px}</style>${body}`, { headers: { "content-type": "text/html" } });
const HIT = `<script>const hit = (k) => fetch("/hit?" + encodeURIComponent(k));</script>`;

run("Another site's frame, and several steps in one call (D1186)", () => {
  let site: ReturnType<typeof Bun.serve>;
  let near: ReturnType<typeof Bun.serve>;
  let far: ReturnType<typeof Bun.serve>;
  let core: Core;
  let td: ReturnType<typeof tempDir>;
  let base = "";
  let hits: string[] = [];
  const said: string[] = [];
  const methods = new Set<string>();
  const ctx = { role: "task" as const, taskId: "t1" };
  const call = async (name: string, args: object = {}) => {
    try {
      const out = String(await core.mcp.call(ctx, name, args));
      said.push(out);
      return out;
    } catch (e) {
      said.push((e as Error).message);
      throw e;
    }
  };
  const open = (path: string) => call("browser_open", { url: `${base}${path}` });
  const refOf = (read: string, words: string) => {
    const line = read.split("\n").find((l) => /^\[\d+\]/.test(l) && l.includes(words));
    if (!line) throw new Error(`no [n] with "${words}" in:\n${read}`);
    return Number(line.match(/^\[(\d+)\]/)![1]);
  };
  const until = async (ok: () => unknown, ms = 5_000) => {
    for (const end = Date.now() + ms; !ok() && Date.now() < end; ) await Bun.sleep(20);
    return !!ok();
  };
  const tab = async (expression: string) => {
    const { b, sessionId } = await core.ducterBrowser!.host.tab("t1");
    return (await b.cdp.send("Runtime.evaluate", { expression, returnByValue: true, awaitPromise: true }, sessionId)).result.value;
  };
  /** The same, inside the page's one frame that Chrome runs apart. */
  const inFar = async (expression: string) => {
    const { b } = await core.ducterBrowser!.host.tab("t1");
    const f = [...b.frames.values()].at(-1)!;
    return (await b.cdp.send("Runtime.evaluate", { expression, returnByValue: true }, f.sessionId)).result.value;
  };
  const decisions = () => core.log.read({ fromSeq: 0, limit: 10_000, kinds: ["decision"] }).map((e) => e.body as Bodies["decision"]);

  beforeAll(() => {
    const serve = (hostname: string, pages: Record<string, () => Response>) =>
      Bun.serve({
        port: 0,
        hostname,
        fetch(req) {
          const u = new URL(req.url);
          if (u.pathname === "/hit") return hits.push(decodeURIComponent(u.search.slice(1))), new Response("ok");
          return pages[u.pathname]?.() ?? new Response("no", { status: 404 });
        },
      });
    const inner: Record<string, () => Response> = {
      "/widget": () => html("Widget", `${HIT}<p>Words inside</p><button onclick="hit('widget')">Press inside</button><label for=t>Note</label><input id=t oninput="hit('note ' + this.value)">`),
      "/login": () => html("Login", `<label for=u>User</label><input id=u><label for=p>Password</label><input id=p type=password value="${PASSWORD}"><label for=c>Code</label><input id=c autocomplete=one-time-code value="${OTP}">`),
      "/card": () => html("Card", `${HIT}<label for=n>Card number</label><input id=n name=cardnumber autocomplete=cc-number oninput="hit('pan ' + this.value.length)"><label for=h>Name on card</label><input id=h>`),
      "/pay": () => html("Pay", `${HIT}<form onsubmit="event.preventDefault();hit('paid')"><label for=v>Voucher</label><input id=v><button id=b>Pay $48.00</button></form>`),
      "/captcha/box": () => html("Check", `${HIT}<label><input type=checkbox onclick="hit('human')"> I'm not a robot</label>`),
      "/address": () => html("Address", `<label for=a>Passport</label><input id=a>`),
      "/gone": () => html("Other", `<button>Something else</button>`),
      "/nest": () => html("Nest", `<p>Middle words</p><iframe src="${base}/slot" style="width:300px;height:90px;border:7px solid;padding:5px"></iframe>`),
    };
    far = serve("localhost", inner);
    near = serve("127.0.0.1", inner);
    const F = `http://localhost:${far.port}`;
    const N = `http://127.0.0.1:${near.port}`;
    const frame = (src: string, style = "width:420px;height:160px") => `<iframe src="${src}" style="${style}"></iframe>`;
    site = serve("127.0.0.1", {
      "/far": () => html("Far", `<p>Before</p>${frame(`${F}/widget`)}<p>After</p>`),
      "/near": () => html("Near", `<p>Before</p>${frame(`${N}/widget`)}<p>After</p>`),
      "/low": () => html("Low", `<p style="height:2600px">Tall</p>${frame(`${F}/widget`, "width:420px;height:160px;border:9px solid;padding:11px")}`),
      "/scaled": () => html("Scaled", `<div style="transform:scale(.5);transform-origin:0 0">${frame(`${F}/widget`, "width:900px;height:500px")}</div>`),
      "/nested": () => html("Nested", frame(`${F}/nest`, "width:420px;height:200px")),
      "/slot": () => html("Slot", `${HIT}<button onclick="hit('slot')">Deep button</button>`),
      "/covered": () => html("Covered", `${frame(`${F}/widget`)}<div id=c style="position:fixed;inset:0;background:#fffa">Join our club</div>`),
      "/unseen": () => html("Unseen", `<p>Words</p>${frame(`${F}/widget`, "width:420px;height:160px;opacity:0")}`),
      "/login": () => html("Sign in", frame(`${F}/login`)),
      "/checkout": () => html("Checkout", `${HIT}<p>Total $48.00</p><form onsubmit="event.preventDefault();hit('ordered')">${frame(`${F}/card`)}<label for=m>Message</label><input id=m><button aria-label="Next"></button></form>`),
      "/payframe": () => html("Pay frame", `<button id=o>Outside</button>${frame(`${F}/pay`)}`),
      "/paynear": () => html("Pay near", frame(`${N}/pay`)),
      "/captcha": () => html("Human", `<p>One more step</p>${frame(`${F}/captcha/box`)}`),
      "/address": () => html("Address", frame(`${F}/address`)),
      "/form": () =>
        html("Form", `${HIT}<label for=a>First</label><input id=a><label for=b>Second</label><input id=b><label for=s>Size</label><select id=s><option>Small<option>Large</select><label for=p>Password</label><input id=p type=password>
<button onclick="setTimeout(()=>{const x=document.createElement('p');x.textContent='All saved';document.body.append(x)},700);hit('save '+a.value+' '+b.value+' '+s.value)">Save</button><button onclick="hit('confirm '+confirm('Sure?'))">Ask</button><button onclick="hit('pay')">Pay now</button><a href="/next">Next page</a>`),
      "/next": () => html("Next", `<p>Arrived</p><button onclick="1">Save</button>`),
    });
    base = `http://127.0.0.1:${site.port}`;
    td = tempDir();
    core = startCore({ dataDir: td.dir, port: 0, push: false, browser: { find: () => ({ path: CHROME!, version: "test" }), idleMs: 60_000 } });
    core.log.append({ stream: "task:t1", origin: "partner", kind: "task_open", body: { taskId: "t1", title: "Try frames", project: "", place: { kind: "browser", device: "local", profile: "default" }, harness: "codex", brief: "Try frames." } });
    core.tasks.setState("t1", "working", "hot");
    core.ducterBrowser!.port.attach("t1", { profile: "default", evidenceDir: join(td.dir, "evidence", "t1"), downloads: join(td.dir, "scratch", "t1") });
    core.autofill.store.put({ kind: "card", name: "Ada Lovelace", number: PAN, expMonth: 8, expYear: 2029 });
    core.autofill.store.put({ kind: "signin", site: base, username: "ada@example.com", password: "another-made-up-password" });
    core.autofill.store.put({ kind: "detail", values: { passport_number: "X1234567" } });
  });

  beforeEach(async () => {
    hits = [];
    const { b } = await core.ducterBrowser!.host.tab("t1");
    const send = b.cdp.send as ((...a: any[]) => Promise<any>) & { seen?: true };
    if (send.seen) return;
    b.cdp.send = Object.assign((...a: Parameters<typeof send>) => (methods.add(a[0]), send(...a)), { seen: true as const });
  });

  afterAll(async () => {
    await core?.stop();
    for (const s of [site, near, far]) s?.stop(true);
    td?.cleanup();
  });

  // ---------- reading and acting ----------

  for (const path of ["/far", "/near"])
    test(`a frame of another ${path === "/far" ? "site" : "origin on the same site"} is read in place, pressed and typed into`, async () => {
      const read = await open(path);
      expect(read).toMatch(/Before[\s\S]*\(a frame from (localhost|127\.0\.0\.1):\)[\s\S]*Words inside[\s\S]*\(end of the frame from [\s\S]*After/);
      expect(await call("browser_click", { ref: refOf(read, "Press inside") })).toContain('"Press inside"');
      expect(await until(() => hits.includes("widget"))).toBe(true);
      expect(await call("browser_type", { ref: refOf(read, "Note"), text: "Ada" })).toContain("Typed into");
      expect(await until(() => hits.includes("note Ada"))).toBe(true);
      // Its numbers stay with its elements, as the page's do.
      expect(refOf(await call("browser_read"), "Note")).toBe(refOf(read, "Note"));
    }, 30_000);

  test("a frame below the fold (with a border and padding), a scaled one, and a frame in a frame: the press lands", async () => {
    for (const [path, words, hit] of [["/low", "Press inside", "widget"], ["/scaled", "Press inside", "widget"], ["/nested", "Deep button", "slot"]] as const) {
      hits = [];
      await call("browser_click", { ref: refOf(await open(path), words) });
      expect([path, await until(() => hits.includes(hit))]).toEqual([path, true]);
    }
  }, 45_000);

  test("what covers a frame stops the press; a frame nobody can see isn't read", async () => {
    const read = await open("/covered");
    await expect(call("browser_click", { ref: refOf(read, "Press inside") })).rejects.toThrow(/covered by .*Join our club/);
    expect(await open("/unseen")).not.toContain("Press inside");
    expect(hits).toEqual([]);
  }, 30_000);

  test("a number from a frame that went to another page, or away, is stale", async () => {
    const one = refOf(await open("/far"), "Press inside");
    await inFar(`location.href = "/gone"`);
    await until(async () => (await inFar("document.title")) === "Other");
    await Bun.sleep(300);
    await expect(call("browser_click", { ref: one })).rejects.toThrow(/stale: the frame it was in/);
    const two = refOf(await open("/far"), "Press inside");
    await tab(`document.querySelector("iframe").remove()`);
    await expect(call("browser_click", { ref: two })).rejects.toThrow(/stale: the frame it was in/);
    expect(hits).toEqual([]);
  }, 30_000);

  // ---------- every guard, inside ----------

  test("a password or one-time code in a frame is never read nor typed", async () => {
    const read = await open("/login");
    expect(read).toContain("password field");
    expect(read).toContain("one-time-code field");
    expect(read).not.toContain(PASSWORD);
    expect(read).not.toContain(OTP);
    for (const f of ["password field", "one-time-code field"]) await expect(call("browser_type", { ref: refOf(read, f), text: "x" })).rejects.toThrow(/browser_ask_sign_in/);
    expect(await inFar("document.getElementById('p').value")).toBe(PASSWORD);
  }, 30_000);

  test("a saved sign-in never goes into another site's frame on its own site's page", async () => {
    const read = await open("/login");
    const handle = core.autofill.store.view().items.find((i) => i.kind === "signin")!.handle;
    await expect(call("browser_fill", { ref: refOf(read, '"User"'), use: handle, part: "username" })).rejects.toThrow(/in a frame from localhost.*only on their own site/);
    expect(await inFar("document.getElementById('u').value")).toBe("");
  }, 30_000);

  test("a private detail in a frame asks for the frame's site by name", async () => {
    const read = await open("/address");
    await call("browser_fill", { ref: refOf(read, "Passport"), use: "me.passport_number" });
    expect(decisions().at(-1)!.fill).toMatchObject({ site: `localhost:${far.port}`, page: new URL(base).host });
    expect(await inFar("document.getElementById('a').value")).toBe("");
  }, 30_000);

  test("a pay button in a frame is refused: a click, Enter on it, Enter in its form", async () => {
    const read = await open("/payframe");
    await expect(call("browser_click", { ref: refOf(read, "Pay $48.00") })).rejects.toThrow(/paying is the user's own tap/);
    await expect(call("browser_type", { ref: refOf(read, "Voucher"), text: "x", submit: true })).rejects.toThrow(/paying is the user's own tap/);
    await call("browser_type", { ref: refOf(read, "Voucher"), text: "x" });
    await expect(call("browser_press", { key: "Enter" })).rejects.toThrow(/paying is the user's own tap/);
    await call("browser_press", { key: "Tab" });
    for (const key of ["Enter", "Space"]) await expect(call("browser_press", { key })).rejects.toThrow(/paying is the user's own tap/);
    await expect(call("browser_do", { steps: [{ do: "press", key: "Enter" }] })).rejects.toThrow(/paying is the user's own tap/);
    await Bun.sleep(200);
    expect(hits).toEqual([]);
  }, 30_000);

  test("an \"are you human\" check in a frame is the person's: never read, never pressed by a key", async () => {
    const read = await open("/captcha");
    expect(read).toContain('"are you human" check from localhost');
    expect(read).not.toContain("not a robot");
    await call("browser_press", { key: "Tab" });
    await expect(call("browser_press", { key: "Space" })).rejects.toThrow(/can't look into/);
    expect(hits).toEqual([]);
  }, 30_000);

  test("in the person's turn nothing of a frame is read", async () => {
    await open("/far");
    const frames: ServerFrame[] = [];
    const sink = { send: (f: ServerFrame) => void frames.push(f) };
    const live = core.ducterBrowser!.live;
    const id = (await live.watch(sink, "t1", { width: 1000, height: 700 }))!;
    await live.turn(sink, id, true);
    for (const [name, args] of [["browser_read", {}], ["browser_click", { ref: 1 }], ["browser_do", { steps: [{ do: "press", key: "Tab" }] }]] as const) await expect(call(name, args)).rejects.toThrow(/user's turn/);
    await live.turn(sink, id, false);
    await live.close(sink, id);
    expect(await call("browser_read")).toContain("Words inside");
  }, 30_000);

  // ---------- several steps in one call ----------

  test("browser_do: a form in one call, waiting for what it sets off", async () => {
    const read = await open("/form");
    const out = await call("browser_do", {
      steps: [
        { do: "type", ref: refOf(read, "First"), text: "Ada" },
        { do: "type", ref: refOf(read, "Second"), text: "Byron" },
        { do: "select", ref: refOf(read, "Size"), text: "large" },
        { do: "click", ref: refOf(read, '"Save"') },
        { do: "wait_for", text: "all saved" },
      ],
    });
    expect(out).toMatch(/1\. Typed into[\s\S]*3\. Chose "Large"[\s\S]*4\. Clicked[\s\S]*5\. "all saved" is on the page[\s\S]*On screen now/);
    expect(hits).toEqual(["save Ada Byron Large"]);
  }, 30_000);

  test("browser_do stops at the first step that fails, a dialog, a new page, or a guard, and says what wasn't done", async () => {
    let read = await open("/form");
    const save = () => ({ do: "click", ref: refOf(read, '"Save"') });
    const first = () => ({ do: "type", ref: refOf(read, "First"), text: "Ada" });
    expect(await call("browser_do", { steps: [first(), { do: "select", ref: refOf(read, "Size"), text: "huge" }, save()] })).toMatch(/2\. select failed: .*no choice matching[\s\S]*1 step was not done/);
    expect(await call("browser_do", { steps: [first(), { do: "type", ref: refOf(read, "password field"), text: "x" }, save()] })).toMatch(/2\. type failed: .*password[\s\S]*not done/);
    expect(await call("browser_do", { steps: [first(), { do: "click", ref: refOf(read, "Pay now") }, save()] })).toMatch(/2\. click failed: .*paying is the user's own tap/);
    expect(hits).toEqual([]);
    const asked = await call("browser_do", { steps: [{ do: "click", ref: refOf(read, '"Ask"') }, save()] });
    expect(asked).toMatch(/see first: 1 step was not done[\s\S]*Ducter answered Cancel/);
    expect(await until(() => hits.length)).toBe(true);
    expect(hits).toEqual(["confirm false"]);
    read = await open("/form");
    const moved = await call("browser_do", { steps: [{ do: "click", ref: refOf(read, "Next page") }, save(), save()] });
    expect(moved).toMatch(/the page changed: 2 steps were not done[\s\S]*The page went to Next/);
    expect(hits).toEqual(["confirm false"]);
  }, 45_000);

  test("browser_do does nothing of a list that is empty or holds an unknown step, and at most 8 of a longer one", async () => {
    const read = await open("/form");
    const t = { do: "type", ref: refOf(read, "First"), text: "Ada" };
    await expect(call("browser_do", { steps: [] })).rejects.toThrow(/at least one/);
    await expect(call("browser_do", { steps: [t, { do: "script", text: "1" }] })).rejects.toThrow(/unknown step "script".*nothing was done/);
    expect(await tab("a.value")).toBe("");
    // The same key again and again, which the page leaves alone: on a Mac this froze the tab.
    const out = await call("browser_do", { steps: [...Array(9).fill({ do: "press", key: "Escape" }), t] });
    expect(out).toMatch(/8\. Pressed Escape[\s\S]*one call does at most 8: 2 steps were not done/);
    expect(await tab("a.value")).toBe("");
  }, 30_000);

  // Last of the guards: its Go stays open for this site for 15 minutes.
  test("a card form in a frame: never typed, the button beside it pays, filled only after the Go, never told", async () => {
    const read = await open("/checkout");
    const num = refOf(read, "Card number");
    expect(read).toContain("card number field");
    await expect(call("browser_type", { ref: num, text: PAN })).rejects.toThrow(/card field/);
    await expect(call("browser_fill", { ref: num, use: "card:visa-4242" })).rejects.toThrow(/Go on a pay card/);
    // The button has no word of paying, and the card's fields aren't in its own page: still a pay press.
    await expect(call("browser_click", { ref: refOf(read, "Next") })).rejects.toThrow(/paying is the user's own tap/);
    await expect(call("browser_type", { ref: refOf(read, "Message"), text: "hi", submit: true })).rejects.toThrow(/paying is the user's own tap/);
    expect(hits).toEqual([]);

    await call("browser_ask_to_pay", { use: "card:visa-4242", amount: "48.00", currency: "USD", what: "A kettle" });
    const d = decisions().at(-1)!;
    expect(d.pay?.site).toBe(new URL(base).host); // the page's site, not its frame's
    expect(d.pay?.frame).toBe(`localhost:${far.port}`); // and whose form it is, as a fact of its own (D1186)
    const ws = new WebSocket(core.url);
    await new Promise((r) => (ws.onopen = r));
    ws.send(JSON.stringify({ t: "hello" }));
    ws.send(JSON.stringify({ t: "decide", decisionId: d.decisionId, option: "go", cvc: "737" }));
    expect(await until(() => !core.decisions.isPending(d.decisionId))).toBe(true);
    ws.close();
    expect(await call("browser_fill", { ref: num, use: "card:visa-4242", part: "number" })).toContain("in the frame from localhost");
    expect(await until(() => hits.includes("pan 16"))).toBe(true);
    // Even if the frame drops Ducter's mark, a read hides it.
    await inFar(`document.getElementById("n").removeAttribute("data-ducter-filled")`);
    expect(await call("browser_read")).toMatch(/card number field "Card number".*hidden\)/);
    await expect(call("browser_type", { ref: num, text: "1" })).rejects.toThrow(/filled from saved/);
    await call("browser_click", { ref: refOf(await call("browser_read"), "Next") });
    expect(await until(() => hits.includes("ordered"))).toBe(true);

    // A pay button in a frame: only in the one the card named.
    hits = [];
    await expect(call("browser_click", { ref: refOf(await open("/paynear"), "Pay $48.00") })).rejects.toThrow(/paying is the user's own tap/);
    expect(hits).toEqual([]);
    await call("browser_click", { ref: refOf(await open("/payframe"), "Pay $48.00") });
    expect(await until(() => hits.includes("paid"))).toBe(true);

    await open("/checkout");
    // The Go is still open; the frame now shows another site's card form, which the card never named.
    hits = [];
    await tab(`document.querySelector("iframe").src = "http://127.0.0.1:${near.port}/card"`);
    let now = "";
    for (const end = Date.now() + 5_000; !now.includes("a frame from 127.0.0.1") && Date.now() < end; ) now = await call("browser_read");
    await expect(call("browser_fill", { ref: refOf(now, "Card number"), use: "card:visa-4242", part: "number" })).rejects.toThrow(/nothing was filled.*browser_ask_to_pay again/);
    await Bun.sleep(200);
    expect(hits).toEqual([]);
    await call("browser_ask_to_pay", { use: "card:visa-4242", amount: "48.00", currency: "USD", what: "A kettle" });
    expect(decisions().at(-1)!.pay).toMatchObject({ site: new URL(base).host, frame: `127.0.0.1:${near.port}` });
  }, 45_000);

  // ---------- what leaves the browser's computer ----------

  test("nothing a frame needed is what a worker refuses, and no secret was told or logged", () => {
    expect(methods.has("Target.setAutoAttach")).toBe(true);
    expect([...methods].filter(staysHere)).toEqual([]);
    const everything = said.join("\n") + JSON.stringify(core.log.read({ fromSeq: 0, limit: 100_000 }));
    for (const s of [PAN, PASSWORD, OTP, "another-made-up-password", "X1234567"]) expect(everything).not.toContain(s);
  });
});
