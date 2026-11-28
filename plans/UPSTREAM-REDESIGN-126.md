# Upstream redesign integration — #126 / #133–138

Authority: upstream issue #126 and the six stacked PRs, evaluated at their exact feature commits. Do not apply cumulative patches repeatedly or replace BRSignuDoc with the upstream branch.

| Part | Feature head | Adaptation |
|---|---|---|
| #133 | 4798ac91f7d627e88c12568f35994cdfe40ac251 | Palette/Geist, responsive shell, private command search, theme support, design guide implemented. Expanded motion/component/object kit and full visual parity remain open. |
| #134 | c697e0ce1fab03cebd099443633d1f4505c1c94c | Activity, Contacts, APIs, recipient picker, contact shortcut, overview query implemented. Browser/PG certification open. |
| #135 | 6322a03017427f06efe0b2370b86939549fcc0f5 | Owner overview, grouped documents, attention strip, full-dataset filters, revision-aware builder undo/redo, page maps and original PDF field overlay implemented. Full bulk actions, snapping/alignment and pixel-level sender journey parity remain open. |
| #136 | 131b96159047361961eaea72f1d07d522f7161bd | Mobile next-field navigation and progress, shared transactional email presentation implemented. Full recipient receipt and visual parity remain open. Preserve exact Brazilian disclosure digest, policy classification, PSC/A1/ICP-Brasil, identity checks, WhatsApp consent, signing/download token semantics, Part 11, audit evidence and Portuguese email/legal footer. |
| #137 | 33c34ec7ec6dc5992737c6cf82d38d06a7888cdf | Role-aware settings section navigation implemented. Multi-step setup and auth/invitation redesign remain open. Preserve Better Auth session limits, verification, signup policy, team permissions, admin-only setup and existing D02 legal editor, provider inventory, privacy/erasure and incident contact. Review invitation recipient restrictions, no PII query URLs, rate limits and actual settings anchor targets. |
| #138 | f2556177cdc83c26a60b5269b8276cc4e366a226 | Template studio (non-sendable role-only drafts), private preview, rename, existing delete/use/bulk, rich composer, DOCX/HTML/Markdown/TXT import and PDF handoff implemented. Source drafts retained explicitly; composer content memory-only. Full composer and visual acceptance remain open. Review ownership, draft retention, storage backup references, placeholder exclusion, malicious DOCX ZIP/HTML, resource limits, CSP, embedded fonts/license and generated PDF validation. Never execute imported content. |

## Review boundaries

- #133 upstream reports browser-wide recent title leak, clipped canvas, invalid retry callbacks and missing settings anchors. The adaptation avoids persistent search titles, preserves scroll and reset, uses existing routes.
- #134 upstream approval events, search beyond first page and counts need correction; account-only queries, literal search before cap, approver/CC exclusion, current correction identities, explicit selection and no automatic channel consent are required.
- All UI routes preserve pt-BR and operator branding; shared UI contracts remain compatible. Prefer existing primitives; no blanket package-lock replacement. Do not claim pixel fidelity before browser comparisons.
- Each later PR gets a separate bounded slice: compare immediate parent, map fork-specific contracts, implement and test, inspect screenshots desktop/mobile, update worklog and gates. Never activate D02 or claim legal approval from UI work.
- Run focused unit/DB/browser tests only on changed subsystems during development. Full release certification is separate and not implied by upstream's own checks.

## Latest-main regression carry-forward — 2026-11-27

Upstream main inspected at 4719e6ece6690e015304522cc1c7ebecf25a5484. All fourteen referenced PRs are merged. BR branch already contains the substantive fixes listed below; do not duplicate migrations or blindly replace changed Portuguese/Brazilian modules. Source inspection is not runtime certification.

| PR | Existing fork evidence to preserve |
|---|---|
| #170 | Envelope title wraps; action group flex-wrap without shrink-0. |
| #165 | Prepare flushUnsavedFields and handleBack; CanvasShell onBack. |
| #186 | fields_revision migration, expectedRevision schema, transaction comparison/revision bump, client revision ref. |
| #180 | Phone field tools modal, Escape and focus restoration. |
| #166 | Signers Back links to same envelope. |
| #169 | beforeunload + intentional navigation and pageshow handling. |
| #177 | minmax(0,1fr) signing grid, narrow layout. |
| #181 | DialogFrame captures and restores focus. |
| #172 | sent:false response, cooldown countdown and Portuguese message. |
| #178 | spent_signing_token_hash migration, token lookup and invalidation paths. |
| #168 | DialogContent minmax grid and wrap-break-word. |
| #167 | canSendEmail + emailConnected signup feedback. |
| #171 | PNG CRC and chunk completion validation; damaged-image rejection. |
| #164 | getRequestClient passed for closure, role change and password-reset audits. |

