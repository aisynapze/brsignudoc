# Decisions — v1.1.0

Owner approved four scope decisions on 2026-11-27. These approvals are not implementation or external certification evidence.

| ID | State | Approved scope / remaining decision or evidence |
|---|---|---|
| D01 | Approved | pt-BR default; no language selector; preserve stable API |
| D02 | Pending | Legal scope, transaction categories, legal owner, approved wording and identity binding |
| D03 | Methods approved; vendor pending | One accredited remote PSC plus local A1 (.pfx/.p12); no server key/password collection, no A3. Proposed one method per envelope and browser-local implementation; actual PSC contract, certificate/profile/browser feasibility, test access and binding remain pending. |
| D04 | Pending | Current PAdES policy, trust bundle, signature algorithms and required timestamp profile |
| D05 | Approved | Optional WhatsApp in addition to required primary email; no WhatsApp-only |
| D06 | Pending | Meta WABA, approved templates, permission/opt-out, subscription, secrets and test numbers |
| D07 | Tracking approved | Verified webhook delivery/read/sent/failure per attempt; unknown stays unknown, manual resend and no distributed queue. Minimal early receipt staging proposed because callback can precede HTTP response persistence; retention bounds require owner review; no chat or automatic ambiguous retries. |
| D08 | Preserved baseline constraint | Preserve legacy evidence, no retroactive classification |

Proposed implementation choices without additional product expansion: one method per envelope (both methods available across documents), A1 RSA/SHA-256 first subject to policy/feasibility, no A3 middleware, no new SDK without justified need, manual status refresh, minimal per-attempt persistence and bounded staging. If mixed methods, A3, extra algorithms or stronger delivery guarantees are required, obtain explicit scope approval. External acceptance is not implied by these defaults.

Additional complexity decision record: concrete failure; evidence/likelihood; impact; minimal alternative; proposed complexity and maintenance cost; approval/decline; resulting scope and gate changes. Never record secret values.

## M0 execution decision

- Owner authorized alphalap (Linux X64, brsigndocu) for CI on 2026-11-27. Restrict main CI to pushes on main and implement/brsignudoc-brazil-v1, not public pull-request events. Use existing service container lifecycle with a dynamic mapped port, no production credentials or host package installation. Runner assignment must be verified from actual jobs. Preserve all existing checks and add the required formatting check.

## CI cadence and persistent runner cache (owner revision)

Full verification runs once per integrated implementation batch explicitly requested using the full-ci commit marker (or eligible manual dispatch); ordinary implementation pushes do not acquire the runner. Main retains push verification. Use the runner's local npm cache, not GitHub remote package-manager caching. Preserve lockfile-based installation and all verification suites; planning authority and gate syntax are maintained independently of source formatting. No legal/provider approval or acceptance gate is waived.

## CI scheduling supersession

Replace the full-ci commit marker with an explicit trusted verification ref, verify/brsignudoc-brazil-v1. Normal implementation pushes do not schedule CI. Once integrated, advance the verification ref to the exact approved implementation SHA using a non-force update (create if absent); the workflow tests that SHA once. Planning-only pushes remain ignored. Main retains push validation; manual dispatch is supported on trusted refs after GitHub recognizes the dispatch-enabled default workflow. Actual jobs are serialized across refs, timeout at 60 minutes, and Playwright full CI uses zero retries. The previous full-ci marker no longer triggers verification. Do not create the verification ref or initiate a full run before the implementation is ready. Existing external approvals and gate criteria remain unchanged.

## Specialized CI policy (supersedes all-or-nothing scheduling)

Use one workflow with separate static, unit, build, database and browser jobs. Select only the relevant specialist via the trusted verification ref or manual suite choice. Main pushes run static and unit; release is explicit and comprises static, unit, DB and browser (the latter builds and checks traces once). Full acceptance requires all applicable successful jobs on the exact release SHA plus external/manual gates. No automatic full-suite jobs for implementation pushes, no auto-retries of browser failures, no remote npm cache, no duplication of production builds within a release. No new verification refs are created until explicitly needed. Upstream-only maintenance workflows remain separate. Main branch protection/required-check settings are not changed by this decision.

## Consent snapshot and independent staging decisions

New envelopes freeze their disclosure at the existing draft-to-sent transaction. Historical NULL snapshots intentionally preserve original resolver semantics (including custom settings behavior) rather than backfill words never recorded. Legacy default remains active until D02; the Brazilian proposal is isolated and cannot be selected by the live builder. The digest is a consistency check, not independent notarization or a replacement for the audit chain. Source document hash is stored with new consent events. No new legal approval inferred.

