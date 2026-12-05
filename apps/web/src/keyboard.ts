// D404: a sheet stays above the on-screen keyboard. Android Chrome resizes the page for it
// (interactive-widget=resizes-content); iOS Safari lays the keyboard over the page instead, so a
// bottom sheet's field (a Telegram key, a card's number, the partner's new name) would sit under it.
// The keyboard's height goes to `--kb`; the phone's sheet stands on it, and the focused field is
// brought into view inside the sheet (the hand-over sheet too). Native apps resize their own web
// view instead, so only a browser installs these handlers.

import { inApp } from "./native.ts";

/** How much of the window the keyboard covers: zero where the page was resized for it. */
export function keyboardInset(innerHeight: number, viewportHeight: number, viewportTop: number): number {
  const kb = Math.round(innerHeight - viewportHeight - viewportTop);
  return kb > 80 ? kb : 0; // a toolbar showing or hiding is not a keyboard
}

export function keepAboveKeyboard(): void {
  if (inApp()) return;
  const vv = typeof visualViewport !== "undefined" ? visualViewport : null;
  if (!vv) return;
  let last = -1;
  let settle: ReturnType<typeof setTimeout> | undefined;
  const reveal = () => {
    if (last <= 0) return;
    // WebKit may pan the document to the caret. Put it back once, never from visualViewport.scroll:
    // that event also fires for this scroll and for WebKit's own correction.
    if (scrollY) scrollTo(0, 0);
    const a = document.activeElement as HTMLElement | null;
    if (a && a.closest(".sheet, .ho-sheet") && /^(INPUT|TEXTAREA|SELECT)$/.test(a.tagName)) a.scrollIntoView({ block: "nearest" });
  };
  const fit = () => {
    const kb = keyboardInset(innerHeight, vv.height, vv.offsetTop);
    if (kb === last) return;
    const was = last;
    last = kb;
    const root = document.documentElement;
    root.style.setProperty("--kb", `${kb}px`);
    // D547: the visible document height is innerHeight - kb = vv.height + vv.offsetTop.
    // offsetTop is already excluded from kb; vv.height alone would double-count the Safari pan.
    root.classList.toggle("kb", kb > 0);
    if (kb > 0) root.style.setProperty("--vvh", `${Math.round(innerHeight - kb)}px`);
    else root.style.removeProperty("--vvh");
    if (kb > 0 || was > 0) {
      // The keyboard is already moving: a second bottom animation only trails behind its frames.
      root.classList.add("kb-moving");
      if (settle !== undefined) clearTimeout(settle);
      settle = setTimeout(() => {
        settle = undefined;
        root.classList.remove("kb-moving");
        reveal();
      }, 140);
    }
  };
  // Focus reveal is immediate; an opening keyboard still gets its own settled reveal.
  const focus = () => requestAnimationFrame(reveal);
  vv.addEventListener("resize", fit);
  vv.addEventListener("scroll", fit);
  document.addEventListener("focusin", focus);
}
