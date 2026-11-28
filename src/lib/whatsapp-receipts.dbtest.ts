import assert from "node:assert/strict";
import { createHmac, randomInt, randomUUID } from "node:crypto";
import { after, before, test } from "node:test";
import type pg from "pg";

import { openTestDatabase, afterStatement } from "./db/test-database.ts";
import { issueOpaqueToken } from "./services/opaque-tokens.ts";
import type { WhatsAppReceipt } from "./services/whatsapp-receipts.ts";
import {
  beginWhatsAppAttempt,
  deleteExpiredWhatsAppReceipts,
  finishWhatsAppAttempt,
  listLatestWhatsAppAttemptsForOwner,
  listWhatsAppHistoryForOwner,
  persistWhatsAppReceipts,
} from "./whatsapp-invites.ts";
import { createWhatsAppWebhookHandlers } from "./whatsapp-webhook.ts";
import {
  saveDraftWhatsAppPermission,
  WhatsAppPermissionError,
} from "./whatsapp-permissions.ts";
import { deliverWhatsAppAfterEmail } from "./whatsapp-delivery.ts";
import { exportSignerData } from "./signer-data.ts";
import { replaceDraftEnvelopeSigners } from "./envelopes.ts";
import { optionalWhatsAppAfterEmail } from "./whatsapp-runtime.ts";

let database: pg.Pool;
const users: string[] = [];
const accounts: { wabaId: string; phoneNumberId: string }[] = [];
const now = Math.floor(Date.now() / 1000);
const policy = { ttlSeconds: 30, maxUnmatched: 5 };
const account = () => {
  const value = {
    wabaId: String(randomInt(100000000, 999999999)),
    phoneNumberId: "123456",
  };
  accounts.push(value);
  return value;
};
before(async () => {
  database = await openTestDatabase();
});
after(async () => {
  for (const item of accounts) {
    await database.query(
      "delete from whatsapp_receipt_correlations where waba_id=$1 and phone_number_id=$2",
      [item.wabaId, item.phoneNumberId],
    );
  }
  await database.query('delete from public."user" where id=any($1::text[])', [
    users,
  ]);
  await database.end();
});

async function fixture(status: "draft" | "sent" = "sent") {
  const userId = randomUUID(),
    envelopeId = randomUUID(),
    signerId = randomUUID();
  const email = signerId + "@example.test";
  const issued = issueOpaqueToken({ expiresInSeconds: 600, issuedAt: now });
  users.push(userId);
  await database.query(
    "insert into public.\"user\" (id,name,email,role) values ($1,'Owner',$2,'user')",
    [userId, userId + "@example.test"],
  );
  await database.query(
    `
    insert into envelopes (id,user_id,title,status,source_pdf_key,source_pdf_filename,
      source_pdf_size_bytes,page_count,source_pdf_hash,sent_at)
    values ($1,$2,'Fixture',$3,$4,'fixture.pdf',10,1,$5,$6)
  `,
    [
      envelopeId,
      userId,
      status,
      "test/" + envelopeId + ".pdf",
      "a".repeat(64),
      status === "sent" ? now : null,
    ],
  );
  await database.query(
    `
    insert into signers (id,envelope_id,name,email,sign_order,status,
      signing_token_hash,signing_token_expires_at,whatsapp_phone,whatsapp_opt_in_at,whatsapp_opt_in_source)
    values ($1,$2,'Recipient',$3,1,$4,$5,$6,$7,$8,$9)
  `,
    [
      signerId,
      envelopeId,
      email,
      status === "sent" ? "notified" : "pending",
      status === "sent" ? issued.tokenHash : null,
      status === "sent" ? issued.exp : null,
      status === "sent" ? "+5516912345678" : null,
      status === "sent" ? now : null,
      status === "sent" ? "sender_attestation" : null,
    ],
  );
  return { userId, envelopeId, signerId, email, issued };
}
const receipt = (
  messageId: string,
  status: WhatsAppReceipt["status"],
  timestamp: number,
): WhatsAppReceipt => ({
  messageId,
  status,
  timestamp,
  failureCode: status === "failed" ? "131026" : null,
});

