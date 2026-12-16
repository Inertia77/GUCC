# NEXUS action registry shadow checkpoint

- Legacy migration: 110 targets across 14 original actions, mapped into 15 definitions.
- Shadow only: 94 web targets, 10 unmapped historical game URLs, 3 blocked credential-like URLs, 3 local reminders. Existing resources are reused by exact URL; candidates without a match retain pending_url, not a new formal research resource.
- All imported entries remain legacy_unverified. No source-authority promotion or automatic formal research association. No game policy or TaskRing writes.
- SQL preview uses live policy; alpha/beta, gamma, delta default counts 8/6/6 on the frozen policy baseline. Dormant and unmapped games omitted. Independent observations not selected by default.
- SQL uses service-only RPC via existing authenticated gameup-api; no new public table grants. FK deletion uses SET NULL to avoid blocking legacy business operations.
- Browser preview requires existing GUCC DB login, no admin keys; no stale fallback. No login or publication automation. URL validation, dedupe, partial popup fallback and explicit reminders are covered by tests.
- Existing scripts remain unchanged pending promotion and full Windows acceptance. Candidate pending URLs must be reconciled into resources and original source status before cutover. The shadow preview is not the final action registry.
- Production transaction trial on the original shadow SQL passed: count=15, tier defaults 8/6/6, service-only function privilege, resources unchanged. Recheck after FK adjustment before applying the migration. Final UI deployment, browser acceptance, source verification, context entries, local launch compatibility and editable config remain outstanding.

## Persisted shadow checkpoint

Production migration `20261213154650_nexus_action_shadow` applied and independently read back. Registry: 110 candidates, 42 existing resource references, 62 pending URLs (including 10 unmapped), 3 blocked and 3 reminders. Live default counts 8/6/6 for αβ/γ/δ. Existing resources=566 and resource_relations=1015 unchanged; anon/authenticated cannot execute service-only RPC. This is additive private staging, not public runtime cutover. Edge deployment and latest branch CI remain outstanding. No TaskRing writes.
