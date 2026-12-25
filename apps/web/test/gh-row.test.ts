// D1145: a computer's GitHub sign-in on its own card in Your devices: what its row says, and the
// one sign-in panel opened there for that computer, apart from New task's and To-do sources'.
import { expect, test } from "bun:test";
import { strings } from "../src/i18n.ts";

test("the row says as whom, or not, away or an older Ducter; signing in goes to that computer", async () => {
  const { A } = await import("../src/app.ts");
  const { ghSays } = await import("../src/gh-row.tsx");
  const sent: any[] = [];
  const was = A.send;
  A.send = ((f: object) => void sent.push(f)) as typeof A.send;
  A.status = "connected";
  A.S.welcomed = true;
  A.ghAt = {};
  A.ghDev = undefined;
  A.devices = [
    { id: "hel", name: "hel", home: true, state: "awake", harnesses: [] },
    { id: "nuc", name: "NUC", state: "awake", harnesses: [] },
  ] as any;
  const nuc = { state: "awake", name: "NUC" } as const;
  const hear = (f: object) => A.receive({ t: "git_login_state", host: "github.com", device: "nuc", ...f } as any);
  try {
    for (const lang of ["zh", "en"] as const) {
      A.L = strings(lang);
      const t = (k: string, ...a: unknown[]) => A.L.t(k, ...a);
      A.ghAt = {};
      expect(ghSays(nuc, A.ghAt.nuc)).toEqual({ value: t("devgh.asking"), can: false });
      expect(ghSays({ ...nuc, state: "asleep" }, undefined).value).toBe(t("newtask.find.offline", "NUC"));
      hear({ state: "old" });
      expect(ghSays(nuc, A.ghAt.nuc)).toEqual({ value: t("newtask.old", "NUC"), can: false });
      hear({ state: "no_gh" });
      expect(ghSays(nuc, A.ghAt.nuc)).toEqual({ value: t("devgh.nogh"), why: t("devgh.nogh.how"), can: false });
      hear({ state: "signed_out" });
      expect(ghSays(nuc, A.ghAt.nuc)).toEqual({ value: t("devgh.out"), why: t("devgh.why"), can: true });

      sent.length = 0;
      A.ntGhStart("nuc", "dev");
      expect(sent[0]).toMatchObject({ t: "git_login", action: "start", device: "nuc" });
      expect(sent[0].for).toBeUndefined();
      expect(A.nt.ghPanel).toBeUndefined();
      hear({ state: "code", code: "AB12-CD34", url: "https://github.com/login/device", clientId: sent[0].clientId });
      expect(A.ghDev?.code).toBe("AB12-CD34");
      // The home's instead: the one waiting on the NUC is stopped there first.
      A.ntGhStart("local", "dev");
      expect(sent.slice(1).map((f) => [f.action, f.device])).toEqual([["cancel", "nuc"], ["start", undefined]]);
      A.ntGhCancel("dev");
      A.ntGhStart("nuc", "dev");
      hear({ state: "signed_in", account: "octo-demo", clientId: sent.at(-1).clientId });
      expect(A.ghDev).toBeUndefined();
      expect(ghSays(nuc, A.ghAt.nuc)).toEqual({ value: t("devgh.as", "octo-demo"), can: false });
    }
  } finally {
    A.send = was;
    A.ghAt = {};
    A.ghDev = undefined;
    A.devices = undefined;
  }
});

test("Settings' search finds it and opens the home's card", async () => {
  const { A } = await import("../src/app.ts");
  const { setFind } = await import("../src/setfind.ts");
  A.L = strings("zh");
  A.devices = [{ id: "hel", name: "hel", home: true, state: "awake", harnesses: [] }] as any;
  try {
    for (const q of ["github 登录", "gh auth login", "私有仓库"]) expect(setFind(q)[0]?.e.id, q).toBe("ghsign");
    setFind("gh auth login")[0]!.e.open!();
    expect(A.folderFocus).toBe("hel");
  } finally {
    A.folderFocus = undefined;
    A.devices = undefined;
  }
});