test("callback-first, acceptance-first, duplicate and reordered receipts correlate without regression", async () => {
  const f = await fixture(),
    a = account(),
    id = "wamid.early";
  const attemptId = await beginWhatsAppAttempt(
    { signerId: f.signerId, purpose: "initial", account: a },
    database,
    now,
  );
  await persistWhatsAppReceipts(
    a,
    [receipt(id, "read", now + 3)],
    policy,
    database,
    now,
  );
  await finishWhatsAppAttempt(
    a,
    attemptId,
    { outcome: "accepted", messageId: id },
    database,
    now + 1,
  );
  await persistWhatsAppReceipts(
    a,
    [
      receipt(id, "sent", now),
      receipt(id, "failed", now + 1),
      receipt(id, "delivered", now + 2),
    ],
    policy,
    database,
    now + 4,
  );
  const first = await listLatestWhatsAppAttemptsForOwner(
    f.userId,
    f.envelopeId,
    database,
  );
  assert.equal(first[0]?.status, "read");
  assert.equal(first[0]?.sentAt, now);
  assert.equal(first[0]?.deliveredAt, now + 2);
  assert.equal(first[0]?.readAt, now + 3);
  assert.equal(first[0]?.failedAt, now + 1);
  await persistWhatsAppReceipts(
    a,
    [receipt(id, "read", now + 3)],
    policy,
    database,
    now + 5,
  );
  assert.deepEqual(
    await listLatestWhatsAppAttemptsForOwner(f.userId, f.envelopeId, database),
    first,
  );
  assert.deepEqual(
    await listLatestWhatsAppAttemptsForOwner(
      "not-owner",
      f.envelopeId,
      database,
    ),
    [],
  );

  const newer = await beginWhatsAppAttempt(
    { signerId: f.signerId, purpose: "manual_reminder", account: a },
    database,
    now + 6,
  );
  const next = "wamid.newer";
  await finishWhatsAppAttempt(
    a,
    newer,
    { outcome: "accepted", messageId: next },
    database,
    now + 7,
  );
  await persistWhatsAppReceipts(
    a,
    [receipt(id, "delivered", now + 8)],
    policy,
    database,
    now + 8,
  );
  let current = await listLatestWhatsAppAttemptsForOwner(
    f.userId,
    f.envelopeId,
    database,
  );
  assert.equal(current[0]?.id, newer);
  assert.equal(current[0]?.status, "accepted");
  await persistWhatsAppReceipts(
    a,
    [receipt(next, "sent", now + 9)],
    policy,
    database,
    now + 9,
  );
  current = await listLatestWhatsAppAttemptsForOwner(
    f.userId,
    f.envelopeId,
    database,
  );
  assert.equal(current[0]?.status, "sent");
  await database.query(
    "update signers set whatsapp_recipient_revision=whatsapp_recipient_revision+1 where id=$1",
    [f.signerId],
  );
  assert.deepEqual(
    await listLatestWhatsAppAttemptsForOwner(f.userId, f.envelopeId, database),
    [],
  );
  await database.query("delete from envelopes where id=$1", [f.envelopeId]);
  const left = await database.query(
    "select 1 from whatsapp_receipt_correlations where waba_id=$1",
    [a.wabaId],
  );
  assert.equal(left.rowCount, 0);
});

test("concurrent receipt and acceptance handoff retains both facts", async () => {
  const f = await fixture(),
    a = account(),
    id = "wamid.concurrent";
  const attempt = await beginWhatsAppAttempt(
    { signerId: f.signerId, purpose: "initial", account: a },
    database,
    now,
  );
  await Promise.all([
    persistWhatsAppReceipts(
      a,
      [receipt(id, "delivered", now + 1)],
      policy,
      database,
      now,
    ),
    finishWhatsAppAttempt(
      a,
      attempt,
      { outcome: "accepted", messageId: id },
      database,
      now,
    ),
  ]);
  const rows = await listLatestWhatsAppAttemptsForOwner(
    f.userId,
    f.envelopeId,
    database,
  );
  assert.equal(rows[0]?.status, "delivered");
  assert.equal(rows[0]?.sentAt, null);
  const other = await beginWhatsAppAttempt(
    { signerId: f.signerId, purpose: "manual_reminder", account: a },
    database,
    now + 2,
  );
  await assert.rejects(
    finishWhatsAppAttempt(
      a,
      other,
      { outcome: "accepted", messageId: id },
      database,
      now + 2,
    ),
    /already correlated/,
  );
});

