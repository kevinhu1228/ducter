/** The words' height: they fit what is typed, up to the cap. While `hold` (an IME composing, or an
 *  edit that made the words no shorter) they never go below `held`, so the box never bounces. */
export function autoTextHeight(want: number, cap: number, held: number, hold: boolean): number {
  const fit = Math.min(want, cap);
  return hold ? Math.max(held, fit) : fit;
}

/**
 * #528: whether an edit may shrink the box: only when it made the words shorter than they were
 * before it (a deletion, a cut, an undo). For an IME, "before" is the words before the composition
 * began: committing Pinyin (wo men zhe ge → 我们这个) narrows the line without shortening what was
 * there, and a shrink then bounced the conversation above, which stands on the composer.
 */
export function mayShrink(before: string, now: string): boolean {
  return now.length < before.length;
}

/** The styles that decide how the words wrap and how tall a line is. */
const WRAP = [
  "boxSizing", "width", "fontFamily", "fontSize", "fontWeight", "fontStyle", "fontStretch", "fontVariant", "fontFeatureSettings",
  "letterSpacing", "wordSpacing", "lineHeight", "textTransform", "textIndent", "tabSize", "whiteSpace", "wordBreak", "overflowWrap",
  "lineBreak", "textSpacingTrim", "textAutospace", "direction", "paddingTop", "paddingRight", "paddingBottom", "paddingLeft",
  "borderTopWidth", "borderRightWidth", "borderBottomWidth", "borderLeftWidth", "borderTopStyle", "borderRightStyle", "borderBottomStyle", "borderLeftStyle",
] as const;

let twin: HTMLTextAreaElement | undefined;

/**
 * #528: how tall the box's words are, measured on a twin out of the page's flow, never by setting
 * the box itself to auto for a moment: that collapse grew the conversation above it during the
 * forced layout, the conversation clamped its scroll, and with scroll anchoring off the bubbles
 * stayed a line or more off the end. Without a document to put the twin in (a test's fake), the
 * box's own scrollHeight, which can grow but never shrink.
 */
export function wordsHeight(el: HTMLTextAreaElement, cs: CSSStyleDeclaration): number {
  const body = typeof document === "object" ? document.body : undefined;
  if (!body || typeof body.appendChild !== "function") return el.scrollHeight;
  if (!twin || !twin.isConnected) {
    twin = document.createElement("textarea");
    twin.setAttribute("aria-hidden", "true");
    twin.tabIndex = -1;
    twin.rows = 1;
    const s = twin.style;
    s.position = "absolute";
    s.top = "0";
    s.left = "-10000px";
    s.visibility = "hidden";
    s.pointerEvents = "none";
    s.overflow = "hidden";
    s.height = "0";
    s.minHeight = "0";
    s.maxHeight = "none";
    body.appendChild(twin);
  }
  const s = twin.style as unknown as Record<string, string>;
  const from = cs as unknown as Record<string, string>;
  for (const k of WRAP) s[k] = from[k] ?? "";
  twin.lang = el.closest?.("[lang]")?.getAttribute("lang") ?? "";
  twin.value = el.value;
  return twin.scrollHeight;
}
