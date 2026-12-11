# Backup and restore

A SignuDoc install keeps its records in two places: the Postgres database (accounts, envelopes, audit trails, settings) and the Vercel Blob store (the PDFs, sealed copies and certificates). This page covers what protects each one, how to turn on SignuDoc's own daily backup, and how to restore from it.

## What you have without doing anything

- **Neon** keeps the database's history for a restore window and can restore it to a point in time, or branch from it, from the Neon console. The window is short on the free plan and longer on paid plans; see Neon's plan page for the current numbers. It protects against a bad change, not against losing the Neon project or account.
- **Vercel Blob** has no versions or recycle bin. A deleted file is gone.

So the daily backup is worth turning on for any install whose documents matter. It is optional, and you set it up by hand.

## Turn on the daily backup

The backup copies the install, once a day, to a second Blob store that you keep apart from the first.

1. **Make the backup store.** In Vercel, go to Storage, Create, Blob, and make a **private** store. Make it in a different Vercel team from the install if you can, so that losing the install's team, or an admin there, does not take the backup with it. Do not connect it to the install's project.
2. **Copy its read-write token.** In the new store, open its settings (or `.env.local` snippet) and copy `BLOB_READ_WRITE_TOKEN`. It starts with `vercel_blob_rw_`.
3. **Give it to the install.** In the install's Vercel project, under Settings, Environment Variables, add `BACKUP_BLOB_READ_WRITE_TOKEN` with that token, for Production. Mark it Sensitive.
4. **Set `CRON_SECRET`** too, if you have not already (any long random string), so only Vercel's own cron call can start a backup.
5. Deploy again.

From then on Vercel calls `/api/internal/backup` every day at 08:00 UTC (see `vercel.json`). Each run:

- writes the whole database, read as one consistent snapshot, to `database/<time>.ndjson.gz` in the backup store, and keeps `BACKUP_KEEP_DAYS` days of them (30 unless you set it, and never fewer than the newest three);
- copies every file that is new or changed since the last run to `files/<same path>`. A run copies for up to four minutes; a first backup of a large install may take a few days to catch up, and each later run only copies what changed;
- keeps the copy of a file that was deleted from the install (by the retention rules, for example) for `BACKUP_KEEP_DAYS` more days, then removes it, so the backup does not hold a document much longer than your retention rules allow.

To run one by hand (while cron jobs are paused, for example), call the same address with the secret: `curl -H "Authorization: Bearer $CRON_SECRET" https://<your install>/api/internal/backup`.

Each run writes a `backup_finished` line to the function logs (with the counts), or `backup_failure` if it failed. With a log drain, alert on those. The app refuses a token for its own store, because that backup would not survive what it is for.

**Cost.** The backup store holds about as much as the install's store, plus the database copies. On a Vercel Hobby account, a second store in the same account counts against the same free Blob storage, so it halves how much your install can hold for $0. A store in another team has its own allowance. Each copied file is one upload to the backup store.

**Check it works.** After the first run, open the backup store in Vercel and look for `database/` and `files/`. Every few months, do a test restore (below) into a throwaway Neon project, so you know the steps before you need them.

## Restore

A restore goes into a **new, empty** database and Blob store, never over a live install. You can then point the install at them, or deploy a new install on them.

You need a computer with Bun 1.4.5 and a copy of this repository at the same version as the install (or newer).

1. Make a new Neon database (a new Neon project, or a new branch with no data) and copy its connection string.
2. Make a new private Blob store for the restored files and copy its read-write token. Or, if the install's store still exists and only the database was lost, use `--skip-files` and skip this.
3. In the repository folder:

   ```sh
   bun install --frozen-lockfile
   export DATABASE_URL='postgres://…'               # the new, empty database
   export BLOB_READ_WRITE_TOKEN='vercel_blob_rw_…'   # the new Blob store
   export BACKUP_BLOB_READ_WRITE_TOKEN='vercel_blob_rw_…'
   bun run restore-backup --list                  # see which backups there are
   bun run restore-backup --backup database/<name> --privacy-review /secure/review.json
   ```

   `--backup database/<name>` restores an older one instead. The script applies the migrations, loads the database in one transaction (so a failed restore leaves nothing half done), then copies the files back to their own paths. It refuses a database that already has accounts in it, and a backup made by a newer SignuDoc than the copy you are running. If copying the files stops part way (a network error, or you stopped it), run `bun run restore-backup --files-only --backup database/<name> --privacy-review /secure/review.json` against the same isolated database to finish. It rechecks the reconciled file references; unreferenced files are not copied.

4. **Before any deployment**, complete the privacy reconciliation and release checklist below. Connect the new database and Blob store to the install's Vercel project (or a new one) in place of the old ones, keep `BETTER_AUTH_SECRET` the same as before, and deploy. Two-step sign-in keys are encrypted with that secret, and session cookies are signed with it; if it changes, everyone is signed out, and nobody who used two-step sign-in can finish signing in until their setup is cleared (see the note on two-step sign-in in [self-hosting](self-hosting.md#sign-in-security)).
5. Sign in, open a finished document, and check its audit trail and download.

What a restore brings back: the reviewed database snapshot (excluding reviewed eligible whole-envelope deletions), and referenced durable files available in the backup. File versions are not a point-in-time snapshot; verify original and signed hashes and audit chains before release. A document sent after the last backup is not in it. The hash chains in both audit trails come back exactly as they were, so they still verify.

