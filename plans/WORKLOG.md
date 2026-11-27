# Worklog

## 2026-11-27 — Advisor audit and plan

- Rechecked main: `0fb28ec5781f7c2cd7891f0a8d203c2ebf5df21f`, README-only commit on upstream `4719e6e` v0.9.2. Fork Actions returned zero runs.
- Inspected relevant source contracts for localization, disclosure, provider CMS and revision, signer schema, email links, invite/correction/reminder flow, DB migrations and CI.
- Read requested improve and unlazy skills at pinned SHAs in specification; used evidence-based findings and depth-3 acceptance ledger. No code changes, no live provider/Meta calls, no legal sign-off, no test execution, no checker execution.
- Prepared handoff with proposed decisions; owner approval and external gates remain open.

For each executor update record timestamp, milestone/gates, exact SHA, change summary, test command + exit/CI link, negative test evidence, blockers, approved decision IDs and next step. Sanitize all data. Do not declare implementation done until the applicable gates have passed and been reverified.

## 2026-11-27 — Approved scope revision v1.1.0

- Owner approved remote PSC + local certificate method (A1 from offered option), optional WhatsApp alongside email, verified delivery/read status, pt-BR default.
- Added local A1 protocol with browser-side custody and shared validation, exact source touchpoints, per-attempt WhatsApp status model and signed webhook contract, early-receipt handling, privacy and failure rules.
- Updated depth tree, risks, decisions, integration matrix and 34 gates (25 prior + 5 local A1 + 4 receipts). All implementation gates remain pending.
- Reviewed existing provider start, CMS assembly and PKCS#12 installation-seal code; consulted official ITI policy/A1 distinction and Meta webhook docs. No new vendor selected, no implementation tests or live credentials, no repository mutation. Browser crypto feasibility, legal approval, provider contracts, real A1/PSC certificates and verified Meta receipt evidence remain open.

## 2026-11-27 — Handoff publication

- Owner requested publication of the approved v1.1.0 documentation and references.
- Archive integrity checked; pre-publication main HEAD confirmed at the planned baseline above, with no existing plans directory.
- Publish documentation only, with a reference index for the pinned skill sources and primary authorities. All 34 implementation gates remain pending. No runtime checks or implementation changes are implied by this publication.

## 2026-11-27 — M0 baseline repair and authorized runner

- Verified starting branch and main at `9cef70ec4ac38ea1ad229abe714fb49ce97256f6`; prior source baseline comparison contains only planning files.
- Hosted baseline run https://github.com/aisynapze/brsignudoc/actions/runs/46052305166 completed red: typecheck/lint pass, 586/589 unit tests pass, three fork deploy-link assertions fail; build/trace skipped. Disposable DB and Chromium E2E job passed on hosted runner only.
- Owner authorized branch commits and identified self-hosted Linux X64 runner alphalap, label brsigndocu. Actual assignment remains to be proven by job evidence; runner administration endpoint unavailable through connector.
- Align deployment guide and test assertions with fork README; preserve storage checks, upstream sync links and local asset checks. Correct 13 inherited zero-failure expectations for Node spec/TAP output. No acceptance gate checked.
- CI: exact trusted branch pushes only, self-hosted label, no PR execution, no persisted checkout credentials, isolated PostgreSQL service with dynamic host port; use host prerequisites rather than sudo package installation. Keep full existing static/build/DB/browser suite and format check. Planning-only updates do not trigger CI. No changes to other upstream workflows.
- Local checkout unavailable (DNS), Node 22 only; focused/static checks deferred to runner. Unlazy status/automatic evidence not yet executed. M1 remains dependent on verified M0. Next: inspect exact commit job outcomes and resolve baseline failures.

## 2026-11-27 — CI consolidation and M1 foundation

- Prior exact-head run https://github.com/aisynapze/brsignudoc/actions/runs/46054019329: integration job on alphalap (runner 2) passed 428 database and 24 Chromium tests. Static/build job not terminal in last API response; no full M0 certification claimed.
- Owner requested no duplicate jobs. Consolidate verification into one job, one checkout/npm ci/build; reuse the fresh production build explicitly in Playwright, preserve local E2E build behavior, all suites, traces and formatting; no manual rerun of the same SHA. Preserve in-progress runs instead of cancelling them for new commits.
- Begin independent M1 foundation: root locale/metadata, default brand (upstream attribution unchanged), navigation labels, locale and browser regression tests, source path inventory. No legal/evidence/API/schema/dependency change. M0 and M1 formal gates remain unchecked; exact-head CI verification pending.

