# BRSignuDoc — Brazilian release preflight and operational limits

**Status: staging only; not approved for the complete Brazilian release.**
This document is an operational checklist, not legal advice or a declaration
of LGPD compliance or ICP-Brasil certification.

## 1. Current capability boundaries

| Capability                                    | Current implementation                                                | Production boundary                                                      |
| --------------------------------------------- | --------------------------------------------------------------------- | ------------------------------------------------------------------------ |
| Existing email/simple signing                 | Existing application behavior retained                                | Use only for approved document categories and legal scope                |
| Existing eIDAS advanced/qualified and Part 11 | Legacy contracts retained                                             | Do not present these as ICP-Brasil                                       |
| Brazilian legal profile                       | Versioned draft, disclosure snapshots and approval digest             | Legal owner must approve the actual version and scope                    |
| Accredited remote PSC                         | Explicit policy/method boundary                                       | Actual provider contract and approved trust/identity validation missing  |
| Local A1                                      | Browser worker, synthetic transaction/receipt and validation fixtures | No production A1 API mounted; full trust and official validation missing |
| WhatsApp invitations and receipts             | Optional secondary channel, durable correlation, synthetic tests      | No configured production runtime or webhook route; D06 approval missing  |

An HTTP 2xx provider response means acceptance, not actual delivery.
Delivery/read receipts do not establish recipient identity, consent or signing.
Neither a matching PDF hash nor an installation seal establishes ICP qualification.

## 2. Installation checklist

1. Use Bun 1.4.5 (Node 24 for existing test tools) and supported PostgreSQL; ensure the application and migrations
   target the intended same database. Keep application credentials separate
   from deployment/migration credentials where supported.
2. Use a stable explicit `BETTER_AUTH_SECRET` of at least 32 characters and a
   strong `SETUP_TOKEN` before exposing setup. Store secrets in the deployment
   secret store; never commit them. Set public HTTPS `APP_URL` and matching
   `BETTER_AUTH_URL`. Review TLS/ingress and forwarded-host handling.
3. Configure persistent storage (local mounted directory or existing Blob
   integration). Verify a synthetic PDF upload, download and restore, not just
   presence of a setting. Do not expose the local storage directory.
4. Configure real email (Resend credentials, verified sender domain,
   support/contact address). Capture mode is local testing only. Exercise
   invitations, access codes and reminder acceptance using authorized recipients.
5. Apply approved retention policy, scope data export/erasure, record controller
   and operator roles, processing purpose, transfers, incident contact and
   legal basis. The administrator's draft is not approval. Review backup
   retention, restoration and erasure reconciliation separately.
6. Set scheduler authentication and verify retention/backup schedules.
   Keep a tested off-installation backup and record its restore procedure.
7. Review Settings → Sistema → Prontidão da instalação, or run:

   ```sh
   bun run release:readiness
   ```

   The JSON CLI reads the configured DB and emits statuses/counts only. Exit
   code 2 is expected while full Brazilian release is blocked (also used for
   diagnostic failure); never treat the CLI as a live provider probe.
   "Configurado" means the configuration check passed, not that the service
   or compliance claim was externally verified. The diagnostic never changes
   data or activates features. It is not a public health endpoint.

## 3. Upgrade procedure

- Identify and record the exact source SHA, installed version, current schema
  migration ledger and backup identifier. Keep deployment-specific secret
  values out of the report.
- Rehearse on a disposable copy without customer data where possible. Restore
  only after completing the privacy reconciliation review in
  [backup-and-restore.md](backup-and-restore.md).
- Stop new sends for the upgrade window; allow approved in-flight operations
  to finish or explicitly revoke them under the existing procedure.
- Run `bun run db:migrate` against the intended database and verify the
  migration ledger. Do not edit historical migrations. The migration
  runner is additive/idempotent and applies each file transactionally.
- Check the read-only readiness panel: no missing/unexpected migrations.
  Verify existing simple/legacy provider envelopes, audit chains, consent
  history, existing PDF artifacts, drafts and one-use links.
- Repeat the migration command: no additional migration should apply.
- Run the focused preflight test against disposable PostgreSQL 17, never the
  live database:

  ```sh
  # E2E_DATABASE_URL must target an e2e-named disposable database.
  node --disable-warning=MODULE_TYPELESS_PACKAGE_JSON --test src/lib/installation-readiness.test.ts
  node --disable-warning=MODULE_TYPELESS_PACKAGE_JSON --test src/lib/release-migrations.dbtest.ts
  ```

  The upgrade regression requires temporary database creation/drop permission
  on the test instance. It compares fresh and upgraded catalogs and injects a
  failing migration to check rollback and ledger atomicity.

