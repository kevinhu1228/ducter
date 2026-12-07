// D-PENDING-INAPP (design/channels.md §18.2): an Auto's 群 / Chat groups row on its page. At rest, one
// line per connected channel (「#报销」里的人可以直接交给它 / People in #报销 can hand it work) with what it
// handed in as its own quieter line (research/295). Opened, 「让群里的人直接交给它…」: the Slack channels
// Ducter's app can see, searchable; one the app isn't in says 「/invite」 first with its link; pick, then
// 连上 / Connect. A channel connected here is removed with one tap that asks in place. Shared controls only.
import type { ChatGroupPick, KeepGroups, ServerFrame } from "@ducter/protocol";
import { A } from "./app.ts";
import { Btn, DangerButton, EditRow, FindField, Notice, SelectRow, Tag, TextLink } from "./controls.tsx";

const t = (key: string, ...args: unknown[]) => A.L.t(key, ...args);

/** The row's own state: open, the picker's answer, the search words, the pick, and a change on its way. */
export const G = {
  keep: "",
  open: false,
  loading: false,
  list: undefined as ChatGroupPick[] | undefined,
  app: "",
  update: false,
  reason: "" as "" | "not_connected" | "failed",
  q: "",
  pick: "",
  busy: false,
  error: "",
  /** The app row whose 移除 / Remove asks in place. */
  removing: "",
};

export function resetGroups(keep = "") {
  Object.assign(G, { keep, open: false, loading: false, list: undefined, app: "", update: false, reason: "", q: "", pick: "", busy: false, error: "", removing: "" });
}

export function onChatGroups(f: Extract<ServerFrame, { t: "chat_groups" }>) {
  G.loading = false;
  G.list = f.ok ? (f.list ?? []) : undefined;
  G.app = f.app ?? "";
  G.update = !!f.update;
  G.reason = f.ok ? "" : (f.reason ?? "failed");
  A.changed();
}

/** keep_changed for a connect or a remove: the row closes on success, or keeps its words under it. */
export function onGroupsChanged(ok: boolean, error?: string): boolean {
  if (!G.busy) return false;
  G.busy = false;
  if (ok) {
    G.pick = "";
    G.q = "";
    G.removing = "";
    G.error = "";
    G.open = false;
  } else G.error = groupError(error ?? "failed");
  A.changed();
  return true;
}

/** A refusal's code (`file:{Auto}`, `taken:{Auto}`, `invite:{channel}`, …) in the person's words. */
function groupError(code: string): string {
  const [what, ...rest] = code.split(":");
  const arg = rest.join(":");
  if (what === "file") return t("keep.groups.err.file", arg);
  if (what === "taken") return t("keep.groups.err.taken", arg);
  if (what === "invite") return t("keep.groups.invite", G.app || "Ducter", arg);
  if (what === "update") return t("chats.sl.re.title");
  if (what === "off") return t("keep.groups.off");
  return t("keep.groups.err.failed");
}

const ask = () => {
  G.loading = true;
  G.reason = "";
  A.send({ t: "chat_groups", kind: "slack" });
};

