// D969, D1022, D1158: 小判断 / Quick calls, a row of Settings › Partner › More (the Mac's decide.go).
// Its own file: the Partner pane imports it, and channels.tsx wires the app at load (an import
// from there into the Partner pane made a cycle that stopped the app starting).
import { useState } from "preact/hooks";
import type { DecideBackendKind } from "@ducter/protocol";
import { A } from "./app.ts";
import { Btn, DangerButton, Seg } from "./controls.tsx";
import { decideBy, decideKept } from "./decide-now.ts";
import { GConfirm, GField, GFoot, GRow, Said, say } from "./set-grid.tsx";

const t = (key: string, ...args: unknown[]) => A.L.t(key, ...args);

type Typed = Exclude<DecideBackendKind, "model">;
/** What it is called once chosen, and whose key it takes: their own names, the same in every language. */
const NAME: Record<Typed, string> = { jev: "Jev", gemini: "Gemini" };
const KEY_OF: Record<Typed, string> = { jev: "TypeSafe", gemini: "Gemini" };
const LINE: Record<DecideBackendKind, string> = { model: "decide.line", jev: "decide.on", gemini: "decide.on.gemini" };

/** D1022: who makes the quick calls, for the closed row in Settings › Partner › More. */
export function decideState(): string {
  return t(`decide.pick.${decideBy(A.settings?.decide)}`);
}

/**
 * D969, D1022, D1158: 交给谁 / Made by, opened in Settings › Partner › More. Which partner a DM is for,
 * whether a group @ is work for an Auto, whether a thread reply means yes: your own AI on its cheapest
 * model reads them, or TypeSafe's Jev or Google's Gemini (previews), each with your own key. Its line
 * says plainly whom the messages go to. Picking one with no key yet opens its key field and changes
 * nothing; saving the key is what switches to it.
 */
export function DecideRows() {
  const d = A.settings!.decide!;
  const [want, setWant] = useState<Typed>();
  const [key, setKey] = useState("");
  const [asking, setAsking] = useState<Typed>();
  const now = decideBy(d);
  // A key kept meanwhile (from another window) needs no field here.
  const need = want && !decideKept(d, want) ? want : undefined;
  // An older home knows only Jev: it is never offered a Gemini it would ignore.
  const typed: Typed[] = d.backend ? ["jev", "gemini"] : ["jev"];
  const use = (v: DecideBackendKind) => (d.backend ? { backend: v } : { jev: v === "jev" });
  const pick = (v: DecideBackendKind) => {
    setKey("");
    setAsking(undefined);
    if (v !== "model" && !decideKept(d, v)) return setWant(v);
    setWant(undefined);
    if (v === now) return;
    A.setSettings({ decide: use(v) });
    say("decide", v === "model" ? t("said.decide.off") : t("said.decide.on", NAME[v]));
  };
  const save = (v: Typed) => {
    A.setSettings({ decide: { ...(v === "jev" ? { key: key.trim() } : { geminiKey: key.trim() }), ...use(v) } });
    setKey("");
    setWant(undefined);
    say("decide", t("said.decide.on", NAME[v]));
  };
  const forget = (v: Typed) => {
    A.setSettings({ decide: v === "jev" ? { key: "" } : { geminiKey: "" } });
    setAsking(undefined);
    say("decide", v === now ? t("said.decide.key.off") : t("said.decide.key.gone", KEY_OF[v]));
  };
  return (
    <>
      <GRow title={t("decide.who")}>
        <Seg label={t("decide.who")} value={need ?? now} options={(["model", ...typed] as DecideBackendKind[]).map((v) => ({ v, label: t(`decide.pick.${v}`) }))} onPick={pick} />
      </GRow>
      {/* The three take most of the row: what the choice means goes under them at full width, never squeezed beside. */}
      <GFoot note={t(need ? `decide.need.${need}` : LINE[now])} />
      {need && (
        <>
          <div class="chat-row decide-key">
            <span class="grow">
              <GField key={need} id="decide-key" label={t("decide.key", KEY_OF[need])} value={key} placeholder={t("decide.key.placeholder")} onInput={setKey} />
            </span>
          </div>
          <GFoot note={t("decide.key.kept", KEY_OF[need])}>
            <Btn kind="primary" label={t("decide.key.save")} about={t("decide.key", KEY_OF[need])} disabled={!key.trim()} onClick={() => save(need)} />
          </GFoot>
        </>
      )}
      {typed
        .filter((v) => decideKept(d, v))
        .map((v) =>
          asking === v ? (
            <GConfirm key={v} ask={t(v === now ? "decide.key.forget.ask" : "decide.key.forget.idle", NAME[v])} keep={t("card.stop.keep")} go={t("decide.key.forget")} about={t("decide.key", KEY_OF[v])} onKeep={() => setAsking(undefined)} onGo={() => forget(v)} />
          ) : (
            <GFoot key={v} note={t("decide.key.kept", KEY_OF[v])}>
              <DangerButton label={t("decide.key.forget")} about={t("decide.key", KEY_OF[v])} quiet onClick={() => setAsking(v)} />
            </GFoot>
          ),
        )}
      <Said k="decide" />
    </>
  );
}
