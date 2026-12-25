// D1154: how All tasks is arranged, as this device keeps it. A leaf (it imports nothing), so the list's
// state can read it while the views are still loading, whichever of them loads first.

export type By = "state" | "project";
/** D662's key: "list" is Compact, and "focus" is what a device kept before D1154 (takeKeptFocus). */
export const MODE_KEY = "ducter.onhand.mode";
export const BY_KEY = "ducter.onhand.by";

const kept = (key: string): string => {
  try {
    return localStorage.getItem(key) ?? "";
  } catch {
    return "";
  }
};
/** v "" forgets it; a private window keeps it for this page only. */
export const keep = (key: string, v: string) => {
  try {
    v ? localStorage.setItem(key, v) : localStorage.removeItem(key);
  } catch {}
};
export const readBy = (): By => (kept(BY_KEY) === "project" ? "project" : "state");
export const readCompact = (): boolean => kept(MODE_KEY) === "list";
/** Whether this device last looked at Tasks in 专注, asked once and then forgotten. */
export function takeKeptFocus(): boolean {
  if (kept(MODE_KEY) !== "focus") return false;
  keep(MODE_KEY, "");
  return true;
}
