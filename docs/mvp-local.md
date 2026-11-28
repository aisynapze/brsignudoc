# BRSignuDoc — MVP demonstration (local only)

Scope: existing electronic signature workflow (not an ICP-Brasil qualified signature). Use synthetic documents and test email addresses. No live WhatsApp, real certificate custody, legal approval or official validation is implied.

## Start on Linux (Bun 1.4.5 and Docker Compose)

From the implementation branch, in a dedicated local checkout:

```sh
git fetch origin
git switch implement/brsignudoc-brazil-v1
git pull --ff-only
bun install --frozen-lockfile
test -e .env || cp .env.example .env
bun run db:start
bun run dev -- --hostname 127.0.0.1
```

Do not reset an existing database. Open http://localhost:3000; complete setup if necessary. Keep this capture-only demo on loopback, not a public deployment. Use a strong unique setup token and Better Auth secret in the local .env before initial setup; never commit .env. Existing values must be preserved if already configured. If another app owns port 3000/5432, resolve that before starting.

## Demonstrate the core flow

1. Sign in as the administrator; choose Novo envelope and upload a small unlocked PDF.
2. Enter a test signer name/email, place a signature field, wait for Salvo, advance to review.
3. Select simple electronic signature if a choice is offered. Read and accept the permitted-use disclosure; send.
4. With EMAIL_DRIVER=capture, no live mail is sent. Open the newest invitation in .data/outbox locally and use its signing URL in a separate private browser window. Treat the URL as a credential; do not paste it into logs, chat or presentation slides.
5. Accept consent, apply typed signature, explicitly finalize. Return to the sender dashboard, refresh, download signed PDF and audit certificate.
6. If an action is not confirmed, inspect the existing envelope before repeating it.

If real mail is necessary, configure a verified Resend sender/domain and actual credentials using the self-hosting guide; do not expose a capture-only demo publicly. Production release remains gated on the canonical acceptance ledger.

## Verify only the MVP

The focused CI specialist executes `e2e/mvp-signing.browser.ts` against disposable PostgreSQL and captured mail. A green result is necessary evidence for this path, not a full release certification. Do not run the disposable test against any real data.

### Actual browser screenshots

The dedicated MVP CI job captures up to 13 real desktop/mobile UI screenshots as it progresses. Download `brsignudoc-mvp-screenshots` from the run's Artifacts section. Screenshots reached before a subsequent test failure are retained for three days. Synthetic fixture data only; no outbox, token URLs, traces, or PDFs are uploaded. A screenshot is not evidence of the full transaction passing.

## Local MVP acceptance — 2026-11-28

- Verified application SHA: `97b7b93d62f5e604562b0bb5c556ed4e830e958d`.
- [CI #22](https://github.com/aisynapze/brsignudoc/actions/runs/46142412199), job 140971064623: successful; actual browser test 1/1 passed (5.7 minutes), marker `MVP_UPLOAD_TO_SIGNED_PDF_OK`.
- Real authenticated sender, PDF upload, recipient write, field save, review and send; captured invitation opened in independent mobile Chromium context; consent, typed signature and finalization; owner-facing signed PDF and evidence download controls; HTTP 200 application/pdf, valid PDF header and parsed page count; completed dashboard.
- [Actual screenshot artifact](https://github.com/aisynapze/brsignudoc/actions/runs/46142412199/artifacts/15261977343): 13 PNGs, all captured, SHA-256 `9f56441a4252797a98fcda4323a23ed47de092e5496a0500121978f8b61ef05d`; expires 2026-12-01. Desktop 1440x900 (9), mobile 390x844 (4). Artifact downloaded and visually inspected: actual completion page and owner download controls visible. Legacy English consent/disclosure and signature-dialog description, zoom Fit and dev indicator remain visible; localization/visual parity are not certified. No alteration of versioned consent or evidence.
- Scope is local synthetic MVP, Next dev, disposable PG17, captured email (not external delivery), simple electronic signing. No production build, HTTPS, live email, ICP-Brasil/PSC/A1, WhatsApp, D02 approval, independent or final release gates certified. Canonical 34 gates remain open. Do not equate this result with production release.

For today's demonstration, use the verified application snapshot above (or its documentation-only descendant). The test passed with captured mail; an actual inbox requires configured live email. Use a separate synthetic local database and stable secrets, and do not reset your existing installation. Keep the dev server bound to loopback. Cold compilation in development may make first navigation slower than later visits. Do not repeat an already confirmed mutation.
