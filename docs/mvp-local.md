# BRSignuDoc — MVP demonstration (local only)

Scope: existing electronic signature workflow (not an ICP-Brasil qualified signature). Use synthetic documents and test email addresses. No live WhatsApp, real certificate custody, legal approval or official validation is implied.

## Start on Linux (Node 24 and Docker Compose)

From the implementation branch, in a dedicated local checkout:

```sh
git fetch origin
git switch implement/brsignudoc-brazil-v1
git pull --ff-only
npm ci
test -e .env || cp .env.example .env
npm run db:start
npm run dev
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
