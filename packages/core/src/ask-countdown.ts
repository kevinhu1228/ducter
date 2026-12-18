// D1030: an ask that goes ahead with its default after a said time. The countdown is said where the
// ask is (so the go is never a surprise), in the ask's language; the wake's reason says the same.

const zh = (s: string) => /[一-鿿]/.test(s);

/** Clamp what the task asked for to 1–120 minutes; 0 when it asked for no countdown. */
export function countdownMinutes(v: unknown): number {
  return typeof v === "number" && Number.isFinite(v) && v > 0 ? Math.min(120, Math.max(1, Math.round(v))) : 0;
}

/** The ask as posted, with its countdown, and the reason its wake carries. */
export function countdownAsk(text: string, mins: number, dflt: string): { text: string; reason: string } {
  const z = zh(text) || zh(dflt);
  const d = dflt.trim().replace(/[。.]$/, "");
  return z
    ? { text: `${text.trimEnd()}\n${mins} 分钟内没人说等等，我就${d}。`, reason: `${mins} 分钟内没人反对就${d}` }
    : { text: `${text.trimEnd()}\nIf nobody says wait within ${mins} minutes, I'll ${d}.`, reason: `${d} if nobody objects within ${mins} minutes` };
}
