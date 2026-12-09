// D780: the push gate of a task that started from untrusted content (protocol untrusted.ts).
//
// A task runs its own shell, so Ducter can't sit between it and git. What it can set is the
// environment the agent's processes inherit, on the computer the agent runs on (here, or a
// worker: harnessEnv runs there). Only for a marked task (DUCTER_UNTRUSTED in its spec's env):
//   - git: `core.hooksPath` through GIT_CONFIG_COUNT/KEY/VALUE (no file of the person's changed)
//     points at Ducter's own hooks folder. Its pre-push refuses; every other hook passes to the
//     hook the repository itself would run (its own core.hooksPath, local then global then system,
//     else <git-common-dir>/hooks), so the person's pre-commit and the rest still run.
//     D939 (A): an Auto's own task whose applied file names refs under `ducter: push` gets them in
//     DUCTER_PUSH_ALLOW; its pre-push lets exactly those through (never a deletion, never a tag
//     rewrite) and refuses every other ref as before.
//   - gh: a `gh` first on PATH refuses `pr create|new|merge|ready` and runs the real gh for
//     everything else (macOS and Linux; on Windows only the git hook holds).
// The refusal tells the agent to ask (report_to_main, step branch_push or pr_open); on the
// person's own Go, Ducter pushes the branch (and opens the PR) through its own path, whose git
// runs in Ducter's environment, never this one.
//
// What this is not: a wall. The agent runs as the person and can step around it (`git push
// --no-verify`, its own `-c core.hooksPath=`, gh's API, curl). It stops the ordinary path and makes
// any other a deliberate step around an explicit refusal, which shows in the task's transcript.
import { chmodSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { delimiter, join } from "node:path";
import type { OsPlatform } from "@ducter/protocol/src/os-env.ts";
import { PUSH_ALLOW_ENV, UNTRUSTED_ENV } from "@ducter/protocol/src/untrusted.ts";

/** The client-side hooks git runs; each passes through to the repository's own. */
export const HOOK_NAMES = [
  "applypatch-msg", "pre-applypatch", "post-applypatch", "pre-commit", "pre-merge-commit", "prepare-commit-msg",
  "commit-msg", "post-commit", "pre-rebase", "post-checkout", "post-merge", "post-rewrite", "pre-auto-gc",
  "reference-transaction", "post-index-change", "sendemail-validate", "push-to-checkout",
] as const;

const REFUSE_PUSH =
  "Ducter: this task started from content that isn't the user's own words ($DUCTER_UNTRUSTED), so it doesn't push by itself. Commit your work, then ask with report_to_main: state needs_input, a blocking question with step branch_push (or pr_open to open the PR too), and repo_dir and branch when this is a clone you made in your scratch folder. On the user's own Go, Ducter pushes your branch for you.";
const REFUSE_PR =
  "Ducter: this task started from content that isn't the user's own words ($DUCTER_UNTRUSTED), so it doesn't open or merge a PR by itself. Ask with report_to_main: state needs_input, a blocking question with step pr_open. On the user's own Go, Ducter pushes your branch and opens the PR for you. Merging stays the user's.";

/** Runs the hook the repository itself would run, with the same arguments and input. */
const CHAIN = `#!/bin/sh
# Ducter (push-gate.ts): run the repository's own hook of this name, if it has one.
name="$1"; shift
dir=$(git config --local --get core.hooksPath 2>/dev/null) || dir=$(git config --global --get core.hooksPath 2>/dev/null) || dir=$(git config --system --get core.hooksPath 2>/dev/null) || dir=""
[ -z "$dir" ] && dir="$(git rev-parse --git-common-dir 2>/dev/null)/hooks"
case "$dir" in "~/"*) dir="$HOME/\${dir#\\~/}";; esac
[ -x "$dir/$name" ] && exec "$dir/$name" "$@"
exit 0
`;

const PASS = (name: string) => `#!/bin/sh
exec "$(dirname "$0")/_chain" ${name} "$@"
`;

/**
 * D939 (A): the pre-push hook. A marked task is refused, unless its Auto's applied file names the
 * refs it may push by itself (DUCTER_PUSH_ALLOW, one `<owner>/<repo> <ref-pattern>` per line): then
 * every ref of this push must be on the remote's GitHub repository and match an entry, `*` within
 * one segment only (the ref has as many `/` as the pattern, so no `*` can take one). Never a
 * deletion, never a tag that already exists on the remote. Anything not understood refuses.
 */
const PRE_PUSH = `#!/bin/sh
# Ducter (push-gate.ts): a task that started from untrusted content doesn't push by itself,
# except the refs its Auto's file names under ducter: push (D939).
if [ -n "$${UNTRUSTED_ENV}" ]; then
  if [ -z "$${PUSH_ALLOW_ENV}" ]; then
    echo "${REFUSE_PUSH}" >&2
    exit 1
  fi
  set -f
  refuse() {
    echo "Ducter: $1" >&2
    echo "${REFUSE_PUSH}" >&2
    exit 1
  }
  url="$2"
  repo=""
  case "$url" in
    git@github.com:*) repo=\${url#git@github.com:};;
    https://github.com/*) repo=\${url#https://github.com/};;
    ssh://git@github.com/*) repo=\${url#ssh://git@github.com/};;
  esac
  repo=\${repo%/}
  repo=\${repo%.git}
  case "$repo" in
    */*/*|/*|*/|"") repo="";;
    */*) ;;
    *) repo="";;
  esac
  case "$repo" in *[!A-Za-z0-9._/-]*) repo="";; esac
  [ -z "$repo" ] && refuse "this push's remote isn't a GitHub repository (github.com/<owner>/<repo>), and this Auto's file names only those, so it doesn't go by itself."
  repo_lc=$(printf '%s' "$repo" | tr 'A-Z' 'a-z')
  input=$(cat)
  nl='
'
  while read -r lref lsha rref rsha; do
    [ -z "$lref$lsha$rref$rsha" ] && continue
    case "$lsha" in
      *[!0]*) ;;
      *) refuse "$rref on $repo would be deleted; this Auto's file never lets a task delete a ref, so it doesn't go by itself.";;
    esac
    case "$rref" in
      refs/tags/*) case "$rsha" in *[!0]*) refuse "$rref on $repo already exists; this Auto's file never lets a task rewrite a tag, so it doesn't go by itself.";; esac;;
    esac
    rslashes=$(printf '%s' "$rref" | tr -cd '/' | wc -c | tr -d ' ')
    ok=""
    old_ifs=$IFS; IFS=$nl
    for entry in $${PUSH_ALLOW_ENV}; do
      IFS=$old_ifs
      erepo=\${entry%% *}
      epat=\${entry#* }
      [ "$erepo" = "$entry" ] && continue
      case "$epat" in refs/heads/?*|refs/tags/?*) ;; *) continue;; esac
      # The file's own bans held here too, so a list set by hand in the shell can't reach them.
      case "$epat" in refs/heads/\\**|refs/tags/\\**|refs/heads/main|refs/heads/master|refs/heads/trunk|refs/heads/develop|refs/heads/ma*|refs/heads/tr*|refs/heads/de*) continue;; esac
      case "$epat" in *[!A-Za-z0-9._*+/-]*) continue;; esac
      [ "$(printf '%s' "$erepo" | tr 'A-Z' 'a-z')" = "$repo_lc" ] || continue
      [ "$(printf '%s' "$epat" | tr -cd '/' | wc -c | tr -d ' ')" = "$rslashes" ] || continue
      case "$rref" in $epat) ok=1; break;; esac
    done
    IFS=$old_ifs
    [ -n "$ok" ] || refuse "$rref on $repo isn't among the pushes this Auto's file allows (ducter: push), so it doesn't go by itself."
  done <<EOF
$input
EOF
  set +f
  if [ -n "$input" ]; then
    printf '%s\\n' "$input" | "$(dirname "$0")/_chain" pre-push "$@"
    exit $?
  fi
  exec "$(dirname "$0")/_chain" pre-push "$@" </dev/null
fi
exec "$(dirname "$0")/_chain" pre-push "$@"
`;

const GH = `#!/bin/sh
# Ducter (push-gate.ts): a task that started from untrusted content doesn't open or merge a PR by itself.
self=$(CDPATH= cd -- "$(dirname -- "$0")" && pwd)
if [ -n "$${UNTRUSTED_ENV}" ]; then
  a=""; b=""; skip=""
  for x in "$@"; do
    if [ -n "$skip" ]; then skip=""; continue; fi
    case "$x" in -R|--repo) skip=1; continue;; -*) continue;; esac
    if [ -z "$a" ]; then a="$x"; elif [ -z "$b" ]; then b="$x"; break; fi
  done
  if [ "$a" = "pr" ]; then
    case "$b" in create|new|merge|ready) echo "${REFUSE_PR}" >&2; exit 1;; esac
  fi
fi
old_ifs=$IFS; IFS=:
for d in $PATH; do
  [ -z "$d" ] && continue
  [ "$d" = "$self" ] && continue
  if [ -x "$d/gh" ]; then IFS=$old_ifs; exec "$d/gh" "$@"; fi
done
echo "gh: command not found" >&2
exit 127
`;

/** The gate's files, by path under its folder. */
export function gateFiles(): Record<string, string> {
  const out: Record<string, string> = { "hooks/_chain": CHAIN, "hooks/pre-push": PRE_PUSH, "bin/gh": GH };
  for (const n of HOOK_NAMES) out[`hooks/${n}`] = PASS(n);
  return out;
}

/** Writes the gate under <dataDir>/push-gate (only what changed), executable; its two folders. */
export function ensureGate(dataDir: string): { hooks: string; bin: string } {
  const root = join(dataDir, "push-gate");
  for (const [rel, text] of Object.entries(gateFiles())) {
    const p = join(root, rel);
    let had: string | undefined;
    try {
      had = readFileSync(p, "utf8");
    } catch {
      had = undefined;
    }
    if (had !== text) {
      mkdirSync(join(p, ".."), { recursive: true, mode: 0o700 });
      writeFileSync(p, text, { mode: 0o755 });
    }
    chmodSync(p, 0o755);
  }
  return { hooks: join(root, "hooks"), bin: join(root, "bin") };
}

/**
 * The variables that turn the gate on, given the environment the child would otherwise get
 * (`base`: its GIT_CONFIG_COUNT and PATH). Appends one git config entry after any already set,
 * and puts the gh shim first on PATH (not on Windows).
 */
export function gateEnv(base: Record<string, string | null | undefined>, dirs: { hooks: string; bin: string }, platform: OsPlatform = process.platform): Record<string, string> {
  const raw = base.GIT_CONFIG_COUNT ?? undefined;
  const n = raw && /^\d+$/.test(raw) ? Number(raw) : 0;
  const out: Record<string, string> = {
    GIT_CONFIG_COUNT: String(n + 1),
    [`GIT_CONFIG_KEY_${n}`]: "core.hooksPath",
    [`GIT_CONFIG_VALUE_${n}`]: dirs.hooks,
  };
  if (platform !== "win32") {
    const path = base.PATH ?? "";
    const parts = path.split(delimiter).filter((d) => d && d !== dirs.bin);
    out.PATH = [dirs.bin, ...parts].join(delimiter);
  }
  return out;
}