## 2026-11-27 — Owner-directed CI cadence and persistent runner cache

- Baseline run 46054019329: 589/589 unit, 428/428 database, 24/24 Chromium passed; typecheck, lint, build and traces passed. Formatting alone failed on workflow YAML and six planning files. Formal gate evidence remains pending.
- Owner requests completing implementation before full-suite tests. Ordinary implementation pushes skip runner execution; integrated commits explicitly opt in using the full-ci marker. Trusted main push checks retained; no untrusted PR execution. No manual rerun requested. Existing in-progress run uses its old workflow snapshot.
- alphalap log shows cached Node 24.22.3, but remote npm cache restoration of 4,989,097,765 bytes. Remove explicit remote npm cache and disable setup-node automatic package-manager caching. Use local persistent npm cache with npm ci --prefer-offline --no-audit --no-fund. No lockfile or dependency change. Preserve source formatting checks; planning documents/ledger excluded to retain exact gate syntax. No certification claims from skipped runs.

## 2026-11-27 — Explicit verification ref; no routine CI scheduling

- Owner reports repeated full-suite execution is wasting persistent runner time. At inspection, run 46058840919 (old SHA 9e934ff) still restored the remote cache; run 46060198187 (SHA 6e45d77) was pending behind it. Existing workflow snapshots cannot be modified retroactively; no cancellation connector is available.
- Supersede the commit-marker approach: CI push triggers only main and verify/brsignudoc-brazil-v1. Ordinary implementation pushes create no CI workflow run, rather than skipped/queued runs. At integration readiness, create/fast-forward the dedicated verification ref to the exact reviewed implementation commit (no merge or extra commit); do not create it now. Keep planning-only path ignore, and eligible manual dispatch on trusted refs once default workflow supports it. Main remains unchanged until separately authorized merge.
- Serialize actual verification jobs across trusted refs; cap runtime at 60 minutes. Keep one npm ci using local cache, one production build reused by Chromium, all unit/DB/browser coverage, typecheck/lint/trace checks. Move formatting early to avoid spending minutes on a known formatting failure; explicitly disable browser retries for full CI. No test suite or external gate removed. Preserve upstream-only workflows and sync maintenance separately; they are not active duplicate test jobs on this branch.
- Source configuration reviewed; no new full-suite run requested. Final verification ref and actual runner execution remain pending. No formal gates checked.

## 2026-11-27 — Specialized CI jobs

- Owner rejects all-or-nothing verification. Replace the single full job with independently selectable static, unit/PDF, build/traces, PostgreSQL and browser specialists. Main pushes run static and unit only; explicit release selection schedules static, unit, DB and browser, with the browser job performing the single production build and trace check. Build-only selection skips browser and database. No routine implementation-branch CI. No test suite removed.
- Trusted verification refs provide selection without merging to main: `verify/brsignudoc-static` (static), `verify/brsignudoc-unit` (unit), `verify/brsignudoc-build` (build), `verify/brsignudoc-database` (database), `verify/brsignudoc-browser` (browser), `verify/brsignudoc-brazil-v1` (release). Advance only the selected ref to the exact implementation SHA when needed; no ref created or advanced in this change. Manual dispatch suite choice defaults to static; availability depends on default-branch workflow registration. No untrusted refs or public PR execution. Separate concurrency groups by ref and suite; no common job group that could discard pending specialists.
- Shared local Node setup disables remote cache and uses locked npm ci --prefer-offline. Each selected job has clean dependency installation; no shared unverified node_modules. PostgreSQL services only for database and browser. Browser installs Chromium and builds once; release does not also schedule build-only. Browser retries zero. Static checks and unit jobs do not run production builds. Per-job timeouts 15–45 minutes. No dependency or app source changes.
- Static routing assertions passed 24 scenarios, including every suite, release, main, ordinary development push, invalid dispatch, untrusted ref and fork. Inspected commands and service isolation. GitHub runtime/schema acceptance and tests not executed. No formal gate checked; no broad verification requested.

## 2026-11-27 — M1-B authentication and shared chrome implementation

