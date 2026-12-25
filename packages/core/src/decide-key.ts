// D969, D1158: the person's own key for a typed decision backend (Jev, Gemini), one file each.
import { chmodSync, existsSync, mkdirSync, readFileSync, renameSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";

export interface DecideKeyStore {
  get(): string | undefined;
  set(key: string | undefined): void;
  has(): boolean;
}

/**
 * The key the person pasted in Settings, in its own file (0600) in the home's data folder: never in
 * settings.json, the Log or a frame. Nothing else is read for it: no environment variable, no other
 * tool's credentials, no other key the person gave Ducter.
 */
export function decideKeyStore(dir: string, name: "jev" | "gemini"): DecideKeyStore {
  const file = join(dir, "decide", `${name}.key`);
  let cached: string | undefined | null = null;
  const get = () => {
    if (cached !== null) return cached;
    try {
      cached = existsSync(file) ? readFileSync(file, "utf8").trim() || undefined : undefined;
    } catch {
      cached = undefined;
    }
    return cached;
  };
  return {
    get,
    has: () => !!get(),
    set(key) {
      const k = key?.trim();
      if (!k) {
        rmSync(file, { force: true });
        cached = undefined;
        return;
      }
      mkdirSync(join(dir, "decide"), { recursive: true, mode: 0o700 });
      const tmp = `${file}.tmp`;
      writeFileSync(tmp, `${k}\n`, { mode: 0o600 });
      chmodSync(tmp, 0o600);
      renameSync(tmp, file);
      cached = k;
    },
  };
}
