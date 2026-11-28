import assert from "node:assert/strict";
import { createHash, randomUUID } from "node:crypto";
import { mkdir, mkdtemp, readdir, rm, stat } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { Readable } from "node:stream";
import { test } from "node:test";
import pg from "pg";
import { PDFDocument } from "pdf-lib";
import { runMigrations } from "../../db/migrate.mjs";
import {
  runBackup,
  restoreDatabase,
  restoreFiles,
  listPrivacyRestoreKeys,
  type BackupStore,
} from "./backup.ts";
import { getDraftEnvelopeDocumentForUser } from "./envelopes.ts";
import { recordAuditEvent, verifyAuditChain } from "./services/audit.ts";
import { createLocalStorageService } from "./services/storage/local.ts";

const hash = (bytes: Uint8Array) =>
  createHash("sha256").update(bytes).digest("hex");

// Fixture-only adapter: small test artifacts, real disk, and the existing
// backup/restore contract. Not a new supported production backup driver.
function fixtureDiskStore(root: string): BackupStore {
  const storage = createLocalStorageService({ rootDir: root, env: {} });
  return {
    async delete(keys) {
      for (const key of keys) await storage.deleteObject(key);
    },
    async get(key) {
      if (!(await storage.headObject(key)).exists) return null;
      const object = await storage.getObjectStream(key);
      return {
        contentType: object.contentType ?? "application/octet-stream",
        stream: object.stream,
      };
    },
    async list({ prefix }) {
      const entries = await readdir(root, {
        recursive: true,
        withFileTypes: true,
      });
      const blobs = [];
      for (const entry of entries) {
        if (!entry.isFile() || entry.name.endsWith(".meta.json")) continue;
        const filename = path.join(entry.parentPath, entry.name);
        const pathname = path
          .relative(root, filename)
          .split(path.sep)
          .join("/");
        if (prefix && !pathname.startsWith(prefix)) continue;
        const info = await stat(filename);
        blobs.push({ pathname, size: info.size, uploadedAt: info.mtime });
      }
      return { blobs, hasMore: false };
    },
    async put(key, body, { contentType }) {
      let bytes: Buffer;
      if (typeof body === "string" || Buffer.isBuffer(body))
        bytes = Buffer.from(body);
      else {
        const chunks: Buffer[] = [];
        const readable =
          body instanceof Readable
            ? body
            : Readable.fromWeb(
                body as import("node:stream/web").ReadableStream,
              );
        for await (const chunk of readable) chunks.push(Buffer.from(chunk));
        bytes = Buffer.concat(chunks);
      }
      // Fixture bounded, never used by application or a live backup.
      assert.ok(bytes.length < 16 * 1024 * 1024);
      await storage.putObject({ key, body: bytes, contentType });
    },
  };
}

