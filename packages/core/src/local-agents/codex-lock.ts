// Whether Codex has a session open, by the lock it keeps itself: <CODEX_HOME>/thread-writer-locks/<id>.lock,
// held (flock) by the process that writes the session while it has it open; a second one is refused
// with "already has an active writer" (codex-cli 0.180, measured 2026-12-26). The file alone isn't it: it
// can stay behind once nobody holds it.
import { dlopen, read, type Pointer } from "bun:ffi";
import { closeSync, existsSync, openSync } from "node:fs";
import { dirname, join } from "node:path";

const LOCK_SH = 1;
const LOCK_NB = 4;
/** Someone holds it. Any other refusal (a disk that takes no locks) says nothing about that. */
const EWOULDBLOCK = process.platform === "darwin" ? 35 : 11;
let lib: { flock(fd: number, how: number): number; errno(): Pointer | null } | null | undefined;
function flock() {
  if (lib !== undefined) return lib;
  lib = null;
  if (process.platform === "win32") return lib;
  const errno = process.platform === "darwin" ? "__error" : "__errno_location";
  for (const name of process.platform === "darwin" ? ["libSystem.B.dylib"] : ["libc.so.6", "libc.musl-x86_64.so.1", "libc.musl-aarch64.so.1"])
    try {
      const s = dlopen(name, { flock: { args: ["i32", "i32"], returns: "i32" }, [errno]: { args: [], returns: "ptr" } }).symbols as Record<string, unknown>;
      return (lib = { flock: s.flock, errno: s[errno] } as never);
    } catch {}
  return lib;
}

/** sessions: Codex's sessions folder. undefined: this Codex keeps no such lock, or it can't be read here. */
export function codexHolds(sessions: string, id: string, lock = flock()): boolean | undefined {
  const dir = join(dirname(sessions), "thread-writer-locks");
  if (!lock || !existsSync(dir)) return undefined;
  let fd: number;
  try {
    fd = openSync(join(dir, `${id}.lock`), "r");
  } catch (err) {
    return (err as NodeJS.ErrnoException).code === "ENOENT" ? false : undefined;
  }
  try {
    if (lock.flock(fd, LOCK_SH | LOCK_NB) === 0) return false; // ours is let go with the file
    const at = lock.errno();
    return at && read.i32(at) === EWOULDBLOCK ? true : undefined;
  } finally {
    closeSync(fd);
  }
}
