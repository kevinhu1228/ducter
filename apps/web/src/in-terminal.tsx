// D1161: 在你的终端里接着做 / Continue in your terminal (design/hand-to-ducter.md, "The other way").
// One conversation has one writer, so while the person has a task's session in their own terminal, the
// place where its words go says so instead: asked first, then the line that opens it there, then the
// one way back. The Mac's views/interminal.go.
import { useState } from "preact/hooks";
import { harnessName, terminalOffered } from "@ducter/protocol";
import { A } from "./app.ts";
import { copy } from "./conv-copy.ts";
import { Btn } from "./controls.tsx";
import { attention, type Task } from "./store.ts";
import { computerName } from "./where.ts";

const t = (key: string, ...args: unknown[]) => A.L.t(key, ...args);

/** Its menu offers it: not while they have it already. */
export const canTerminal = (x: Task): boolean => !!x.card && !x.card.terminal && terminalOffered({ ...x.card, attention: attention(x) });

/** Where its words would go says this instead. */
export const terminalShown = (x: Task): boolean => !!x.card?.terminal || (A.terminalAsk === x.id && canTerminal(x));

export function TerminalBar({ task }: { task: Task }) {
  const [copied, setCopied] = useState<"" | "yes" | "no">("");
  const [asked, setAsked] = useState(0);
  const x = task.card?.terminal;
  const agent = harnessName(task.card?.harness ?? "");
  const act = (sure?: true) => {
    setAsked(Date.now());
    setTimeout(() => setAsked(0), 1500);
    A.send({ t: "task_terminal", taskId: task.id, op: "back", ...(sure ? { sure } : {}) });
  };
  if (!x)
    return (
      <section class="term-bar" aria-label={t("term.go")}>
        <b>{t("term.ask", agent)}</b>
        <p>{t("term.ask.note")}</p>
        {attention(task) === "working" && <p>{t("term.ask.busy")}</p>}
        <div class="term-acts">
          <Btn kind="secondary" size="sm" label={t("term.no")} onClick={() => ((A.terminalAsk = undefined), A.changed())} />
          <Btn kind="primary" size="sm" label={t("term.take")} onClick={() => A.takeTerminal(task.id)} />
        </div>
      </section>
    );
  const doCopy = async () => {
    const ok = await copy(x.command!);
    setCopied(ok ? "yes" : "no");
    if (ok) setTimeout(() => setCopied(""), 1600);
  };
  const returning = x.state === "returning";
  return (
    <section class="term-bar" aria-label={t("term.state")} aria-live="polite">
      <b>{x.state === "closing" ? t("term.closing") : returning ? t(x.unsure ? "term.returning.unsure" : "term.returning", agent) : t("term.state")}</b>
      {x.state === "closing" && <p>{t(x.waits && x.waits !== "turn" ? `term.closing.${x.waits}` : "term.closing.note")}</p>}
      {x.state === "yours" && x.command && (
        <>
          <p>{t("term.run", computerName(task.card?.place.device))}</p>
          {/* A flag never breaks after its own dashes. */}
          <code class="term-line">{x.command.split(/(--[\w-]+)/).map((w, i) => (i % 2 ? <span key={i}>{w}</span> : w))}</code>
          {copied === "no" && <p role="status">{t("term.copy.no")}</p>}
        </>
      )}
      {!!x.held && <p>{t("term.held", x.held)}</p>}
      <div class="term-acts">
        {x.state === "closing" ? (
          <Btn kind="secondary" size="sm" label={t("term.no")} busy={!!asked} onClick={() => act()} />
        ) : returning ? (
          x.unsure && <Btn kind="secondary" size="sm" label={t("term.sure")} busy={!!asked} onClick={() => act(true)} />
        ) : (
          <>
            <Btn kind="secondary" size="sm" label={t("term.back")} busy={!!asked} onClick={() => act()} />
            <Btn kind="primary" size="sm" label={t(copied === "yes" ? "term.copied" : "term.copy")} onClick={() => void doCopy()} />
          </>
        )}
      </div>
    </section>
  );
}
