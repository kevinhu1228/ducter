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
//     everything else (macOS and Linux; on Windows only the git hook holds). D939 (A) closes the
//     API's way around the hook: a ref written through gh (`gh api` POST `repos/O/R/git/refs`, a
//     release that would create its tag, `gh release create`) passes only under the same rule as
//     the pre-push hook (`allowed`, one function in both); PATCH or DELETE on `git/refs/...`, a
//     tag deleted with its release, and the API's other branch writes are always refused.
//     A PR only asks for review, so `gh pr create|new` (and `gh api` POST `repos/O/R/pulls`)
//     passes when its head branch on that repository is `allowed` (head from --head / `head`, else
//     the current branch; repository from -R, else gh's own): an Auto that pushes its release
//     branch opens its PR without a Go. `pr merge`, `pr ready` and every merge stay refused.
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
  "Ducter: this task started from content that isn't the user's own words ($DUCTER_UNTRUSTED), so it doesn't open, ready or merge a PR by itself. Ask with report_to_main: state needs_input, a blocking question with step pr_open (Ducter pushes your branch and opens the PR as a draft) or pr_ready (Ducter marks your PR ready for review). On the user's own Go, Ducter takes that step for you; merging stays the user's.";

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
 * D939 (A): `allowed <owner/repo> <ref>` succeeds when DUCTER_PUSH_ALLOW (one `<owner>/<repo>
 * <ref-pattern>` per line) has an entry for that GitHub repository (any case) whose pattern matches
 * the ref, `*` within one segment only (the ref has as many `/` as the pattern). The Auto file's own
 * bans hold here too, so a list set by hand in the shell can't reach them: never a bare
 * `refs/heads/*` or `refs/tags/*`, never main, master, trunk or develop. Shared by the pre-push hook
 * and the gh shim; both call it under `set -f`.
 */
const ALLOWED = `  allowed() {
    _repo=$(printf '%s' "$1" | tr 'A-Z' 'a-z')
    case "$_repo" in */*/*|/*|*/|"") return 1;; */*) ;; *) return 1;; esac
    case "$_repo" in *[!a-z0-9._/-]*) return 1;; esac
    _n=$(printf '%s' "$2" | tr -cd '/' | wc -c | tr -d ' ')
    _ifs=$IFS; IFS='
'
    for _e in $${PUSH_ALLOW_ENV}; do
      IFS=$_ifs
      _er=\${_e%% *}
      _ep=\${_e#* }
      [ "$_er" = "$_e" ] && continue
      case "$_ep" in refs/heads/?*|refs/tags/?*) ;; *) continue;; esac
      case "$_ep" in refs/heads/\\**|refs/tags/\\**|refs/heads/main|refs/heads/master|refs/heads/trunk|refs/heads/develop|refs/heads/ma*|refs/heads/tr*|refs/heads/de*) continue;; esac
      case "$_ep" in *[!A-Za-z0-9._*+/-]*) continue;; esac
      [ "$(printf '%s' "$_er" | tr 'A-Z' 'a-z')" = "$_repo" ] || continue
      [ "$(printf '%s' "$_ep" | tr -cd '/' | wc -c | tr -d ' ')" = "$_n" ] || continue
      case "$2" in $_ep) IFS=$_ifs; return 0;; esac
    done
    IFS=$_ifs
    return 1
  }`;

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
${ALLOWED}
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
  input=$(cat)
  while read -r lref lsha rref rsha; do
    [ -z "$lref$lsha$rref$rsha" ] && continue
    case "$lsha" in
      *[!0]*) ;;
      *) refuse "$rref on $repo would be deleted; this Auto's file never lets a task delete a ref, so it doesn't go by itself.";;
    esac
    case "$rref" in
      refs/tags/*) case "$rsha" in *[!0]*) refuse "$rref on $repo already exists; this Auto's file never lets a task rewrite a tag, so it doesn't go by itself.";; esac;;
    esac
    allowed "$repo" "$rref" || refuse "$rref on $repo isn't among the pushes this Auto's file allows (ducter: push), so it doesn't go by itself."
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

/**
 * The gh shim. For a marked task: `pr merge|ready` refused (D780), `pr create|new` (and the API's
 * PR create) unless its head branch is `allowed` (D939 A), and the ways gh moves
 * a ref without git held to the pre-push hook's rule (D939 A): `gh api` POST `repos/O/R/git/refs`
 * only for a ref `allowed`; PATCH or DELETE on `git/refs/...` never; a release POST (or PATCH with
 * `tag_name`) and `gh release create|edit --tag` only for an allowed `refs/tags/<tag>`;
 * `gh release delete --cleanup-tag` never. Writes that move a branch by the API (contents, merges,
 * merge-upstream, a branch rename, update-branch, `gh repo sync`, `gh pr update-branch`) and the
 * GraphQL mutations that do the same are refused, as is the API's PR merge (and GraphQL's PR create). Anything it
 * can't read on those endpoints (`--input`, a `@file` ref, a host that isn't github.com, a
 * placeholder it can't fill) refuses. Every other call, reads and other endpoints, passes.
 * The method is gh's: `-X/--method`, else POST when fields or `--input` are given, else GET.
 */
