// D-PENDING-PARTNERORDER: a list the person orders by dragging (Settings › Partner › Your partners,
// and the list of partners beside the conversation and on a phone). Pointer Events rather than
// HTML5 drag and drop, so a mouse, a trackpad and a finger (iOS Safari, Android's WebView) share one
// interaction. `useReorder` is the one way a view uses it; the grip is controls.tsx's `DragGrip`.
import { useEffect, useRef, useState } from "preact/hooks";
import { movePartnerId } from "@ducter/protocol/src/partners.ts";

export interface SlotRect {
  top: number;
  bottom: number;
}

export interface DragSession {
  id: string;
  fromIndex: number;
  overIndex: number;
  dy: number;
  stepPx: number;
  active: boolean;
}

/** Computes the target slot index as the dragged item's centre crosses sibling midpoints. */
export function targetSlotIndex(rects: readonly SlotRect[], fromIndex: number, dy: number): number {
  if (rects.length < 2 || fromIndex < 0 || fromIndex >= rects.length) return Math.max(0, fromIndex);
  const origin = rects[fromIndex]!;
  const center = (origin.top + origin.bottom) / 2 + dy;
  let over = fromIndex;
  if (dy > 0) {
    while (over < rects.length - 1) {
      const next = rects[over + 1]!;
      if (center > (next.top + next.bottom) / 2) over++;
      else break;
    }
  } else if (dy < 0) {
    while (over > 0) {
      const prev = rects[over - 1]!;
      if (center < (prev.top + prev.bottom) / 2) over--;
      else break;
    }
  }
  return over;
}

/** How far a sibling row shifts (px) while the dragged row hovers over `overIndex`. */
export function siblingShiftPx(index: number, fromIndex: number, overIndex: number, stepPx: number): number {
  if (index === fromIndex || fromIndex === overIndex) return 0;
  if (fromIndex < overIndex && index > fromIndex && index <= overIndex) return -stepPx;
  if (fromIndex > overIndex && index >= overIndex && index < fromIndex) return stepPx;
  return 0;
}

/** Vertical distance (height + gap) one displaced sibling moves when making room for `fromIndex`. */
export function slotStepPx(rects: readonly SlotRect[], fromIndex: number): number {
  const cur = rects[fromIndex];
  if (!cur) return 0;
  const h = cur.bottom - cur.top;
  if (rects.length < 2) return h;
  const gap = fromIndex + 1 < rects.length ? Math.max(0, rects[fromIndex + 1]!.top - cur.bottom) : Math.max(0, cur.top - rects[fromIndex - 1]!.bottom);
  return h + gap;
}

/** Softly clamps vertical drag offset so a dragged row stays near its list bounds. */
export function clampDragDy(rects: readonly SlotRect[], fromIndex: number, dy: number): number {
  if (rects.length < 2 || fromIndex < 0 || fromIndex >= rects.length) return 0;
  const first = rects[0]!;
  const last = rects[rects.length - 1]!;
  const cur = rects[fromIndex]!;
  const min = first.top - cur.top - 12;
  const max = last.bottom - cur.bottom + 12;
  return Math.max(min, Math.min(max, dy));
}

export function beginPointerDrag(opts: {
  event: PointerEvent;
  id: string;
  ids: readonly string[];
  measure: () => SlotRect[];
  thresholdPx: number;
  holdMs?: number;
  onUpdate: (d: DragSession | null) => void;
  onCommit: (nextIds: string[]) => void;
  onDragged?: () => void;
}): () => void {
  const { event, id, ids, measure, thresholdPx, holdMs = 0, onUpdate, onCommit, onDragged } = opts;
  if ((event.pointerType === "mouse" && event.button !== 0) || ids.length < 2) return () => {};
  const fromIndex = ids.indexOf(id);
  if (fromIndex < 0) return () => {};

  const pointerId = event.pointerId;
  const startX = event.clientX;
  const startY = event.clientY;
  const captureEl = event.currentTarget as HTMLElement | null;
  let rects: SlotRect[] = [];
  let stepPx = 0;
  let active = false;
  let overIndex = fromIndex;
  let dy = 0;
  let ended = false;
  let holdTimer: ReturnType<typeof setTimeout> | undefined;

  const activate = () => {
    if (active || ended) return;
    rects = measure();
    if (rects.length !== ids.length) return void cleanup(false);
    stepPx = slotStepPx(rects, fromIndex);
    active = true;
    onDragged?.();
    try {
      captureEl?.setPointerCapture?.(pointerId);
    } catch {}
    onUpdate({ id, fromIndex, overIndex, dy, stepPx, active: true });
  };

  const cleanup = (commit: boolean) => {
    if (ended) return;
    ended = true;
    if (holdTimer) clearTimeout(holdTimer);
    window.removeEventListener("pointermove", onMove);
    window.removeEventListener("pointerup", onUp);
    window.removeEventListener("pointercancel", onCancel);
    window.removeEventListener("touchmove", onTouchMove);
    window.removeEventListener("keydown", onKeyDown, true);
    try {
      if (captureEl?.hasPointerCapture?.(pointerId)) captureEl.releasePointerCapture(pointerId);
    } catch {}
    const shouldCommit = commit && active && overIndex !== fromIndex;
    if (active) onUpdate(null);
    if (shouldCommit) onCommit(movePartnerId(ids, id, overIndex));
  };

  const onMove = (e: PointerEvent) => {
    if (e.pointerId !== pointerId || ended) return;
    const dx = e.clientX - startX;
    const rawDy = e.clientY - startY;
    if (!active) {
      if (holdMs > 0) {
        if (Math.hypot(dx, rawDy) > 8) cleanup(false);
        return;
      }
      if (Math.abs(rawDy) < thresholdPx) return;
      if (Math.abs(dx) > Math.abs(rawDy) * 1.35) return void cleanup(false);
      activate();
      if (!active) return;
    }
    e.preventDefault();
    dy = clampDragDy(rects, fromIndex, rawDy);
    overIndex = targetSlotIndex(rects, fromIndex, dy);
    onUpdate({ id, fromIndex, overIndex, dy, stepPx, active: true });
  };

  const onTouchMove = (e: TouchEvent) => {
    if (active) e.preventDefault();
  };

  const onUp = (e: PointerEvent) => {
    if (e.pointerId !== pointerId) return;
    cleanup(true);
  };

  const onCancel = (e: PointerEvent) => {
    if (e.pointerId !== pointerId) return;
    cleanup(false);
  };

  const onKeyDown = (e: KeyboardEvent) => {
    if (e.key === "Escape") {
      e.preventDefault();
      e.stopPropagation();
      cleanup(false);
    }
  };

  if (holdMs > 0) {
    holdTimer = setTimeout(() => {
      holdTimer = undefined;
      activate();
    }, holdMs);
  }

  window.addEventListener("pointermove", onMove);
  window.addEventListener("pointerup", onUp);
  window.addEventListener("pointercancel", onCancel);
  window.addEventListener("touchmove", onTouchMove, { passive: false });
  window.addEventListener("keydown", onKeyDown, true);

  return () => cleanup(false);
}

