// D1158: who makes the quick calls, as the home's settings say it and as a patch will leave it. Its own
// file: the app's store, Settings search and the Partner pane all read it (no cycle through a view).
import type { DecideBackendKind, DecideSettings, SettingsPatch } from "@ducter/protocol";

/** Who makes them now. An older home sends only `jev`. */
export const decideBy = (d: DecideSettings | undefined): DecideBackendKind => d?.backend ?? (d?.jev ? "jev" : "model");

/** Whether the person's own key for it is kept on the home (their own model needs none). */
export const decideKept = (d: DecideSettings, b: DecideBackendKind): boolean => b === "model" || (b === "jev" ? d.key : !!d.geminiKey);

/** The settings right after a patch, as the home will answer (core settings.ts), shown at once. A key's text is never kept here. */
export function decideAfter(d: DecideSettings, p: NonNullable<SettingsPatch["decide"]>): DecideSettings {
  const { geminiKey: _, ...rest } = d;
  const gemini = typeof p.geminiKey === "string" ? !!p.geminiKey : !!d.geminiKey;
  const next: DecideSettings = { ...rest, key: typeof p.key === "string" ? !!p.key : d.key, ...(gemini ? { geminiKey: true as const } : {}) };
  const was = decideBy(d);
  const asked = p.backend ?? (p.jev === true ? "jev" : p.jev === false && was === "jev" ? "model" : undefined);
  const by = asked && decideKept(next, asked) ? asked : decideKept(next, was) ? was : "model";
  return { ...next, jev: by === "jev", ...(d.backend ? { backend: by } : {}) };
}
