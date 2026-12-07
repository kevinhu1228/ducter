// D-PENDING-READY (design/auto-ready.md): 准备好了吗 / Ready check on an Auto's page. All ready: one
// quiet line with when it was checked. Checking: the line breathes. Missing: one card, each computer
// its group, each need its row with what the try saw; 我来 / I can do it needs behind one Go per
// computer (a task there fixes them, then a check again); 只有你能 / Only you needs as the exact line
// with Copy. 再查一次 / Check again sits at the card's head. The Mac's keepReady.
import { readyByComputer, type AutoReady, type KeepPage, type ReadyNeed } from "@ducter/protocol";
import { A } from "./app.ts";
import { Btn, SectionHead } from "./controls.tsx";
import { when } from "./format.ts";
import { CopyLine } from "./lend.tsx";

const t = (key: string, ...args: unknown[]) => A.L.t(key, ...args);

const checkKey = (id: string) => `keep:${id}:ready`;
const fixKey = (id: string, computer: string) => `keep:${id}:fix:${computer}`;

function Again({ k }: { k: KeepPage }) {
  const busy = A.acting(checkKey(k.id)) || k.ready?.state === "checking";
  return <Btn kind="text" size="sm" label={t("ready.again")} disabled={busy} busy={A.acting(checkKey(k.id))} onClick={() => A.keepAction(checkKey(k.id), k.id, { action: "ready_check" })} />;
}

/** One quiet line: ready, checking, or a check that couldn't finish. */
function Quiet({ k, r }: { k: KeepPage; r?: AutoReady }) {
  const err = A.actErr(checkKey(k.id));
  return (
    <div class="kp-ready-quiet" role="status">
      {r?.state === "checking" ? (
        <span class="w">
          <i class="breath" aria-hidden="true" />
          {t("ready.checking")}
        </span>
      ) : r?.state === "ready" ? (
        <>
          <span class="w ok">{t("ready.ok")}</span>
          <span class="at">{t("ready.at", when(A.L, r.at))}</span>
        </>
      ) : r?.state === "failed" ? (
        <span class="w">{t("ready.failed", r.error ?? "")}</span>
      ) : (
        <span class="w">{t("ready.never")}</span>
      )}
      {r?.state !== "checking" && <Again k={k} />}
      {err && <p class="kp-why">{err}</p>}
    </div>
  );
}

function Need({ n }: { n: ReadyNeed }) {
  return (
    <div class="kp-ready-need">
      <b>{n.need}</b>
      {n.saw && <span class="saw">{n.saw}</span>}
      {n.fix?.by === "you" && n.fix.line && (
        <>
          <CopyLine text={n.fix.line} kind="line" />
          {n.fix.where && n.fix.where !== n.computer && <span class="where">{t("ready.runOn", n.fix.where)}</span>}
        </>
      )}
    </div>
  );
}

export function ReadyCard({ k }: { k: KeepPage }) {
  const r = k.ready;
  if (k.life === "done" || k.life === "stopped") return null;
  // Never checked: only an Auto whose rules live in a file offers it (the others stay calm).
  if (!r) return k.spec ? <Quiet k={k} /> : null;
  if (r.state !== "missing") return <Quiet k={k} r={r} />;
  const groups = readyByComputer(r.needs);
  const missing = r.needs.filter((n) => !n.ok).length;
  return (
    <>
      <SectionHead label={t("ready.head")} end={<Again k={k} />} />
      <div class="kp-card kp-ready">
        <p class="kp-ready-lead">
          <span>{missing === 1 ? t("ready.missing.one") : t("ready.missing", missing)}</span>
          <span class="at">{t("ready.at", when(A.L, r.at))}</span>
        </p>
        {groups.map((g) => {
          const mine = g.needs.filter((n) => n.fix?.by === "me");
          const yours = g.needs.filter((n) => n.fix?.by !== "me");
          const fixing = (r.fixing ?? []).includes(g.computer);
          const key = fixKey(k.id, g.computer);
          return (
            <section key={g.computer} class="kp-ready-group">
              <SectionHead label={t("ready.on", g.computer)} />
              {yours.length > 0 && <p class="kp-ready-who">{t("ready.you")}</p>}
              {yours.map((n) => (
                <Need key={n.need} n={n} />
              ))}
              {mine.length > 0 && <p class="kp-ready-who">{t("ready.me")}</p>}
              {mine.map((n) => (
                <Need key={n.need} n={n} />
              ))}
              {mine.length > 0 && (
                <div class="kp-ready-go">
                  {fixing ? (
                    <span class="w" role="status">
                      <i class="breath" aria-hidden="true" />
                      {t("ready.fixing", g.computer)}
                    </span>
                  ) : (
                    <>
                      <span class="w">{mine.length === 1 ? t("ready.me.one") : t("ready.me.n", mine.length)}</span>
                      <Btn kind="primary" size="sm" label={t("ready.go")} busy={A.acting(key)} disabled={A.acting(key)} onClick={() => A.keepAction(key, k.id, { action: "ready_fix", computer: g.computer })} />
                    </>
                  )}
                  {A.actErr(key) && <p class="kp-why">{A.actErr(key)}</p>}
                </div>
              )}
            </section>
          );
        })}
      </div>
    </>
  );
}