test("unmatched receipt capacity is atomic; expired staging cannot attach later", async () => {
  const f = await fixture(),
    a = account(),
    id = "wamid.expired";
  await persistWhatsAppReceipts(
    a,
    [receipt(id, "read", now)],
    { ttlSeconds: 1, maxUnmatched: 1 },
    database,
    now,
  );
  await assert.rejects(
    persistWhatsAppReceipts(
      a,
      [receipt("wamid.overflow", "sent", now)],
      { ttlSeconds: 1, maxUnmatched: 1 },
      database,
      now,
    ),
    /capacity/,
  );
  const attempt = await beginWhatsAppAttempt(
    { signerId: f.signerId, purpose: "initial", account: a },
    database,
    now,
  );
  await finishWhatsAppAttempt(
    a,
    attempt,
    { outcome: "accepted", messageId: id },
    database,
    now + 2,
  );
  const rows = await listLatestWhatsAppAttemptsForOwner(
    f.userId,
    f.envelopeId,
    database,
  );
  assert.equal(rows[0]?.status, "accepted");
  assert.equal(rows[0]?.readAt, null);
  await persistWhatsAppReceipts(
    a,
    [receipt("wamid.prune", "sent", now)],
    { ttlSeconds: 1, maxUnmatched: 1 },
    database,
    now,
  );
  await deleteExpiredWhatsAppReceipts(database, now + 2);
  assert.equal(
    (
      await database.query(
        "select 1 from whatsapp_receipt_correlations where waba_id=$1 and attempt_id is null",
        [a.wabaId],
      )
    ).rowCount,
    0,
  );
});

test("authenticated handler acknowledges only durable receipts; disabled config rejects", async () => {
  const f = await fixture(),
    a = account(),
    id = "wamid.handler";
  const attempt = await beginWhatsAppAttempt(
    { signerId: f.signerId, purpose: "initial", account: a },
    database,
    now,
  );
  const config = {
    ...a,
    appSecret: "synthetic-secret",
    verifyToken: "synthetic-verify",
    earlyReceiptPolicy: policy,
  };
  const handlers = createWhatsAppWebhookHandlers(config, database);
  const raw = JSON.stringify({
    object: "whatsapp_business_account",
    entry: [
      {
        id: a.wabaId,
        changes: [
          {
            field: "messages",
            value: {
              metadata: { phone_number_id: a.phoneNumberId },
              statuses: [{ id, status: "sent", timestamp: String(now) }],
            },
          },
        ],
      },
    ],
  });
  const request = () =>
    new Request("https://example.test/webhook", {
      method: "POST",
      body: raw,
      headers: {
        "x-hub-signature-256":
          "sha256=" +
          createHmac("sha256", config.appSecret).update(raw).digest("hex"),
      },
    });
  assert.equal(
    (await createWhatsAppWebhookHandlers(null, database).POST(request()))
      .status,
    503,
  );
  assert.equal((await handlers.POST(request())).status, 200);
  await finishWhatsAppAttempt(
    a,
    attempt,
    { outcome: "accepted", messageId: id },
    database,
    now + 1,
  );
  assert.equal(
    (
      await listLatestWhatsAppAttemptsForOwner(f.userId, f.envelopeId, database)
    )[0]?.status,
    "sent",
  );
});

