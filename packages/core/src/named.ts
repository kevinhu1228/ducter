// D1197: a task's id is for paths and tools. In words a person reads, the task is called by its title.
/** An id standing as a word: not in a path, a branch, an address or a longer name. */
const WORD = /(?<![\w./@#:=-])(`?)([a-z0-9]+(?:[-_][a-z0-9]+)*)\1(?![\w/@=-]|[.:]\w)/g;
/** What is code or an address stays as it was written. */
const KEEP = /```[\s\S]*?(?:```|$)|`[^`\n]*[^`\w-][^`\n]*`|\]\([^)\s]*\)|https?:\/\/[^\s)>\]」，。]+/g;
const TITLE_MAX = 40;

const quoted = (title: string) => {
  const t = [...title.replace(/\s+/g, " ").trim()];
  const s = t.length > TITLE_MAX ? `${t.slice(0, TITLE_MAX - 1).join("").trimEnd()}…` : t.join("");
  return /[㐀-鿿]/.test(s) ? `\u0001「${s}」\u0001` : `“${s}”`;
};

/** `text` with each task id in it said as that task's title; beside the title already, the id goes. */
export function nameTasks(text: string, titleOf: (id: string) => string | undefined): string {
  if (!/[a-z0-9]{8}|[a-z]-[a-z]/.test(text)) return text;
  const part = (s: string) => {
    const bare = s.replace(/\s*[（(]\s*(?:task |任务 ?)?`?([a-z0-9]+(?:[-_][a-z0-9]+)*)`?\s*[)）]/g, (all, id: string) => {
      const title = titleOf(id)?.trim();
      return title && text.includes(title) ? "" : all;
    });
    return bare.replace(WORD, (all, _q, id: string) => {
      const title = id.length >= 7 ? titleOf(id)?.trim() : undefined;
      return title && title !== id ? quoted(title) : all;
    });
  };
  let out = "";
  let at = 0;
  for (const m of text.matchAll(KEEP)) {
    out += part(text.slice(at, m.index)) + m[0];
    at = m.index + m[0].length;
  }
  // 「」 carries its own room: the space an id needed beside a Chinese word goes with the id.
  return (out + part(text.slice(at))).replace(/(?<=[㐀-鿿，。：；、）]) ?\u0001(?=「)|(?<=」)\u0001 ?(?=[㐀-鿿，。：；、（])/g, "").replaceAll("\u0001", "");
}
