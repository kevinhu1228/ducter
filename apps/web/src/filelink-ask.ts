// D356: asking the home to open a file a link names (a `file_open` frame), and its answer. Kept
// apart from the viewer so app.ts can hand answers here without loading any view.
import type { ClientFrame, FileOpenError, MediaRef } from "@ducter/protocol";

let seq = 0;

// D1093: a small linked file comes whole with its answer; its bytes are kept by id (a file's id is
// its contents) so the viewer reads them without fetching, within HELD_MAX bytes, newest kept.
const HELD_MAX = 32 << 20;
const held = new Map<string, Uint8Array>();
let heldBytes = 0;

/** A linked file's bytes that came with its answer, by id (undefined when none is here). */
export function heldFile(id: string): Uint8Array | undefined {
  return held.get(id);
}

function hold(id: string, b: Uint8Array) {
  if (held.has(id)) return;
  held.set(id, b);
  heldBytes += b.length;
  for (const [k, v] of held) {
    if (heldBytes <= HELD_MAX) break;
    held.delete(k);
    heldBytes -= v.length;
  }
}

function fromBase64(s: string): Uint8Array | undefined {
  try {
    const bin = atob(s);
    const out = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
    return out;
  } catch {
    return undefined;
  }
}
const waiting = new Map<string, { frame: ClientFrame; resolve: (m: MediaRef) => void; reject: (e: { error: FileOpenError; message?: string }) => void }>();
let sender: ((f: ClientFrame) => void) | undefined;

/** Where requests go (fileview.tsx sets it to the app's socket). */
export function fileLinkSender(send: (f: ClientFrame) => void) {
  sender = send;
}

/** The file at path on the home or a worker, kept by the home for the viewer; taskId: the task it was shown in. */
export function askFile(path: string, taskId?: string, timeoutMs = 60_000): Promise<MediaRef> {
  const id = `fo${++seq}`;
  return new Promise((resolve, reject) => {
    const frame: ClientFrame = { t: "file_open", id, path, ...(taskId ? { taskId } : {}) };
    waiting.set(id, { frame, resolve, reject });
    if (!sender) return void (waiting.delete(id), reject({ error: "offline" }));
    sender(frame);
    setTimeout(() => {
      if (waiting.delete(id)) reject({ error: "failed" });
    }, timeoutMs);
  });
}

/** A `file_open` frame from the home. */
export function onFileOpenFrame(f: { id: string; ok: boolean; file?: MediaRef; inline?: string; error?: FileOpenError; message?: string }) {
  const w = waiting.get(f.id);
  if (!w) return;
  waiting.delete(f.id);
  if (f.ok && f.file && f.inline) {
    const b = fromBase64(f.inline);
    if (b && b.length === f.file.bytes) hold(f.file.id, b);
  }
  if (f.ok && f.file) w.resolve(f.file);
  else w.reject({ error: f.error ?? "failed", ...(f.message ? { message: f.message } : {}) });
}

/** D1068: a new socket: a file the old one never answered is asked again (the same id). */
export function askFilesAgain() {
  if (sender) for (const w of waiting.values()) sender(w.frame);
}