test("permission changes are owner-scoped and bound to the current draft recipient", async () => {
  const f = await fixture("draft");
  const input = {
    userId: f.userId,
    envelopeId: f.envelopeId,
    signerId: f.signerId,
    expectedEmail: f.email,
    phone: "+55 16 91234-5678",
    confirmed: true,
  };
  await assert.rejects(
    saveDraftWhatsAppPermission(
      { ...input, userId: "outsider" },
      database,
      now,
    ),
    (error) =>
      error instanceof WhatsAppPermissionError && error.statusCode === 404,
  );
  await assert.rejects(
    saveDraftWhatsAppPermission(
      { ...input, expectedEmail: "other@example.test" },
      database,
      now,
    ),
    (error) =>
      error instanceof WhatsAppPermissionError && error.statusCode === 409,
  );
  assert.equal(
    (await saveDraftWhatsAppPermission(input, database, now)).optedInAt,
    now,
  );
  assert.equal(
    (
      await saveDraftWhatsAppPermission(
        { ...input, phone: "+55 16 99876-5432", confirmed: undefined },
        database,
        now + 1,
      )
    ).optedInAt,
    null,
  );
});

test("post-email bridge checks exact current token and persists one accepted attempt", async () => {
  const f = await fixture(),
    a = account();
  const config = {
    ...a,
    graphVersion: "v27.0",
    accessToken: "fixture",
    appUrl: "https://sign.example.test",
    inviteTemplate: "fixture_sign",
  };
  const input = {
    envelopeId: f.envelopeId,
    signerId: f.signerId,
    email: f.email,
    senderName: "Owner",
    signingUrl: "https://sign.example.test/sign/" + f.issued.token,
    purpose: "initial" as const,
  };
  const noCall: typeof fetch = async () => {
    assert.fail("stale link reached provider");
  };
  assert.equal(
    await deliverWhatsAppAfterEmail(
      config,
      {
        ...input,
        signingUrl: "https://sign.example.test/sign/stale-fixture-token-123456",
      },
      { database, fetcher: noCall, now },
    ),
    null,
  );
  let calls = 0;
  const fakeFetch: typeof fetch = async () => {
    calls++;
    return Response.json({
      messaging_product: "whatsapp",
      messages: [{ id: "wamid.bridge" }],
    });
  };
  const result = await deliverWhatsAppAfterEmail(config, input, {
    database,
    fetcher: fakeFetch,
    now,
  });
  assert.equal(result?.result.outcome, "accepted");
  assert.equal(calls, 1);
  assert.equal(
    (
      await listLatestWhatsAppAttemptsForOwner(f.userId, f.envelopeId, database)
    )[0]?.status,
    "accepted",
  );
});

test("signer export includes only current recipient revision metadata and no raw provider identifiers", async () => {
  const f = await fixture(),
    a = account();
  const attempt = await beginWhatsAppAttempt(
    { signerId: f.signerId, purpose: "initial", account: a },
    database,
    now,
  );
  await finishWhatsAppAttempt(
    a,
    attempt,
    { outcome: "accepted", messageId: "wamid.privacy_fixture" },
    database,
    now,
  );
  await persistWhatsAppReceipts(
    a,
    [receipt("wamid.privacy_fixture", "read", now + 1)],
    policy,
    database,
    now + 1,
  );
  const exported = await exportSignerData(f.email, database);
  const whatsapp = exported.envelopes.find(
    (e) => e.envelopeId === f.envelopeId,
  )?.whatsapp;
  assert.equal(whatsapp?.phone, "+5516912345678");
  assert.equal(whatsapp?.attempts[0]?.readAt, now + 1);
  assert.ok(!JSON.stringify(whatsapp).includes("wamid."));
  await database.query(
    "update signers set whatsapp_recipient_revision=whatsapp_recipient_revision+1, whatsapp_phone=null, whatsapp_opt_in_at=null, whatsapp_opt_in_source=null where id=$1",
    [f.signerId],
  );
  const corrected = await exportSignerData(f.email, database);
  assert.equal(
    corrected.envelopes.find((e) => e.envelopeId === f.envelopeId)?.whatsapp,
    undefined,
  );
});

