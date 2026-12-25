// D1159: a refusal is a code, its facts and its ways on. Code that says no to a person's tap
// answers with one of these beside its English sentence; this table says it in the person's
// language, and `ways` is what the client can offer in its place. An older client reads the
// sentence (`message`), which is made here too, so agents and the partner hear the same record.
// The Mac reads the same table from fixtures/refusals.json (apps/desktop/internal/i18n/refusals.go).
import type { MoveRefused } from "./index.ts";
import { fill, words, type LangTag } from "./lang.ts";

/** How a `merge_pr` goes on past what stopped it; each is the person's own tap. */
export const MERGE_HOWS = ["when_ready", "ready", "stop"] as const;
/** How an `open_pr` does. */
export const OPEN_PR_HOWS = ["without", "not_draft"] as const;
export type ActHow = (typeof MERGE_HOWS)[number] | (typeof OPEN_PR_HOWS)[number];

/**
 * One way on, an action the client already has or the server does on one tap:
 *   act      the same task_action again (`action`), with `how` when it goes on differently;
 *   ask      the words for this code (refusalAsk) sent to the task, as the person's;
 *   sign_in  the GitHub sign-in of `device` (absent: the home);
 *   open     `url` on GitHub;
 *   changes  the workbench's Changes;
 *   update   Ducter on `device`.
 * A client leaves out a way it doesn't know.
 */
export interface RefusalWay {
  do: "act" | "ask" | "sign_in" | "open" | "changes" | "update";
  action?: "merge" | "open_pr" | "merge_pr" | "undrop";
  how?: ActHow;
  device?: string;
  url?: string;
}

export type RefusalFact = string | number | string[];

export interface Refusal {
  code: string;
  facts?: Record<string, RefusalFact>;
  ways?: RefusalWay[];
}

const zh = {
  // the task
  task_gone: "找不到这个任务了。",
  task_imported: "这个任务是从 {app} 带进来的，只能看。可以从它开一个新任务。",
  task_dropped: "这个任务已经放下了，先放回来。",
  still_working: "它还在做，等它停下来再试。",
  device_away: "这会儿连不上 {device}。",
  home_old: "Ducter 所在的电脑上还是旧版，不能从这里合并 PR。",
  device_old: "{device} 上的 Ducter 太旧，先更新那边的。",
  agent_not_here: "{agent} 这会儿接不了这个任务。",
  agent_not_there: "{agent} 这会儿在 {device} 上接不了这个任务。",
  failed: "没做成：{said}",
  // its branch and the person's checkout
  no_branch: "这个任务没有自己的分支。",
  no_base: "不知道 {branch} 该合进哪个分支。",
  own_branch: "{branch} 是仓库自己的分支，不是这个任务的。什么都没推。",
  other_branch: "它的工作副本现在在 {on} 上，不在 {branch} 上。",
  git_busy: "那里有一次合并或变基做到一半。什么都没动。",
  checkout_gone: "{path} 已经不是一个 git 仓库了。",
  wrong_branch: "你的仓库现在在 {on} 上，不在 {base} 上。切到 {base} 再试。",
  checkout_dirty: "你的 {base} 上有没提交的改动，会被这次合并盖掉：{files}。先提交或收起来。你的文件原样没动。",
  checkout_dirty_any: "你的 {base} 上有没提交的改动。先提交或收起来。你的文件原样没动。",
  untracked_in_way: "你的 {base} 上有 git 没管的文件，会被 {branch} 盖掉：{files}。先移走。你的文件原样没动。",
  nothing_new: "{branch} 上没有 {base} 还没有的改动。",
  conflict: "{branch} 和 {base} 改了同样的地方，合不上：{files}。{base} 原样没动。",
  conflict_any: "{branch} 和 {base} 改了同样的地方，合不上。{base} 原样没动。",
  uncommitted: "它在 {branch} 上还有没提交的改动。",
  commit_failed: "没提交的改动提交不了：{said}",
  key_files: "新文件里有像密钥的：{files}。什么都没提交，也没推。",
  // GitHub, before there is a PR
  no_remote: "这个仓库没有能推送的远端。",
  gh_missing: "{device} 上还没有 GitHub 命令行工具。",
  gh_missing_here: "Ducter 所在的电脑上还没有 GitHub 命令行工具。",
  gh_signed_out: "{device} 还没登录 GitHub。",
  gh_signed_out_here: "Ducter 所在的电脑还没登录 GitHub。",
  github_unreachable: "这会儿连不上 GitHub。",
  push_conflict: "GitHub 上的 {branch} 有别的提交，和这里的改了同样的地方。什么都没推。",
  push_denied: "这个 GitHub 账号不能往 {repo} 推送。",
  push_rejected: "GitHub 没收这次推送：{said}",
  base_missing: "GitHub 上没有 {base} 这个分支。{branch} 已经推上去了。",
  no_drafts: "这个仓库不能开草稿 PR。{branch} 已经推上去了。",
  pr_not_opened: "{branch} 推上去了，但 PR 没开成：{said}",
  // a PR and its merge
  pr_none: "这个任务没有开着的 PR。",
  pr_unread: "GitHub 上读不到 {pr}：{said}",
  pr_closed: "{pr} 已经关掉了，没合并。",
  pr_conflict: "{pr} 和 {base} 有冲突，得先解决。",
  pr_draft: "{pr} 还是草稿。",
  pr_changes: "有人要求改 {pr}，改完才能合。",
  pr_review: "{pr} 还要有人批准才能合。",
  pr_checks: "{pr} 的检查还在跑，{done}/{total}。",
  pr_updated: "{pr} 落后于 {base}，已经更新到最新，检查在重新跑。",
  pr_failing: "{pr} 有检查没过：{checks}。",
  pr_blocked: "{repo} 的规则还不让合并 {pr}。",
  pr_denied: "这个 GitHub 账号不能在 {repo} 里合并。",
  pr_moved: "你点了以后 {pr} 又有新提交，所以没合。看过再点一次。",
  pr_waited: "等了 {days} 天，{pr} 还是合不了，不再等了。",
  pr_unsure: "GitHub 还没算出 {pr} 能不能合。",
  pr_failed: "没合成 {pr}：{said}",
};

