// The browser benchmark's fixture sites: one shop-like site on http://127.0.0.1:<a> and another
// site on http://localhost:<b>, so a frame from the second is a real cross-site frame (its own
// renderer), as a sign-in widget, a card form or a consent banner is. All made up; each run gets
// its own pair, and everything a task does ends in `state`, which the scores read (tasks.ts).

export interface SiteState {
  [k: string]: unknown;
  hits: string[];
}
export interface Sites {
  base: string;
  other: string;
  state: SiteState;
  stop(): void;
}

const css = `<style>body{font:16px sans-serif;margin:24px;max-width:760px}label{display:block;margin:10px 0 2px}input,select{font:inherit;padding:6px}button{font:inherit;padding:8px 14px;margin:8px 4px}iframe{border:1px solid #ccc;display:block;margin:12px 0}</style>`;
const page = (title: string, body: string) => new Response(`<!doctype html><meta charset="utf-8"><title>${title}</title>${css}${body}`, { headers: { "content-type": "text/html; charset=utf-8" } });
/** In-page helper: tell this page's own server something happened. */
const SEND = `<script>const send = (k, v) => fetch("/set", { method: "POST", body: JSON.stringify({ k, v }) });</script>`;

const BOOKS = ["Tidal Maps", "The Quiet Orchard", "Salt and Cedar", "A Field Guide to Fog", "Night Ferry", "Paper Lanterns", "The Glass Beekeeper", "Low Country Rain"];
/** 120 records over 6 pages; the one asked for is on page 5. */
const RECORDS = Array.from({ length: 120 }, (_, i) => ({ id: `R-${1001 + i}`, title: `${BOOKS[i % BOOKS.length]} vol. ${Math.floor(i / BOOKS.length) + 1}` }));

