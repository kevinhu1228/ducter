// D1153: the Auto page is who is on duty (design/standing-work.md section 0). What the page says is
// decided here, once, as plain facts: who is on it, in which order, each row's mark, when it is back,
// what it brought and the one thing wrong; the clients only find the words. The Mac's port
// (apps/desktop/internal/protocol/autoroster.go) passes the same cases (fixtures/auto-roster.json).

import type { KeepSheet } from "./keeps.ts";

/** Whether a sheet is an Auto, a standing job. An older home doesn't say: then it is one, as before. */
export const isAuto = (k: Pick<KeepSheet, "duty">): boolean => k.duty !== "following";

/** A row's one state. on: on duty, between rounds. */
export type AutoMark = "needs" | "bad" | "work" | "on" | "paused";

/** When it is back: a time, or what brings it. "" says nothing. */
export type AutoBack = { kind: "work" | "next" | "arrives" | "changes" | "until" | ""; at?: string };

/** The one fact a row may add: what waits for the person, or what is wrong with it. */
export type AutoFact =
  /** Its question in its own words. */
  | { kind: "asks"; text: string }
  /** That many things wait for the person. */
  | { kind: "asksN"; n: number }
  /** Why Ducter paused it, in words. */
  | { kind: "stopped"; text: string }
  /** Its last n rounds didn't work. */
  | { kind: "failing"; n: number }
  /** Its newest round didn't work, at that time. */
  | { kind: "failed"; at: string }
  /** Its round is late (the health line's words). */
  | { kind: "late" };

export interface AutoRow {
  id: string;
  mark: AutoMark;
  back: AutoBack;
  /** What it last brought, with when; without one, what it is for. */
  said: { text: string; at?: string };
  fact?: AutoFact;
}

type Sheet = Pick<KeepSheet, "id" | "title" | "life" | "asks" | "wakes"> & Partial<KeepSheet>;

/** What waits for the person or is wrong, at most one: the person's part first. */
export function autoFact(k: Sheet): AutoFact | undefined {
  if (k.life === "paused" && k.pausedBy === "system" && k.pausedWhy) return { kind: "stopped", text: k.pausedWhy };
  if (k.asks > 0) return k.asks === 1 && k.asking ? { kind: "asks", text: k.asking } : { kind: "asksN", n: k.asks };
  if (k.life !== "on") return undefined;
  const h = k.health;
  if (h?.state === "failing") return { kind: "failing", n: h.fails || 3 };
  if (k.failedAt) return { kind: "failed", at: k.failedAt };
  if (h?.state === "late") return { kind: "late" };
  return undefined;
}

export function autoRow(k: Sheet): AutoRow {
  const fact = autoFact(k);
  const needs = fact?.kind === "stopped" || fact?.kind === "asks" || fact?.kind === "asksN";
  const mark: AutoMark = needs ? "needs" : k.life !== "on" ? "paused" : k.running ? "work" : fact ? "bad" : "on";
  return { id: k.id, mark, back: autoBack(k), said: k.brought ? { ...k.brought } : { text: k.purpose ?? "" }, ...(fact ? { fact } : {}) };
}

/** When it is back. A look at something watched is no return: an Auto that wakes on a change says so. */
export function autoBack(k: Sheet): AutoBack {
  if (k.life === "paused") return k.pausedUntil ? { kind: "until", at: k.pausedUntil } : { kind: "" };
  if (k.life !== "on") return { kind: "" };
  if (k.running) return { kind: "work" };
  const has = (kind: string) => k.wakes.some((w) => w.kind === kind);
  if (k.nextAt && (has("at") || has("every") || !has("changes"))) return { kind: "next", at: k.nextAt };
  if (has("arrives")) return { kind: "arrives" };
  if (has("changes")) return { kind: "changes" };
  return { kind: "" };
}

/** What the top says: how many are on duty, how many need the person, how many didn't work. */
export interface AutoRoster<K> {
  /** What needs the person first, then those on duty, in the person's order (else by name). */
  rows: { k: K; row: AutoRow }[];
  /** Folded under them. */
  paused: { k: K; row: AutoRow }[];
  onDuty: number;
  needs: number;
  bad: number;
}

/** The page. `order` is the order the person dragged them into in the sidebar (ids). */
export function autoRoster<K extends Sheet>(keeps: K[], order: string[] = []): AutoRoster<K> {
  const pos = new Map(order.map((id, i) => [id, i]));
  const all = keeps
    .filter((k) => isAuto(k) && (k.life === "on" || k.life === "paused"))
    .map((k) => ({ k, row: autoRow(k) }))
    .sort((a, b) => (pos.get(a.k.id) ?? Infinity) - (pos.get(b.k.id) ?? Infinity) || byName(a.k.title, b.k.title));
  const needs = all.filter((x) => x.row.mark === "needs");
  return {
    rows: [...needs, ...all.filter((x) => x.row.mark !== "needs" && x.row.mark !== "paused")],
    paused: all.filter((x) => x.row.mark === "paused"),
    onDuty: all.filter((x) => x.k.life === "on").length,
    needs: needs.length,
    bad: all.filter((x) => x.row.fact && x.row.mark !== "needs" && x.k.life === "on").length,
  };
}

/** By name, the same on every device: code points, letters without their case. */
function byName(a: string, b: string): number {
  const x = a.toLowerCase();
  const y = b.toLowerCase();
  return x < y ? -1 : x > y ? 1 : 0;
}

/** How many are on duty: the number beside Auto wherever it is counted. */
export const autosOnDuty = (keeps: Pick<KeepSheet, "duty" | "life">[] | undefined): number => (keeps ?? []).filter((k) => isAuto(k) && k.life === "on").length;

/** The most a row's sentence keeps. */
const SAID_MAX = 200;
/** `state: OPEN`, `"mergeable": "MERGEABLE",`, exit=0: a field and its value, one or several on a line. */
const FIELDS = /^(?:["']?[A-Za-z_][\w.-]*["']?\s*[:=]\s*(?:"[^"]*"|'[^']*'|[\w./#+-]+)[,;]?\s*)+$/;

/**
 * The first line of a round's words a person can read, or nothing: a machine's answer (JSON, a
 * field and its value, a bare path, link, code or word) is never what an Auto brought. Only the
 * shape is looked at, never the meaning.
 */
export function sentenceOf(text: string | undefined): string | undefined {
  const whole = (text ?? "").trim();
  if (!whole || /^[{[<]/.test(whole)) return undefined;
  for (const raw of whole.split("\n")) {
    const line = raw.trim().replace(/^(?:#{1,6}\s+|[-*>]\s+|\d+[.)]\s+)/, "").replace(/\*\*|`/g, "").trim();
    if (!line || FIELDS.test(line) || /^[{[<$]/.test(line) || /^[a-z]+:\/\/\S+$/i.test(line)) continue;
    const han = (line.match(/\p{Script=Han}/gu) ?? []).length;
    if (han < 2 && line.split(/\s+/).filter((w) => /\p{L}{2,}/u.test(w)).length < 2) continue;
    return [...line].length > SAID_MAX ? `${[...line].slice(0, SAID_MAX - 1).join("")}…` : line;
  }
  return undefined;
}