D05/D07 permit independent WhatsApp normalization, permission and receipt-verification core code. D06 remains pending. Do not expose a webhook endpoint or activate outbound sends before approved contract, configuration, persistence/early-receipt handoff and retention decisions. No new API contract or production provider behavior implied.

## M4 persistence implementation decision (staging only)

Use one account-scoped receipt correlation registry instead of copying a separate early-receipt table into attempts. The unique account/message key and nullable attempt FK give one durable row across both event orders. A short PostgreSQL account-scoped transaction advisory lock makes the unmatched quota strict during concurrent callbacks, and serializes handoff; it is not a distributed lock service. No network under this lock. Unmatched retention seconds and capacity are required injected inputs; code safety ceilings are not approved production retention settings. Recipient revision is necessary because existing corrections reuse signer IDs: a former recipient's delivered/read event must not be projected or exported as the new recipient's. Retain former-revision operational records only subject to approved privacy policy; prior recipient export/erasure policy still requires review. Production activation, sender edit controls, public webhook mount, and invocation from existing email lifecycle remain blocked pending D06 and approved template/retention configuration. Do not infer an approved provider contract from synthetic transport tests.

## M3 staging decisions

Explicit br_simple_v1 only describes the platform method, not Brazilian legal qualification; no new legal policy activation. Qualified ICP selection is deliberately rejected even if a legacy provider is configured. Canonical signed attribute primitive is intentionally narrow RSA/SHA-256 and generic explicit policy, not a claim of AD-RB compliance. The local worker is an unmounted feasibility implementation, not a production PKCS#12 surface. No custom PKIX implementation or untrusted provider result is accepted as trust evidence. D03/D04 approval and actual browser/PSC/validator evidence remain required.

## Local A1 staging lifecycle boundary

Reuse existing session table and revision cleanup rather than inventing a second signing session engine. Staging uses an injected server-only validator interface; no actual approved adapter is registered. Successful staging validation does not mark a qualified signature, and its temporary session terminates as failed with secrets cleared because completed is reserved for committed signatures. The final commit path and public routes remain blocked by the official policy, identity binding, browser feasibility and validation/sealing evidence. Do not remove the existing ICP guard merely because a synthetic fixture produced a valid CMS.

## M4 lifecycle wiring
Wire existing sender flows against a hard-disabled runtime resolver and explicit synthetic test injection; no production feature flag bypass. Existing API v1 remains unchanged. The initial outcome event is recorded only while the envelope is sent and the attempt remains current-recipient scoped; late provider receipts and terminal-envelope attempts stay operational, not additions to sealed evidence. Pending D06 and retention decisions still prevent live activation.

- Redesign receipt: preserve the retired-token boundary (status only). No title/identity/timestamp or download access on a spent token; no sessionStorage of receipt PII. A visual receipt is not cryptographic evidence. A richer authenticated receipt requires a separate approved access design. Do not treat URL parameters as proof of signature or approval.

- Setup stages are client presentation only; no account creation, token validation, policy mutation or persistence until the existing final server transaction. Claim mode cannot enter new credentials. No local/session storage or URL fields for credentials.

- Registration invitations are not team membership or privileged tokens. Offer them after setup in the existing administrator People section; no hosted-instance invitation UI or endpoint use. No auto-opening signup policy, no account creation or access grants; current saved policy must permit every recipient before send. Report provider acceptance, never final delivery.

### M4 dispatch replay and order (2026-11-27)

Claim one send per signer and issued opaque link using a domain-separated digest of the token hash. No automatic replay on unknown outcomes; a new explicitly issued reminder/correction link is eligible. Historic claims cannot be reconstructed and remain null. Identity order resolves same-second new attempts; restore advances sequence. Owner history limited to 10 most recent attempts per current revision; underlying retention is unchanged. Receipt maximum 1024 per bounded 256 KiB batch is an engineering bound, not a retention decision. D06 remains open.

- M4 lifecycle: require explicit positive email recipient acceptance, not merely a resolved transport call. Use an injected mailer only through server-side service options. Owner browser acceptance uses existing actual app and a disposable DB; no production fixture route and no live provider calls.

- M5 diagnostics: read-only admin section/CLI; no public endpoint, no secret projection, no external network probes. Configuration status is distinct from service acceptance. Explicit release blocker remains until external approvals; do not add activation env flags or speculative credentials. Migration verification uses isolated e2e databases and existing migration runner, not destructive production down-migrations.