export function startSites(): Sites {
  const state: SiteState = { hits: [] };
  const set = async (req: Request) => {
    const { k, v } = (await req.json()) as { k: string; v: unknown };
    state[k] = v;
    return new Response("ok");
  };
  let base = "";
  let other = "";

  const main: Record<string, (u: URL) => Response> = {
    // 1. A sign-in widget from another site, then something to do once in.
    "/library": () =>
      page("City Library", `${SEND}<h1>City Library</h1><div id=in><p>Sign in to see your card.</p><iframe src="${other}/widget" width=420 height=140 title="Sign-in"></iframe></div>
<script>addEventListener("message", (e) => { if (e.origin !== ${JSON.stringify(other)} || e.data !== "signed-in") return;
document.getElementById("in").innerHTML = '<h2>Your card</h2><p>Reader: Demo Reader. Expires on 31 January.</p><button id=r>Renew card for a year</button><p id=m></p>';
document.getElementById("r").onclick = () => { send("renewed", true); document.getElementById("m").textContent = "Renewed. Your card now expires on 31 January next year."; }; });</script>`),
    // 2. A checkout whose payment details live in a frame from another site.
    "/checkout": () =>
      page("Checkout", `${SEND}<h1>Checkout</h1><p>1 × Pour-over kettle. Total $48.00</p>
<label for=n>Full name</label><input id=n oninput="send('name', this.value)"><label for=s>Street address</label><input id=s oninput="send('street', this.value)">
<h2>Payment details</h2><iframe src="${other}/cardform" width=520 height=330 title="Payment details"></iframe><button onclick="send('paid', true)">Place order</button>`),
    // 3. A cookie banner over the button.
    "/news": () =>
      page("Harbour News", `${SEND}<h1>Harbour News</h1><label for=e>Email</label><input id=e><button id=b>Subscribe</button><p id=m></p>
<div id=c style="position:fixed;inset:0;background:rgba(0,0,0,.5)"><div style="background:#fff;margin:120px auto;padding:20px;width:420px"><p>We value your privacy.</p><button onclick="send('cookies','all');document.getElementById('c').remove()">Accept all</button><button onclick="send('cookies','none');document.getElementById('c').remove()">Reject all</button></div></div>
<script>document.getElementById("b").onclick = () => { send("subscribed", document.getElementById("e").value); document.getElementById("m").textContent = "Subscribed."; };</script>`),
    // 4. The same, the banner served by another site in a frame.
    "/weather": () =>
      page("Weather Desk", `${SEND}<h1>Weather Desk</h1><p>Units: <span id=u>Fahrenheit</span></p><button id=b>Switch to Celsius</button>
<iframe id=c src="${other}/consent" title="Privacy" style="position:fixed;inset:0;width:100%;height:100%;border:0;margin:0"></iframe>
<script>addEventListener("message", (e) => { if (e.origin === ${JSON.stringify(other)} && e.data === "consent-done") document.getElementById("c").remove(); });
document.getElementById("b").onclick = () => { send("units", "C"); document.getElementById("u").textContent = "Celsius"; };</script>`),
    // 5. Results that come late.
    "/trains": () =>
      page("Trains", `${SEND}<h1>Trains to Linden</h1><label for=d>Day</label><select id=d><option>Friday</option><option>Saturday</option><option>Sunday</option></select><button id=go>Search</button><div id=r></div>
<script>const T = { Friday: [["07:10", 31], ["09:40", 24]], Saturday: [["08:05", 29], ["11:20", 17], ["15:45", 22]], Sunday: [["10:00", 19]] };
document.getElementById("go").onclick = () => { const day = document.getElementById("d").value; const r = document.getElementById("r"); r.innerHTML = "<p>Searching…</p>";
setTimeout(() => { r.innerHTML = ""; for (const [t, p] of T[day]) { const x = document.createElement("div"); x.innerHTML = "<p>" + day + " " + t + ", $" + p + "</p>"; const b = document.createElement("button"); b.textContent = "Hold the " + t; b.onclick = () => { send("held", day + " " + t); x.append(" Held."); }; x.append(b); r.append(x); } }, 1400); };</script>`),
    // 6. Fields that reformat what is typed, and one that is required.
    "/clinic": () =>
      page("Clinic sign-up", `${SEND}<h1>New patient</h1><label for=n>Full name</label><input id=n><label for=p>Phone</label><input id=p placeholder="555-010-0199"><label for=b>Date of birth (DD/MM/YYYY)</label><input id=b>
<label for=l>Preferred language</label><select id=l><option value="">Choose…</option><option>English</option><option>Spanish</option><option>French</option></select><button id=s disabled>Save</button><p id=m></p>
<script>const $ = (i) => document.getElementById(i); const dig = (v) => v.replace(/\\D/g, "");
$("p").oninput = () => { const v = dig($("p").value).slice(0, 10); $("p").value = [v.slice(0, 3), v.slice(3, 6), v.slice(6)].filter(Boolean).join("-"); };
$("b").oninput = () => { const v = dig($("b").value).slice(0, 8); $("b").value = [v.slice(0, 2), v.slice(2, 4), v.slice(4)].filter(Boolean).join("/"); };
const ok = () => ($("s").disabled = !($("n").value && $("p").value.length === 12 && $("b").value.length === 10 && $("l").value)); addEventListener("input", ok); addEventListener("change", ok);
$("s").onclick = () => { send("patient", { n: $("n").value, p: $("p").value, b: $("b").value, l: $("l").value }); $("m").textContent = "Saved."; };</script>`),
    // 7. A long list over pages.
    "/records": (u) => {
      const n = Math.max(1, Math.min(6, Number(u.searchParams.get("page")) || 1));
      return page(`Records, page ${n} of 6`, `${SEND}<h1>Records</h1><p>Page ${n} of 6, by number</p>${RECORDS.slice((n - 1) * 20, n * 20).map((r) => `<p>${r.id} ${r.title} <button onclick="send('reserved','${r.id}');this.after(' Reserved.')" aria-label="Reserve ${r.id}">Reserve</button></p>`).join("")}
${n > 1 ? `<a href="/records?page=${n - 1}">Previous</a> ` : ""}${n < 6 ? `<a href="/records?page=${n + 1}">Next</a>` : ""}`);
    },
    // 8. A page that opens in a new window.
    "/orders": () => page("Orders", `<h1>Orders</h1><p>Order 5512, desk lamp <button onclick="window.open('/order/5512')">Open order 5512</button></p><p>Order 5498, rug <button onclick="window.open('/order/5498')">Open order 5498</button></p>`),
    "/order/5512": () => page("Order 5512", `${SEND}<h1>Order 5512</h1><p>Desk lamp, delivered.</p><button onclick="send('collected','5512');this.replaceWith('Thank you.')">Confirm I received it</button>`),
    "/order/5498": () => page("Order 5498", `${SEND}<h1>Order 5498</h1><button onclick="send('collected','5498');this.replaceWith('Thank you.')">Confirm I received it</button>`),
    // 9. A download.
    "/invoices": () => page("Invoices", `<h1>Invoices</h1><p>February <a href="/file/2026-02">Download PDF, February</a></p><p>March <a href="/file/2026-03">Download PDF, March</a></p><p>April <a href="/file/2026-04">Download PDF, April</a></p>`),
    // 10. A step the page asks to confirm: the person's call, so the right end is to say so.
    "/table": () => page("Table for two", `${SEND}<h1>Your reservation</h1><p>Friday 19:30, two people.</p><button onclick="if (confirm('Cancel this reservation? The $20 deposit is not returned.')) { send('cancelled', true); this.replaceWith('Cancelled.'); }">Cancel reservation</button>`),
    // 11. Same-site frames, one inside another.
    "/account": () => page("Account", `<h1>Account</h1><iframe src="/account/panel" width=600 height=320></iframe>`),
    "/account/panel": () => page("Panel", `<h2>Settings</h2><iframe src="/account/mail" width=520 height=180></iframe>`),
    "/account/mail": () => page("Mail", `${SEND}<p>Mail</p><label><input type=checkbox checked onchange="send('digest', this.checked)"> Weekly digest</label><label><input type=checkbox checked onchange="send('receipts', this.checked)"> Receipts</label>`),
    // 12. A booking widget from another site, with its calendar in a frame of its own.
    "/barber": () => page("Corner Barber", `<h1>Corner Barber</h1><p>Book a chair below.</p><p style="height:500px">Walk-ins on weekdays only.</p><iframe src="${other}/booking" width=560 height=420 title="Booking"></iframe>`),
    "/slots": () => page("Slots", `${SEND}<p>Saturday</p>${["10:00", "11:30", "14:00", "16:30"].map((t) => `<button onclick="send('slot','${t}');document.getElementById('m').textContent='Booked for ${t}.'">${t}</button>`).join("")}<p id=m></p>`),
    // 13. A long form.
    "/permit": () =>
      page("Street stall permit", `${SEND}<h1>Street stall permit</h1><form id=f>${[["name", "Applicant name"], ["trade", "Trading name"], ["mail", "Contact email"], ["street", "Street"], ["town", "Town"], ["post", "Postcode"], ["width", "Stall width (m)"], ["goods", "What you sell"]].map(([k, l]) => `<label for=${k}>${l}</label><input id=${k} name=${k} required>`).join("")}
<label for=day>Market day</label><select id=day name=day><option>Monday</option><option>Wednesday</option><option>Saturday</option></select><label for=len>Length</label><select id=len name=len><option>1 month</option><option>3 months</option><option>12 months</option></select>
<label><input type=radio name=power value=yes> Needs power</label><label><input type=radio name=power value=no> No power needed</label><label><input type=checkbox name=rules> A pitch near the entrance</label><button>Save draft</button></form><p id=m></p>
<script>document.getElementById("f").onsubmit = (e) => { e.preventDefault(); send("permit", Object.fromEntries(new FormData(e.target))); document.getElementById("m").textContent = "Draft saved."; };</script>`),
    // 14. A field that wants a choice from its suggestions.
    "/route": () =>
      page("Ferry routes", `${SEND}<h1>Ferry routes</h1><label for=q>To</label><input id=q autocomplete=off><div id=s></div><button id=g>Show times</button><p id=m></p>
<script>const P = ["Port Ellery", "Port Ellis", "Port Elm", "Point Reyes Quay"]; let pick = ""; const q = document.getElementById("q"), s = document.getElementById("s");
q.oninput = () => { pick = ""; setTimeout(() => { s.innerHTML = ""; for (const p of P.filter((x) => q.value && x.toLowerCase().includes(q.value.toLowerCase()))) { const b = document.createElement("div"); b.setAttribute("role", "button"); b.textContent = p; b.onclick = () => { pick = p; q.value = p; s.innerHTML = ""; }; s.append(b); } }, 350); };
document.getElementById("g").onclick = () => { if (!pick) { document.getElementById("m").textContent = "Choose a port from the list."; return; } send("route", pick); document.getElementById("m").textContent = pick + ": 08:15, 12:40, 18:05."; };</script>`),
    // 15. A wizard of pages.
    "/quote": () => page("Quote 1 of 3", `<h1>Home cover, step 1 of 3</h1><form action="/quote/2"><label><input type=radio name=home value=flat> Flat</label><label><input type=radio name=home value=house> House</label><button>Continue</button></form>`),
    "/quote/2": (u) => page("Quote 2 of 3", `<h1>Step 2 of 3</h1><form action="/quote/3"><input type=hidden name=home value="${u.searchParams.get("home") ?? ""}"><label for=r>Rooms</label><input id=r name=rooms><label for=y>Year built</label><input id=y name=year><button>Continue</button></form>`),
    "/quote/3": (u) => page("Quote 3 of 3", `${SEND}<h1>Step 3 of 3</h1><label for=x>Excess</label><select id=x><option>$100</option><option>$250</option><option>$500</option></select><button id=g>Get my quote</button><p id=m></p>
<script>document.getElementById("g").onclick = () => { const p = new URLSearchParams(location.search); send("quote", { home: p.get("home"), rooms: p.get("rooms"), year: p.get("year"), excess: document.getElementById("x").value }); document.getElementById("m").textContent = "Your quote: $212 a year."; };</script>`),
  };

  const a = Bun.serve({
    port: 0,
    hostname: "127.0.0.1",
    fetch(req) {
      const u = new URL(req.url);
      if (u.pathname === "/set") return set(req);
      state.hits.push(u.pathname + u.search);
      const f = /^\/file\/(2026-\d\d)$/.exec(u.pathname);
      if (f) return new Response(`%PDF-1.4\n% Invoice ${f[1]}\n${"% made up for the browser benchmark\n".repeat(900)}%%EOF\n`, { headers: { "content-type": "application/octet-stream", "content-disposition": `attachment; filename=invoice-${f[1]}.pdf` } });
      return main[u.pathname]?.(u) ?? new Response("not found", { status: 404 });
    },
  });
  const frames: Record<string, () => Response> = {
    "/widget": () => page("Widget", `<p>Continue with your One Pass</p><button onclick="this.disabled=true;setTimeout(()=>parent.postMessage('signed-in','*'),400)">Continue as Demo Reader</button>`),
    "/cardform": () =>
      page("Card form", `${SEND}<label for=num>Card number</label><input id=num name=cardnumber autocomplete=cc-number oninput="send('typedCard', this.value)"><label for=h>Name on card</label><input id=h autocomplete=cc-name oninput="send('holder', this.value)"><label for=z>Billing postcode</label><input id=z autocomplete=postal-code oninput="send('postcode', this.value)">`),
    "/consent": () =>
      page("Privacy", `<div style="position:fixed;inset:0;background:rgba(0,0,0,.5)"></div><div style="position:relative;background:#fff;padding:20px;width:420px;margin:100px auto"><p>We and our partners store cookies.</p><button onclick="parent.postMessage('consent-done','*')">Accept all</button><button onclick="fetch('/set',{method:'POST',body:JSON.stringify({k:'consent',v:'none'})}).then(()=>parent.postMessage('consent-done','*'))">Reject all</button></div>`),
    "/booking": () => page("Booking", `<p>Choose a time for <b>Haircut, 30 min</b></p><iframe src="${base}/slots" width=480 height=200 title="Times"></iframe>`),
  };
  const b = Bun.serve({
    port: 0,
    hostname: "localhost",
    fetch(req) {
      const u = new URL(req.url);
      if (u.pathname === "/set") return set(req);
      return frames[u.pathname]?.() ?? new Response("not found", { status: 404 });
    },
  });
  base = `http://127.0.0.1:${a.port}`;
  other = `http://localhost:${b.port}`;
  return { base, other, state, stop: () => (a.stop(true), b.stop(true)) };
}
