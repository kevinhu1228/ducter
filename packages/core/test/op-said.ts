// D1156: what 1Password's `op` really prints, as other people recorded it: Ducter has no 1Password account.
// Each text or shape has its source beside it (all read 2026-12-26; more in research/324-1password-cli.md).
// Names and ids are the sources' own examples, or replaced. A text without a real source is not here.
//
//   PYOP    github.com/zcutlip/pyonepassword at 5a243867, tests/config/mock-op: `op`'s recorded answers, 2022-2024
//   SPIKE   github.com/matt-cochran/1password-vault, docs/design/spike-338-findings.md: op 2.40.0 with a real service account
//   HUB     github.com/ooloth/hub, domain/src/credential_failure.rs: "measured with op 2.34.0 / 2.40.0", egress at a dead port
//   DOCS    www.1password.dev/service-accounts/rate-limits
//   SDK214  github.com/1Password/onepassword-sdk-python/issues/214: quotes `op` behind an account's firewall rule
//   JAMF    github.com/jamf/1password-client/issues/70: op 2.30.3 with a service account

/** Its error texts: the rule `said` must name for each, and what it means. */
export const SAID: { text: string; code: number; from: string; rule: string; problem?: string; gone?: true }[] = [
  { from: "PYOP responses-svc-acct-revoked-token/item-get-example-login-1-vault-test-data", code: 1, rule: "account_deleted", problem: "token", text: "[ERROR] 2023/05/22 21:21:36 error initializing client: Authentication: (failed to auth.LookupAuth), Network: (failed to request.DoUnencrypted), Server: (403) (Forbidden (Service Account Deleted)), The Service Account used in this integration has been deleted." },
  { from: "github.com/matt-cochran/1password-vault src/adapters/onepassword_diagnose.rs case 17 (op 2.40.0; the end of the sentence as the SDK says it, github.com/caiopizzol/keypin)", code: 1, rule: "account_deleted", problem: "token", text: "[ERROR] 2026/12/01 10:00:00 (403) Forbidden (Service Account Deleted): The Service Account used in this integration has been deleted." },
  { from: "github.com/davidvasandani/vibe-kanban environment_secrets.rs; exit 9: 1password-vault onepassword_diagnose.rs case 3 (op 2.40.0); also igorlino/agent-skills#4 (2.42.0)", code: 9, rule: "not_a_token", problem: "token", text: "[ERROR] 2026/12/04 10:00:00 error initializing client: Validation: (failed to session.DecodeSACredentials)" },
  { from: "PYOP responses-svc-acct-corrupt/whoami (2.18 crashed on a cut token)", code: 2, rule: "not_a_token", problem: "token", text: "panic: runtime error: invalid memory address or nil pointer dereference\n[signal SIGSEGV: segmentation violation code=0x2 addr=0x0 pc=0x102a1ff44]\n\ngoroutine 1 [running]:\ngo.1password.io/op/core/sof.UserManagedServiceAccountInfoFromSAToken({0x14000044199?, 0x102742554?})" },
  { from: "github.com/moyn-dev/sandcastle-incus kitchen/src/actions/one_password.rs", code: 1, rule: "refused_sign_in", problem: "token", text: "[ERROR] 2026/12/14 12:42:59 Signin credentials are not compatible with the provided user auth from server" },
  { from: "SDK214", code: 1, rule: "firewall", problem: "unreachable", text: "[ERROR] 2026/02/20 10:52:58 (403) Forbidden (Firewall Rule): The IP address of your SCIM bridge was blocked by a 1Password firewall rule." },
  { from: "SPIKE", code: 12, rule: "forbidden", problem: "token", text: "[ERROR] 2026/11/17 10:00:00 (101) You do not have permission to perform this action" },
  { from: "DOCS (the hour)", code: 1, rule: "limit", problem: "limit", text: "Error: [ERROR] (429) Too Many Requests: You've reached the maximum number of this type of requests this service account is allowed to make. Please retry in 59 minutes or try other requests." },
  { from: "DOCS (the day)", code: 1, rule: "limit", problem: "limit", text: "Error: [ERROR] (429) Too Many Requests: You've reached the maximum number of this type of requests this 1Password account is allowed to make. Please retry in 23 hours and 59 minutes or try other requests." },
  { from: "HUB (2.40.0)", code: 1, rule: "network", problem: "unreachable", text: `[ERROR] 2026/10/12 21:11:39 could not read secret 'op://Example/GitHub/token': error initializing client: Get "/api/v2/account/keysets": proxyconnect tcp: dial tcp 127.0.0.1:1: connect: connection refused` },
  { from: "HUB (2.34.0)", code: 1, rule: "network", problem: "unreachable", text: `[ERROR] 2026/09/19 10:00:00 error initializing client: Get "https://my.1password.com/api/v2/account/keysets?__t=1": proxyconnect tcp: dial tcp 127.0.0.1:1: connect: connection refused` },
  { from: "PYOP responses/item-get-nonexistant-item", code: 1, rule: "no_item", gone: true, text: `[ERROR] 2022/11/08 19:39:39 "non-existent-item" isn't an item in the "Test Data" vault. Specify the item with its UUID, name, or domain.` },
  { from: "PYOP responses-svc-acct/item-get-example-login-1-vault-local (a vault the service account wasn't given)", code: 1, rule: "no_vault", gone: true, text: `[ERROR] 2023/05/22 17:10:55 "Local" isn't a vault in this account. Specify the vault with its ID or name.` },
  { from: "PYOP responses-unauth/whoami", code: 1, rule: "not_signed_in", problem: "old", text: "[ERROR] 2023/03/10 20:47:00 account is not signed in" },
  { from: "PYOP responses-no-conf-no-bio/whoami", code: 1, rule: "not_signed_in", problem: "old", text: "[ERROR] 2024/03/19 19:34:06 no account found for filter " },
  { from: "github.com/natevick/the-broker test/diff/fakebin/op (that project's own fake, not a recording)", code: 1, rule: "unknown_flag", problem: "old", text: "[ERROR] 2026/12/17 10:00:00 unknown flag: --no-masking" },
  { from: "JAMF", code: 1, rule: "unknown", problem: "failed", text: "Using service account, for supported commands see: https://developer.1password.com/docs/service-accounts/use-with-1password-cli#supported-commands\n[ERROR] 2025/01/05 22:26:55 a vault query must be provided when this command is called by a service account. Please specify one either through the --vault flag or through piped input" },
  // What it quotes is a name, not a reason.
  { from: "github.com/davidvasandani/vibe-kanban environment_secrets.rs (names that hold a reason's words)", code: 1, rule: "no_item", gone: true, text: `[ERROR] could not get item Homelab: "rate limit 401" isn't an item in the "Forbidden" vault.` },
];