### Browser recovery and composer output

For confirmed draft creation, validate the exact envelope-specific navigation path and use a full document navigation across layout boundaries. A malformed success response must not unlock a second submission; expose the dashboard recovery link. Explicit WhatsApp history refresh rereads the authenticated owner page, not a new public API or provider call. Composer links use one URL allowlist and PDF URI annotations derived only from visible, paginated text/image geometry; no JavaScript, launch or embedded action. Annotation retention in the final signed artifact requires separate acceptance.

- Builder copies between pages use normalized coordinates (proportional layout on different paper sizes); movement uses physical PDF points and clamps the group as a whole. Incomplete radio groups cannot be copied. Composer rejects indivisible content larger than the printable area rather than knowingly exporting truncated text or images.

- Draft save identity comparison ignores server page ordering, not any field geometry or recipient metadata. For a revision conflict, keep the local snapshot visible and require explicit reload rather than guessing the latest revision. Only an exact committed response authorizes review navigation.

- Compare field receipt geometry with the existing PostgreSQL REAL storage representation and six-decimal wire contract, rather than introducing a migration or broad tolerance. On unconfirmed 2xx keep the editor blocked until explicit reconciliation.

- Dashboard batch actions remain individual authorized requests. A confirmed action cannot substitute later selection; unknown mutations are not automatically retried and are blocked for the current dashboard view until reload.

- First-run setup treats network, 5xx, 409 and malformed success as potentially committed. No automatic resubmission or arbitrary redirect; clear password/token and require explicit installation-state verification. Existing server token and single-winner rules remain unchanged.

- Registration invitation receipts contain only normalized request indices and accepted/unconfirmed status, retaining prior aggregate API fields. UI maps positions to memory-only input; never claim delivery or persist recipient data in browser storage.

- Urgent MVP is the existing simple electronic signature flow on disposable/local synthetic data, not full Brazilian release. No weakening of legal, provider, consent or tenant guards. Unapproved external services remain inactive.

- Preserve CI #22 verified application snapshot for urgent local MVP demonstration; record evidence in docs only rather than modifying runtime code or triggering another CI. Main remains unchanged. Do not claim approved Brazilian production release, live provider delivery or complete localization.

- New standard envelopes use separately versioned Portuguese legacy disclosure 2026-11-28-pt-BR, custom admin content preserved verbatim with separately versioned Portuguese statement. No rewrite of old snapshot, legacy version or D02 draft activation. Legal approval remains external; neutral signature modal avoids unconditional equivalence claim. Keep API status and raw error contract; localize at presentation boundary.

- Legacy permitted-use translated display uses version 2026-11-28-pt-BR; old API policy version remains valid only when no approved Brazilian policy is active. New UI sends record the exact requested version. Generated PDFs use localized display projections; existing sealed artifacts and raw historical audit statements are not rewritten. CSV remains compatibility format.

- PR #279 selective adaptation, not merge. Use existing high-entropy provider session ID for read-only status-only receipt; verify committed signer/envelope and null legacy provider policy, no document/title disclosure. Preserve Brazilian legal profile, UTC, original evidence, WhatsApp restrictions and ICP fail-closed behavior. Do not assume provider transfer mechanisms or delivery confirmation.

## Bun runtime migration

Bun 1.4.5 is the pinned application runtime and package manager. Node 24 remains for existing Node test runner, Playwright tooling, and npm audit/SBOM, so no cryptographic test semantics are silently changed. Keep the existing npm lock as migration input until generated Bun lock review; no dependency upgrade. Hosted Vercel execution remains a separate deployment contract; self-hosted Next commands force Bun. No provider activation or gate promotion.

- Bun lock transition complete at source level: committed reviewed CI lock blob, mandatory frozen install; npm lock retained for existing audit/SBOM tooling. The one-time write workflow is isolated to its import ref and excluded from application tree. No dependency changes.

- P2 uses the existing Bun/self-hosted deployment model; no new containerization, proxy vendor or provider dependency. Technical configuration readiness is distinct from actual deployment and Brazilian legal approval. Local filesystem backup remains operator-managed; do not treat the Blob-only scheduler as covering it. External target, credentials, authorized recipients and D02 evidence required for live acceptance.

- P2 formatting import: reuse pinned Prettier output from isolated runner commit 8b78b70, retain newer CI specialist and omit temporary write workflow; no dependency, migration or policy changes. Thumbnail rendering is mounted only while visible, with readiness scoped to document/page and cleanup on unmount. Existing field map is retained if rendering fails.