- Implement Brazilian Portuguese login, registration, password reset, resend verification, SSO error/entry UI, second-step challenge, required setup, account 2FA panel including backup-code download wording, authentication error/loading screens, public/authenticated navigation, account menus and public footer labels. Preserve routes, auth/session/security codes, underlying signup policy, password constraints, historical disclosures, upstream attribution URL and existing CSS/classes. No server auth behavior, database, dependencies or legal text changes.
- Preserve English API-facing signup/password messages; localize known UI messages at presentation boundary. Update existing browser assertions for auth and 2FA, not setup/signer forms. Add targeted unit cases for password messages, signup policy and 2FA view controls. Tests authored but not executed under owner instruction to avoid redundant CI; no verification ref or dispatch. Inventory updated for 16 source files. M1 remains open: other sender/admin/signer/public pages, email/PDF, format helpers, standalone E2E fixtures and full inventory evidence not complete.

## 2026-11-27 — M1-C sender dashboard and public hash verification

- Localize dashboard headers, filters, ownership views, search/pagination, card statuses and context, empty/error states, landing preview, screen-reader labels, and display-only date/count helpers. Preserve query keys, status enum values, access checks, signing-date semantics and existing UTC display basis. Shared helpers format dates in pt-BR without changing the underlying instant. Other envelope functions remain pending.
- Localize document verification form and verdicts, including live/deleted/no-match cases. Clearly distinguish SHA-256 correspondence from digital-signature, certificate and identity validation. No hashing, API payload, cryptographic verification, data retention or historical evidence changes. This is a presentation clarification, not ICP-Brasil or legal certification.
- Update affected tests and author UTC/Portuguese pluralization assertions. No CI or full verification requested; actual compilation, focused test results, responsive browser evidence and full localization acceptance remain pending. Inventory/TODO updated; manual approval gates unchanged.

## 2026-11-27 — M1-D sender wizard localization

- Implement pt-BR upload, document title/size display, known upload/PDF error presentation, signer and copy-recipient configuration, access checks, sequential/shared signing order labels, field placement and inspector controls, mobile tool sheet, autosave, review, reminder/deadline choices and send confirmation chrome. Use shared four-step labels; retain machine keys, route names, field coordinates, limits, recipient/check roles, persistence and send flow. Generated radio option defaults are localized only for new fields; existing user-authored values and signed records are unchanged.
- Legacy permitted-use confirmation and Part 11 meaning statements remain unchanged pending M2; identify existing external signing provider as legacy, not ICP-Brasil certification. Shared PDF renderer, other envelope detail/administration/signer/output strings, remaining API error and field-choice message mappings still require review. No dependency or schema changes.
- Update affected sender assertions in existing browser workflows without changing signer-side labels; standalone locale check uses public verification rather than requiring preexisting installation. Add targeted upload-message classification regression. Tests authored, not executed; owner requests implementation batches without full CI. No verification ref or workflow dispatch requested. Update inventory and TODO, leave acceptance gates unchecked.

## 2026-11-27 — M1-E envelope details, templates and bulk send

- Localize envelope status and action labels, confirmation dialogs for cancellation/deletion/copy, signing deadline/reminders, recipient correction, copy recipients and detail timeline. Format detail timestamps explicitly in UTC, with Brazilian presentation. Keep raw evidence, persisted audit events and historical PDFs unchanged; the translated timeline is presentation only. Legacy provider labels explicitly identify the old provider; no ICP-Brasil certification claim.
- Localize template library, create/use/delete workflows, template display counts/dates, bulk send setup, preview/results, copy recipient validation and confirmation chrome. Keep CSV headers, exported file contract, idempotency keys, preview checks, API parameters, authorization and legal permitted-use text intact. Shared reminder formatter avoids repeating UI formatting. Remaining raw server errors, signer-corrected timeline wording, legacy Part 11 meaning statements and administrative/signer/email/PDF surfaces are still open.
- Adapt regression expectations for template reuse, detail/deletion/copy and date/count/reminder display. Test cases not executed; no CI scheduled, no verification ref moved, no external gate checked. Update inventory and TODO. Main unchanged.

## 2026-11-27 — M1-F administration and settings

- Localize account profile/password/closure, device sessions, people and team management, identity verification controls, data requests, branding, organization/signup policy, retention, Resend setup and DNS instructions, security and audit presentation, Part 11 configuration, API-key management, embedded signing and webhook controls. Keep typed account-closure confirmation in English for API compatibility; translate its instruction. Keep existing disclosure text, legal warning/acceptance and Part 11 semantics unchanged. No new legal approval or compliance claim.
- API-key status comparisons now use stable machine state instead of translated labels. Raw audit metadata, role values, expiry calculations, HTTP endpoints, webhook event codes, secrets, configuration env names and permission checks are retained. No schema/dependency changes.
- Update browser expectations for translated administration controls. Remaining setup/update UI, residual server/provider errors, signing provider configuration if present, recipient-facing flows, email/PDF outputs and broader inventory reconciliation are pending. Tests authored/updated but not executed; no full or focused CI requested. No acceptance gate marked passed.