/** Where a drag starts: the grip (a short move lifts the row), a mouse on the row (a slightly
 *  longer one, so a click stays a click), or a finger on the row (a hold, so a swipe still scrolls). */
export type DragFrom = "grip" | "row";

/**
 * D-PENDING-PARTNERORDER: one list ordered by dragging. `rows` selects the list's slots under the
 * element `ref` is on (each carries `data-partner-slot`); `commit` gets the new order once, on the
 * drop. The keyboard's way: ↑ and ↓ on the grip, ⌥↑ and ⌥↓ on a row (the Mac's same keys).
 */
export function useReorder<E extends HTMLElement>(ids: readonly string[], rows: string, commit: (next: string[]) => void) {
  const [drag, setDrag] = useState<DragSession | null>(null);
  const ref = useRef<E>(null);
  const cancelRef = useRef<(() => void) | null>(null);
  const quietUntil = useRef(0);
  useEffect(() => () => cancelRef.current?.(), []);
  const measure = () =>
    [...(ref.current?.querySelectorAll<HTMLElement>(rows) ?? [])].map((node) => {
      const r = node.getBoundingClientRect();
      return { top: r.top, bottom: r.bottom };
    });
  const stop = () => {
    cancelRef.current?.();
    cancelRef.current = null;
  };
  const start = (e: PointerEvent, id: string, from: DragFrom) => {
    if (ids.length < 2) return;
    stop();
    const touch = e.pointerType !== "mouse";
    cancelRef.current = beginPointerDrag({
      event: e,
      id,
      ids,
      measure,
      thresholdPx: from === "grip" ? 4 : 6,
      holdMs: from === "row" && touch ? 350 : 0,
      onUpdate: setDrag,
      onDragged: () => void (quietUntil.current = Date.now() + 400),
      onCommit: commit,
    });
  };
  /** ↑/↓ on the grip, ⌥↑/⌥↓ on a row: one place up or down; the focus stays on what moved. */
  const key = (e: KeyboardEvent, id: string, from: DragFrom) => {
    if (from === "row" && !e.altKey) return;
    const by = e.key === "ArrowUp" ? -1 : e.key === "ArrowDown" ? 1 : 0;
    const at = ids.indexOf(id);
    if (!by || at < 0 || at + by < 0 || at + by >= ids.length) return;
    e.preventDefault();
    e.stopPropagation();
    commit(movePartnerId(ids, id, at + by));
    const sel = from === "grip" ? `[data-partner-grip="${id}"]` : `[data-partner-slot="${id}"] [data-partner-row]`;
    requestAnimationFrame(() => ref.current?.querySelector<HTMLElement>(sel)?.focus());
  };
  /** A click that ends a drag is the drag's, not the row's. */
  const dragging = () => Date.now() < quietUntil.current;
  /** How the row at `i` stands while something is dragged: lifted (the one held) or parted. */
  const styleAt = (i: number, id: string, lift: number): Record<string, string> | undefined => {
    if (!drag) return undefined;
    if (drag.id === id) return { transform: `translateY(${drag.dy}px) scale(${lift})` };
    const shift = siblingShiftPx(i, drag.fromIndex, drag.overIndex, drag.stepPx);
    return shift ? { transform: `translateY(${shift}px)` } : undefined;
  };
  return { drag, ref, start, key, stop, dragging, styleAt };
}