## 4. Rollback and stop conditions

Do not blindly down-migrate a database with active provider sessions, new
policy values, disclosure snapshots, WhatsApp receipts or template drafts.
An older binary may misclassify records or ignore safety constraints.
A successful transaction rollback test does not certify binary downgrade.

- Pause new sends and review all active sessions before rolling back code.
- Independently keep new ICP methods and WhatsApp sends disabled. Preserve
  historical PDF and receipt evidence; do not rewrite audit entries.
- A future approved WhatsApp deployment should preserve authenticated receipt
  processing for outstanding attempts as appropriate to the approved retention
  contract; never replay ambiguous sends automatically.
- Restore only using a reviewed backup, with privacy exclusions and explicit
  invalidation of restored credentials/session links. Never overwrite newer
  signing artifacts blindly. Verify restored hashes and audit chains.
- If a migration fails, inspect the specific migration and ledger, restore
  service only after reconciliation. Never mark a failed migration applied.
- Stop release on unexplained schema drift, missing external approval,
  unsupported certificate/identity rules, or any unverified security boundary.

## 5. External acceptance before activation

For PSC and A1, record the official policy version/OID/digest, approved trust
bundle/version, identity-binding rules, certificate types, timestamp
requirements and approved document scope. Use authorized synthetic documents
and authorized certificates. Verify the final PDF with ITI VALIDAR, including

> 1 sequential signature and tampered negative. Never upload customer PDFs
> or retain real P12 files/passwords in CI or logs. Confirm actual supported
> browser/device matrix, HTTPS, worker/CSP and telemetry boundary.

For WhatsApp, obtain D06 privacy/provider approval, approved pt_BR templates,
approved sender attestations and opt-out procedure, authorized WABA/number,
verified webhook subscription, secret rotation and retention bounds. With
an authorized test recipient, prove real accepted/sent/delivered/read events,
same email/WhatsApp link, signing state independence, correction and opt-out.
Keep only sanitized evidence. No environment variable alone activates the
current dormant runtime.

Record exact SHA and test/approval references in plans/GATES.md and WORKLOG.md.
Full final static/build/unit/database/browser checks and independent review are
required at release, after these external gates pass.

## 6. P2 deployment acceptance (operator-run)

For a self-hosted installation, use the existing supported deployment model. Do not change a running production database or expose setup before approval. Set `NODE_ENV=production`, matching public HTTPS origins, explicit strong secrets, actual database credentials and Resend verified sender/support addresses. Create an absolute private persistent storage directory owned by the service account; do not mount it under the web root. Keep the reverse proxy as the only public ingress; bind the app to loopback when the proxy is on the same host. Run as a non-root service account. Use `bun install --frozen-lockfile`, `bun run db:migrate`, `bun run build`, `bun run start --hostname 127.0.0.1 --port 3000` (adjust bind only for the intended topology). The readiness report's configurationReadiness field is not deployment or legal certification. Full Brazilian release remains blocked.

Run explicitly as the application user with the deployment environment loaded:

```sh
bun run release:readiness
bun run release:probe -- --https
bun run release:probe -- --local-storage # local driver only
```

The HTTPS probe checks two fixed anonymous routes using TLS verification, refuses redirects and validates HSTS, content type, CSP framing and referrer policy. It does not prove public reachability from an external device. Run from an independent network, then open an actual synthetic invitation on the authorized phone. The local storage probe uses a fresh scratch directory, verifies bytes and metadata after reopening the driver, and removes its own files. It does not prove volume persistence after host restart, file authorization or backup recovery. For Blob, use the existing documented private-storage acceptance instead. Reports contain only check names and outcomes; never capture tokens or full URLs.

Record P2.01–P2.07 in the restricted operational ledger: exact SHA and timestamp, actual environment owner, external HTTPS device check, actual invitation and completed-document email receipt (not capture or provider acceptance alone), authenticated download hash before/after service restart, unauthorized download denial, backup identifier and isolated restore comparison, signed D02 approval digest and final CI. Never record signing links, email credentials, raw personal data or real private keys. For local storage backup/recovery, follow the separate operator procedure in backup-and-restore.md. No probe or environment flag substitutes for approval or activates ICP/WhatsApp.