/** `op vault list --format json` under a service account's token (PYOP responses-svc-acct/vault-list-all-vaults; SPIKE says the same of 2.40.0, without `type`). */
export const vaultJson = (v: { id: string; name: string }) => ({ id: v.id, name: v.name, content_version: 321 });

/** One item of `op item list --format json` (PYOP responses/item-list-vault-test-data-include-archive): only the first address says `primary`; an item without one has no `urls`. */
export const listedJson = (vault: { id: string; name: string }, it: { id: string; title: string; user?: string; urls: string[]; archived?: boolean }) => ({
  id: it.id,
  title: it.title,
  version: 2,
  ...(it.archived ? { state: "ARCHIVED" } : {}),
  vault: { id: vault.id, name: vault.name },
  category: "LOGIN",
  last_edited_by: "5GHHPJK5HZC5BAT7WDUXW57G44",
  created_at: "2021-06-29T18:42:03Z",
  updated_at: "2022-03-17T03:40:49Z",
  ...(it.user ? { additional_information: it.user } : {}),
  ...(it.urls.length ? { urls: it.urls.map((href, i) => ({ label: "website", ...(i ? {} : { primary: true }), href })) } : {}),
});

/** `op item get <id> --format json` (PYOP responses/item-get-login-with-totp and the archived login; field types as github.com/1Password/op-js src/index.ts). */
export const itemJson = (vault: { id: string; name: string }, it: { id: string; title: string; user?: string; urls: string[]; password?: string; code?: string; archived?: boolean; more?: object[] }) => ({
  ...listedJson(vault, it),
  sections: [{ id: "add more" }],
  fields: [
    ...(it.more ?? []),
    { id: "username", type: "STRING", purpose: "USERNAME", label: "username", ...(it.user ? { value: it.user } : {}), reference: `op://${vault.name}/${it.title}/username` },
    { id: "password", type: "CONCEALED", purpose: "PASSWORD", label: "password", ...(it.password ? { value: it.password } : {}), reference: `op://${vault.name}/${it.title}/password`, password_details: {} },
    { id: "notesPlain", type: "STRING", purpose: "NOTES", label: "notesPlain", reference: `op://${vault.name}/${it.title}/notesPlain` },
    ...(it.code ? [{ id: "TOTP_obe3whgcenxulnxs5cjyjy763i", section: { id: "add more" }, type: "OTP", label: "one-time password", value: "otpauth://totp/x?secret=NOTREAL", totp: it.code, reference: `op://${vault.name}/${it.title}/add more/one-time password` }] : []),
  ],
});
