// D940: the person's login-shell environment reaches the harnesses a computer of theirs launches.
// Only fake shells here (scripts that print noise, the markers and an env; one that hangs; one that
// prints nothing); the real user's shell is never started.
import { afterEach, beforeAll, afterAll, describe, expect, test } from "bun:test";
import { chmodSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { currentLoginEnv, fromLoginShell, loginEnvMode, loginLayer, parseLoginEnv, readLoginEnv, rereadLoginEnv, setLoginEnvForTest, startLoginEnv } from "../src/login-env.ts";
import { harnessEnv } from "../src/oar.ts";
import { claudeMcpEnvNames, codexMcpEnvNames } from "../src/mcp-env-names.ts";
import { childEnvironment } from "../src/child-env.ts";

// Fake values only; never a real key.
const STI = "fake-sti-mcp-0001";

let dir: string;
const shell = (name: string, body: string) => {
  const p = join(dir, name);
  writeFileSync(p, `#!/bin/sh\n${body}\n`);
  chmodSync(p, 0o755);
  return p;
};
// A login shell: an rc file's banner, its exports, then the command Ducter gave (`-l -i -c <script>`).
const RC = `echo "Last login: Tue Dec  9 on ttys001"; printf 'BANNER=1\\0'
export STI_MCP_API_KEY=${STI} MY_TOOL_HOME=/opt/tool PATH="/shell/bin:$PATH"
export NMEM_API_URL=http://shell.invalid DUCTER_DATA_DIR=/shell/ducter OPENAI_API_KEY=fake-openai-0002 GITHUB_TOKEN=fake-gh-0003
export MULTI="line one
line two=still"`;
let good: string, noisy: string, hangs: string, silent: string, fails: string;

beforeAll(() => {
  dir = mkdtempSync(join(tmpdir(), "ducter-login-env-"));
  good = shell("good.sh", `${RC}\neval "$4"`);
  noisy = shell("noisy.sh", `${RC}\nprintf '__DUCTER_ENV_deadbeef_BEGIN__X=1\\0__DUCTER_ENV_deadbeef_END__'\neval "$4"\necho "bye from .zlogout"`);
  hangs = shell("hangs.sh", `echo "tmux attach"; exec sleep 30`);
  silent = shell("silent.sh", `echo "no markers here"`);
  fails = shell("fails.sh", `echo oops >&2; exit 3`);
});
afterAll(() => rmSync(dir, { recursive: true, force: true }));
afterEach(() => setLoginEnvForTest(undefined));

const BASE = { PATH: "/usr/bin:/bin", HOME: "/home/p", SHELL: "/bin/zsh" };

describe("reading the login shell", () => {
  test("only what lies between the markers counts", async () => {
    const env = await readLoginEnv({ shell: good, env: BASE });
    expect(env?.STI_MCP_API_KEY).toBe(STI);
    expect(env?.PATH).toBe("/shell/bin:/usr/bin:/bin");
    expect(env?.MULTI).toBe("line one\nline two=still");
    expect(env?.BANNER).toBeUndefined();
  });

  test("noise around the markers, even marker-like noise, never enters", async () => {
    const env = await readLoginEnv({ shell: noisy, env: BASE });
    expect(env?.STI_MCP_API_KEY).toBe(STI);
    expect(env?.X).toBeUndefined();
  });

  test("a shell that hangs is given up on at the limit", async () => {
    const t0 = Date.now();
    expect(await readLoginEnv({ shell: hangs, env: BASE, timeoutMs: 300 })).toBeUndefined();
    expect(Date.now() - t0).toBeLessThan(3000);
  });

  test("no markers or a failing shell: nothing", async () => {
    expect(await readLoginEnv({ shell: silent, env: BASE })).toBeUndefined();
    expect(await readLoginEnv({ shell: fails, env: BASE })).toBeUndefined();
    expect(await readLoginEnv({ shell: join(dir, "missing.sh"), env: BASE })).toBeUndefined();
  });

  test("parse: a value may hold newlines and '='", () => {
    expect(parseLoginEnv("junk<B>A=1\0B=x=y\nz\0bad name=1\0<E>junk", "<B>", "<E>")).toEqual({ A: "1", B: "x=y\nz" });
    expect(parseLoginEnv("<B>A=1\0", "<B>", "<E>")).toBeUndefined();
  });
});

describe("the layer", () => {
  test("only what the shell adds or changes; Ducter's names, sign-in keys, GitHub tokens and session marks left out", () => {
    const layer = loginLayer(
      { ...BASE, PATH: "/shell/bin:/usr/bin:/bin", STI_MCP_API_KEY: STI, NMEM_API_URL: "x", DUCTER_DATA_DIR: "x", OPENAI_API_KEY: "fake", ANTHROPIC_API_KEY: "fake", GITHUB_TOKEN: "fake", PWD: "/", SHLVL: "2", OO_CONFIG_DIR: "/x" },
      BASE,
    );
    expect(layer).toEqual({ PATH: "/shell/bin:/usr/bin:/bin", STI_MCP_API_KEY: STI });
    expect(fromLoginShell("MY_TOOL_HOME")).toBe(true);
    expect(fromLoginShell("NMEM_API_KEY")).toBe(false);
  });

  test("when it is read", () => {
    const off = { platform: "darwin" as const, uid: 501, container: false, env: {} };
    expect(loginEnvMode({ ...off, tty: false })).toBe("read");
    expect(loginEnvMode({ ...off, tty: true })).toBe("terminal");
    expect(loginEnvMode({ ...off, tty: false, platform: "win32" })).toBe("off");
    expect(loginEnvMode({ ...off, tty: false, uid: 0 })).toBe("off");
    expect(loginEnvMode({ ...off, tty: false, container: true })).toBe("off");
    expect(loginEnvMode({ ...off, tty: false, env: { DUCTER_LOGIN_ENV: "0" } })).toBe("off");
  });
});

describe("start, cache and read again", () => {
  const when = { platform: "darwin" as const, uid: 501, container: false, tty: false };

  test("read once at start; the log names a count, never a value or a name", async () => {
    const lines: string[] = [];
    const r = await startLoginEnv({ ...when, shell: good, env: BASE, log: (s) => lines.push(s) });
    expect(r).toEqual({ ok: true, count: 4, mode: "read" });
    expect(currentLoginEnv()).toEqual({ STI_MCP_API_KEY: STI, MY_TOOL_HOME: "/opt/tool", PATH: "/shell/bin:/usr/bin:/bin", MULTI: "line one\nline two=still" });
    expect(lines.length).toBe(1);
    expect(lines.join("\n")).not.toContain(STI);
    expect(lines.join("\n")).not.toContain("STI_MCP_API_KEY");
  });

  test("a failed read logs one line and keeps what there was; read again picks up a change", async () => {
    const lines: string[] = [];
    await startLoginEnv({ ...when, shell: good, env: BASE, log: () => {} });
    const before = currentLoginEnv();
    const r = await rereadLoginEnv({ ...when, shell: hangs, env: BASE, timeoutMs: 200, log: (s) => lines.push(s) });
    expect(r.ok).toBe(false);
    expect(lines.length).toBe(1);
    expect(currentLoginEnv()).toEqual(before!);
    const changed = shell("changed.sh", `export STI_MCP_API_KEY=fake-sti-mcp-0009\neval "$4"`);
    await rereadLoginEnv({ ...when, shell: changed, env: BASE, log: () => {} });
    expect(currentLoginEnv()?.STI_MCP_API_KEY).toBe("fake-sti-mcp-0009");
  });

  test("started from a terminal: its own environment is the layer, no shell started", async () => {
    let ran = false;
    const r = await startLoginEnv({ ...when, tty: true, env: { ...BASE, STI_MCP_API_KEY: STI, DUCTER_TOKEN: "x" }, run: async () => ((ran = true), undefined) });
    expect(ran).toBe(false);
    expect(r.mode).toBe("terminal");
    expect(currentLoginEnv()?.STI_MCP_API_KEY).toBe(STI);
    expect(currentLoginEnv()?.DUCTER_TOKEN).toBeUndefined();
  });

  test("under bun test with no shell of its own: off, nothing started", async () => {
    expect((await startLoginEnv({ ...when, log: () => {} })).mode).toBe("off");
    expect(currentLoginEnv()).toBeUndefined();
  });
});

describe("the harness's environment", () => {
  let data: string;
  beforeAll(() => (data = mkdtempSync(join(tmpdir(), "ducter-login-env-data-"))));
  afterAll(() => rmSync(data, { recursive: true, force: true }));
  const inherited = { PATH: "/app/bin:/usr/bin", HOME: "/home/p", SECRET_OF_THE_APP_TOKEN: "fake-app-0004" };
  const login = { STI_MCP_API_KEY: STI, MY_TOOL_HOME: "/opt/tool", PATH: "/shell/bin:/usr/bin", SHARED: "shell" };

  test("the shell's exports reach the agent, the app's other secrets still don't (D102)", () => {
    const env = childEnvironment("codex", { inherited, login });
    expect(env.STI_MCP_API_KEY).toBe(STI);
    expect(env.MY_TOOL_HOME).toBe("/opt/tool");
    expect(env.SECRET_OF_THE_APP_TOKEN).toBeUndefined();
    expect(env.PATH).toBe("/shell/bin:/usr/bin:/app/bin");
  });

  test("Ducter's own variables win; D386's nmem folder stays first on PATH", () => {
    const prefer = join(data, "tools", "prefer");
    const o = harnessEnv("codex", { dataDir: data, inherited: { ...inherited, PATH: `${prefer}:/app/bin:/usr/bin` }, login }, { SHARED: "ducter", NMEM_API_URL: "http://home.invalid/mem" });
    expect(o.SHARED).toBe("ducter");
    expect(o.NMEM_API_URL).toBe("http://home.invalid/mem");
    expect(o.STI_MCP_API_KEY).toBe(STI);
    expect(o.PATH).toBe(`${prefer}:/shell/bin:/usr/bin:/app/bin`);
  });

  test("the cached layer is what a launch uses; none means today's environment", () => {
    expect(harnessEnv("claude-code", { dataDir: data, inherited }).STI_MCP_API_KEY).toBeUndefined();
    setLoginEnvForTest(login);
    expect(harnessEnv("claude-code", { dataDir: data, inherited }).STI_MCP_API_KEY).toBe(STI);
    expect(harnessEnv("claude-code", { dataDir: data, inherited, login: null }).STI_MCP_API_KEY).toBeUndefined();
  });

  // Fake agent config folders in a temp home: the real user's ~/.codex and ~/.claude.json are never read.
  const fakeConfigs = () => {
    const codex = join(data, "codex-home");
    const claude = join(data, "claude-home");
    mkdirSync(codex, { recursive: true });
    mkdirSync(claude, { recursive: true });
    return { codex, claude, env: { CODEX_HOME: codex, CLAUDE_CONFIG_DIR: claude } };
  };

  test("a task started from untrusted content gets none of the shell's secrets (D780)", () => {
    const { env } = fakeConfigs(); // no config in either: nothing named
    for (const h of ["codex", "claude-code"] as const) {
      const o = harnessEnv(h, { dataDir: data, inherited, login, env }, { DUCTER_UNTRUSTED: "1" });
      expect(o.STI_MCP_API_KEY).toBeUndefined();
      expect(o.MY_TOOL_HOME).toBe("/opt/tool");
    }
  });

  test("D940's open call: an untrusted task gets a secret the person's Codex config names for an MCP server, only that", () => {
    const { codex, env } = fakeConfigs();
    writeFileSync(
      join(codex, "config.toml"),
      [
        "[mcp_servers.prow]",
        'url = "https://prow.invalid/mcp"',
        'bearer_token_env_var = "STI_MCP_API_KEY"',
        "[mcp_servers.docs]",
        'command = "docs-mcp"',
        'env_vars = ["DOCS_TOKEN"]',
        "[mcp_servers.ci]",
        'url = "https://ci.invalid/mcp"',
        'env_http_headers = { "X-Api-Key" = "CI_API_KEY" }',
        "[model_providers.p]",
        'env_key = "PROVIDER_API_KEY"',
      ].join("\n"),
    );
    const shellHas = { ...login, DOCS_TOKEN: "fake-docs-0002", CI_API_KEY: "fake-ci-0003", OTHER_TOKEN: "fake-other-0004" };
    const o = harnessEnv("codex", { dataDir: data, inherited, login: shellHas, env }, { DUCTER_UNTRUSTED: "1" });
    expect(o.STI_MCP_API_KEY).toBe(STI);
    expect(o.DOCS_TOKEN).toBe("fake-docs-0002");
    expect(o.CI_API_KEY).toBe("fake-ci-0003");
    expect(o.OTHER_TOKEN).toBeUndefined();
    // Another agent's task doesn't take Codex's names.
    expect(harnessEnv("claude-code", { dataDir: data, inherited, login: shellHas, env }, { DUCTER_UNTRUSTED: "1" }).STI_MCP_API_KEY).toBeUndefined();
    rmSync(join(codex, "config.toml"));
  });

  test("D940's open call: Claude Code's user-scope ${NAME} references, never a project's .mcp.json", () => {
    const { claude, env } = fakeConfigs();
    writeFileSync(
      join(claude, ".claude.json"),
      JSON.stringify({
        mcpServers: {
          prow: { type: "http", url: "https://prow.invalid/mcp", headers: { Authorization: "Bearer ${STI_MCP_API_KEY}" } },
          docs: { command: "docs-mcp", args: ["--token", "${DOCS_TOKEN:-none}"], env: { LITERAL_TOKEN: "fake-literal-0005" } },
        },
        projects: { "/some/where": { mcpServers: { x: { url: "https://x.invalid/${PROJECT_TOKEN}" } } } },
      }),
    );
    const shellHas = { ...login, DOCS_TOKEN: "fake-docs-0002", LITERAL_TOKEN: "fake-shell-0006", PROJECT_TOKEN: "fake-project-0007" };
    const o = harnessEnv("claude-code", { dataDir: data, inherited, login: shellHas, env }, { DUCTER_UNTRUSTED: "1" });
    expect(o.STI_MCP_API_KEY).toBe(STI);
    expect(o.DOCS_TOKEN).toBe("fake-docs-0002");
    expect(o.LITERAL_TOKEN).toBeUndefined(); // a name the config sets itself is not a reference to the shell
    expect(o.PROJECT_TOKEN).toBeUndefined(); // user scope only
    rmSync(join(claude, ".claude.json"));
  });
});

describe("mcp-env-names", () => {
  test("names only, and only well-formed ones", () => {
    expect(codexMcpEnvNames({ mcp_servers: { a: { bearer_token_env_var: "A_TOKEN", env_vars: ["B_KEY", "not a name", 3] }, b: "x" } }).sort()).toEqual(["A_TOKEN", "B_KEY"]);
    expect(codexMcpEnvNames(undefined)).toEqual([]);
    expect(claudeMcpEnvNames({ mcpServers: { a: { url: "https://h/${A_TOKEN}?k=${B_KEY:-x}", note: "${NOT_READ}" } } }).sort()).toEqual(["A_TOKEN", "B_KEY"]);
    expect(claudeMcpEnvNames("nope")).toEqual([]);
  });
});
