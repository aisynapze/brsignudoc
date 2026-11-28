# BRSignuDoc implementation TODO

Canonical authority: [specification](001-brazilian-signing-platform.md) and [gates](GATES.md). All 34 gates remain unchecked.

| Task | Outcome | Gate | Dependency | Status |
|---|---|---|---|---|
| M0-01 | Pin HEAD and compare source baseline | B01 | None | Source comparison complete |
| M0-02 | Repair fork deployment links and tests | B02 | M0-01 | 589/589 units passed on baseline run |
| M0-03 | Review ledger and run Unlazy status | B01–B05 | Pinned skill and checkout | Pending |
| M0-04 | Trusted runner and isolated workflow | B01 | Owner authorization | Verified alphalap runner 2 |
| M0-05 | Format, typecheck, lint, unit suite | B02 | M0-02–04 | All except formatting passed; integrated CI pending |
| M0-06 | Build and dependency traces | B03 | M0-05 | Passed on baseline run; formal evidence pending |
| M0-07 | Disposable PostgreSQL 17 | B04 | M0-04 | Self-hosted pass (baseline run 46054019329) |
| M0-08 | Chromium E2E and exact-head evidence | B01, B05 | M0-04 | Self-hosted pass (baseline run 46054019329) |
| M1 | Complete localization | L01–L03 | M0 | In progress: auth/shared chrome/dashboard/hash verification/sender wizard/detail/templates/bulk-send UI implemented; admin settings and recipient signing UI implemented in part; email templates implemented; PDF certificate presentation implemented, audit CSV compatibility retained; setup/update/landing/contact/download/error UI implemented; residual localization inventory, legal pages and acceptance pending |
| M2 | Legal adaptation | J01–J03 | M1 | In progress; send-time disclosure snapshot and exact consent evidence implemented; Brazilian draft snapshot available for review but inactive; Portuguese factual signer-privacy fallback and independent ITI link implemented; legal review package and focused verify E2E authored; admin legal profile and versioned acknowledgment, factual public pages and scoped export/erasure safeguards implemented; approved policy activation, legal-owner review, additional historical evidence review and runtime acceptance pending |
| M3 | Remote PSC and local A1 | I01–I10 | M2, policy/provider | In progress: explicit signature policy persistence and API selection, fail-closed qualification, canonical RSA/SHA-256 CMS primitives, A1 worker/contract and synthetic tests; token-bound staging start/claim/validate/cancel and real PDF revision integration implemented; final signing commit, live routes/UI, browser feasibility, approved policy, PKIX/revocation/identity/ACT adapter, PSC and final PDF acceptance pending |
| M4 | WhatsApp invitations and receipts | W01–W09 | M1, M2 privacy decisions | Staging backend and owner status UI implemented: additive schema, explicit permission repository, fixed-origin template transport, post-email bridge, durable receipt handoff, scoped export, cleanup/restore; sender editor/review/correction and post-email lifecycle callsites wired with production runtime hard-disabled; audit outcome mapping and regression tests added; public webhook mount and production activation blocked on D06/template/retention approval; verification requested |
| M5 | Integrated release | R01–R04 | M0–M4 | Pending |

## M2-01–09 — implementation and acceptance separation

| ID | Implemented source scope | Outstanding acceptance |
|---|---|---|
| M2-01 | Portuguese factual public pages, editable draft starter, approved literal terms/privacy rendering, contact/accessibility | Approved wording and browser run |
| M2-02 | Persistent operator/controller profile, concurrent save protection, admin UI | Real identities and DB run |
| M2-03 | Privacy email configuration and approved public contact | Real channel and owner review |
| M2-04 | Exact permitted-use version on single/bulk/API sends when pinned | D02 approval and integration tests |
| M2-05 | Versioned Brazilian snapshot, digest-bound acceptance and replay safety | D02 pin, PostgreSQL/browser tests |
| M2-06 | Versioned custom-disclosure/admin draft acknowledgment and audit fingerprints | Real DB audit rollback and browser tests |
| M2-07 | Explicit email attribution; correction metadata isolation | Historical/ambiguous attribution review |
| M2-08 | POST export, repeatable read, scoped metadata and participant field allowlist | DB/HTTP/browser acceptance |
| M2-09 | Separate legal review, protected records, locked eligibility and durable file cleanup | Legal retention decisions and DB/browser acceptance |

D02/J01–J03 remain open. No production approval, no qualified-signature certification, and no full CI verification claimed.

## M2-10–14 — privacy operations and acceptance