test("UI-only draft write is atomic, opt-out works while disabled and non-owner cannot edit", async () => {
  const f = await fixture("draft"),
    a = account();
  const runtime = {
    transport: {
      ...a,
      graphVersion: "v27.0",
      accessToken: "fixture",
      appUrl: "https://sign.example.test",
      inviteTemplate: "fixture_sign",
    },
  };
  const edit = {
    id: f.signerId,
    name: "Recipient",
    email: f.email,
    whatsappPhone: "+55 16 91234-5678",
    whatsappOptIn: { confirmed: true, source: "sender_attestation" },
  };
  await assert.rejects(
    replaceDraftEnvelopeSigners(
      "outsider",
      f.envelopeId,
      { signers: [edit] },
      database,
      { uiWhatsApp: true, whatsappRuntime: runtime },
    ),
  );
  await assert.rejects(
    replaceDraftEnvelopeSigners(
      f.userId,
      f.envelopeId,
      { signers: [edit] },
      database,
      { uiWhatsApp: true, whatsappRuntime: null },
    ),
  );
  await replaceDraftEnvelopeSigners(
    f.userId,
    f.envelopeId,
    { signers: [edit] },
    database,
  );
  const read = async () =>
    (
      await database.query(
        "select whatsapp_phone,whatsapp_opt_in_at from signers where id=$1",
        [f.signerId],
      )
    ).rows[0];
  assert.equal((await read()).whatsapp_phone, null);
  await replaceDraftEnvelopeSigners(
    f.userId,
    f.envelopeId,
    { signers: [edit] },
    database,
    { uiWhatsApp: true, whatsappRuntime: runtime },
  );
  assert.equal((await read()).whatsapp_phone, "+5516912345678");
  await replaceDraftEnvelopeSigners(
    f.userId,
    f.envelopeId,
    { signers: [{ ...edit, whatsappPhone: null, whatsappOptIn: null }] },
    database,
    { uiWhatsApp: true, whatsappRuntime: null },
  );
  assert.equal((await read()).whatsapp_phone, null);
  assert.equal((await read()).whatsapp_opt_in_at, null);
});

test("optional channel outcome is recorded without raw link or phone and failure does not reject email", async () => {
  const f = await fixture(),
    a = account();
  const input = {
    envelopeId: f.envelopeId,
    signerId: f.signerId,
    email: f.email,
    signingUrl: "https://sign.example.test/sign/" + f.issued.token,
    senderName: "Owner",
    purpose: "initial" as const,
  };
  const config = {
    ...a,
    graphVersion: "v27.0",
    accessToken: "fixture",
    appUrl: "https://sign.example.test",
    inviteTemplate: "fixture_sign",
  };
  await optionalWhatsAppAfterEmail(
    {
      transport: config,
      fetcher: async () => new Response("fixture", { status: 503 }),
    },
    input,
    database,
  );
  const rows = await listLatestWhatsAppAttemptsForOwner(
    f.userId,
    f.envelopeId,
    database,
  );
  assert.equal(rows[0]?.status, "unknown");
  const events = await database.query(
    "select metadata from audit_events where envelope_id=$1 and event='whatsapp_invitation_outcome'",
    [f.envelopeId],
  );
  assert.equal(events.rowCount, 1);
  assert.equal(events.rows[0]?.metadata.outcome, "unknown");
  assert.ok(!JSON.stringify(events.rows).includes(f.issued.token));
  assert.ok(!JSON.stringify(events.rows).includes("5516912345678"));
  assert.equal(
    (
      await database.query("select status from envelopes where id=$1", [
        f.envelopeId,
      ])
    ).rows[0]?.status,
    "sent",
  );
});