const en: Record<RefusalCode, string> = {
  task_gone: "I can't find that task.",
  task_imported: "This task was brought in from {app} and is read only; open it, or start a new task from it.",
  task_dropped: "That task was put down. Put it back first.",
  still_working: "It's still working. Try again when it stops.",
  device_away: "{device} can't be reached right now.",
  home_old: "The computer Ducter runs on has an older version that can't merge a PR from here.",
  device_old: "{device} runs an older Ducter. Update it there first.",
  agent_not_here: "{agent} can't take this task right now.",
  agent_not_there: "{agent} can't take this task on {device} right now.",
  failed: "Didn't work: {said}",
  no_branch: "This task has no branch of its own.",
  no_base: "I don't know which branch {branch} should go into.",
  own_branch: "{branch} is the repository's own branch, not this task's: nothing was pushed.",
  other_branch: "Its working copy is on {on} now, not {branch}.",
  git_busy: "A merge or rebase is halfway there. Nothing changed.",
  checkout_gone: "{path} is not a git checkout any more.",
  wrong_branch: "Your checkout is on {on}, not {base}. Switch to {base} and try again.",
  checkout_dirty: "Your checkout of {base} has uncommitted changes the merge would overwrite: {files}. Commit or stash them first. Your files are as they were.",
  checkout_dirty_any: "Your checkout of {base} has uncommitted changes. Commit or stash them first. Your files are as they were.",
  untracked_in_way: "Your checkout of {base} has files git doesn't track that {branch} would overwrite: {files}. Move them first. Your files are as they were.",
  nothing_new: "{branch} has nothing that {base} doesn't already have.",
  conflict: "{branch} doesn't merge cleanly into {base}, both changed the same lines: {files}. {base} is as it was.",
  conflict_any: "{branch} doesn't merge cleanly into {base}: both changed the same lines. {base} is as it was.",
  uncommitted: "The task still has uncommitted changes on {branch}. Ask it to commit first.",
  commit_failed: "The uncommitted changes couldn't be committed: {said}",
  key_files: "Some new files look like keys: {files}. Nothing was committed or pushed.",
  // An older client finds "no remote" by these words.
  no_remote: "This repo has no origin remote to push to.",
  gh_missing: "{device} doesn't have the GitHub command line yet.",
  gh_missing_here: "The computer Ducter runs on doesn't have the GitHub command line yet.",
  gh_signed_out: "{device} isn't signed in to GitHub.",
  gh_signed_out_here: "The computer Ducter runs on isn't signed in to GitHub.",
  github_unreachable: "GitHub can't be reached right now.",
  push_conflict: "{branch} on GitHub has other commits that changed the same lines. Nothing was pushed.",
  push_denied: "This GitHub account can't push to {repo}.",
  push_rejected: "GitHub didn't take the push: {said}",
  base_missing: "GitHub has no branch {base}. {branch} is pushed.",
  no_drafts: "This repository can't have draft PRs. {branch} is pushed.",
  pr_not_opened: "{branch} is pushed, but the PR didn't open: {said}",
  pr_none: "This task has no open PR.",
  pr_unread: "{pr} couldn't be read on GitHub: {said}",
  pr_closed: "{pr} was closed without merging.",
  pr_conflict: "{pr} conflicts with {base}. That comes first.",
  pr_draft: "{pr} is still a draft.",
  pr_changes: "Changes are asked for on {pr}. They come first.",
  pr_review: "{pr} still needs an approval.",
  pr_checks: "The checks on {pr} are still running, {done}/{total}.",
  pr_updated: "{pr} was behind {base}. It's up to date now, and its checks are running again.",
  pr_failing: "Checks failed on {pr}: {checks}.",
  pr_blocked: "The rules of {repo} don't let {pr} merge yet.",
  pr_denied: "This GitHub account can't merge in {repo}.",
  pr_moved: "{pr} got a new commit after your tap, so it wasn't merged. Look at it and tap again.",
  pr_waited: "{pr} still can't merge after {days} days, so Ducter stopped waiting.",
  pr_unsure: "GitHub hasn't worked out whether {pr} can merge yet.",
  pr_failed: "{pr} wasn't merged: {said}",
};