| ID | Implemented scope | Remaining gate |
|---|---|---|
| M2-10 | Reviewed restore manifest, protected-envelope exclusions, referenced-file allowlist, credential/retry invalidation, isolated recovery procedure | Disposable restore drill; independent register reconciliation |
| M2-11 | Structured provider/transfer inventory, approval fingerprint and approved public rendering | Actual deployment inventory, transfer mechanisms and D02 approval |
| M2-12 | Incident contact, Portuguese RCIS procedure and restricted record template | Named owner, approved procedures and tabletop |
| M2-13 | Admin real-route browser coverage, draft non-publication, denied requests and rights UI, stale sender version and synthetic Brazilian signer digest acceptance, existing legacy consent/verification browser paths | Execute browser acceptance; approved Brazilian release remains inactive |
| M2-14 | Real PostgreSQL restore exclusion and protected rollback fixtures, recipient correction export/erasure fixture, existing consent/profile negative tests | Execute disposable PostgreSQL cases; J02 remains open |

## Stabilization and M1 inventory checker

- CI #5 source blockers repaired in stabilization batch; exact-head execution pending.
- L01 checker authored, inventory refreshed with newly introduced source paths. Pending reviews intentionally block the success marker. No localization gate promoted.

- #135 PDF thumbnail navigation implemented; run focused desktop/mobile browser regression and compare rendered UI before closing redesign acceptance.

- #135 alignment, distribution and drag snapping implemented; focused unit and desktop/mobile acceptance pending.

- #135 dashboard bulk actions implemented; execute focused unit/browser regression and review visual parity.

- #136 verified completion receipt implemented for normal and embedded signing. Focused spent-link PostgreSQL and browser acceptance pending; rich identity/timestamp details intentionally not exposed through spent links.

- #137 setup wizard implemented; run focused setup helper and initial setup browser acceptance.

- #137 authentication interaction and presentation updates implemented; browser verification and full visual parity pending.

- #137 registration invitation source implemented; run focused policy, admin/negative route, capture-email and browser acceptance.

- #135 precision inspector and contextual duplicate controls implemented; run focused browser acceptance for geometry, history, keyboard and radio group duplication.

- #133 shared search input adapted to three real consumers; focused browser/accessibility acceptance pending.

- #138 composer editing controls expanded; focused link and browser/PDF acceptance pending.

- #135 compact desktop tool dock, internal drag/drop and keyboard-centered placement implemented; browser acceptance pending. Composer URI annotations remain outside this source batch; do not claim clickable PDF links.

- M3 staging session binding and final-lock trust freshness implemented; focused unit/DB tests and approved final PDF contract remain pending.

- Run focused local-a1 job on verify/brsignudoc-a1; worker fixture is protocol-only, actual browser worker/CSP gate remains pending.

- M3 structural pinned chain preflight implemented and locally tested. Full reviewed PKIX, identity, certificate-policy and revocation evidence remain required.

- M3 offline strict issuer revocation evidence staging check authored; targeted synthetic PKI execution and full PKIX/policy review remain pending.

- M3 narrow certificate constraints source implemented; run synthetic tests, review actual certificate profile and full PKIX requirements before using result as trusted validation.

- M3 final-artifact exact-revision validation helper and negative synthetic tests authored; approved finalization policy, trusted per-signer reports, and transactional handoff pending.

- M3 real signing transaction reuse with exact PDF mode implemented for disposable synthetic tests; complete session handoff and test it.

- M3 synthetic transaction handoff and final multi-signer revalidation implemented; verify new real PostgreSQL cases, typecheck, privacy/approved runtime prerequisites before promotion.

- Focused A1 transaction regression covers first and final signer failures, replay, concurrency, prior identity drift, synthetic-only guard and audit integrity. Actual run at new head required.

- M3 recipient local A1 bounded transport and two-phase controller implemented; integrate UI and exercise real browser fixture before production routes.

- M3 recipient A1 panel and guarded signing payload integration implemented. Actual worker browser bundle and privacy validation pending; public capability always unavailable until approval.

- Run isolated actual Chromium worker fixture and disabled-recipient payload test; production CSP, live route adapter, official policy and real certificate acceptance remain pending.

- M4 dispatch deduplication, ordering migration, restore sequence repair and receipt validation implemented; targeted DB and migration regression pending.

- M4 owner delivery timeline and refresh source implemented; focused owner isolation/ordering/privacy tests and visual acceptance pending.

- Run focused verify/brsignudoc-whatsapp once after implementation batch. Browser owner detail and real approved WABA delivery/read remain separate gates.

- M4 actual initial/next/correction/reminder delivery now requires explicit recipient email acceptance. Add lifecycle tests using real application services; no live activation.

- M4 application lifecycle synthetic integration cases authored against real PG and actual envelope/signing/reminder/correction services; execution pending.

- M4 owner actual-page browser suite authored; verify exact-head CI before promoting any W gates. Production WABA, templates and D06 remain blocked.

