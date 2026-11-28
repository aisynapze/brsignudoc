# BRSignuDoc Brazilian release — acceptance ledger

Baseline SHA: `0fb28ec5781f7c2cd7891f0a8d203c2ebf5df21f`. Authority: `plans/001-brazilian-signing-platform.md`. All gates pending; paths relative to repository root (`--cwd <repo>`). Planned scripts/tests do not exist at baseline. Review actual CHECK commands, referenced scripts, environment and fixtures before approval. Use disposable PostgreSQL via E2E_DATABASE_URL, Node 24, npm ci, Poppler pdfsig and Playwright Chromium. New scripts must prove the English gate, exit nonzero on a negative control, and emit the specified success marker only after all checks. No external calls by automated tests unless explicitly approved. Use unlazy --status, inspected --approve and --reverify; manual evidence only for gates without CHECK. No unchecked live gate can be marked complete by mocks. Record exact SHA, sanitized run link and evidence per milestone.

## M0 — Baseline

- [ ] B01: Exact baseline and source drift reviewed, disposable environment provisioned and fork CI linked to exact HEAD.
  EVIDENCE: pending
- [ ] B02: Static checks and unit suite pass.
  CHECK: npm run typecheck && npm run lint && npm test
  EXPECT: /^(?:#|ℹ) fail 0\r?$/m
  EVIDENCE: pending
- [ ] B03: Production build and function dependency traces pass.
  CHECK: npm run build && node --disable-warning=MODULE_TYPELESS_PACKAGE_JSON scripts/check-function-traces.ts && node -e "console.log('BR_BUILD_AND_TRACES_OK')"
  EXPECT: BR_BUILD_AND_TRACES_OK
  EVIDENCE: pending
- [ ] B04: Real disposable PostgreSQL integration tests pass.
  CHECK: npm run test:db
  EXPECT: /^(?:#|ℹ) fail 0\r?$/m
  EVIDENCE: pending
- [ ] B05: Existing Chromium E2E passes.
  CHECK: npm run test:e2e
  EXPECT: /[1-9][0-9]* passed/
  EVIDENCE: pending

## M1 — Localization

- [ ] L01: Complete source inventory and localized artifacts pass checks; intentional historical/technical exceptions documented, negative control fails.
  CHECK: node scripts/check-br-localization.mjs
  EXPECT: BR_LOCALIZATION_OK
  EVIDENCE: pending
- [ ] L02: Locale formatting and existing unit regressions pass.
  CHECK: npm test
  EXPECT: /^(?:#|ℹ) fail 0\r?$/m
  EVIDENCE: pending
- [ ] L03: Portuguese desktop/mobile workflows, accessibility labels, emails and PDF output verified by focused E2E.
  CHECK: npx playwright test e2e/br-localization.spec.ts
  EXPECT: /[1-9][0-9]* passed/
  EVIDENCE: pending

## M2 — Legal

- [ ] J01: Legal/privacy owner approves actual Portuguese legal text, signature scope, disclosure versions, retention, transfer and WhatsApp permission procedure.
  EVIDENCE: pending
- [ ] J02: Legacy/new consent snapshots, scoped data rights and verification semantics pass real DB and unit tests.
  CHECK: npm test && npm run test:db
  EXPECT: /^(?:#|ℹ) fail 0\r?$/m
  EVIDENCE: pending
- [ ] J03: Legal/consent/verify UI acceptance passes.
  CHECK: npx playwright test e2e/br-legal.spec.ts
  EXPECT: /[1-9][0-9]* passed/
  EVIDENCE: pending

## M3 — ICP-Brasil (remote + local A1)

- [ ] I01: Owner approves accredited PSC, actual API/identity binding for both methods, current official policy version/OID/hash/root bundle, allowed document scope and timestamp requirements.
  EVIDENCE: pending
- [ ] I02: Policy/CMS/path/revocation/identity/timestamp negative fixtures and old eIDAS/simple tests pass.
  CHECK: npm test
  EXPECT: /^(?:#|ℹ) fail 0\r?$/m
  EVIDENCE: pending
- [ ] I03: ICP DB tests prove session, rollback, no false completion, prior PDF signatures, and migration compatibility.
  CHECK: npm run test:db
  EXPECT: /^(?:#|ℹ) fail 0\r?$/m
  EVIDENCE: pending
- [ ] I04: Browser/provider stand-in acceptance passes, including cancel and invalid provider response.
  CHECK: npx playwright test e2e/br-icp-signing.spec.ts
  EXPECT: /[1-9][0-9]* passed/
  EVIDENCE: pending
- [ ] I05: Authorized real PSC and ITI VALIDAR evidence for final synthetic PDF, multiple sequential signatures, tampered negative and applicable timestamp profile; no mock substitution.
  EVIDENCE: pending

- [ ] I06: Browser-local A1 feasibility and supported certificate/browser scope established using real authorized certificate and synthetic fixtures; no server key custody or unapproved dependency.
  EVIDENCE: pending
- [ ] I07: Local A1 cryptographic and input tests pass (wrong password, malformed P12, unsupported key, invalid digest/signature, policy and trust checks).
  CHECK: node --disable-warning=MODULE_TYPELESS_PACKAGE_JSON --test src/lib/services/local-a1.test.ts src/lib/services/icp-brasil-policy.test.ts
  EXPECT: /^(?:#|ℹ) fail 0\r?$/m
  EVIDENCE: pending
- [ ] I08: Real DB local session tests prove token/method binding, expiry, replay, failure cleanup, sequential signature preservation and no false completion.
  CHECK: node --disable-warning=MODULE_TYPELESS_PACKAGE_JSON --test --test-concurrency=1 src/lib/local-a1-signing.dbtest.ts
  EXPECT: /^(?:#|ℹ) fail 0\r?$/m
  EVIDENCE: pending
- [ ] I09: Local A1 browser workflow and instrumented private-key/password non-transfer tests pass (positive and negative controls), including WhatsApp entry path and no remote-method bypass.
  CHECK: npx playwright test e2e/br-local-a1.spec.ts
  EXPECT: /[1-9][0-9]* passed/
  EVIDENCE: pending
- [ ] I10: Real authorized local A1 final synthetic PDF verified with ITI VALIDAR, two sequential signatures preserved, tampered negative and approved timestamp profile; no mock substitution, real certificate secrets never recorded.
  EVIDENCE: pending

## M4 — WhatsApp (optional channel + verified receipts)

- [ ] W01: Approved additional-channel scope recorded; WABA credentials/config and verified webhook subscription ready, approved pt_BR templates and recipient permission/opt-out procedure reviewed.
  EVIDENCE: pending
- [ ] W02: Transport, config, template contract, phone validation and sanitized failure tests pass.
  CHECK: npm test
  EXPECT: /^(?:#|ℹ) fail 0\r?$/m
  EVIDENCE: pending
- [ ] W03: Real DB tests cover initial/next/correction/reminder, opt-in, stale links, audit, access, privacy and no regression to email/embedded.
  CHECK: npm run test:db
  EXPECT: /^(?:#|ℹ) fail 0\r?$/m
  EVIDENCE: pending
- [ ] W04: Sender and mobile signer flow, actual same-token test using fake transport, channel status, qualified route independence and failure behavior pass E2E.
  CHECK: npx playwright test e2e/br-whatsapp.spec.ts
  EXPECT: /[1-9][0-9]* passed/
  EVIDENCE: pending
- [ ] W05: Authorized real Meta test recipient receives approved template on device, opens actual HTTPS link, signs synthetic document; opt-out and stale-link negative verified; sanitized evidence.
  EVIDENCE: pending

- [ ] W06: Webhook challenge, raw-body HMAC, account/phone binding, malformed/oversize and ignored inbound status tests pass.
  CHECK: node --disable-warning=MODULE_TYPELESS_PACKAGE_JSON --test src/lib/services/whatsapp-receipts.test.ts
  EXPECT: /^(?:#|ℹ) fail 0\r?$/m
  EVIDENCE: pending
- [ ] W07: Real DB receipt correlation tests pass: duplicate, reordered, early, wrong-account, stale attempt, correction, unknown, retry, privacy erasure and unchanged signing state.
  CHECK: node --disable-warning=MODULE_TYPELESS_PACKAGE_JSON --test --test-concurrency=1 src/lib/whatsapp-receipts.dbtest.ts
  EXPECT: /^(?:#|ℹ) fail 0\r?$/m
  EVIDENCE: pending
- [ ] W08: Sender UI correctly shows accepted/sent/delivered/read/failed/unknown from verified test callbacks, independently of email and signature status; authorization and stale attempts checked.
  CHECK: npx playwright test --config=playwright.whatsapp.config.ts
  EXPECT: /[1-9][0-9]* passed/
  EVIDENCE: pending
- [ ] W09: Actual signed Meta sent/delivered/read callbacks observed from authorized test device, matched to real message ID and UI; sanitized evidence and exact SHA, no simulated receipt as live proof.
  EVIDENCE: pending

## M5 — Release

- [ ] R01: Fresh and upgrade migrations, no changes to historical migrations, rollback behavior reviewed and independently tested on disposable DB.
  CHECK: node --disable-warning=MODULE_TYPELESS_PACKAGE_JSON --test src/lib/release-migrations.dbtest.ts
  EVIDENCE: CI #46092996766 at 1678f8b64734cceea726a5e999d95b1938ba9ed2 passed 3 diagnostic/manifest tests and 1 fresh/upgrade/rollback PostgreSQL regression. Independent review and final exact-head rerun pending.
- [ ] R02: Full final exact-HEAD static/build/unit suite passes.
  CHECK: npm run typecheck && npm run lint && npm test && npm run build && node --disable-warning=MODULE_TYPELESS_PACKAGE_JSON scripts/check-function-traces.ts
  EXPECT: /^(?:#|ℹ) fail 0\r?$/m
  EVIDENCE: pending
- [ ] R03: Final complete PostgreSQL and Playwright regression suites pass.
  CHECK: npm run test:db && npm run test:e2e
  EXPECT: /[1-9][0-9]* passed/
  EVIDENCE: pending
- [ ] R04: Independent review confirms exact SHA green CI, both remote and A1 real validation gates, actual Meta delivered/read gates, applicable external legal gates, evidence, approved decisions, source scope and no unapproved extra complexity; operational docs and release limits recorded.
  EVIDENCE: pending

## P2 — Disposable installation evidence (not production release approval)

- [x] P2 local recovery rehearsal: CI #34 at d5ee9c8d4e5e17d8d6473d04c719aab44ea744d1, 19/19 tests passed, including independent source/target PostgreSQL, real filesystem archive, exact hashes, privacy exclusions, revoked sessions, denied owner mismatch and same-size corruption rejection.
- [x] P2 static regression repairs: CI #37 at ef969bcac9901920047d2372afc5b29a96173069, format/typecheck/lint green. CI #38 candidate 7bcc8876e7904fc53f5a98967378ff63ffb1b66e differs only in .github/workflows/ci.yml.
- [x] Historical full unit and P0 PostgreSQL regression: formatting specialist #2 at runner-formatted tree 8b78b70, 772/772 unit tests; CI #35 at 9a36fca, 56/56 P0 database tests. These do not substitute for full exact-HEAD release regression.
- [ ] P2 production browser specialist CI #38 (46160161135): actual P0/P1/P2 transactions and security boundaries on the Bun production build. Record completed results before promotion.
- [ ] P2 live deployment acceptance: authorized public HTTPS endpoint and external device, actual invitation/completion email receipt, actual persistent volume restart, reviewed production backup recovery, D02 approval. No live provider/production credentials or authorized deployment target supplied. Default readiness CLI exits 2 while full Brazilian release remains blocked, even if basic configuration is configured; interpret configurationReadiness separately. Never mark R02/R03/R04 or external gates passed from partial synthetic evidence.
