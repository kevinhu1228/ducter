# 288 — WeChat quoted messages and low-risk iLink compatibility

## Question

A WeChat reply quoting 康康 reached Ducter as only “不用那么细，抓大放小”. Was the quote absent from iLink, or discarded by Ducter? Which adjacent compatibility fixes are safe without widening the connector into a new media stack?

## Findings

1. **VERIFIED — iLink carries the quote.** In the v2.4.10 reference connector, `src/messaging/inbound.ts:304-371` reads `ref_msg`, takes the referenced text from `message_item`, and uses `svr_id || message_item.msg_id` as the reply id. Its `src/api/types.ts` defines `ref_msg`, `message_item`, `title`, `svr_id`, and `partial_text`. A reference to media carries the same CDN fields as other inbound media.

2. **VERIFIED — Ducter discarded the content.** Before this change, `packages/core/src/channels/wechat.ts` retained only `ref_msg.svr_id`. `packages/core/src/channels/hub.ts` kept service-id → Log-seq mappings only in memory, so a restart, an id supplied only as `msg_id`, or an evicted mapping silently turned a quote into an unrelated plain message.

3. **VERIFIED — an unresolved quote is outside data, not a Ducter QuoteRef.** D737 quotes refer to real Log seqs and are checked against the conversation. A WeChat `ref_msg` can point outside that Log, so manufacturing a seq would be false. The new `externalQuote` snapshot keeps title, text, and media only when no trusted Log reply resolves. `packages/partner/src/render.ts` fences it separately in both the new turn and history, neutralises fence-like and role-like text in its title, body, and filenames, and never supplies a partner-routing hint. Non-picture attachments stay readable by their safe local path rather than being inlined as trusted prompt text.

4. **VERIFIED — reply associations now survive restart.** `packages/core/src/channels/store.ts` stores a bounded 500-entry service-id → Log-seq map per account. Inbound ids and every distinct outbound text/media id are recorded; one answer can have several ids without later parts overwriting earlier ones. `packages/core/src/channels/hub.ts` restores them, accepts either iLink id form, and checks that the referenced seq still exists. WeChat eviction removes only its own memory keys. Forgetting or re-confirming the account advances a generation so late sends cannot refill a cleared map; reconnect preserves maps only for the same account.

5. **VERIFIED — small protocol gaps had concrete effects.** A single legacy `context_token` leaked one chat's token into another, and tokens from strangers or groups could be persisted; outbound Markdown decoration was sent literally, split markup could leak, and link URLs were lost; typing tickets were re-fetched for every item, no stop status preceded send, and a delayed ticket request could arrive after the answer; lossless JSON parsing transformed digit strings as well as numbers; and a CDN file without an AES key was stored as unreadable ciphertext. These are fixed locally without a new dependency. The existing outbox already retries transient CDN upload failures.

6. **DOCUMENTED — validation is against fakes, not a physical WeChat session.** `packages/core/test/fake-wechat.ts` models iLink and its CDN. Tests cover multi-chat context isolation, delayed typing and fresh send tokens, ordered text/media parts, literal code spans, long Markdown and links, uint64-like values, keyless files, upload retry, unresolved quote text/pictures/files and injection in new turns/history, multi-partner resolution, several ids on one answer, text/picture replies after restart, startup recovery when the id-map write was lost, reply-window preservation on re-confirm, per-kind forget isolation, forget/relink, a send already in flight during forget, and delayed old-account media. No live-device claim follows from these tests.

7. **INFERRED — larger gaps should remain separate work.** SILK decoding needs a real audio dependency and output policy; 100 MiB media needs disk/UI budgets; iLink 3.x journal/batcher changes need crash-consistency tests; multi-account, identity binding, `-14` pause UX, and tool-progress correlation are product changes. Neither the reference connector nor this change sends an outbound `ref_msg`.

## Sources

- openclaw-weixin v2.4.10 source snapshot, especially `src/messaging/inbound.ts`, `src/api/types.ts`, and `docs/protocol_zh_CN.md`.
- Current connector source was compared for later protocol differences; the v2.4.10 snapshot is older and is labelled as such.
- Ducter source and fake-iLink tests in this change.

## Implications for Ducter

Keep two meanings separate: a trusted Log reply when the id resolves, and an untrusted external-quote snapshot when it does not. Persist only the small association needed for the former. Do not infer the addressed partner from quoted text. Live WeChat verification remains the gate for provider behavior, not a reason to omit reproducible fake-based regression tests.

## Summary

The lost quote was a Ducter parsing and persistence gap, not an iLink limitation. The fix preserves reply semantics where possible and faithful, safely fenced quote content otherwise, while keeping unrelated protocol/product expansions out of the patch.
