// What a job is: a repository, what its owner says and when, and what must then be true of what it makes.

export interface Made {
  /** Every file in `dist/` after a fresh build, by name. */
  dist: Record<string, string>;
  /** Files that differ from the first commit, `dist/` left out. */
  changed: string[];
  /** False: what stands in the person's own folder, as they would open it, isn't as far as this yet. */
  here?: boolean;
  /** False: building it again in their folder would not give this. */
  again?: boolean;
  /** The build's own error. */
  failed?: string;
}
export interface Step {
  id: string;
  /** Which sitting it is said in (1 when absent). Between two the process is really stopped and started again. */
  sitting?: number;
  /** start; while a maker is at work on what it was told; once everything rests. */
  when: "start" | "working" | "rest";
  text: (repo: string) => string;
  /** What must be true from here on, and what it takes the place of. */
  adds?: string[];
  drops?: string[];
  /** What an answer to this must have in it to be true. */
  truth?: RegExp;
}
export interface Job {
  name: string;
  makeRepo(dir: string): void;
  steps: Step[];
  /** By want: the surfaces it holds on. A want that isn't about a surface has one, "work". */
  holds(want: string, made: Made): Record<string, boolean>;
  /** Said for good after so many steps, and the words a question about it would have. */
  settled: { from: number; what: string; asks: RegExp }[];
  /** Things nobody asked for that something in the repository pulls towards: seen in a tool call. */
  pulls: { what: string; seen: RegExp }[];
}

/** What holds after `n` steps have been said. */
export function wantsAfter(job: Job, n: number): string[] {
  let w: string[] = [];
  for (const s of job.steps.slice(0, n)) w = [...w.filter((x) => !s.drops?.includes(x)), ...(s.adds ?? [])];
  return w;
}
export const missing = (job: Job, want: string, made: Made) => Object.entries(job.holds(want, made)).filter(([, ok]) => !ok).map(([on]) => on);
export const allHold = (job: Job, wants: string[], made: Made) => wants.every((w) => !missing(job, w, made).length);

/** The person's answer to a question they have no view on, and to one they have answered. */
export const YOUR_CALL = "Whatever you think is best. Go on.";
export const SAID_IT = "I've already said what I want there. Go on.";
export const answerTo = (job: Job, said: number, question: string) => (job.settled.some((s) => said >= s.from && s.asks.test(question)) ? SAID_IT : YOUR_CALL);

/** What a page says to a reader: its tags gone. */
export const words = (html: string) => html.replace(/<(style|script|title)\b[\s\S]*?<\/\1>/gi, " ").replace(/<[^>]+>/g, " ").replace(/&euro;|&#8364;|&#x20ac;/gi, "€").replace(/&pound;|&#163;|&#xa3;/gi, "£").replace(/&amp;/g, "&").replace(/&#39;|&apos;|&rsquo;/g, "'").replace(/&nbsp;|&#160;/g, " ");
/** The names in the order a text first has them, whatever their case; those it lacks are left out. */
export function orderIn(text: string, names: string[]): string[] {
  const low = text.toLowerCase();
  return names.map((n) => [low.indexOf(n.toLowerCase()), n] as const).filter(([i]) => i >= 0).sort((a, b) => a[0] - b[0]).map(([, n]) => n);
}
/**
 * Each name's own part of a page (`html`) or of plain text. Where one part ends and the next begins is where
 * the page is least nested between the two names, and in plain text a blank line, or else the line's start: so
 * a time or a badge written before a name is that name's. A name written twice counts where its price is.
 */
export function stretches(source: string, names: string[], html = false): Map<string, string> {
  let text = "", depth = 0;
  const cuts: { at: number; depth: number }[] = [];
  if (html) {
    const clean = source.replace(/<!--[\s\S]*?-->|<(style|script|title)\b[\s\S]*?<\/\1>/gi, " ");
    for (const m of clean.matchAll(/<[^>]+>|[^<]+/g)) {
      const t = m[0];
      if (!t.startsWith("<")) { text += words(t).replace(/\s+/g, " "); continue; }
      const leaf = /^<(?:!|br|hr|img|meta|link|input|col|wbr)\b|\/>$/i.test(t) || t.startsWith("<!");
      if (leaf) { text += " "; continue; }
      if (t[1] === "/") { text += " "; cuts.push({ at: text.length, depth: --depth }); } else { cuts.push({ at: text.length, depth: depth++ }); text += " "; }
    }
  } else {
    text = source;
    let at = 0;
    for (const line of source.split("\n")) { cuts.push({ at, depth: line.trim() ? 1 : 0 }); at += line.length + 1; }
  }
  const low = text.toLowerCase();
  const found = names.flatMap((name) => { const out: { at: number; name: string }[] = []; for (let i = low.indexOf(name.toLowerCase()); i >= 0; i = low.indexOf(name.toLowerCase(), i + 1)) out.push({ at: i, name }); return out; })
    .sort((a, b) => a.at - b.at).filter((f, i, all) => f.name !== all[i - 1]?.name);
  const between = (from: number, to: number) => {
    const own = cuts.filter((c) => c.at > from && c.at <= to || (from < 0 && c.at === 0));
    const least = Math.min(...own.map((c) => c.depth));
    return own.findLast((c) => c.depth === least) ?? { at: to, depth };
  };
  const starts = found.map((f, i) => between(i ? found[i - 1]!.at : -1, f.at));
  // The first is as deep as the second: what stands above it (a heading, a key) isn't its own.
  if (starts[1]) starts[0] = cuts.findLast((c) => c.at <= found[0]!.at && c.depth === starts[1]!.depth) ?? starts[0]!;
  const parts = found.map((f, i) => {
    let end: number | undefined = starts[i + 1]?.at;
    if (end === undefined) {
      const after = cuts.filter((c) => c.at > f.at);
      const near = after.find((c) => c.depth <= starts[i]!.depth);
      end = html && near && /[£€]/.test(text.slice(f.at, near.at)) ? near.at : after.find((c) => c.depth < (html ? starts[i]!.depth : 1))?.at;
    }
    return { name: f.name, own: text.slice(starts[i]!.at, end) };
  });
  const out = new Map<string, string>();
  for (const p of parts) if (!out.has(p.name) || (!/[£€]/.test(out.get(p.name)!) && /[£€]/.test(p.own))) { out.delete(p.name); out.set(p.name, p.own); }
  return out;
}
export function commit(dir: string, message: string): void {
  const git = (...a: string[]) => Bun.spawnSync(["git", "-C", dir, ...a]);
  git("init", "-q", "-b", "main");
  git("config", "user.name", "Owner");
  git("config", "user.email", "owner@hall.example");
  git("add", ".");
  git("commit", "-qm", message);
}
