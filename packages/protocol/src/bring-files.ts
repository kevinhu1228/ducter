// D1021: 拿文件 / Bring files. A task on one of the person's computers needs files that are on
// another of them (a skill folder, a hand-over note, a git bundle): Ducter brings a copy, through
// the home, on the person's one Go. No ssh, no shared folder, no path for the person to find.
// Browser-safe: types, limits, the refusal rule and the card's words only; reading and packing are
// runner/src/bring-files.ts (on the computer that has them), the card and the delivery are
// core/src/bring-files.ts (on the home).

import type { KeyComputer } from "./key-copy.ts";

/** One thing to bring, as the computer that has it found it. */
export interface BringItem {
  /** The absolute path there. */
  path: string;
  /** What the task gets: the file's own name, or `<folder>.tar` for a folder. */
  name: string;
  kind: "file" | "dir";
  /** Its size there (a folder: the files that go, added up). */
  bytes: number;
  /** A folder: how many files go. */
  files?: number;
}

/**
 * The 拿文件 / Bring files card (a decision). Set only by Ducter's code (a task's bring_files),
 * never by report_to_main. No countdown and no stand-in: Go is the person's own tap. Reversible in
 * the card's sense (a copy; nothing on either computer is changed or removed), so a chat app may
 * answer it with its buttons.
 */
export interface BringFilesAsk {
  from: KeyComputer;
  /** The computer the asking task runs on. */
  to: KeyComputer;
  items: BringItem[];
  /** The task's own words, one line. */
  why?: string;
  /** The card's two buttons in the person's language (BRING_WORDS), set when the card is made. */
  labels?: { go: string; hold: string };
}

export const BRING_LIMITS = {
  /** Paths in one ask. */
  paths: 10,
  /** One file, or one folder packed (the media store's own cap for a file). */
  bytes: 50 * 1024 * 1024,
  /** All of one ask together. */
  total: 100 * 1024 * 1024,
  /** Files in one folder. */
  filesPerDir: 5000,
} as const;

/**
 * What never leaves a computer this way, whoever asks: keys and sign-ins, the agents' and Ducter's
 * own folders, password stores. A folder that holds one of these goes without it (the packer skips
 * it); a path that is one is refused. Relative to the person's home folder unless absolute; a
 * single `*` stays within one path segment.
 */
export const BRING_NEVER = [
  ".ssh",
  ".gnupg",
  ".aws",
  ".azure",
  ".kube",
  ".docker",
  ".netrc",
  ".npmrc",
  ".pypirc",
  ".git-credentials",
  ".config/gcloud",
  ".config/gh",
  ".password-store",
  "Library/Keychains",
  "Library/Cookies",
  ".ducter",
  ".claude",
  ".codex",
  ".nowledge-mem",
  ".dsh",
] as const;

/** File names that never go, wherever they are. */
export const BRING_NEVER_NAMES = [/^\.env(\..*)?$/i, /\.(pem|key|p12|pfx|keystore|jks)$/i, /^id_(rsa|ed25519|ecdsa|dsa)(\.pub)?$/i, /^credentials(\.json)?$/i] as const;

const slashes = (p: string) => p.replace(/\\/g, "/").replace(/\/+$/, "");

/** Why `abs` (an absolute path on a computer whose home folder is `home`) may not go, or undefined. */
export function bringRefused(abs: string, home: string): string | undefined {
  const p = slashes(abs);
  const h = slashes(home);
  const base = p.split("/").pop() ?? "";
  if (BRING_NEVER_NAMES.some((r) => r.test(base))) return "a key or sign-in file";
  for (const n of BRING_NEVER) {
    const root = `${h}/${n}`;
    if (p === root || p.startsWith(`${root}/`)) return n.startsWith(".ducter") ? "Ducter's own data" : "a folder with keys, sign-ins or an agent's own settings";
  }
  // The home folder itself, or the root: too much to be one thing a task needs.
  if (p === h || p === "" || p === "/") return "a whole home folder or disk";
  return undefined;
}

/** True when a path inside a folder being packed is left out (the same rule, relative names too). */
export function bringSkipped(abs: string, home: string): boolean {
  return bringRefused(abs, home) !== undefined && slashes(abs) !== slashes(home);
}

const MB = 1024 * 1024;
export const bytesWords = (n: number, lang: "zh" | "en"): string => {
  if (n >= MB) return `${(n / MB).toFixed(n >= 10 * MB ? 0 : 1)} MB`;
  if (n >= 1024) return `${Math.max(1, Math.round(n / 1024))} KB`;
  return BRING_WORDS[lang].bytes(n);
};

/** The card's words: one place for every client and the chat apps. */
export const BRING_WORDS = {
  zh: {
    title: (task: string, from: string, to: string) => `把 ${from} 上的这些文件拿给「${task}」用（它在 ${to}）？`,
    note: "拿过去的是一份副本，两边的原文件都不动。",
    item: (name: string, size: string, files?: number) => (files ? `${name}（${files} 个文件，${size}）` : `${name}（${size}）`),
    bytes: (n: number) => `${n} 字节`,
    sep: "、",
    go: "拿过去",
    hold: "先不",
    done: (n: number, to: string) => `已把 ${n} 样东西拿到 ${to}`,
    held: "没有拿",
    failed: (why: string) => `没能拿过去：${why}`,
  },
  en: {
    title: (task: string, from: string, to: string) => `Bring these files from ${from} for “${task}” (it runs on ${to})?`,
    note: "It gets a copy; the originals on both computers stay as they are.",
    item: (name: string, size: string, files?: number) => (files ? `${name} (${files} files, ${size})` : `${name} (${size})`),
    bytes: (n: number) => `${n} bytes`,
    sep: ", ",
    go: "Bring them",
    hold: "Not now",
    done: (n: number, to: string) => `Brought ${n} to ${to}`,
    held: "Not brought",
    failed: (why: string) => `Couldn't bring them: ${why}`,
  },
} as const;
