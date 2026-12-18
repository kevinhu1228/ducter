// D969, D1022: 小判断 / Quick calls, a row of Settings › Partner › More (the Mac's decide.go).
// Its own file: the Partner pane imports it, and channels.tsx wires the app at load (an import
// from there into the Partner pane made a cycle that stopped the app starting).
import { useState } from "preact/hooks";
import { A } from "./app.ts";
import { Btn, DangerButton, Seg } from "./controls.tsx";
import { GConfirm, GField, GFoot, GRow, Said, say } from "./set-grid.tsx";

const t = (key: string, ...args: unknown[]) => A.L.t(key, ...args);

/** D1022: where 小判断交给 / Quick calls go to stands, for its closed row in Settings › Partner › More. */
export function decideState(): string {
  return t(A.settings?.decide?.jev ? "decide.pick.jev" : "decide.pick.model");
}

/**
 * D969, D1022: 小判断交给 / Quick calls go to, opened in Settings › Partner › More. Which partner a DM
 * is for, whether a group @ is work for an Auto, whether a thread reply means yes: your own AI on its
 * cheapest model reads them, or TypeSafe's Jev (a preview) with your own key, whose line says plainly
 * that the messages go to TypeSafe. The choice shows once a key is kept; before, the key field.
 */
export function DecideRows() {
  const d = A.settings!.decide!;
  const [key, setKey] = useState("");
  const [asking, setAsking] = useState(false);
  const pick = (v: string) => {
    const jev = v === "jev";
    if (jev === d.jev) return;
    A.setSettings({ decide: { jev } });
    say("decide", t(jev ? "said.decide.on" : "said.decide.off"));
  };
  return (
    <>
      {d.key ? (
        <GRow title={t("decide.who")} line={t(d.jev ? "decide.on" : "decide.line")}>
          <Seg label={t("decide.who")} value={d.jev ? "jev" : "model"} options={[{ v: "model", label: t("decide.pick.model") }, { v: "jev", label: t("decide.pick.jev") }]} onPick={pick} />
        </GRow>
      ) : (
        <GRow title={t("decide.who")} line={t("decide.nokey")} />
      )}
      {d.key ? (
        asking ? (
          <GConfirm ask={t("decide.key.forget.ask")} keep={t("card.stop.keep")} go={t("decide.key.forget")} about={t("decide.key")} onKeep={() => setAsking(false)} onGo={() => (setAsking(false), A.setSettings({ decide: { key: "" } }), say("decide", t("said.decide.key.off")))} />
        ) : (
          <GFoot note={t("decide.key.kept")}>
            <DangerButton label={t("decide.key.forget")} about={t("decide.key")} quiet onClick={() => setAsking(true)} />
          </GFoot>
        )
      ) : (
        <>
          <div class="chat-row decide-key">
            <span class="grow">
              <GField id="decide-key" label={t("decide.key")} value={key} placeholder={t("decide.key.placeholder")} onInput={setKey} />
            </span>
          </div>
          <GFoot note={t("decide.key.kept")}>
            <Btn kind="primary" label={t("decide.key.save")} about={t("decide.key")} disabled={!key.trim()} onClick={() => (A.setSettings({ decide: { key: key.trim() } }), setKey(""), say("decide", t("said.decide.key.on")))} />
          </GFoot>
        </>
      )}
      <Said k="decide" />
    </>
  );
}
