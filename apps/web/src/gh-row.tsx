// D1145: GitHub 登录 / GitHub sign-in, a row on each computer's own card in Your devices (the Mac's
// twin is views/ghrow.go): as whom that computer is signed in, or not yet and what signing in gives
// it, with 登录 / Sign in, which opens the one sign-in panel (gh-signin.tsx) in place and asks for the code at once. The
// computer is asked each time its card opens; one away, or on an older Ducter, says so.
import { useEffect } from "preact/hooks";
import type { DeviceView } from "@ducter/protocol";
import { A } from "./app.ts";
import { EditRow } from "./controls.tsx";
import { GhSignIn } from "./gh-signin.tsx";

const t = (key: string, ...args: unknown[]) => A.L.t(key, ...args);

export function GhRow({ dv }: { dv: DeviceView }) {
  const id = dv.home ? "local" : dv.id;
  const awake = dv.state === "awake";
  useEffect(() => {
    if (awake) A.ntGhStatus(id);
  }, [dv.id, awake]);
  const at = A.ghAt[A.ntDeviceArg(id) ?? ""];
  const open = !!A.ghDev && A.ghDev.device === id;
  const say = ghSays(dv, at);
  return (
    <EditRow
      label={t("devgh.row")}
      values={say.value ? [say.value] : []}
      muted={say.why}
      editable={false}
      {...(say.can ? { act: t("newtask.gh.key.go") } : {})}
      open={open}
      onOpen={() => A.ntGhStart(id, "dev")}
      onSave={() => {}}
      onCancel={() => A.ntGhCancel("dev")}
      foot={<></>}
    >
      <GhSignIn which="dev" inline />
    </EditRow>
  );
}

/** What the row says of that computer, and whether it can sign in from here now. */
export function ghSays(dv: Pick<DeviceView, "state" | "name">, at: (typeof A.ghAt)[string] | undefined): { value: string; why?: string; can: boolean } {
  if (dv.state !== "awake" || at?.state === "offline") return { value: t("newtask.find.offline", dv.name), can: false };
  if (!at) return { value: t("devgh.asking"), can: false };
  if (at.state === "signed_in") return { value: at.account ? t("devgh.as", at.account) : t("devgh.in"), can: false };
  if (at.state === "old") return { value: t("newtask.old", dv.name), can: false };
  if (at.state === "no_gh" && !at.install) return { value: t("devgh.nogh"), why: t("devgh.nogh.how"), can: false };
  return { value: t("devgh.out"), why: t("devgh.why"), can: true };
}