## 2026-11-27 — M1-G recipient signing experience

- Localize recipient access checks (account password, email code and access code), resend/cooldown notices, terminal link states, signing progress, document page/zoom controls, PDF preview, typed/drawn signature and initials dialogs, field labels/status/errors, finish/approval/rejection/decline and completion screens, including shared embedded signing UI. Retain API routes, token/cookie checks, numeric input grammar (explicit decimal-point hint), coordinates, typed/drawn signature payloads, user-authored labels/options, provider return states and embedded parent-message contract. Local date preview uses pt-BR presentation; server-generated dates and stored values are unchanged.
- Existing disclosure sections/statement, legal-equivalence sentence and stored Part 11 meaning statements remain unchanged pending approved M2 wording. Existing provider labels identify legacy integration, not ICP-Brasil certification. Raw API errors and remaining legal copy are tracked, not certified.
- Adapt recipient/browser assertions and shared PDF preview selectors. Add a public expired-link localization regression. Tests not executed under owner instruction; no CI dispatch or verification ref movement. No dependencies/schema changes or acceptance gate status changes.

## 2026-11-27 — M1-H transactional email localization

- Translate all 18 existing email categories at their source composers: signup verification, password reset, email change, signing/approval invitation, manual and automatic reminders, signing code, completion, decline/rejection, void, renewed download links, account closure, retention/deletion/cancellation/expiry notices, public contact, test email and signing lock alert. Localize shared email footer, preserving link and HTML escaping. Preserve template identifiers, email recipients, URLs, token/code lifetimes, attachment contents and names, idempotency, retry and dispatch behavior; no transport or schema changes. Administrative deletion dates retain existing ISO calendar-day representation in this batch.
- Restore providerName, describeSignatureType and describeProviderSignature declarations accidentally removed during M1-E; retain translated legacy-provider labels and timeline display. This fixes a source-level defect, not a runtime certification.
- Update affected existing email expectations and add invitation HTML/text/role coverage. Tests not executed; no CI dispatch or verification ref movement. Remaining locale inventory, initial setup and update screens, PDF/audit outputs and legal/provider approvals remain open.

## 2026-11-27 — M1-I certificate and audit presentation

- Localize newly rendered certificate titles, headings, document and hash labels, participant roles, action status, copy recipients, approval/rejection, identity-check descriptions, consent version label, legacy provider evidence, email evidence and verification instructions. Add pt-BR descriptions alongside original event codes, without changing event ordering, timestamps, hashes, redaction, inputs, signatures, sealing or storage behavior. Keep exact second-resolution UTC evidence dates, user data, historical Part 11 manifestations and correction descriptions. The certificate distinguishes file hash correspondence from certificate-chain and ICP-Brasil validation. No existing PDFs regenerated or stored evidence mutated by this change.
- Audit CSV preambles, headers, filenames and values are an intentional compatibility exception per LOC-03 step 2; existing assertions depend on them. Keep export format and formula-injection protection unchanged. Human-readable descriptions are localized in the audit UI and new certificate. No new export format or endpoint.
- Update PDF text extraction and correction regression assertions and add pt-BR accented heading/event checks. Tests authored/updated but not executed; no PDF rendering, live acceptance, CI dispatch or verification ref movement in this batch. Existing certificates' hashes and the audit chain must be covered by final regression evidence; M1 remains open for setup, updates, public pages, residual errors and complete inventory acceptance. No dependencies or migrations.

## 2026-11-27 — M1-J setup, updates and public interface

- Localize initial administrator setup, account claim, missing database/migrations guidance, configuration-token instructions, email domain fields and known setup validation errors at the presentation boundary. Preserve setup API and error contracts, env names, token checks, first-admin transaction, password constraints, configuration behavior and routes.
- Localize software update controls and guidance while retaining upstream release notes and workflow names. Localize hosted landing page, contact form, download renewal, not-found and authenticated error/loading screens. Public landing copy distinguishes software licensing from hosting/provider costs, standard signing from Part 11, and deployment security requirements from blanket assurances. Contact prompt discourages sending private signing links or passwords. No legal document text modified pending M2.
- Update initial setup browser selectors and add expired-download and missing-page regression coverage; tests authored but not executed. Remaining raw server/provider messages and inventory review still open. No dependency, schema, CI workflow changes or verification ref movement. No gate promoted to passed.