export type RefusalCode = keyof typeof zh;

/** A way's label. */
const WAY = {
  zh: { again: "再试一次", when_ready: "能合并时就合并", ready: "标为可评审并合并", stop: "不等了", without: "不带这些文件", not_draft: "开成普通 PR", undrop: "放回来", ask: "让它处理", sign_in: "登录 GitHub", open: "到 GitHub 看", changes: "看改动", update: "更新那边的 Ducter" },
  en: { again: "Try again", when_ready: "Merge when it's ready", ready: "Mark ready and merge", stop: "Stop waiting", without: "Leave them out", not_draft: "Open an ordinary PR", undrop: "Put it back", ask: "Ask the task to fix it", sign_in: "Sign in to GitHub", open: "See it on GitHub", changes: "See changes", update: "Update Ducter there" },
};

/** What `ask` says to the task: the person's words, so they name the thing and the end wanted. */
const ASK: Record<"zh" | "en", Partial<Record<RefusalCode | "move_diverged", string>>> = {
  zh: {
    conflict: "{branch} 和 {base} 有冲突。把 {base} 合进来，解决冲突，跑一遍测试，再提交。",
    conflict_any: "{branch} 和 {base} 有冲突。把 {base} 合进来，解决冲突，跑一遍测试，再提交。",
    other_branch: "工作副本现在在 {on} 上。把该留的改动提交到 {branch}，再切回 {branch}。",
    git_busy: "工作副本里有一次合并或变基做到一半。把它做完或退回去，再提交。",
    uncommitted: "把没提交的改动提交到 {branch}。",
    commit_failed: "没提交的改动提交不了：{said}。修好，再提交。",
    key_files: "这些新文件像密钥：{files}。别提交密钥，该忽略的加进 .gitignore，其余的提交。",
    push_conflict: "GitHub 上的 {branch} 有别的提交。把它们合进来，解决冲突，再提交，不要强推。",
    push_rejected: "GitHub 没收这次推送：{said}。看看怎么改，再提交，不要强推。",
    pr_conflict: "{pr} 和 {base} 有冲突。把 {base} 合进来，解决冲突，跑一遍测试，再提交。",
    pr_changes: "{pr} 上有人要求修改。逐条处理，改完说一声。",
    move_diverged: "{branch} 在这里和 GitHub 上各有新提交。把两边合到一起，解决冲突，再提交，不要强推。",
    pr_failing: "{pr} 有检查没过：{checks}。找到原因并修好。",
  },
  en: {
    conflict: "{branch} conflicts with {base}. Merge {base} in, resolve the conflicts, run the tests, then commit.",
    conflict_any: "{branch} conflicts with {base}. Merge {base} in, resolve the conflicts, run the tests, then commit.",
    other_branch: "Your working copy is on {on}. Commit what should stay to {branch}, then switch back to {branch}.",
    git_busy: "A merge or rebase is halfway there in your working copy. Finish it or undo it, then commit.",
    uncommitted: "Commit what is left uncommitted on {branch}.",
    commit_failed: "The uncommitted changes couldn't be committed: {said}. Fix that, then commit.",
    key_files: "These new files look like keys: {files}. Don't commit keys; ignore what belongs in .gitignore and commit the rest.",
    push_conflict: "{branch} on GitHub has other commits. Merge them in, resolve the conflicts and commit. Don't force-push.",
    push_rejected: "GitHub didn't take the push: {said}. Work out what to change, then commit. Don't force-push.",
    pr_conflict: "{pr} conflicts with {base}. Merge {base} in, resolve the conflicts, run the tests, then commit.",
    pr_changes: "Changes are asked for on {pr}. Work through each one and tell me when it's done.",
    move_diverged: "{branch} has new commits both here and on GitHub. Bring the two together, resolve the conflicts and commit. Don't force-push.",
    pr_failing: "Checks failed on {pr}: {checks}. Find out why and fix it.",
  },
};