export function GroupsRow({ k, g, ended }: { k: { id: string; title: string }; g: KeepGroups; ended: boolean }) {
  if (G.keep !== k.id) resetGroups(k.id);
  const fold = () => ((G.open = false), (G.pick = ""), (G.q = ""), (G.error = ""), (G.removing = ""), A.changed());
  // Each channel its own line; what it handed in its own quieter line under it (never joined).
  const values: string[] = [];
  const soft: number[] = [];
  for (const x of g.list) {
    if (x.replaced) soft.push(values.push(t("keep.group.replaced", x.name)) - 1);
    else {
      values.push(t("keep.group.state", x.name));
      if (x.handed) soft.push(values.push(t("keep.group.handed", x.handed)) - 1);
    }
  }
  if (!values.length) values.push(t("keep.groups.none"));
  const mine = g.list.filter((x) => x.from === "app" && !x.replaced);
  const ready = g.slack === "ready" && !G.update;
  const q = G.q.trim().replace(/^#/, "").toLowerCase();
  // A channel already going to an Auto isn't offered (one channel, one Auto); it shows on that Auto's page.
  const offered = (G.list ?? []).filter((c) => !c.bound && (!q || c.name.toLowerCase().includes(q)));
  const shown = offered.slice(0, 40);
  const picked = (G.list ?? []).find((c) => c.id === G.pick);
  const connect = () => {
    if (!picked?.member || G.busy) return;
    G.busy = true;
    G.error = "";
    A.send({ t: "keep_change", id: k.id, change: { groupConnect: { kind: "slack", chat: picked.id } } });
    A.changed();
  };
  const remove = (id: string) => {
    G.busy = true;
    G.error = "";
    A.send({ t: "keep_change", id: k.id, change: { groupRemove: id } });
    A.changed();
  };
  const toChats = () => A.openSettings("chats");
  return (
    <EditRow
      label={t("keep.rule.groups")}
      values={values}
      soft={soft}
      editable={!ended}
      open={G.open}
      busy={G.busy}
      error={G.error}
      onOpen={() => {
        G.open = true;
        G.error = "";
        if (g.slack === "ready" && !G.list && !G.loading) ask();
        A.changed();
      }}
      onSave={connect}
      onCancel={fold}
      foot={
        // Asking whether to remove a channel: that ask is the only thing in the row.
        G.removing ? null : ready ? (
          <>
            <Btn kind="primary" size="sm" label={G.busy && G.pick ? t("keep.groups.going") : t("keep.groups.go")} about={picked ? `#${picked.name}` : k.title} disabled={!picked?.member || G.busy} busy={G.busy && !!G.pick} onClick={connect} />
            <Btn kind="text" size="sm" label={t("keep.edit.cancel")} onClick={fold} />
          </>
        ) : (
          <>
            <Btn kind="secondary" size="sm" label={t("keep.groups.off.go")} onClick={toChats} />
            <span class="end">
              <Btn kind="text" size="sm" label={t("keep.groups.done")} onClick={fold} />
            </span>
          </>
        )
      }
    >
      <div class="kg">
        {mine.map((x) =>
          G.removing === x.id ? (
            <div key={x.id} class="kg-mine kg-ask" role="group" aria-label={t("keep.group.state", x.name)}>
              <span class="later-note">{t("keep.groups.remove.ask", x.name)}</span>
              <span class="kg-acts">
                <DangerButton quiet label={t("keep.groups.remove")} about={x.name} onClick={() => remove(x.id)} />
                <Btn kind="text" size="sm" label={t("keep.groups.keep")} onClick={() => ((G.removing = ""), A.changed())} />
              </span>
            </div>
          ) : (
            <div key={x.id} class="kg-mine">
              <span class="kg-name">{t("keep.group.state", x.name)}</span>
              <Btn kind="text" size="sm" label={t("keep.groups.remove")} about={x.name} onClick={() => ((G.removing = x.id), A.changed())} />
            </div>
          ),
        )}
        {g.slack === "off" && <span class="later-note">{t("keep.groups.off")}</span>}
        {(g.slack === "update" || G.update) && <Notice tone="alert" title={t("chats.sl.re.title")} body={t("keep.groups.update.how")} />}
        {ready && !G.removing && (
          <>
            <span class="later-note">{t("keep.groups.what")}</span>
            <FindField value={G.q} label={t("keep.groups.find")} onInput={(v) => ((G.q = v), A.changed())} />
            {G.loading && <span class="later-note kg-wait">{t("keep.groups.loading")}</span>}
            {!G.loading && G.reason && (
              <span class="later-note">
                {t(G.reason === "not_connected" ? "keep.groups.off" : "keep.groups.err.failed")} <TextLink label={t("keep.groups.retry")} onClick={ask} />
              </span>
            )}
            {!G.loading && G.list && !offered.length && <span class="later-note">{t(q ? "keep.groups.empty" : "keep.groups.none.left")}</span>}
            {!G.loading && shown.length > 0 && (
              <div class="kg-list" role="radiogroup" aria-label={t("keep.groups.find")}>
                {shown.map((c) => (
                  <SelectRow key={c.id} quiet label={`#${c.name}`} on={G.pick === c.id} onClick={() => ((G.pick = c.id), (G.error = ""), A.changed())}>
                    <b>
                      #{c.name}
                      {c.private && <Tag text={t("keep.groups.private")} />}
                    </b>
                    {!c.member && <small>{t("keep.groups.notin")}</small>}
                  </SelectRow>
                ))}
                {offered.length > shown.length && <span class="later-note">{t("keep.groups.more", offered.length - shown.length)}</span>}
              </div>
            )}
            {picked && !picked.member && (
              <div class="kg-invite">
                <span class="later-note">{t("keep.groups.invite", G.app || "Ducter", picked.name)}</span>
                <TextLink href={picked.url} label={t("keep.groups.openin", picked.name)} />
              </div>
            )}
          </>
        )}
      </div>
    </EditRow>
  );
}