- M4 31 targeted tests passed at 4814241; owner browser loading fixed, re-execution pending.

- M5 installation readiness diagnostics (admin panel and CLI) and migration manifest implemented; focused tests, upgrade/rollback and operational docs pending.

- M5 real fresh/legacy upgrade, migration rollback, and administrator/non-admin browser diagnostic coverage authored. Execute focused release-preflight suite; external approvals and final full suite remain open.

- M5 operator documentation completed; run focused preflight. Final release remains blocked on D02/D04/D06, real provider validation, full exact-head verification and independent review.

- M1 settings/admin interactions improved; all 462 source paths inventoried, 447 unresolved source reviews. M5 migration/diagnostics passed at 1678f8b; browser RSC boundary fixed; focused actual settings/owner browser verification pending. No final gate promotion.

- Template multi-page preview, role filter/review, search/contact and bulk recovery implemented. Focused projection/body-limit/browser acceptance pending; no full localization or pixel-level parity claim.

- Browser stabilization: upload lifecycle, PDF.js canvas cleanup, team retry cancellation and owner refresh hydration hardened; focused template/settings/receipt browser checks now distinguish creation HTTP, durable callback and UI failures. Execute specialist verification at exact head. No production activation.

- Complete focused browser stabilization acceptance including failed template POST/retry, embedding reload/mutation serialization, Portuguese error contracts and receipt storage-to-UI projection.

- CI #14 passed 14 unit tests; post-commit draft navigation, owner receipt refresh and team add-member acceptance remain open. Updated source and added route-boundary/recovery checks; reverify after coherent follow-up batch.

- Composer clickable PDF URI annotations implemented, including safe imported links, page-local geometry and regression fixtures; verify actual export and final signing PDF preservation separately.

- Complete specialist verification of portal editor initialization, builder group movement/copy/undo, PDF geometry limits and URI retention through finalization/revision zero. CI #15 settings and owner receipt browser acceptance passed on prior HEAD; retain separate formal gates.

- Verify exact-wire bulk recovery after both lost and inconsistent success responses; template use path ownership/recipient input checks. Do not rerun unchanged settings/owner scenarios in the template specialist job.

- CI #16 composer browser and two PDF retention checks passed. Builder review transition remains open; verify canonical snapshot equality, queued undo save and explicit 503 retry against actual field API.

- Verify preview field index, required-only filter, durable rename, bounded PDF rendering/retry, exact saved placement receipt, and synthetic two-signer URI preservation. Official provider certification remains separate.

- Latest specialist scope: changed builder persistence, preview projection and render budget units; new synthetic cryptographic URI test; one actual template workflow with save retry, review, private PDF retry, rename and same-body bulk recovery. Preserve previous exact-head evidence, no full suite.

- First template field-write HTTP status and receipt shape must be established before declaring builder recovery. CI #17 cryptographic URI retention passed (synthetic, not official provider).

- Certify dashboard mixed-outcome deletion and exact confirmation; confirm no repeat of ambiguous mutation before refresh. Preserve owner/team access boundaries.

- Verify desktop/mobile direct field navigation, optional choices and radio grouping in actual signer session; run affected unit checks now, browser signer certification separately. #17 two-signature URI test passed; do not repeat unchanged crypto suite.

- Verify restored dashboard exports and actual dashboard/template browser workflows. Setup recovery destination and status classification unit coverage added; first-run browser acceptance remains open.

- Verify invitation confirmation and positional receipt against actual capture provider; verify login/signup hydration, setup reconciliation, and direct signer field focus with actual browser sessions. No production delivery claim.

- CI next: dashboard helper module, setup and invitation contract checks; actual first-run/auth, dashboard, template and signer browser scenarios. No full regression. First-run scenario depends on fresh disposable database and lexical file ordering before other fixture-admin tests.

- MVP priority: actual simple electronic upload → signer → field → review → send → consent/sign → signed PDF + certificate. Execute only dedicated smoke; retain remaining gates independently. No production provider activation or full release claim.

- MVP #20 confirms real upload and signer write. Preparation navigation remains unverified; next specialist checks actual preparation response and both signed-PDF and audit-certificate UI downloads. No bypass or manual fixture substitution in transaction.

- MVP #21 upload confirmed, navigation not certified. Next smoke includes progressive actual screenshot artifact and correct signed/evidence route parameters; no mock substitution and no repeated units.


## MVP core path — PASS (CI #22)