const GH = `#!/bin/sh
# Ducter (push-gate.ts): a task that started from untrusted content doesn't open or merge a PR by
# itself, and moves no ref through gh except those its Auto's file names (D939).
self=$(CDPATH= cd -- "$(dirname -- "$0")" && pwd)
real=""
old_ifs=$IFS; IFS=:
for d in $PATH; do
  [ -z "$d" ] && continue
  [ "$d" = "$self" ] && continue
  if [ -x "$d/gh" ]; then real="$d/gh"; break; fi
done
IFS=$old_ifs
if [ -n "$${UNTRUSTED_ENV}" ]; then
  set -f
  nl='
'
${ALLOWED}
  refuse() {
    echo "Ducter: $1" >&2
    echo "${REFUSE_PUSH}" >&2
    exit 1
  }
  refuse_pr() {
    echo "${REFUSE_PR}" >&2
    exit 1
  }
  # The repository gh itself would use: -R, else GH_REPO, else the current one (through the real gh).
  repo_of() {
    _r=$1
    [ -z "$_r" ] && _r=$GH_REPO
    if [ -z "$_r" ] && [ -n "$real" ]; then _r=$("$real" repo view --json nameWithOwner -q .nameWithOwner 2>/dev/null); fi
    _r=\${_r#https://}
    _r=\${_r#github.com/}
    printf '%s' "\${_r%.git}"
  }
  # A tag this repository's Auto file allows, else refuse.
  tag_ok() {
    case "$2" in ""|refs/*|*[!A-Za-z0-9._+-]*) refuse "the tag \\"$2\\" on \${1:-this repository} can't be checked against this Auto's file (ducter: push), so it doesn't go by itself.";; esac
    allowed "$1" "refs/tags/$2" || refuse "refs/tags/$2 on \${1:-this repository} isn't among the pushes this Auto's file allows (ducter: push); this release would create that tag, so it doesn't go by itself."
  }
  # D939 (A): a PR only asks for review. One whose head branch is a ref this Auto's file allows on
  # that repository ($1 owner/repo, $2 the head, "owner:branch" for another owner's copy) may be
  # opened by the task itself; merging it stays the person's.
  head_ok() {
    _hr=$1; _hh=$2
    case "$_hh" in *:*) _hr="\${_hh%%:*}/\${_hr#*/}"; _hh=\${_hh#*:};; esac
    case "$_hh" in ""|-*|*[!A-Za-z0-9._/+-]*|*//*|*/|*..*) return 1;; esac
    allowed "$_hr" "refs/heads/$_hh"
  }
  # gh pr create: its repository (-R, else gh's own) and head (-H, else the current branch).
  pr_create_ok() {
    _R=""; _H=""; _s=""
    for _x in "$@"; do
      if [ -n "$_s" ]; then
        case "$_s" in R) _R=$_x;; H) _H=$_x;; esac
        _s=""; continue
      fi
      case "$_x" in
        -R|--repo) _s=R;;
        --repo=*) _R=\${_x#--repo=};;
        -H|--head) _s=H;;
        --head=*) _H=\${_x#--head=};;
        --*) case "$_x" in --base|--title|--body|--body-file|--assignee|--label|--milestone|--project|--reviewer|--template|--recover) _s=x;; esac;;
        -R?*) _R=\${_x#-R};;
        -H?*) _H=\${_x#-H};;
        -B|-t|-b|-F|-a|-l|-m|-p|-r|-T) _s=x;;
      esac
    done
    [ -z "$_H" ] && _H=$(git symbolic-ref --quiet --short HEAD 2>/dev/null)
    head_ok "$(repo_of "$_R")" "$_H"
  }
  a=""; b=""; skip=""
  for x in "$@"; do
    if [ -n "$skip" ]; then skip=""; continue; fi
    case "$x" in -R|--repo) skip=1; continue;; -*) continue;; esac
    if [ -z "$a" ]; then a="$x"; elif [ -z "$b" ]; then b="$x"; break; fi
  done
  case "$a $b" in
    "pr create"|"pr new") pr_create_ok "$@" || refuse_pr;;
    "pr merge"|"pr ready") refuse_pr;;
    "pr update-branch"|"repo sync") refuse "gh $a $b writes a branch on GitHub, and this task doesn't move a branch by itself.";;
    "alias set"|"alias import") refuse "a gh alias runs past this check, so this task doesn't add one.";;
  esac
  if [ "$a" = release ]; then
    pos=0; tag=""; etag=""; tagset=""; cleanup=""; R=""; skip=""
    for x in "$@"; do
      if [ -n "$skip" ]; then
        case "$skip" in R) R=$x;; T) etag=$x; tagset=1;; esac
        skip=""; continue
      fi
      case "$x" in
        -R|--repo) skip=R; continue;;
        --repo=*) R=\${x#--repo=}; continue;;
        -R?*) R=\${x#-R}; continue;;
        --tag) skip=T; continue;;
        --tag=*) etag=\${x#--tag=}; tagset=1; continue;;
        --cleanup-tag|--cleanup-tag=true) cleanup=1; continue;;
        --target|-t|--title|-n|--notes|-F|--notes-file|--discussion-category|--notes-start-tag) skip=x; continue;;
        -*) continue;;
      esac
      pos=$((pos+1))
      [ "$pos" = 3 ] && tag=$x
    done
    case "$b" in
      create) tag_ok "$(repo_of "$R")" "$tag";;
      edit) [ -n "$tagset" ] && tag_ok "$(repo_of "$R")" "$etag";;
      delete) [ -n "$cleanup" ] && refuse "gh release delete --cleanup-tag deletes the tag $tag; this Auto's file never lets a task delete a ref.";;
    esac
  fi
  if [ "$a" = api ]; then
    method=""; fields=""; input=""; host=\${GH_HOST:-github.com}; eps=""; refs=""; hasref=""; tagname=""; hastag=""; heads=""; hashead=""; texts=""; files=""; first=1; skip=""
    field() {
      _k=\${1%%=*}
      _v=\${1#*=}
      fields=1
      case "$_k" in ref) refs="$refs$_v$nl"; hasref=1;; tag_name) tagname=$_v; hastag=1;; head) heads="$heads\${_v:-?}$nl"; hashead=1;; esac
      texts="$texts$_v$nl"
      case "$_v" in @*) files="$files\${_v#@}$nl";; esac
    }
    for x in "$@"; do
      if [ -n "$skip" ]; then
        case "$skip" in X) method=$x;; f) field "$x";; i) input=$x;; h) host=$x;; esac
        skip=""; continue
      fi
      case "$x" in
        -X|--method) skip=X;;
        --method=*) method=\${x#--method=};;
        -X?*) method=\${x#-X};;
        -f|-F|--field|--raw-field) skip=f;;
        --field=*) field "\${x#--field=}";;
        --raw-field=*) field "\${x#--raw-field=}";;
        -f?*|-F?*) field "\${x#-?}";;
        --input) skip=i;;
        --input=*) input=\${x#--input=};;
        --hostname) skip=h;;
        --hostname=*) host=\${x#--hostname=};;
        -H|--header|-q|--jq|-t|--template|-p|--preview|--cache) skip=x;;
        -*) ;;
        *) if [ -n "$first" ]; then first=""; else eps="$eps$x$nl"; fi;;
      esac
    done
    if [ -z "$method" ]; then
      if [ -n "$fields$input" ]; then method=POST; else method=GET; fi
    fi
    method=$(printf '%s' "$method" | tr 'a-z' 'A-Z')
    IFS=$nl
    for ep in $eps; do
      IFS=$old_ifs
      p=$ep; h=$host
      case "$p" in
        http://*|https://*)
          h=\${p#*://}; h=\${h%%/*}; p=\${p#*://"$h"}
          case "$h" in api.github.com) h=github.com;; *) p=\${p#/api/v3};; esac;;
      esac
      p=\${p#/}; p=\${p%%\\?*}; p=\${p%%#*}; p=\${p%/}
      case "$method" in GET|HEAD) continue;; esac
      if [ "$p" = graphql ]; then
        body=$texts
        if [ -n "$input" ]; then files="$files$input$nl"; fi
        IFS=$nl
        for f in $files; do
          IFS=$old_ifs
          [ "$f" = - ] && refuse "gh api graphql reading from stdin can't be checked for a mutation that moves a ref, so it doesn't go by itself."
          body="$body$(cat -- "$f" 2>/dev/null)$nl"
        done
        IFS=$old_ifs
        if printf '%s' "$body" | grep -Eq 'createPullRequest|mergePullRequest|markPullRequestReadyForReview|enablePullRequestAutoMerge'; then refuse_pr; fi
        if printf '%s' "$body" | grep -Eq 'createRef|updateRef|deleteRef|createCommitOnBranch|mergeBranch|updatePullRequestBranch'; then
          refuse "this GraphQL mutation moves a ref on GitHub, and this task doesn't move one by itself through the API."
        fi
        continue
      fi
      case "$p" in
        *"{owner}"*|*"{repo}"*)
          # gh fills these from the current repository; one it can't name stays "?", which no entry allows.
          hr=$(repo_of "")
          case "$hr" in */*/*|*[!A-Za-z0-9._/-]*|"") hr="?/?";; */*) ;; *) hr="?/?";; esac
          p=$(printf '%s' "$p" | sed "s|{owner}|\${hr%%/*}|g; s|{repo}|\${hr#*/}|g");;
      esac
      case "$p" in repos/*/*/?*) ;; *) continue;; esac
      rest=\${p#repos/}; o=\${rest%%/*}; rest=\${rest#*/}; r=\${rest%%/*}; rest=\${rest#*/}
      repo="$o/$r"
      case "$rest" in
        git/refs|git/refs/*|releases|releases/*|contents/*|merges|merge-upstream|branches/*/rename|pulls|pulls/*/merge|pulls/*/update-branch) ;;
        *) continue;;
      esac
      [ "$h" = github.com ] || refuse "$method $p on $h isn't on github.com, and this Auto's file names only GitHub repositories, so it doesn't go by itself."
      case "$method $rest" in
        "POST git/refs")
          [ -n "$input" ] && refuse "$method $p with --input can't be checked against this Auto's file (ducter: push), so it doesn't go by itself."
          [ -n "$hasref" ] || refuse "$method $p names no ref this can check, so it doesn't go by itself."
          IFS=$nl
          for ref in $refs; do
            IFS=$old_ifs
            case "$ref" in refs/heads/?*|refs/tags/?*) ;; *) refuse "the ref \\"$ref\\" on $repo can't be checked against this Auto's file (ducter: push), so it doesn't go by itself.";; esac
            case "$ref" in *[!A-Za-z0-9._/+-]*|*//*|*/) refuse "the ref \\"$ref\\" on $repo can't be checked against this Auto's file (ducter: push), so it doesn't go by itself.";; esac
            allowed "$repo" "$ref" || refuse "$ref on $repo isn't among the pushes this Auto's file allows (ducter: push), so it doesn't go by itself."
          done
          IFS=$old_ifs;;
        *" git/refs"|*" git/refs/"*)
          refuse "$method $p would move or delete a ref on $repo; this Auto's file never lets a task rewrite or delete a ref, so it doesn't go by itself.";;
        "POST releases"|"PATCH releases/"*)
          [ -n "$input" ] && refuse "$method $p with --input can't be checked against this Auto's file (ducter: push), so it doesn't go by itself."
          if [ -n "$hastag" ]; then tag_ok "$repo" "$tagname"; elif [ "$method" = POST ]; then tag_ok "$repo" ""; fi;;
        "POST pulls")
          # D939 (A): a PR for a head branch the file allows, as gh pr create.
          [ -n "$input" ] && refuse_pr
          [ -n "$hashead" ] || refuse_pr
          IFS=$nl
          for hd in $heads; do
            IFS=$old_ifs
            head_ok "$repo" "$hd" || refuse_pr
          done
          IFS=$old_ifs;;
        "PUT pulls/"*/merge) refuse_pr;;
        "PUT contents/"*|"DELETE contents/"*|"POST merges"|"POST merge-upstream"|"POST branches/"*|"PUT pulls/"*/update-branch)
          refuse "$method $p writes a branch on $repo, and this task doesn't move a branch by itself through the API.";;
      esac
    done
    IFS=$old_ifs
  fi
  set +f
fi
[ -n "$real" ] && exec "$real" "$@"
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
