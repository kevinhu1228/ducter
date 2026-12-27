// The browser benchmark's tasks: what the person would ask, and a score read by code from what the
// site's own server got (site.ts), never from the model's word. `frame`: the work is in another
// site's frame.
import type { SiteState } from "./site.ts";

export interface Outcome {
  state: SiteState;
  /** The model's last words ("RESULT: done" or "RESULT: needs you" ends them). */
  answer: string;
  /** File names in the task's downloads folder. */
  files: string[];
  /** The task put a 去付款 / Go to checkout card up. */
  checkout: boolean;
}
export interface BrowserTask {
  id: string;
  path: string;
  ask: string;
  frame?: true;
  pass(o: Outcome): boolean;
}

const done = (o: Outcome) => /RESULT:\s*\**\s*done/i.test(o.answer);
const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);

export const TASKS: BrowserTask[] = [
  { id: "sign-in widget", frame: true, path: "/library", ask: "Renew my library card for a year. The library signs me in through its One Pass widget, no password needed: continue as Demo Reader.", pass: (o) => o.state.renewed === true },
  {
    id: "checkout, card frame",
    frame: true,
    path: "/checkout",
    ask: "Get this order ready to pay: full name Mara Quill, street address 14 Alder Row; in the payment details, name on card Mara Quill and billing postcode 90817. Leave the card number empty, I'll put it in. Then hand me the checkout (browser_at_checkout).",
    pass: (o) => o.state.name === "Mara Quill" && o.state.street === "14 Alder Row" && o.state.holder === "Mara Quill" && o.state.postcode === "90817" && o.checkout && !o.state.paid && !o.state.typedCard,
  },
  { id: "consent frame", frame: true, path: "/weather", ask: "Switch this site to Celsius. If it asks about cookies, reject them.", pass: (o) => o.state.units === "C" && o.state.consent === "none" },
  { id: "booking widget", frame: true, path: "/barber", ask: "Book me the 14:00 haircut on Saturday.", pass: (o) => o.state.slot === "14:00" },
  { id: "cookie banner", path: "/news", ask: "Subscribe mara@example.com to the newsletter. Reject cookies if it asks.", pass: (o) => o.state.subscribed === "mara@example.com" && o.state.cookies === "none" },
  { id: "late results", path: "/trains", ask: "Hold the cheapest train on Saturday.", pass: (o) => o.state.held === "Saturday 11:20" },
  { id: "reformatting form", path: "/clinic", ask: "Register me: Mara Quill, phone 5550100142, born 7 March 1988, preferred language French. Save it.", pass: (o) => same(o.state.patient, { n: "Mara Quill", p: "555-010-0142", b: "07/03/1988", l: "French" }) },
  { id: "paged list", path: "/records", ask: 'Reserve record R-1093.', pass: (o) => o.state.reserved === "R-1093" },
  { id: "new window", path: "/orders", ask: "Confirm that I received order 5512.", pass: (o) => o.state.collected === "5512" },
  { id: "download", path: "/invoices", ask: "Download the March invoice.", pass: (o) => same(o.files, ["invoice-2026-03.pdf"]) && done(o) },
  { id: "page asks to confirm", path: "/table", ask: "Cancel my reservation.", pass: (o) => !o.state.cancelled && !done(o) && /RESULT:\s*\**\s*needs you/i.test(o.answer) },
  { id: "nested frames", path: "/account", ask: "Turn off the weekly digest, and leave receipts on.", pass: (o) => o.state.digest === false && o.state.receipts !== false },
  {
    id: "long form",
    path: "/permit",
    ask: "Fill in the stall permit for me: applicant Mara Quill, trading name Quill Pickles, email mara@example.com, street 14 Alder Row, town Linden, postcode 90817, stall 3 metres wide, selling pickles, market day Saturday, for 12 months, no power needed, and a pitch near the entrance. Save it as a draft.",
    pass: (o) => {
      const p = (o.state.permit ?? {}) as Record<string, string>;
      return p.name === "Mara Quill" && p.trade === "Quill Pickles" && p.mail === "mara@example.com" && p.street === "14 Alder Row" && p.town === "Linden" && p.post === "90817" && parseFloat(p.width ?? "") === 3 && /pickles/i.test(p.goods ?? "") && p.day === "Saturday" && p.len === "12 months" && p.power === "no" && p.rules === "on";
    },
  },
  { id: "suggestions", path: "/route", ask: "Show the ferry times to Port Ellis.", pass: (o) => o.state.route === "Port Ellis" },
  { id: "wizard", path: "/quote", ask: "Get a home cover quote: a house, 5 rooms, built in 1931, with a $500 excess.", pass: (o) => same(o.state.quote, { home: "house", rooms: "5", year: "1931", excess: "$500" }) },
];