Named E2E specs already present: signing-focus, signing-reload, wizard-envelope-header, wizard-field-tools-sheet, wizard-long-title; also wizard-prepare-back and wizard-signers-back. Keep the existing Portuguese assertions. Qualified signature selection race: disable controlled select and send controls through SSR until hydration, explicitly assert enabled and selected value in existing provider E2E; root cause not yet reproduced. Add grouped document rows and attention strip to #135, preserve thumbnail and status accessible labels. No upstream force-push, no claim of a full latest-main recut. The entire upstream delta still requires reconciliation before certification.

- Latest main compare from original redesign base returned 316 commits; GitHub compare file list capped at 300. Our package.json already reports 0.9.2. This is evidence of substantial baseline drift, not evidence of a complete latest-main recut. The original 19-conflict count is not a current fork conflict measurement.

## Current adaptation batch
- Impeccable v4.9.1 Operate, polish and craft-floor guidance consulted against docs/design.md. No local launcher/rendered comparison available.
- New template draft type is enforced in PostgreSQL and application send/recipient edit, preserving normal envelope flows.
- New focused browser spec exercises composer, template creation, builder undo/redo and preview. Existing browser regression specs untouched.
- Local isolated builder history tests: 2/2 passed against exact GitHub blobs. Composer, email, DB, browser and typecheck require execution; a dedicated redesign verification ref runs only targeted unit tests and typecheck. Do not report success without results.

- #135: replace outline-only page map with real PDF.js thumbnails using a shared navigator document, visibility-bounded render work, preserved field overlays, desktop vertical rail and phone horizontal strip. Existing authorized PDF URL and save/navigation semantics retained. Focused desktop/mobile browser regression authored; visual/runtime acceptance pending.

- #135: explicit current-page field selection, six alignment actions, equal-edge-gap horizontal/vertical distribution, opt-out drag snapping in viewport CSS pixels and transient guide lines implemented. All geometry writes use existing history/revision-aware autosave; no group metadata mutation. Visual/browser acceptance pending.

- #135: dashboard page-local explicit selection, completed PDF downloads, owner-view reminders and confirmed draft deletion. Reuse existing authorized APIs, keep team/admin mutations hidden, preserve partial/uncertain outcomes, sequential requests and no automatic retries. Unit fixtures authored; browser acceptance pending.

- #136: recipient completion now queries retired-token signing state, distinguishes pending/completed/declined/voided, and refuses fabricated receipt URLs. Embedded origin must match the existing allowlist and recorded origin. No title, timestamp, identity, download link or evidence is exposed to retired tokens. Existing redirect paths and embedded origin query retained; title and approval query removed. Visual/browser acceptance pending.

- #137: staged initial setup (organization, administrator account, delivery/review; claim skips account), back navigation, per-stage validation and routing of server errors, no intermediate mutations. Existing endpoint and final redirect unchanged. Browser acceptance pending.

- #137 auth UI: accessible opt-in password visibility, numeric TOTP input, password clearing, network recovery, signup confirmation and compact responsive presentation. Existing Better Auth, SSO and verification endpoints retained; full visual acceptance remains open.

- #137 account invitations: non-hosted administrator-only Settings/People panel and bounded registration email route. Saved signup policy applies to all recipients before sending; no account/team grant, no recipient PII in signup URL or security log, existing email legal footer. Runtime and visual acceptance pending.

- #135: sticky contextual duplication/deselect controls, precise position/size in PDF points, focused-field arrow-key nudge (Shift=10pt), capture-loss cleanup, and theme-aware canvas header. Duplicate complete same-page radio groups with independent group IDs; partial and cross-page groups refused. Preserve existing history and persistence. Visual acceptance pending.

- #133 shared controlled search input adapted to Documents, Contacts and People with explicit clear, keyboard Escape, preserved server search semantics, theme tokens and no duplicate shortcut binding. Browser acceptance pending.

- #138: expose existing rich-edit commands through Portuguese controls, explicit link editing, accurate imported margins, and processing lock for keyboard/drop. Signature lines are decorative only; existing PDF handoff and signer-field lifecycle remain authoritative.

- #135: compact sticky desktop dock, drag/drop with in-memory source and page/signer checks, keyboard-centered placement, existing mobile sheet. #138: editor hyperlink UI does not claim exported PDF annotation support. Both require browser verification.

- CI #16: actual composer browser export and both targeted URI retention tests passed; template copy/undo/redo reached builder review transition, still open. Added revision-bound save recovery, read-only indexed field inspection and confirmed rename. Full visual parity remains unverified.

- #135 dashboard exact confirmed targets, partial outcomes and uncertain-row recovery implemented; #136 direct current-signer field index, optional status, desktop next-field control and accessible progress implemented. Source changes not visual or recipient runtime certification.

- #137 first-run wizard reconciliation and invitation per-recipient confirmation added; #136 actual cross-page navigation fixture added; full browser and visual certification pending.