const SAY = { zh, en };
const LIST = { zh: { sep: "、", more: "{files} 等 {total} 个" }, en: { sep: ", ", more: "{files} and {rest} more" } };
/** How many names of a list a sentence says. */
const NAMES = 3;

/** Every table, for the Mac's fixture. */
export const REFUSAL_WORDS = { say: SAY, way: WAY, ask: ASK, list: LIST };

function said(table: string, facts: Refusal["facts"], lang: LangTag): string {
  const l = words(LIST, lang);
  const v: Record<string, string> = {};
  for (const [k, x] of Object.entries(facts ?? {})) {
    if (!Array.isArray(x)) v[k] = String(x);
    else {
      const names = x.slice(0, NAMES).join(l.sep);
      v[k] = x.length <= NAMES ? names : fill(l.more, { files: names, total: x.length, rest: x.length - NAMES });
    }
  }
  return fill(table, v);
}

/** The refusal in the person's language; undefined for a code this side doesn't know (say `message` then). */
export function refusalSaid(r: Refusal, lang: LangTag): string | undefined {
  const t = words(SAY, lang)[r.code as RefusalCode];
  return t === undefined ? undefined : said(t, r.facts, lang);
}

/** The words `ask` sends the task, in the person's language. */
export function refusalAsk(r: Refusal, lang: LangTag): string | undefined {
  const t = words(ASK, lang)[r.code as keyof typeof ASK.en];
  return t === undefined ? undefined : said(t, r.facts, lang);
}

/** The ways this side knows how to offer, each with its label, in the order they were given. */
export function waysOf(r: Refusal, lang: LangTag): { way: RefusalWay; label: string }[] {
  const w = words(WAY, lang) as Record<string, string>;
  return (r.ways ?? []).flatMap((way) => {
    if (way.do === "ask" && !refusalAsk(r, lang)) return [];
    if (way.do === "open" && !/^https:\/\//.test(way.url ?? "")) return [];
    const label = w[way.do === "act" ? (way.action === "undrop" ? "undrop" : (way.how ?? "again")) : way.do];
    return label ? [{ way, label }] : [];
  });
}

/** One no, with its English sentence made from the same record: what an older client, an agent and the partner read. */
export function refuse(code: RefusalCode, facts?: Refusal["facts"], ways?: RefusalWay[]): { ok: false; message: string; refusal: Refusal } {
  const refusal: Refusal = { code, ...(facts && Object.keys(facts).length ? { facts } : {}), ...(ways?.length ? { ways } : {}) };
  return { ok: false, message: refusalSaid(refusal, "en")!, refusal };
}

/** A no from another of the person's computers, with its name and its own sign-in in the ways on. */
export function saidThere(r: Refusal, on: { id: string; name: string } | undefined): Refusal {
  if (!on || !r.code.endsWith("_here")) return r;
  return { code: r.code.slice(0, -"_here".length), facts: { ...r.facts, device: on.name }, ways: r.ways?.map((w) => (w.do === "sign_in" ? { ...w, device: on.id } : w)) };
}

/**
 * A refused move's ways on (D812 has its words, the clients' move.no.<why>; this adds what to do).
 * `device`: the computer it was to move to; absent: the home.
 */
export function moveRefusal(m: MoveRefused, device?: string, branch?: string): Refusal {
  const ways: RefusalWay[] = m.why === "older" && device ? [{ do: "update", device }] : m.why === "diverged" && branch ? [{ do: "ask" }] : [];
  return { code: `move_${m.why}`, facts: { to: m.to, from: m.from, ...(branch ? { branch } : {}) }, ...(ways.length ? { ways } : {}) };
}