- [x] Actual upload-to-signed-PDF and certificate UI transaction at application SHA `97b7b93d62f5e604562b0bb5c556ed4e830e958d`.
- [x] 13 actual desktop/mobile screenshots captured and reviewed.
- [ ] Local operator demonstration on intended machine; confirm setup/storage, use synthetic PDF and capture email.
- [ ] Brazilian localization review: legacy consent English, signature modal description and Fit label. Preserve exact versioned legal disclosure; approved Portuguese legal version requires D02. No gate promotion.
- [ ] Production deployment and external service acceptance remain independent; do not repeat green MVP for documentation-only changes.

- M1 signer localization: new sends use distinct pt-BR legacy snapshot version (not D02 activation); consent statement and signature dialog, zoom and verification errors localized; historical/custom literal text preserved. New focused tests and actual MVP screenshot checks pending; full inventory remains open.

- Remaining M1: source reviews still open, including email status/provider and other error branches, admin settings, downloaded evidence wording and hosted historical legal pages. New policy/Part11/audit-PDF changes await focused verification. Keep approved D02 separate; no claim of full localization.

- [ ] PR #279 G1–G6 exact-head focused acceptance: PDF, API, keyboard tabs/dialog, embedded lifecycle, credentials/provider callbacks and privacy. Do not certify until executed.

- [ ] Bun 1.4.5 runtime: migrate CI setup, review and commit generated Bun lock, verify migrations, production build and real MVP on Bun. Preserve existing Node test contracts and external release gates.

## P0 MVP delivery

- [x] P0.01 Verify hydration-safe cancellation dialog with Enter/Space, Escape and focus restoration; no cancellation mutation on dismissal.
- [x] P0.02 Focused PR 279 PostgreSQL acceptance.
- [x] P0.03 Actual upload-to-signed-PDF on Bun production runtime.
- [x] P0.04 Bun production build and function traces; review and commit migrated lockfile.
- [x] P0.05 Complete 13-screen synthetic desktop/mobile capture.
- [x] P0.06 Merge verified candidate only after exact-head evidence; no production legal/provider approval implied.

## P1 application experience

- [ ] P1.01 Complete full pt-BR inventory and final localization checker; reviewed presentation subset, historical/API contracts retained.
- [x] P1.02 Settings/admin actual setup, invitations, teams, embedding and sessions acceptance.
- [x] P1.03 Actual template create/edit/reuse and real bulk send, lost response + idempotent replay acceptance.
- [x] P1.04 Actual dashboard mixed-outcome recovery and embedded reminder exclusion.
- [x] P1.05 Mobile field navigation and authorized iframe sign/receipt, denied origin and no invitation.
- [x] P1.06 Nine synthetic screenshots and manual visual-fidelity review. No screenshots as proxy for successful transactions.

- P0/P1 CI #27 evidence: P0 transaction and DB green at 468cd5d; 07 capture needs rerender, lock import and exact candidate proof outstanding. P1 5/7 browser scenarios passed, mobile settings overflow and embedded locator fixed in source; verify on candidate. Full localization inventory and visual inspection remain open.

- [x] Import verified Bun lock bytes from CI #26 and enforce mandatory frozen installs (exact candidate verification still pending).

- [ ] Verify mobile template title reading width and capture top of template detail (CI #27 visual defect fixed in source).

- CI #29 functional evidence: P0 production signing 7/7 and P1 browser 7/7 passed at cec70e5. Nine P1 images reviewed; mobile layout and title fixed. Initial dashboard capture requires rendering wait (implemented). Latest localization changes and new save-as-template lost-response scenario await final candidate verification; no claim of full localization or exact-head closure yet.

## P2 — Production deployment

- [ ] P2.01 Production environment and installation readiness (no live environment supplied).
- [ ] P2.02 HTTPS/public signing links, real external device and origin acceptance.
- [ ] P2.03 Real email invitation and completion delivery with approved test recipients.
- [ ] P2.04 Persistent private storage, restart and unauthorized-download checks.
- [ ] P2.05 Isolated recovery exercise with actual deployment backup, privacy reconciliation and hash evidence.
- [ ] P2.06 D02 legal-owner approval of exact digest, operator/controller, transfer and retention scope.
- [ ] P2.07 Final exact-HEAD release regression and independent review.

- Historical closure evidence for P0/P1 functional substeps: CI #31 at 12ff8db, P0/P1 browser and database green, screenshots captured (CI #29 visually inspected; #31 corrected initial dashboard wait). P0.06 refers to the merged cec70e5 baseline, not the latest candidate. P1.01 remains open. P2 exact candidate revalidation pending; do not treat historical checks as new-head evidence.

- [x] P2 disposable independent database/filesystem backup and restore (CI #34, 19/19), including negative hash, privacy and access cases. Production backup rehearsal remains open under P2.05.
- [x] P2 static CI recovery (#37: format/typecheck/lint green); browser-only exact-application-tree candidate #38 underway. P2.07 and live gates remain open.