What a restore does not bring back: anything that lets someone in. A backup holds sign-ins and links as they were when it was made, including ones that were signed out, used or replaced since, so the restore ends them all:

- Everyone signs in again, and password reset links and emailed codes from before the restore stop working.
- Every signing link stops working. For each envelope still out for signature, send a reminder from its page: that emails the signer a new link. The usual wait between reminders starts over with the restore, so you can send one at once. Embedded envelopes get no reminders: the app that shows them asks for a new link through the API's [embed-link endpoint](api.md#embedded-signing).
- A signature that was under way at a signing provider has to be started again.

API keys and recipient download tokens are invalidated; restored webhook endpoints are disabled and pending deliveries marked failed. Reissue only after review. Password hashes come back as they were at backup time; reset affected passwords or require resets before exposure. Reconcile post-backup revocations and recipient changes. If the restore follows a break-in, also change `BETTER_AUTH_SECRET` (everyone using two-step sign-in then sets it up again, see step 4).

## In a security review

- **Backup frequency:** daily, at 08:00 UTC.
- **Retention:** `BACKUP_KEEP_DAYS` (30 by default) for database copies and deleted files.
- **Location and access:** a private Vercel Blob store chosen by the deployer, ideally in another Vercel team. Only its read-write token can read it.
- **Encryption:** Vercel Blob encrypts stored data at rest (see Vercel's security documentation). The database copy holds the same data as the database, including password hashes and the encrypted two-step sign-in keys, so treat the backup store's token like the database password.
- **Restore testing:** the procedure above, run by the deployer on a schedule they choose.

## Brazilian privacy reconciliation (M2-10)

Restore only into a network-isolated database and private file store, with application ingress, scheduled jobs, mail and integrations disabled. The restore CLI requires an independent privacy/retention review manifest; keep the authoritative register outside the backup failure domain. Do not fabricate an empty manifest. Example shape (synthetic identifiers only):

```json
{
  "backupPath": "database/<exact-name>.ndjson.gz",
  "reviewedAt": "2026-11-27T00:00:00Z",
  "reference": "PRIV-REVIEW-001",
  "excludedEnvelopeIds": [],
  "excludedFileKeys": []
}
```

Use the exact selected backup path. The reference points to the restricted review register, not a person or email. Compare the register from snapshot time through recovery, including erased accounts, corrected recipients, withdrawn channel permissions, retention decisions, deleted files and webhook payloads. Whole-envelope exclusions are applied only to non-Part-11 terminal envelopes; a protected or active version aborts restore and requires a reviewed offline decision. Do not edit historical audit chains. Draft participant corrections, historical webhook payloads, account erasures, legal holds, backup expiry and post-backup retention decisions require manual reconciliation against the independent register; this manifest is not a complete automatic replay engine.

Before file copy, the CLI derives allowed keys from retained database references, excludes pending deletions and explicit excluded keys, rejects contradictory live references, orphan objects already in the target and missing required artifacts. Thumbnails and derived recipient certificates may require separate integrity checks. Neither copying nor a valid manifest certifies legal safety. Run `--skip-files` for isolated database-only recovery; use the same backup and review for `--files-only` after manual reconciliation. For `--skip-files` against an existing file store, independently check the store for excluded/unreferenced objects before release.

**Release checklist:** review register reconciled and signed by responsible owner; restored accounts and credentials reviewed; no erased data exposed; source/final PDF hashes, certificate files and audit chains checked; active recipients and WhatsApp permissions revalidated; outbound endpoints reviewed and re-enabled deliberately; backups and copies remain private with approved retention; incident/recovery record closed. The CLI does not deploy or activate the target. Keep it isolated until every item is approved.

## Self-hosted local filesystem recovery exercise

The automatic Blob backup job intentionally does not run against local storage. For a local install, the operator must provide an encrypted, access-restricted, separate backup destination for both PostgreSQL and the persistent storage directory (including metadata sidecars). Pause new writes and stop the application and scheduled jobs before taking the coordinated database and filesystem backup; record the SHA, migration versions and backup time without secrets. Use your PostgreSQL-supported backup procedure and retain files with their original keys, permissions and contents. Never copy into a live target or assume a disk copy covers PostgreSQL.

Restore only into an empty, isolated, non-public environment with outbound mail and scheduler disabled. Before making anything reachable, reconcile the independent privacy register, excluded envelopes and file keys, protected records and outstanding erasure requests. Use the existing privacy-review and credential invalidation semantics as acceptance requirements; an ordinary raw database restore does NOT invalidate sessions or links automatically. If these cannot be demonstrated, keep the restored environment offline and seek review. Compare exact stored PDF SHA-256, audit-chain verification, envelope state and authorized downloads before/after recovery; ensure excluded data and old sessions/tokens cannot be used. A synthetic disposable database or file-probe pass is not evidence of restoring the intended production backup. Document operator, duration, RPO/RTO observed and negative results; destroy the isolated test copy after review.

A privacy-reviewed file restore verifies streamed SHA-256 and content type for each copied artifact and for retry targets. A mismatched existing file is not silently overwritten; reconcile the isolated target offline. A required artifact must be present in the backup, not only in a retry target. Do not expose the recovered installation until every failure is resolved.