test("same-link concurrent post-email handoffs claim one send; unknown never replays", async () => {
  const f = await fixture(),
    a = account();
  const config = {
    ...a,
    graphVersion: "v27.0",
    accessToken: "fixture",
    appUrl: "https://sign.example.test",
    inviteTemplate: "fixture_sign",
  };
  const input = {
    envelopeId: f.envelopeId,
    signerId: f.signerId,
    email: f.email,
    senderName: "Owner",
    signingUrl: "https://sign.example.test/sign/" + f.issued.token,
    purpose: "initial" as const,
  };
  let calls = 0;
  const fetcher: typeof fetch = async () => {
    calls++;
    return new Response("fixture", { status: 503 });
  };
  const results = await Promise.all(
    Array.from({ length: 4 }, () =>
      deliverWhatsAppAfterEmail(config, input, { database, fetcher, now }),
    ),
  );
  assert.equal(calls, 1);
  assert.equal(results.filter(Boolean).length, 1);
  assert.equal(
    await deliverWhatsAppAfterEmail(config, input, {
      database,
      fetcher,
      now: now + 1,
    }),
    null,
  );
  assert.equal(calls, 1);
  const first = await database.query(
    "select dispatch_key,outcome,finalized from whatsapp_invitation_attempts where signer_id=$1",
    [f.signerId],
  );
  assert.equal(first.rowCount, 1);
  assert.equal(first.rows[0]?.outcome, "unknown");
  assert.equal(first.rows[0]?.finalized, true);
  assert.match(first.rows[0]?.dispatch_key, /^[a-f0-9]{64}$/);
  assert.notEqual(first.rows[0]?.dispatch_key, f.issued.tokenHash);
  const next = issueOpaqueToken({ expiresInSeconds: 600, issuedAt: now + 2 });
  await database.query(
    "update signers set signing_token_hash=$2,signing_token_expires_at=$3 where id=$1",
    [f.signerId, next.tokenHash, next.exp],
  );
  assert.equal(
    await deliverWhatsAppAfterEmail(config, input, {
      database,
      fetcher,
      now: now + 2,
    }),
    null,
  );
  const reminded = await deliverWhatsAppAfterEmail(
    config,
    {
      ...input,
      purpose: "manual_reminder",
      signingUrl: "https://sign.example.test/sign/" + next.token,
    },
    { database, fetcher, now: now + 2 },
  );
  assert.ok(reminded);
  assert.equal(calls, 2);
  const history = await listWhatsAppHistoryForOwner(
    f.userId,
    f.envelopeId,
    database,
  );
  assert.deepEqual(
    history[0]?.attempts.map((row) => row.purpose),
    ["manual_reminder", "initial"],
  );
  assert.deepEqual(
    await listWhatsAppHistoryForOwner("outsider", f.envelopeId, database),
    [],
  );
  assert.ok(!JSON.stringify(history).includes(next.token));
  assert.ok(!JSON.stringify(history).includes(first.rows[0]?.dispatch_key));
});

test("owner history is bounded, current-revision scoped and ordered within a second", async () => {
  const f = await fixture(),
    a = account();
  for (let i = 0; i < 12; i++) {
    const id = await beginWhatsAppAttempt(
      {
        signerId: f.signerId,
        purpose: i === 11 ? "manual_reminder" : "initial",
        account: a,
      },
      database,
      now,
    );
    const messageId = "wamid.history_" + i;
    await finishWhatsAppAttempt(
      a,
      id,
      { outcome: "accepted", messageId },
      database,
      now,
    );
    if (i === 11)
      await persistWhatsAppReceipts(
        a,
        [receipt(messageId, "read", now + 1)],
        policy,
        database,
        now + 1,
      );
  }
  const [history] = await listWhatsAppHistoryForOwner(
    f.userId,
    f.envelopeId,
    database,
  );
  assert.equal(history?.attempts.length, 10);
  assert.equal(history?.hasMore, true);
  assert.equal(history?.attempts[0]?.purpose, "manual_reminder");
  assert.equal(history?.attempts[0]?.status, "read");
  assert.equal(history?.attempts[0]?.sentAt, null);
  assert.equal(history?.attempts[0]?.deliveredAt, null);
  assert.equal(
    (
      await listLatestWhatsAppAttemptsForOwner(f.userId, f.envelopeId, database)
    )[0]?.purpose,
    "manual_reminder",
  );
  assert.ok(!JSON.stringify(history).includes("wamid."));
  assert.ok(!JSON.stringify(history).includes("providerMessageId"));
  assert.ok(!JSON.stringify(history).includes("failureCode"));
  await database.query(
    "update signers set whatsapp_recipient_revision=whatsapp_recipient_revision+1,whatsapp_phone=null,whatsapp_opt_in_at=null,whatsapp_opt_in_source=null where id=$1",
    [f.signerId],
  );
  assert.deepEqual(
    await listWhatsAppHistoryForOwner(f.userId, f.envelopeId, database),
    [],
  );
});