test("P2: offline recovery from actual disk backup into independent PostgreSQL and private storage", async () => {
  const configured = process.env.E2E_DATABASE_URL;
  assert.ok(configured, "Explicit disposable E2E_DATABASE_URL required");
  const base = new URL(configured);
  assert.ok(
    base.pathname.toLowerCase().includes("e2e"),
    "Refusing non-disposable database",
  );
  const maintenance = new URL(base);
  maintenance.pathname = "/postgres";
  const admin = new pg.Client({ connectionString: maintenance.toString() });
  const id = randomUUID().replaceAll("-", "");
  const names = ["signudoc_e2e_src_" + id, "signudoc_e2e_dst_" + id];
  const created: string[] = [];
  const pools: pg.Pool[] = [];
  const root = await mkdtemp(path.join(tmpdir(), "brsignudoc-recovery-"));
  try {
    const sourceDir = path.join(root, "source"),
      backupDir = path.join(root, "backup"),
      targetDir = path.join(root, "target");
    for (const dir of [sourceDir, backupDir, targetDir])
      await mkdir(dir, { mode: 0o700 });
    await admin.connect();
    for (const name of names) {
      await admin.query('CREATE DATABASE "' + name + '"');
      created.push(name);
    }
    for (const name of names) {
      const url = new URL(base);
      url.pathname = "/" + name;
      await runMigrations({
        connectionString: url.toString(),
        log: () => undefined,
      });
      pools.push(new pg.Pool({ connectionString: url.toString() }));
    }
    const [source, target] = pools as [pg.Pool, pg.Pool];
    const owner = randomUUID(),
      outsider = randomUUID(),
      keep = randomUUID(),
      erase = randomUUID();
    await source.query(
      'INSERT INTO "user"(id,name,email,"emailVerified",role) VALUES($1,$2,$3,true,$4),($5,$6,$7,true,$8)',
      [
        owner,
        "Fixture owner",
        "recovery-owner@example.test",
        "admin",
        outsider,
        "Fixture outsider",
        "recovery-outsider@example.test",
        "user",
      ],
    );
    const pdf = await PDFDocument.create();
    pdf.addPage([612, 792]);
    const bytes = await pdf.save(),
      sha = hash(bytes);
    const original = createLocalStorageService({ rootDir: sourceDir, env: {} });
    const keyFor = (envelope: string) =>
      "users/" + owner + "/envelopes/" + envelope + "/original.pdf";
    for (const envelope of [keep, erase]) {
      await original.putObject({
        key: keyFor(envelope),
        body: bytes,
        contentType: "application/pdf",
      });
      await source.query(
        `INSERT INTO envelopes(id,user_id,title,status,source_pdf_key,source_pdf_filename,source_pdf_size_bytes,page_count,source_pdf_hash)
        VALUES($1,$2,'Recovery fixture','voided',$3,'fixture.pdf',$4,1,$5)`,
        [envelope, owner, keyFor(envelope), bytes.length, sha],
      );
      await recordAuditEvent(
        {
          actorType: "system",
          envelopeId: envelope,
          event: "created",
          metadata: { fixture: "recovery" },
        },
        source,
      );
    }
    await source.query(
      'INSERT INTO session (id,"expiresAt",token,"userId",last_active_at) VALUES($1,now()+interval \'1 day\',$2,$3,$4)',
      [
        randomUUID(),
        "fixture-restored-session",
        owner,
        Math.floor(Date.now() / 1000),
      ],
    );
    const before = (
      await source.query(
        "SELECT * FROM audit_events WHERE envelope_id=$1 ORDER BY sequence",
        [keep],
      )
    ).rows;
    const summary = await runBackup({
      database: source,
      keepDays: 30,
      source: fixtureDiskStore(sourceDir),
      target: fixtureDiskStore(backupDir),
    });
    assert.equal(summary.filesCopied, 2);
    assert.equal(summary.stoppedEarly, false);
    assert.deepEqual(summary.fileFailures, []);
    // Source remains intact. Restore reads persisted backup with a fresh adapter.
    const reviewed = {
      backupPath: summary.databaseBackup,
      reviewedAt: new Date().toISOString(),
      reference: "P2-SYNTHETIC",
      excludedEnvelopeIds: [erase],
      excludedFileKeys: [keyFor(erase)],
    };
    const restored = await restoreDatabase({
      backupPath: summary.databaseBackup,
      database: target,
      store: fixtureDiskStore(backupDir),
      privacyReview: reviewed,
    });
    assert.equal(restored.revoked.sessions, 1);
    assert.equal(
      (await target.query("SELECT count(*)::int AS n FROM session")).rows[0]?.n,
      0,
    );
    assert.equal(
      (await target.query("SELECT id FROM envelopes WHERE id=$1", [erase]))
        .rowCount,
      0,
    );
    assert.deepEqual(
      (
        await target.query(
          "SELECT * FROM audit_events WHERE envelope_id=$1 ORDER BY sequence",
          [keep],
        )
      ).rows,
      before,
    );
    assert.equal((await verifyAuditChain(keep, target)).ok, true);
    const privacy = await listPrivacyRestoreKeys(
      target,
      reviewed.excludedFileKeys,
    );
    const files = await restoreFiles({
      source: fixtureDiskStore(backupDir),
      target: fixtureDiskStore(targetDir),
      privacy,
    });
    assert.deepEqual(files, { copied: 1, failures: [], skipped: 1 });
    assert.deepEqual(
      await restoreFiles({
        source: fixtureDiskStore(backupDir),
        target: fixtureDiskStore(targetDir),
        privacy,
      }),
      { copied: 0, failures: [], skipped: 2 },
    );
    const reopened = createLocalStorageService({ rootDir: targetDir, env: {} });
    const document = await getDraftEnvelopeDocumentForUser(owner, keep, {
      database: target,
      storageService: reopened,
    });
    assert.equal(hash(document.body), sha);
    assert.equal(document.contentType, "application/pdf");
    await assert.rejects(
      getDraftEnvelopeDocumentForUser(outsider, keep, {
        database: target,
        storageService: reopened,
      }),
      /not found/i,
    );
    assert.equal((await reopened.headObject(keyFor(erase))).exists, false);
    assert.equal(hash((await original.getObject(keyFor(keep))).body), sha);
    assert.equal(
      (await source.query("SELECT id FROM envelopes WHERE id=$1", [erase]))
        .rowCount,
      1,
    );
  } finally {
    for (const pool of pools) await pool.end();
    for (const name of created)
      await admin.query('DROP DATABASE "' + name + '"');
    await admin.end();
    await rm(root, { recursive: true, force: true });
  }
});
