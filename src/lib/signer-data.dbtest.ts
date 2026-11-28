import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { test } from "node:test";
import { openTestDatabase } from "./db/test-database.ts";
import { eraseSignerData, exportSignerData } from "./signer-data.ts";
import { recordAuditEvent } from "./services/audit.ts";
import { withTransaction } from "./db/connection.ts";

test("PostgreSQL privacy export isolates correction identities and erasure preserves active and Part 11 evidence", async () => {
  const db = await openTestDatabase();
  const userId = randomUUID();
  const oldEmail = `old-${userId}@example.test`;
  const newEmail = `new-${userId}@example.test`;
  const active = randomUUID();
  const protectedId = randomUUID();
  const finished = randomUUID();
  const slot = randomUUID();
  const endpoint = randomUUID();
  const delivery = randomUUID();
  const dir = await mkdtemp(path.join(tmpdir(), "brsignudoc-privacy-db-"));
  const previousDriver = process.env.STORAGE_DRIVER;
  const previousDir = process.env.STORAGE_LOCAL_DIR;
  process.env.STORAGE_DRIVER = "local";
  process.env.STORAGE_LOCAL_DIR = dir;
  try {
    await db.query(
      "INSERT INTO public.\"user\" (id,name,email,role) VALUES ($1,'Fixture',$2,'user')",
      [userId, `${userId}@example.test`],
    );
    for (const [id, status, part11] of [
      [active, "sent", false],
      [protectedId, "voided", true],
      [finished, "voided", false],
    ] as const) {
      await db.query(
        `INSERT INTO envelopes (id,user_id,title,status,source_pdf_key,source_pdf_filename,source_pdf_size_bytes,page_count,source_pdf_hash,part11)
        VALUES ($1,$2,'Fixture',$3,$4,'fixture.pdf',10,1,$5,$6)`,
        [id, userId, status, `test/${id}.pdf`, "a".repeat(64), part11],
      );
      await db.query(
        `INSERT INTO signers (id,envelope_id,name,email,sign_order,status)
        VALUES ($1,$2,'Recipient',$3,1,'notified')`,
        [
          id === active ? slot : randomUUID(),
          id,
          id === active ? newEmail : oldEmail,
        ],
      );
    }
    await recordAuditEvent(
      {
        envelopeId: active,
        actorType: "sender",
        actorEmail: `${userId}@example.test`,
        event: "signer_corrected",
        metadata: {
          signerId: slot,
          previousEmail: oldEmail,
          previousName: "Old",
          signerEmail: newEmail,
          signerName: "New",
        },
      },
      db,
    );
    await db.query(
      `INSERT INTO webhook_endpoints (id,url,secret_encrypted,events,created_at,updated_at)
      VALUES ($1,'https://example.test/webhook','fixture',ARRAY['envelope.sent'],1,1)`,
      [endpoint],
    );
    await db.query(
      `INSERT INTO webhook_deliveries (id,endpoint_id,event_type,envelope_id,payload,status,created_at,updated_at)
      VALUES ($1,$2,'envelope.sent',$3,$4,'delivered',1,1)`,
      [
        delivery,
        endpoint,
        active,
        JSON.stringify({
          type: "envelope.sent",
          data: {
            envelope: { signers: [{ id: slot, email: oldEmail, name: "Old" }] },
          },
        }),
      ],
    );
    const read = (email: string) =>
      withTransaction(async (tx) => {
        await tx.query(
          "SET TRANSACTION ISOLATION LEVEL REPEATABLE READ READ ONLY",
        );
        return exportSignerData(email, tx);
      }, db);
    const [old, next] = await Promise.all([read(oldEmail), read(newEmail)]);
    assert.equal(
      old.envelopes.some((row) => row.envelopeId === active),
      false,
    );
    assert.equal(
      next.envelopes.some((row) => row.envelopeId === active),
      true,
    );
    assert.equal(JSON.stringify(next).includes(oldEmail), false);
    assert.equal(JSON.stringify(old.auditEvents).includes(newEmail), false);
    assert.equal(
      old.webhookDeliveries.some((row) => row.id === delivery),
      true,
    );
    assert.equal(
      next.webhookDeliveries.some((row) => row.id === delivery),
      false,
    );
    await assert.rejects(eraseSignerData(oldEmail, newEmail, db));
    const erased = await eraseSignerData(oldEmail, oldEmail, db);
    assert.equal(erased.deletedEnvelopes, 1);
    assert.deepEqual(
      erased.keptPart11.map((row) => row.id),
      [protectedId],
    );
    assert.equal(
      (await db.query("SELECT id FROM envelopes WHERE id=$1", [active]))
        .rowCount,
      1,
    );
    assert.equal(
      (
        await db.query("SELECT id FROM webhook_deliveries WHERE id=$1", [
          delivery,
        ])
      ).rowCount,
      1,
    );
    assert.equal(
      (await db.query("SELECT id FROM envelopes WHERE id=$1", [protectedId]))
        .rowCount,
      1,
    );
    assert.equal(
      (await db.query("SELECT id FROM envelopes WHERE id=$1", [finished]))
        .rowCount,
      0,
    );
  } finally {
    await db.query("DELETE FROM webhook_endpoints WHERE id=$1", [endpoint]);
    await db.query(
      "DELETE FROM pending_file_deletions WHERE envelope_id = ANY($1::text[])",
      [[active, protectedId, finished]],
    );
    await db.query('DELETE FROM public."user" WHERE id=$1', [userId]);
    await db.end();
    await rm(dir, { recursive: true, force: true });
    if (previousDriver === undefined) delete process.env.STORAGE_DRIVER;
    else process.env.STORAGE_DRIVER = previousDriver;
    if (previousDir === undefined) delete process.env.STORAGE_LOCAL_DIR;
    else process.env.STORAGE_LOCAL_DIR = previousDir;
  }
});