test("signed callback retries after atomic database failure without partial receipts", async () => {
  const f = await fixture(),
    a = account();
  const attempt = await beginWhatsAppAttempt(
    { signerId: f.signerId, purpose: "initial", account: a },
    database,
    now,
  );
  await finishWhatsAppAttempt(
    a,
    attempt,
    { outcome: "accepted", messageId: "wamid.atomic" },
    database,
    now,
  );
  const config = {
    ...a,
    appSecret: "synthetic-fixture",
    verifyToken: "synthetic-verify",
    earlyReceiptPolicy: policy,
  };
  const raw = JSON.stringify({
    object: "whatsapp_business_account",
    entry: [
      {
        id: a.wabaId,
        changes: [
          {
            field: "messages",
            value: {
              metadata: { phone_number_id: a.phoneNumberId },
              statuses: [
                { id: "wamid.atomic", status: "sent", timestamp: String(now) },
                {
                  id: "wamid.atomic",
                  status: "delivered",
                  timestamp: String(now + 1),
                },
              ],
            },
          },
        ],
      },
    ],
  });
  const request = () =>
    new Request("https://example.test/webhook", {
      method: "POST",
      body: raw,
      headers: {
        "x-hub-signature-256":
          "sha256=" +
          createHmac("sha256", config.appSecret).update(raw).digest("hex"),
      },
    });
  let writes = 0;
  const fault = afterStatement(
    database,
    (sql) => sql.includes("update whatsapp_receipt_correlations set"),
    async () => {
      if (++writes === 2)
        throw new Error("synthetic receipt persistence fault");
    },
  );
  assert.equal(
    (await createWhatsAppWebhookHandlers(config, fault).POST(request())).status,
    503,
  );
  assert.equal(writes, 2);
  const before = await listLatestWhatsAppAttemptsForOwner(
    f.userId,
    f.envelopeId,
    database,
  );
  assert.equal(before[0]?.status, "accepted");
  assert.equal(before[0]?.sentAt, null);
  const handlers = createWhatsAppWebhookHandlers(config, database);
  assert.equal((await handlers.POST(request())).status, 200);
  const after = await listLatestWhatsAppAttemptsForOwner(
    f.userId,
    f.envelopeId,
    database,
  );
  assert.equal(after[0]?.status, "delivered");
  assert.equal(after[0]?.sentAt, now);
  assert.equal(after[0]?.deliveredAt, now + 1);
  assert.equal((await handlers.POST(request())).status, 200);
  assert.deepEqual(
    await listLatestWhatsAppAttemptsForOwner(f.userId, f.envelopeId, database),
    after,
  );
  assert.equal(
    (
      await database.query("select status from signers where id=$1", [
        f.signerId,
      ])
    ).rows[0]?.status,
    "notified",
  );
});

test("invalid normalized receipt cannot partially persist a verified batch", async () => {
  const f = await fixture(),
    a = account();
  const attempt = await beginWhatsAppAttempt(
    { signerId: f.signerId, purpose: "initial", account: a },
    database,
    now,
  );
  await finishWhatsAppAttempt(
    a,
    attempt,
    { outcome: "accepted", messageId: "wamid.validated" },
    database,
    now,
  );
  const good = receipt("wamid.validated", "sent", now);
  for (const bad of [
    { ...good, status: "bogus" as WhatsAppReceipt["status"] },
    { ...good, timestamp: 253402300800 },
    { ...good, failureCode: "131026" },
    { ...good, status: "failed" as const, failureCode: "raw private text" },
  ])
    await assert.rejects(
      persistWhatsAppReceipts(a, [good, bad], policy, database, now),
    );
  assert.equal(
    (
      await listLatestWhatsAppAttemptsForOwner(f.userId, f.envelopeId, database)
    )[0]?.sentAt,
    null,
  );
});
