import { readCompletedProviderReceipt } from "./signing-receipt.ts";
import assert from "node:assert/strict";
import { createHash, randomUUID, sign } from "node:crypto";
import { execFile } from "node:child_process";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { after, before, test } from "node:test";
import { promisify } from "node:util";

import { PDFDocument, StandardFonts } from "pdf-lib";
import pg from "pg";

import { replaceDbPoolForTests } from "./db/connection.ts";
import { openTestDatabase, afterStatement } from "./db/test-database.ts";
import {
  EnvelopeMutationError,
  getEnvelopeDetailDataForUser,
  getReviewEnvelopeDataForUser,
  replaceDraftEnvelopeFields,
  replaceDraftEnvelopeSigners,
  sendDraftEnvelope,
} from "./envelopes.ts";
import {
  ProviderSigningError,
  resumeProviderSigning,
  startProviderSigning,
} from "./provider-signing.ts";
import { runRetentionSweep } from "./retention.ts";
import {
  startLocalA1Staging,
  completeLocalA1Staging,
  completeLocalA1Disposable,
  cancelLocalA1Staging,
  type LocalA1StagingValidator,
} from "./local-a1-signing.ts";
import type { IcpPolicyPin } from "./services/icp-brasil-policy.ts";
import { localA1StartSchema } from "./local-a1-session-contract.ts";
import { invalidateSettingsCache } from "./settings.ts";
import { verifyAuditChain } from "./services/audit.ts";
import { findSignatures } from "./services/pdf-incremental.ts";
import { resetValidationCache } from "./services/pdf-ltv.ts";
import { resetSealIdentityCache } from "./services/seal-identity.ts";
import { startTestPki, type TestPki } from "./services/pki-test-support.ts";
import { checkSignerSignature } from "./services/signer-cms.ts";
import {
  followSigner,
  STAND_IN_CLIENT,
  startProviderStandIns,
  type ProviderStandIns,
} from "./services/signing-provider-test-support.ts";
import { issueSigningLink } from "./services/signing-links.ts";
import {
  buildEnvelopeSignedPdfKey,
  buildEnvelopeCertificateKey,
  getRecipientCertificateKey,
} from "./services/storage-keys.ts";
import {
  createStorageService,
  type StorageService,
} from "./services/storage.ts";
import {
  recordSignerConsent,
  getSigningPayloadForToken,
  SigningMutationError,
  submitSigningForToken,
} from "./signing.ts";

// Signatures in the signers' own names, through a signing provider, against
// a real Postgres: the sender's choice, each signer's trip to the provider
// and back, and the signed PDF with one signature per signer. The provider
// is the eID Easy stand-in, signing with certificates from the test CA.
// Run with `npm run test:db`.

const run = promisify(execFile);

let database: pg.Pool;
let storageDir: string;
let storageService: StorageService;
let pki: TestPki;
let standIns: ProviderStandIns;
const createdUsers: string[] = [];
const envBefore = new Map<string, string | undefined>();

function setEnv(values: Record<string, string | undefined>) {
  for (const [name, value] of Object.entries(values)) {
    if (!envBefore.has(name)) {
      envBefore.set(name, process.env[name]);
    }

    if (value === undefined) {
      delete process.env[name];
    } else {
      process.env[name] = value;
    }
  }
}

before(async () => {
  database = await openTestDatabase();
  // The invitation email reads the install's name through the shared pool.
  globalThis.__signudocPgPool = database;
  storageDir = await mkdtemp(path.join(tmpdir(), "signudoc-provider-"));
  resetValidationCache();
  pki = await startTestPki();

  const signer = pki.issueSigner({
    commonName: "Qualified Signer",
    qualified: true,
  });

  standIns = await startProviderStandIns({
    chain: [signer.certificate, pki.caCertificate],
    privateKeyPem: signer.privateKeyPem,
  });
  setEnv({
    APP_URL: "https://sign.example.test",
    // Only the eID Easy stand-in: a CSC provider set in the shell would
    // otherwise be the one these tests use, or find when none is set.
    CSC_API_URL: undefined,
    CSC_CLIENT_ID: undefined,
    CSC_CLIENT_SECRET: undefined,
    EIDEASY_API_URL: standIns.eidEasyUrl,
    EIDEASY_CLIENT_ID: STAND_IN_CLIENT.id,
    EIDEASY_SECRET: STAND_IN_CLIENT.secret,
    EMAIL_CAPTURE_DIR: path.join(storageDir, "outbox"),
    EMAIL_DRIVER: "capture",
    SEAL_TIMESTAMP_URL: undefined,
    SIGNING_PROVIDER: undefined,
    STORAGE_DRIVER: "local",
    STORAGE_LOCAL_DIR: storageDir,
  });
  storageService = createStorageService();
});

after(async () => {
  await database.query(`delete from public."user" where id = any($1)`, [
    createdUsers,
  ]);
  await database.end();

  for (const [name, value] of envBefore) {
    if (value === undefined) {
      delete process.env[name];
    } else {
      process.env[name] = value;
    }
  }

  await standIns.close();
  await pki.close();
  resetValidationCache();
  await rm(storageDir, { force: true, recursive: true });
});

/** A draft with two signers, each with a signature field. */
async function createDraft() {
  const userId = randomUUID();
  const envelopeId = randomUUID();
  const sourcePdf = await PDFDocument.create();
  const font = await sourcePdf.embedFont(StandardFonts.Helvetica);

  sourcePdf
    .addPage([612, 792])
    .drawText("Supply agreement", { font, x: 72, y: 720 });

  const sourceBytes = await sourcePdf.save();
  const sourceKey = `test/${envelopeId}/source.pdf`;

  createdUsers.push(userId);
  await storageService.putObject({
    body: sourceBytes,
    contentType: "application/pdf",
    key: sourceKey,
  });
  await database.query(
    `insert into public."user" (id, name, email, role) values ($1, 'Sam Sender', $2, 'user')`,
    [userId, `${userId}@example.test`],
  );
  await database.query(
    `
      insert into envelopes (
        id, user_id, title, status, source_pdf_key, source_pdf_filename,
        source_pdf_size_bytes, page_count, source_pdf_hash
      ) values ($1, $2, 'Supply agreement', 'draft', $3, 'supply.pdf', $4, 1, $5)
    `,
    [
      envelopeId,
      userId,
      sourceKey,
      sourceBytes.length,
      createHash("sha256").update(sourceBytes).digest("hex"),
    ],
  );
  await database.query(
    `
      insert into envelope_pages (id, envelope_id, page_number, width_pt, height_pt)
      values ($1, $2, 1, 612, 792)
    `,
    [randomUUID(), envelopeId],
  );

  const saved = await replaceDraftEnvelopeSigners(
    userId,
    envelopeId,
    {
      signers: [
        { email: "riley@example.test", name: "Riley Recipient" },
        { email: "casey@example.test", name: "Casey Second" },
      ],
    },
    database,
  );
  const [riley, casey] = saved.signers.map((signer) => signer.id);
  const fields = await replaceDraftEnvelopeFields(
    userId,
    envelopeId,
    {
      fields: [
        {
          height: 0.06,
          page: 1,
          required: true,
          signerId: riley,
          type: "signature",
          width: 0.3,
          x: 0.1,
          y: 0.6,
        },
        {
          height: 0.04,
          page: 1,
          required: true,
          signerId: riley,
          type: "text",
          width: 0.3,
          x: 0.1,
          y: 0.7,
        },
        {
          height: 0.06,
          page: 1,
          required: true,
          signerId: casey,
          type: "signature",
          width: 0.3,
          x: 0.5,
          y: 0.6,
        },
      ],
    },
    database,
  );
  const fieldsFor = (signerId: string) =>
    fields.fields
      .filter((field) => field.signerId === signerId)
      .map((field) => ({ id: field.id!, type: field.type }));

  return {
    casey: { fields: fieldsFor(casey!), id: casey!, name: "Casey Second" },
    envelopeId,
    riley: { fields: fieldsFor(riley!), id: riley!, name: "Riley Recipient" },
    userId,
  };
}

function send(
  draft: { envelopeId: string; userId: string },
  signatureLevel: "advanced" | "qualified" | "simple",
) {
  return sendDraftEnvelope(
    draft.userId,
    draft.envelopeId,
    {
      senderEmail: "sam@example.test",
      senderName: "Sam Sender",
      signatureLevel,
    },
    { database },
  );
}

/**
 * A signing link for whoever's turn it is, and their consent. (The real
 * link went out by email.)
 */
async function linkFor(signerId: string) {
  const link = await issueSigningLink({ expiresInSeconds: 3600 });

  await database.query(
    `
      update signers
      set signing_token_hash = $1, signing_token_expires_at = $2
      where id = $3
    `,
    [link.tokenHash, link.exp, signerId],
  );
  {
    const { disclosure } = await getSigningPayloadForToken(link.token, {
      database,
    });
    await recordSignerConsent(
      link.token,
      {
        disclosureVersion: disclosure.version,
        ...(disclosure.digest ? { disclosureDigest: disclosure.digest } : {}),
      },
      { database },
    );
  }

  return link.token;
}

function submissionFor(signer: {
  fields: { id: string; type: string }[];
  name: string;
}) {
  return {
    clientTimezoneOffsetMinutes: 0,
    fields: signer.fields.map((field) =>
      field.type === "signature"
        ? {
            fieldId: field.id,
            inputMethod: "typed",
            type: "signature",
            value: signer.name,
          }
        : { fieldId: field.id, type: field.type, value: "Senior buyer" },
    ),
  };
}

const certificates = new Map<string, ReturnType<TestPki["issueSigner"]>>();

/** A qualified certificate in this name, from the test CA. */
function certificateFor(name: string) {
  const issued =
    certificates.get(name) ??
    pki.issueSigner({ commonName: name, qualified: true });

  certificates.set(name, issued);

  return {
    chain: [issued.certificate, pki.caCertificate],
    privateKeyPem: issued.privateKeyPem,
  };
}

/**
 * The signer goes to the provider, signs (with a certificate in their own
 * name, unless `as` names someone else), and comes back.
 */
async function signAtProvider(
  token: string,
  signer: { fields: { id: string; type: string }[]; name: string },
  { as = signer.name }: { as?: string } = {},
) {
  standIns.setSigner(certificateFor(as));

  const started = await startProviderSigning(token, submissionFor(signer), {
    database,
    storageService,
  });
  const query = await followSigner(started.redirectUrl);

  return {
    query,
    finish: () =>
      resumeProviderSigning(query.get("state") ?? "", query, {
        database,
        storageService,
        verifiedMethodsFor: () => [],
      }),
  };
}

async function sessionStates(envelopeId: string) {
  const result = await database.query<{ state: string }>(
    `select state from provider_signing_sessions where envelope_id = $1`,
    [envelopeId],
  );

  // Sessions started in the same second have no order between them.
  return result.rows.map((row) => row.state).sort();
}

async function stored(key: string) {
  return (await storageService.headObject(key)).exists;
}

test("the sender can choose a provider's signature only when the install has one", async () => {
  const draft = await createDraft();

  assert.deepEqual(
    (
      await getReviewEnvelopeDataForUser(
        draft.userId,
        draft.envelopeId,
        database,
      )
    )?.signingProvider,
    { name: "eID Easy" },
  );

  setEnv({ EIDEASY_CLIENT_ID: undefined });

  try {
    assert.equal(
      (
        await getReviewEnvelopeDataForUser(
          draft.userId,
          draft.envelopeId,
          database,
        )
      )?.signingProvider,
      null,
    );
    await assert.rejects(
      send(draft, "qualified"),
      (error: unknown) =>
        error instanceof EnvelopeMutationError &&
        error.statusCode === 400 &&
        /no signing provider/.test(error.message),
    );
  } finally {
    setEnv({ EIDEASY_CLIENT_ID: STAND_IN_CLIENT.id });
  }

  const status = await database.query<{ status: string }>(
    `select status from envelopes where id = $1`,
    [draft.envelopeId],
  );

  assert.equal(status.rows[0]?.status, "draft");
});

test("two signers sign with qualified signatures, each in a revision of their own", async (t) => {
  const draft = await createDraft();

  await send(draft, "qualified");

  const sent = await database.query<{
    signature_level: string;
    signature_provider: string;
  }>(
    `select signature_level, signature_provider from envelopes where id = $1`,
    [draft.envelopeId],
  );

  assert.deepEqual(sent.rows[0], {
    signature_level: "qualified",
    signature_provider: "eideasy",
  });

  // Signing here directly is refused: this envelope is signed at the
  // provider.
  const rileyToken = await linkFor(draft.riley.id);

  await assert.rejects(
    submitSigningForToken(rileyToken, submissionFor(draft.riley), {
      database,
      storageService,
    }),
    SigningMutationError,
  );

  // Riley signs.
  const riley = await signAtProvider(rileyToken, draft.riley);
  const rileyDone = await riley.finish();

  assert.ok("redirectPath" in rileyDone);

  const afterRiley = await database.query<{
    revision_key: string;
    revision_sha256: string;
    status: string;
  }>(
    `select revision_key, revision_sha256, status from envelopes where id = $1`,
    [draft.envelopeId],
  );
  const firstRevisionKey = afterRiley.rows[0]!.revision_key;
  const firstRevision = (await storageService.getObject(firstRevisionKey)).body;

  assert.equal(afterRiley.rows[0]!.status, "sent");
  assert.equal(
    createHash("sha256").update(firstRevision).digest("hex"),
    afterRiley.rows[0]!.revision_sha256,
  );
  assert.equal(findSignatures(firstRevision).length, 1);

  // A repeated callback is read-only, including the cleared-secret state.
  const repeatedId = riley.query.get("state") ?? "";
  const auditBefore = await database.query(
    "select count(*)::int as n from audit_events where envelope_id=$1",
    [draft.envelopeId],
  );
  const repeated = await resumeProviderSigning(repeatedId, riley.query, {
    database,
    storageService,
    verifiedMethodsFor: () => [],
  });
  assert.deepEqual(repeated, { redirectPath: `/sign/${repeatedId}/done` });
  assert.deepEqual(await readCompletedProviderReceipt(repeatedId, database), {
    approved: false,
    state: "waiting",
  });
  assert.deepEqual(
    (
      await database.query(
        "select count(*)::int as n from audit_events where envelope_id=$1",
        [draft.envelopeId],
      )
    ).rows,
    auditBefore.rows,
  );

  // Casey signs on top of Riley's revision, and that finishes the envelope.
  const casey = await signAtProvider(
    await linkFor(draft.casey.id),
    draft.casey,
  );

  await casey.finish();

  const finished = await database.query<{
    revision_key: string;
    signed_pdf_key: string;
    status: string;
  }>(
    `select revision_key, signed_pdf_key, status from envelopes where id = $1`,
    [draft.envelopeId],
  );

  assert.equal(finished.rows[0]!.status, "completed");
  assert.deepEqual(await readCompletedProviderReceipt(repeatedId, database), {
    approved: false,
    state: "completed",
  });
  assert.equal(await readCompletedProviderReceipt("invalid", database), null);
  assert.deepEqual(await sessionStates(draft.envelopeId), [
    "completed",
    "completed",
  ]);
  // Riley's revision is inside Casey's, so it is not kept on its own.
  assert.equal(await stored(firstRevisionKey), false);

  const signedPdf = (
    await storageService.getObject(finished.rows[0]!.signed_pdf_key)
  ).body;

  // Riley's revision is the start of the signed PDF, byte for byte.
  assert.deepEqual(
    Buffer.from(signedPdf.subarray(0, firstRevision.length)),
    Buffer.from(firstRevision),
  );

  const signatures = findSignatures(signedPdf).filter(
    (signature) => signature.subFilter === "ETSI.CAdES.detached",
  );

  assert.equal(signatures.length, 2);

  for (const signature of signatures) {
    const [, firstLength, restStart, restLength] = signature.byteRange;
    const digest = createHash("sha256")
      .update(signedPdf.subarray(0, firstLength))
      .update(signedPdf.subarray(restStart, restStart + restLength))
      .digest();
    const checked = checkSignerSignature(signature.contents, digest, {
      level: "qualified",
    });

    assert.equal(checked.qualified, true);
  }

  // The record says how each signer signed.
  const signedEvents = await database.query<{
    metadata: { providerSignature?: Record<string, unknown> };
  }>(
    `select metadata from audit_events where envelope_id = $1 and event = 'signed' order by sequence`,
    [draft.envelopeId],
  );

  assert.equal(signedEvents.rows.length, 2);

  for (const [index, row] of signedEvents.rows.entries()) {
    assert.equal(row.metadata.providerSignature?.level, "qualified");
    assert.equal(row.metadata.providerSignature?.provider, "eID Easy");
    assert.equal(row.metadata.providerSignature?.method, "smart-id-signature");
    assert.match(
      String(row.metadata.providerSignature?.certificateSubject),
      index === 0 ? /Riley Recipient/ : /Casey Second/,
    );
  }

  assert.equal((await verifyAuditChain(draft.envelopeId, database)).ok, true);

  const detail = await getEnvelopeDetailDataForUser(
    draft.userId,
    draft.envelopeId,
    database,
  );

  assert.equal(
    detail?.signatureTypeLabel,
    "Assinaturas eletrônicas qualificadas via eID Easy (provedor legado)",
  );
  assert.ok(
    detail?.timeline.some(
      (item) =>
        item.description ===
        "Assinado por Riley Recipient com assinatura eletrônica qualificada via eID Easy (provedor legado)",
    ),
    JSON.stringify(detail?.timeline.map((item) => item.description)),
  );

  // Poppler finds both signatures valid, where it is installed.
  try {
    await run("pdfsig", ["-v"]);
  } catch {
    t.diagnostic("pdfsig is not installed; skipped the poppler check");
    return;
  }

  const file = path.join(storageDir, "signed.pdf");

  await writeFile(file, signedPdf);

  const { stdout } = await run("pdfsig", ["-nocert", file]).catch(
    (error: { stdout?: string }) => ({ stdout: error.stdout ?? "" }),
  );

  assert.equal(
    stdout.match(/Signature Validation: Signature is Valid\./g)?.length,
    2,
    stdout,
  );
});

test("a signer who does not finish at the provider can try again", async () => {
  const draft = await createDraft();

  await send(draft, "advanced");

  const token = await linkFor(draft.riley.id);

  standIns.state.signerCancels = true;

  try {
    const cancelled = await signAtProvider(token, draft.riley);

    await assert.rejects(
      cancelled.finish(),
      (error: unknown) =>
        error instanceof ProviderSigningError &&
        error.token === token &&
        error.problem !== "expired",
    );
  } finally {
    standIns.state.signerCancels = false;
  }

  const failed = await database.query<{ revision_key: string }>(
    `select revision_key from provider_signing_sessions where envelope_id = $1`,
    [draft.envelopeId],
  );

  assert.deepEqual(await sessionStates(draft.envelopeId), ["failed"]);
  assert.equal(await stored(failed.rows[0]!.revision_key), false);

  const signer = await database.query<{ status: string }>(
    `select status from signers where id = $1`,
    [draft.riley.id],
  );

  assert.equal(signer.rows[0]?.status, "notified");

  // A second try works, and a trip started before it can no longer finish.
  const abandoned = await signAtProvider(token, draft.riley);
  const retry = await signAtProvider(token, draft.riley);

  await assert.rejects(
    abandoned.finish(),
    (error: unknown) =>
      error instanceof ProviderSigningError && error.problem === "expired",
  );
  await retry.finish();

  assert.deepEqual(await sessionStates(draft.envelopeId), [
    "completed",
    "failed",
    "failed",
  ]);

  const envelope = await database.query<{ revision_key: string | null }>(
    `select revision_key from envelopes where id = $1`,
    [draft.envelopeId],
  );

  assert.ok(envelope.rows[0]?.revision_key);
});

test("a return while another is saving the signature leaves that one to finish", async () => {
  const draft = await createDraft();

  await send(draft, "advanced");

  const riley = await signAtProvider(
    await linkFor(draft.riley.id),
    draft.riley,
  );
  const sessionId = riley.query.get("state") ?? "";
  const session = await database.query<{ revision_key: string }>(
    `select revision_key from provider_signing_sessions where id = $1`,
    [sessionId],
  );

  // Another return claimed the session first and is saving it.
  await database.query(
    `update provider_signing_sessions set state = 'signing' where id = $1`,
    [sessionId],
  );

  await assert.rejects(
    riley.finish(),
    (error: unknown) =>
      error instanceof ProviderSigningError && error.problem === "expired",
  );
  assert.deepEqual(await sessionStates(draft.envelopeId), ["signing"]);
  assert.equal(await stored(session.rows[0]!.revision_key), true);
});

test("the next signer's turn starts when the signer is back from the provider", async () => {
  const draft = await createDraft();

  await send(draft, "advanced");

  const riley = await signAtProvider(
    await linkFor(draft.riley.id),
    draft.riley,
  );
  const left = await database.query<{ submitted_at: string }>(
    `select submitted_at from provider_signing_sessions where id = $1`,
    [riley.query.get("state") ?? ""],
  );
  const leftAt = Number(left.rows[0]!.submitted_at);

  // The signer takes a while at the provider.
  await new Promise((resolve) => setTimeout(resolve, 1100));

  const backAt = Math.floor(Date.now() / 1000);

  await riley.finish();

  const signers = await database.query<{
    id: string;
    last_notified_at: string | null;
    signed_at: string | null;
    turn_started_at: string | null;
  }>(
    `select id, signed_at, turn_started_at, last_notified_at from signers where envelope_id = $1`,
    [draft.envelopeId],
  );
  const rileyRow = signers.rows.find((row) => row.id === draft.riley.id)!;
  const caseyRow = signers.rows.find((row) => row.id === draft.casey.id)!;

  // Riley signed when the signed revision says, before leaving.
  assert.equal(Number(rileyRow.signed_at), leftAt);
  assert.ok(leftAt < backAt);
  // Casey's turn, and the invitation, start once Riley is back.
  assert.ok(Number(caseyRow.turn_started_at) >= backAt);
  assert.ok(Number(caseyRow.last_notified_at) >= backAt);
});

test("an ended session keeps no secrets, and the daily cleanup ends abandoned ones", async () => {
  const draft = await createDraft();

  await send(draft, "advanced");

  const token = await linkFor(draft.riley.id);
  // Riley goes to the provider and does not come back.
  const abandoned = await signAtProvider(token, draft.riley);
  const abandonedId = abandoned.query.get("state") ?? "";
  const session = async () =>
    (
      await database.query<{
        expires_at: string;
        revision_key: string;
        secret_data: string;
        state: string;
      }>(
        `select expires_at, revision_key, secret_data, state from provider_signing_sessions where id = $1`,
        [abandonedId],
      )
    ).rows[0]!;
  const before = await session();
  const expiresAt = Number(before.expires_at);

  // Until it expires, the cleanup leaves it alone.
  await runRetentionSweep({ database, now: expiresAt - 1, storageService });
  assert.equal((await session()).state, "pending");
  assert.equal(await stored(before.revision_key), true);

  const summary = await runRetentionSweep({
    database,
    now: expiresAt,
    storageService,
  });
  const after = await session();

  assert.ok(summary.providerSigningSessionsEnded >= 1);
  assert.equal(after.state, "failed");
  assert.equal(after.secret_data, "");
  assert.equal(await stored(before.revision_key), false);

  // A session that finishes keeps none either.
  const retry = await signAtProvider(token, draft.riley);

  await retry.finish();

  const rows = await database.query<{ secret_data: string; state: string }>(
    `select secret_data, state from provider_signing_sessions where envelope_id = $1`,
    [draft.envelopeId],
  );

  assert.deepEqual(
    rows.rows.map((row) => row.secret_data),
    ["", ""],
  );
});

test("two submissions by the last signer at once finish the envelope once, and keep its files", async () => {
  const draft = await createDraft();

  await send(draft, "simple");
  await submitSigningForToken(
    await linkFor(draft.riley.id),
    submissionFor(draft.riley),
    { database, storageService },
  );

  // Casey presses Finish twice.
  const caseyToken = await linkFor(draft.casey.id);
  const results = await Promise.allSettled(
    [1, 2].map(() =>
      submitSigningForToken(caseyToken, submissionFor(draft.casey), {
        database,
        storageService,
      }),
    ),
  );

  assert.deepEqual(results.map((result) => result.status).sort(), [
    "fulfilled",
    "rejected",
  ]);
  assert.ok(
    results.some(
      (result) =>
        result.status === "rejected" &&
        result.reason instanceof SigningMutationError,
    ),
  );

  const finished = (
    await database.query<{
      evidence_key: string;
      signed_pdf_key: string;
      status: string;
    }>(
      `select evidence_key, signed_pdf_key, status from envelopes where id = $1`,
      [draft.envelopeId],
    )
  ).rows[0]!;

  assert.equal(finished.status, "completed");

  // The submission that lost deleted none of the files the other saved.
  for (const key of [
    finished.signed_pdf_key,
    finished.evidence_key,
    getRecipientCertificateKey(finished.evidence_key),
  ]) {
    assert.equal(await stored(key), true, key);
  }
});

test("the last signature needs no second connection while it holds the envelope", async () => {
  // A pool of one connection: anything that needed another one while the
  // envelope is locked would wait for it, and give up after 3 seconds.
  const single = new pg.Pool({
    connectionString: (database as unknown as { options: pg.PoolConfig })
      .options.connectionString,
    connectionTimeoutMillis: 3000,
    max: 1,
  });
  const draft = await createDraft();
  // What the code reads without being handed a pool (the install's name,
  // the seal key) comes from this one too.
  const replaced = replaceDbPoolForTests(single);

  try {
    await send(draft, "simple");
    await submitSigningForToken(
      await linkFor(draft.riley.id),
      submissionFor(draft.riley),
      { database: single, storageService },
    );

    const caseyToken = await linkFor(draft.casey.id);

    // Nothing the seal reads from the database is cached.
    invalidateSettingsCache();
    resetSealIdentityCache();

    await submitSigningForToken(caseyToken, submissionFor(draft.casey), {
      database: single,
      storageService,
    });

    const finished = await database.query<{ status: string }>(
      `select status from envelopes where id = $1`,
      [draft.envelopeId],
    );

    assert.equal(finished.rows[0]!.status, "completed");
  } finally {
    replaceDbPoolForTests(replaced ?? database);
    await single.end();
  }
});

test("a revision the cleanup cannot delete is tried again, and the current one is kept", async () => {
  const draft = await createDraft();

  await send(draft, "advanced");

  const rileyToken = await linkFor(draft.riley.id);
  const abandoned = await signAtProvider(rileyToken, draft.riley);
  const sessionRow = async (id: string) =>
    (
      await database.query<{
        expires_at: string;
        revision_key: string;
        state: string;
      }>(
        `select expires_at, revision_key, state from provider_signing_sessions where id = $1`,
        [id],
      )
    ).rows[0]!;
  const abandonedId = abandoned.query.get("state") ?? "";
  const abandonedBefore = await sessionRow(abandonedId);
  const expiresAt = Number(abandonedBefore.expires_at);
  // Storage refuses to delete the abandoned session's revision, once.
  const failingStorage: StorageService = {
    ...storageService,
    deleteObject: async (key) => {
      if (key === abandonedBefore.revision_key) {
        throw new Error("Storage is unavailable.");
      }

      await storageService.deleteObject(key);
    },
  };

  await runRetentionSweep({
    database,
    now: expiresAt,
    storageService: failingStorage,
  });

  // Ended, but the revision and the key that finds it are both kept.
  assert.equal((await sessionRow(abandonedId)).state, "failed");
  assert.equal(
    (await sessionRow(abandonedId)).revision_key,
    abandonedBefore.revision_key,
  );
  assert.equal(await stored(abandonedBefore.revision_key), true);

  await runRetentionSweep({ database, now: expiresAt, storageService });

  assert.equal((await sessionRow(abandonedId)).revision_key, "");
  assert.equal(await stored(abandonedBefore.revision_key), false);

  // Riley and Casey sign. Riley's revision is deleted once Casey's replaces
  // it; here that delete is taken to have failed, so the file is back.
  const riley = await signAtProvider(rileyToken, draft.riley);

  await riley.finish();

  const rileyRevision = await sessionRow(riley.query.get("state") ?? "");
  const rileyBytes = (
    await storageService.getObject(rileyRevision.revision_key)
  ).body;
  const casey = await signAtProvider(
    await linkFor(draft.casey.id),
    draft.casey,
  );

  await casey.finish();
  await storageService.putObject({
    body: rileyBytes,
    contentType: "application/pdf",
    key: rileyRevision.revision_key,
  });

  const caseyRevision = await sessionRow(casey.query.get("state") ?? "");

  await runRetentionSweep({ database, now: expiresAt, storageService });

  // The replaced revision goes, the envelope's current one stays.
  assert.equal(
    (await sessionRow(riley.query.get("state") ?? "")).revision_key,
    "",
  );
  assert.equal(await stored(rileyRevision.revision_key), false);
  assert.equal(
    (await sessionRow(casey.query.get("state") ?? "")).revision_key,
    caseyRevision.revision_key,
  );
  assert.equal(await stored(caseyRevision.revision_key), true);
});

test("a certificate in someone else's name does not sign for the invited signer", async () => {
  const draft = await createDraft();

  await send(draft, "qualified");

  const token = await linkFor(draft.riley.id);
  // Someone holding Riley's link signs in at the provider as themselves.
  const other = await signAtProvider(token, draft.riley, {
    as: "Morgan Other",
  });

  await assert.rejects(
    other.finish(),
    (error: unknown) =>
      error instanceof ProviderSigningError &&
      error.problem === "name" &&
      error.token === token &&
      /Morgan Other/.test(error.message),
  );
  assert.deepEqual(await sessionStates(draft.envelopeId), ["failed"]);

  const signer = await database.query<{ status: string }>(
    `select status from signers where id = $1`,
    [draft.riley.id],
  );

  assert.equal(signer.rows[0]?.status, "notified");

  // Riley, in their own name, can still sign.
  await (await signAtProvider(token, draft.riley)).finish();
  assert.deepEqual(await sessionStates(draft.envelopeId), [
    "completed",
    "failed",
  ]);
});

// Staging uses an explicit test-only policy and synthetic validator reports.
// It must never commit a qualified signature even if a report says valid.
async function localFixture() {
  const draft = await createDraft();
  await send(draft, "qualified");
  await database.query(
    `update envelopes set signature_policy='icp_brasil_pades_v1', signature_provider='local_a1' where id=$1`,
    [draft.envelopeId],
  );
  const token = await linkFor(draft.riley.id);
  const signer = pki.issueSigner({ commonName: draft.riley.name });
  const now = Math.floor(Date.now() / 1000);
  const root = createHash("sha256").update(pki.caCertificate).digest("hex");
  const pin: IcpPolicyPin = {
    profile: "AD-RB",
    policyOid: "1.3.6.1.4.1.32473.1",
    policyVersion: "synthetic-only",
    policyDigest: "a".repeat(64),
    trustBundleVersion: "synthetic-only",
    rootFingerprints: [root],
    validFrom: now - 60,
    validUntil: now + 3600,
    approvalDigest: "b".repeat(64),
  };
  const validator: LocalA1StagingValidator = {
    async preflight(input) {
      return {
        signerBindingRef: "synthetic:" + input.signerId,
        certificateSha256: input.certificateSha256,
        policyOid: pin.policyOid,
        policyDigest: pin.policyDigest,
        trustBundleVersion: pin.trustBundleVersion,
        rootFingerprint: root,
        identity: "match",
        path: "valid",
        certificatePolicy: "valid",
        revocation: "good",
        validatedAt: input.now,
        validUntil: input.now + 300,
      };
    },
    async validateRevision(input) {
      assert.equal(
        createHash("sha256").update(input.signedPdf).digest("hex"),
        input.pdfSha256,
      );
      assert.ok(findSignatures(input.signedPdf).length >= 1);
      return {
        ...(await validator.preflight(input)),
        contentDigest: input.contentDigest,
        pdfSha256: input.pdfSha256,
        profile: "valid",
        timestamp: "not_present",
      };
    },
  };
  const options = { pin, validator, database, storageService };
  const input = {
    submission: submissionFor(draft.riley),
    certificates: [signer.certificate, pki.caCertificate].map((value) =>
      value.toString("base64"),
    ),
  };
  const start = () => startLocalA1Staging(token, input, options);
  const signatureFor = (challenge: Awaited<ReturnType<typeof start>>) => ({
    sessionId: challenge.sessionId,
    signature: sign(
      "sha256",
      Buffer.from(challenge.signedAttributesDer, "base64"),
      signer.privateKeyPem,
    ).toString("base64"),
  });
  return { draft, token, options, input, start, signatureFor };
}
async function localSession(id: string) {
  const result = await database.query<{
    state: string;
    secret_data: string;
    revision_key: string;
  }>(
    "select state,secret_data,revision_key from provider_signing_sessions where id=$1",
    [id],
  );
  assert.ok(result.rows[0]);
  return result.rows[0];
}
async function assertNotCommitted(
  fixture: Awaited<ReturnType<typeof localFixture>>,
) {
  const row = await database.query<{
    status: string;
    revision_key: string | null;
    signed_pdf_key: string | null;
  }>("select status,revision_key,signed_pdf_key from envelopes where id=$1", [
    fixture.draft.envelopeId,
  ]);
  assert.equal(row.rows[0]?.status, "sent");
  assert.equal(row.rows[0]?.revision_key, null);
  assert.equal(row.rows[0]?.signed_pdf_key, null);
  const recipient = await database.query<{ status: string }>(
    "select status from signers where id=$1",
    [fixture.draft.riley.id],
  );
  assert.equal(recipient.rows[0]?.status, "notified");
  const events = await database.query(
    "select 1 from audit_events where envelope_id=$1 and event in ('signed','completed')",
    [fixture.draft.envelopeId],
  );
  assert.equal(events.rowCount, 0);
}
test("local A1 staging prepares a real PDF and validates the exact signature without committing", async () => {
  const f = await localFixture();
  const challenge = await f.start();
  const session = await localSession(challenge.sessionId);
  assert.equal(session.state, "pending");
  assert.ok(session.secret_data.startsWith("v1."));
  assert.ok(!session.secret_data.includes(f.token));
  assert.ok(!session.secret_data.includes(f.input.certificates[0]!));
  assert.ok(await stored(session.revision_key));
  const result = await completeLocalA1Staging(
    f.token,
    f.signatureFor(challenge),
    f.options,
  );
  assert.equal(result.stage, "validated_not_committed");
  assert.equal(result.signatureCount, 1);
  assert.match(result.pdfSha256, /^[a-f0-9]{64}$/);
  const ended = await localSession(challenge.sessionId);
  assert.equal(ended.state, "failed");
  assert.equal(ended.secret_data, "");
  assert.equal(await stored(session.revision_key), false);
  await assert.rejects(
    completeLocalA1Staging(f.token, f.signatureFor(challenge), f.options),
  );
  await assert.rejects(
    submitSigningForToken(f.token, f.input.submission, {
      database,
      storageService,
    }),
    (error) =>
      error instanceof SigningMutationError && error.statusCode === 503,
  );
  await assertNotCommitted(f);
});

test("local session replacement, wrong token, cancellation and expiry are isolated", async () => {
  const f = await localFixture();
  const first = await f.start();
  const firstKey = (await localSession(first.sessionId)).revision_key;
  const second = await f.start();
  assert.equal((await localSession(first.sessionId)).state, "failed");
  assert.equal(await stored(firstKey), false);
  await assert.rejects(
    completeLocalA1Staging(f.token, f.signatureFor(first), f.options),
  );
  await assert.rejects(
    completeLocalA1Staging("wrong-token", f.signatureFor(second), f.options),
  );
  await assert.rejects(
    cancelLocalA1Staging("wrong-token", second.sessionId, f.options),
  );
  assert.equal((await localSession(second.sessionId)).state, "pending");
  await cancelLocalA1Staging(f.token, second.sessionId, f.options);
  assert.equal((await localSession(second.sessionId)).secret_data, "");
  const third = await f.start();
  await database.query(
    "update provider_signing_sessions set expires_at=0 where id=$1",
    [third.sessionId],
  );
  await assert.rejects(
    completeLocalA1Staging(f.token, f.signatureFor(third), f.options),
  );
  assert.equal((await localSession(third.sessionId)).state, "failed");
  await assertNotCommitted(f);
});

test("local session refuses altered prepared PDF, signature and stale base revision", async () => {
  const f = await localFixture();
  const first = await f.start();
  const session = await localSession(first.sessionId);
  const storedBytes = (await storageService.getObject(session.revision_key))
    .body;
  const altered = Buffer.from(storedBytes);
  altered[10] = altered[10]! ^ 1;
  await storageService.putObject({
    body: altered,
    contentType: "application/pdf",
    key: session.revision_key,
  });
  await assert.rejects(
    completeLocalA1Staging(f.token, f.signatureFor(first), f.options),
    /Prepared PDF changed/,
  );
  assert.equal((await localSession(first.sessionId)).secret_data, "");
  const second = await f.start();
  const completion = f.signatureFor(second);
  const bad = Buffer.from(completion.signature, "base64");
  bad[0] = bad[0]! ^ 1;
  await assert.rejects(
    completeLocalA1Staging(
      f.token,
      { ...completion, signature: bad.toString("base64") },
      f.options,
    ),
  );
  assert.equal((await localSession(second.sessionId)).state, "failed");
  const third = await f.start();
  await database.query("update envelopes set revision_sha256=$1 where id=$2", [
    "c".repeat(64),
    f.draft.envelopeId,
  ]);
  await assert.rejects(
    completeLocalA1Staging(f.token, f.signatureFor(third), f.options),
  );
  await database.query(
    "update envelopes set revision_sha256=null where id=$1",
    [f.draft.envelopeId],
  );
  await cancelLocalA1Staging(f.token, third.sessionId, f.options);
  await assertNotCommitted(f);
});

test("only one concurrent local completion claims the pending session", async () => {
  const f = await localFixture();
  const challenge = await f.start();
  const input = f.signatureFor(challenge);
  const results = await Promise.allSettled([
    completeLocalA1Staging(f.token, input, f.options),
    completeLocalA1Staging(f.token, input, f.options),
  ]);
  assert.equal(
    results.filter((result) => result.status === "fulfilled").length,
    1,
  );
  assert.equal(
    results.filter((result) => result.status === "rejected").length,
    1,
  );
  assert.equal((await localSession(challenge.sessionId)).state, "failed");
  await assertNotCommitted(f);
});

test("local staging refuses unavailable trust, mismatched report and private wire fields", async () => {
  const f = await localFixture();
  assert.ok(
    !localA1StartSchema.safeParse({ ...f.input, password: "synthetic" })
      .success,
  );
  assert.ok(
    !localA1StartSchema.safeParse({
      ...f.input,
      submission: {
        ...f.input.submission,
        fields: [{ ...f.input.submission.fields[0], privateKey: "synthetic" }],
      },
    }).success,
  );
  await assert.rejects(
    startLocalA1Staging(f.token, f.input, {
      ...f.options,
      validator: {
        ...f.options.validator,
        async preflight(input) {
          return {
            ...(await f.options.validator.preflight(input)),
            revocation: "unknown",
          };
        },
      },
    }),
  );
  const challenge = await f.start();
  await assert.rejects(
    completeLocalA1Staging(f.token, f.signatureFor(challenge), {
      ...f.options,
      validator: {
        ...f.options.validator,
        async validateRevision(input) {
          return {
            ...(await f.options.validator.validateRevision(input)),
            pdfSha256: "d".repeat(64),
          };
        },
      },
    }),
  );
  assert.equal((await localSession(challenge.sessionId)).state, "failed");
  await assertNotCommitted(f);
});

test("initial and next-step WhatsApp invitations use current links only after primary email", async () => {
  const draft = await createDraft();
  const requests: string[] = [];
  const runtime = {
    transport: {
      wabaId: "902100123",
      phoneNumberId: "902100456",
      graphVersion: "v27.0",
      accessToken: "synthetic-only",
      appUrl: "https://sign.example.test",
      inviteTemplate: "fixture_sign",
    },
    fetcher: (async (_url, init) => {
      const wire = JSON.parse(String(init?.body));
      const token = wire.template.components[1].parameters[0].text as string;
      requests.push(token);
      return Response.json({
        messaging_product: "whatsapp",
        messages: [
          { id: "wamid.lifecycle_" + requests.length + "_" + draft.envelopeId },
        ],
      });
    }) as typeof fetch,
  };
  const edit = (signer: { id: string; name: string }, email: string) => ({
    id: signer.id,
    name: signer.name,
    email,
    whatsappPhone: "+55 16 91234-5678",
    whatsappOptIn: { confirmed: true, source: "sender_attestation" },
  });
  await replaceDraftEnvelopeSigners(
    draft.userId,
    draft.envelopeId,
    {
      signers: [
        edit(draft.riley, "riley@example.test"),
        edit(draft.casey, "casey@example.test"),
      ],
    },
    database,
    { uiWhatsApp: true, whatsappRuntime: runtime },
  );
  const input = {
    senderEmail: "sam@example.test",
    senderName: "Sam Sender",
    signatureLevel: "simple" as const,
  };
  await assert.rejects(
    sendDraftEnvelope(draft.userId, draft.envelopeId, input, {
      database,
      whatsappRuntime: null,
    }),
  );
  assert.equal(requests.length, 0);
  await sendDraftEnvelope(draft.userId, draft.envelopeId, input, {
    database,
    whatsappRuntime: runtime,
  });
  assert.equal(requests.length, 1);
  const first = await database.query(
    "select signing_token_hash,status from signers where id=$1",
    [draft.riley.id],
  );
  assert.equal(
    first.rows[0]?.signing_token_hash,
    createHash("sha256").update(requests[0]!).digest("hex"),
  );
  {
    const { disclosure } = await getSigningPayloadForToken(requests[0]!, {
      database,
    });
    await recordSignerConsent(
      requests[0]!,
      {
        disclosureVersion: disclosure.version,
        ...(disclosure.digest ? { disclosureDigest: disclosure.digest } : {}),
      },
      { database },
    );
  }
  await submitSigningForToken(requests[0]!, submissionFor(draft.riley), {
    database,
    storageService,
    whatsappRuntime: runtime,
  });
  assert.equal(requests.length, 2);
  const second = await database.query(
    "select signing_token_hash,status from signers where id=$1",
    [draft.casey.id],
  );
  assert.equal(
    second.rows[0]?.signing_token_hash,
    createHash("sha256").update(requests[1]!).digest("hex"),
  );
  const attempts = await database.query(
    "select purpose,outcome from whatsapp_invitation_attempts where signer_id=any($1::text[]) order by purpose",
    [[draft.riley.id, draft.casey.id]],
  );
  assert.deepEqual(attempts.rows, [
    { purpose: "initial", outcome: "accepted" },
    { purpose: "next_step", outcome: "accepted" },
  ]);
});

test("local staging rejects changed session metadata and a validator-mutated PDF", async () => {
  const f = await localFixture();
  const first = await f.start();
  const original = await localSession(first.sessionId);
  await database.query(
    "update provider_signing_sessions set submitted_at=submitted_at+1 where id=$1",
    [first.sessionId],
  );
  await assert.rejects(
    completeLocalA1Staging(f.token, f.signatureFor(first), f.options),
  );
  assert.equal((await localSession(first.sessionId)).state, "pending");
  await database.query(
    "update provider_signing_sessions set submitted_at=submitted_at-1 where id=$1",
    [first.sessionId],
  );
  await cancelLocalA1Staging(f.token, first.sessionId, f.options);
  assert.equal(await stored(original.revision_key), false);
  const next = await f.start();
  await assert.rejects(
    completeLocalA1Staging(f.token, f.signatureFor(next), {
      ...f.options,
      validator: {
        ...f.options.validator,
        async validateRevision(input) {
          const report = await f.options.validator.validateRevision(input);
          input.signedPdf[10] = input.signedPdf[10]! ^ 1;
          return report;
        },
      },
    }),
  );
  assert.equal((await localSession(next.sessionId)).secret_data, "");
  await assertNotCommitted(f);
});

test("local A1 disposable completion persists two sequential signatures and exact final artifacts", async () => {
  const f = await localFixture();
  const first = await f.start();
  const firstSession = await localSession(first.sessionId);
  const firstDone = await completeLocalA1Disposable(
    f.token,
    f.signatureFor(first),
    f.options,
  );
  assert.equal(firstDone.stage, "committed_in_disposable_test");
  assert.equal(firstDone.signatureCount, 1);
  assert.equal((await localSession(first.sessionId)).state, "completed");
  assert.equal((await localSession(first.sessionId)).secret_data, "");
  const firstBytes = (await storageService.getObject(firstSession.revision_key))
    .body;
  const intermediate = await database.query(
    "select status,revision_key,revision_sha256 from envelopes where id=$1",
    [f.draft.envelopeId],
  );
  assert.deepEqual(intermediate.rows[0], {
    status: "sent",
    revision_key: firstSession.revision_key,
    revision_sha256: firstDone.pdfSha256,
  });
  const participants = await database.query(
    "select status,signing_token_hash,spent_signing_token_hash from signers where id=$1",
    [f.draft.riley.id],
  );
  assert.equal(participants.rows[0]?.status, "signed");
  assert.equal(participants.rows[0]?.signing_token_hash, null);
  assert.equal(
    participants.rows[0]?.spent_signing_token_hash,
    createHash("sha256").update(f.token).digest("hex"),
  );
  await assert.rejects(
    completeLocalA1Disposable(f.token, f.signatureFor(first), f.options),
  );
  const token = await linkFor(f.draft.casey.id);
  const signer = pki.issueSigner({ commonName: f.draft.casey.name });
  const second = await startLocalA1Staging(
    token,
    {
      submission: submissionFor(f.draft.casey),
      certificates: [signer.certificate, pki.caCertificate].map((cert) =>
        cert.toString("base64"),
      ),
    },
    f.options,
  );
  const secondInput = {
    sessionId: second.sessionId,
    signature: sign(
      "sha256",
      Buffer.from(second.signedAttributesDer, "base64"),
      signer.privateKeyPem,
    ).toString("base64"),
  };
  const secondDone = await completeLocalA1Disposable(
    token,
    secondInput,
    f.options,
  );
  assert.equal(secondDone.signatureCount, 2);
  const final = await database.query(
    "select status,revision_key,revision_sha256,signed_pdf_key,signed_pdf_sha256,evidence_key,evidence_sha256,recipient_evidence_sha256 from envelopes where id=$1",
    [f.draft.envelopeId],
  );
  const row = final.rows[0]!;
  assert.equal(row.status, "completed");
  assert.equal(row.signed_pdf_sha256, secondDone.pdfSha256);
  assert.equal(row.revision_sha256, secondDone.pdfSha256);
  const bytes = (await storageService.getObject(row.signed_pdf_key)).body;
  assert.equal(
    createHash("sha256").update(bytes).digest("hex"),
    secondDone.pdfSha256,
  );
  assert.deepEqual(
    Buffer.from(bytes.subarray(0, firstBytes.length)),
    Buffer.from(firstBytes),
  );
  assert.equal(findSignatures(bytes).length, 2);
  assert.equal(await stored(firstSession.revision_key), false);
  assert.ok(await stored(row.revision_key));
  assert.ok(await stored(row.evidence_key));
  assert.ok(await stored(getRecipientCertificateKey(row.evidence_key)));
  assert.deepEqual(await sessionStates(f.draft.envelopeId), [
    "completed",
    "completed",
  ]);
  assert.equal((await verifyAuditChain(f.draft.envelopeId, database)).ok, true);
  const events = await database.query(
    "select event,metadata from audit_events where envelope_id=$1 and event in ('signed','completed')",
    [f.draft.envelopeId],
  );
  assert.equal(
    events.rows.filter((event) => event.event === "signed").length,
    2,
  );
  assert.equal(
    events.rows.filter((event) => event.event === "completed").length,
    1,
  );
  for (const event of events.rows.filter((event) => event.event === "signed")) {
    assert.equal(event.metadata.localA1Evidence.synthetic, true);
    assert.match(
      event.metadata.localA1Evidence.signerBindingSha256,
      /^[a-f0-9]{64}$/,
    );
    assert.equal(event.metadata.providerSignature, undefined);
    assert.equal(event.metadata.localA1Evidence.signerBindingRef, undefined);
  }
});

test("local A1 disposable completion rolls back revision, signer, audit and session on SQL fault", async () => {
  const f = await localFixture();
  const challenge = await f.start();
  const session = await localSession(challenge.sessionId);
  let injected = false;
  const fault = afterStatement(
    database,
    (sql) =>
      !injected &&
      sql.includes("spent_signing_token_hash = signing_token_hash"),
    async () => {
      injected = true;
      throw new Error("synthetic transaction fault");
    },
  );
  await assert.rejects(
    completeLocalA1Disposable(f.token, f.signatureFor(challenge), {
      ...f.options,
      database: fault,
    }),
    /synthetic transaction fault/,
  );
  assert.ok(injected);
  await assertNotCommitted(f);
  assert.equal((await localSession(challenge.sessionId)).state, "failed");
  assert.equal((await localSession(challenge.sessionId)).secret_data, "");
  assert.equal(await stored(session.revision_key), false);
  const retry = await f.start();
  await completeLocalA1Disposable(f.token, f.signatureFor(retry), f.options);
  assert.equal((await localSession(retry.sessionId)).state, "completed");
});

test("local A1 disposable completion rejects a concurrent duplicate without deleting winner", async () => {
  const f = await localFixture();
  const challenge = await f.start();
  const session = await localSession(challenge.sessionId);
  const input = f.signatureFor(challenge);
  const results = await Promise.allSettled([
    completeLocalA1Disposable(f.token, input, f.options),
    completeLocalA1Disposable(f.token, input, f.options),
  ]);
  assert.equal(results.filter((item) => item.status === "fulfilled").length, 1);
  assert.equal(results.filter((item) => item.status === "rejected").length, 1);
  assert.equal((await localSession(challenge.sessionId)).state, "completed");
  assert.ok(await stored(session.revision_key));
  const events = await database.query(
    "select 1 from audit_events where envelope_id=$1 and event='signed'",
    [f.draft.envelopeId],
  );
  assert.equal(events.rowCount, 1);
});

test("local A1 disposable completion refuses earlier identity drift and rolls back failed final artifacts", async () => {
  const f = await localFixture();
  const first = await f.start();
  const initial = await localSession(first.sessionId);
  const firstDone = await completeLocalA1Disposable(
    f.token,
    f.signatureFor(first),
    f.options,
  );
  const token = await linkFor(f.draft.casey.id);
  const signer = pki.issueSigner({ commonName: f.draft.casey.name });
  const input = {
    submission: submissionFor(f.draft.casey),
    certificates: [signer.certificate, pki.caCertificate].map((cert) =>
      cert.toString("base64"),
    ),
  };
  const start = () => startLocalA1Staging(token, input, f.options);
  const signChallenge = (challenge: Awaited<ReturnType<typeof start>>) => ({
    sessionId: challenge.sessionId,
    signature: sign(
      "sha256",
      Buffer.from(challenge.signedAttributesDer, "base64"),
      signer.privateKeyPem,
    ).toString("base64"),
  });
  const identity = { envelopeId: f.draft.envelopeId, userId: f.draft.userId };
  const finalKeys = [
    buildEnvelopeSignedPdfKey(identity),
    buildEnvelopeCertificateKey({ ...identity, audience: "internal" }),
    buildEnvelopeCertificateKey({ ...identity, audience: "recipient" }),
  ];
  async function assertIntermediate() {
    const row = await database.query(
      "select status,revision_key,revision_sha256,signed_pdf_key from envelopes where id=$1",
      [f.draft.envelopeId],
    );
    assert.deepEqual(row.rows[0], {
      status: "sent",
      revision_key: initial.revision_key,
      revision_sha256: firstDone.pdfSha256,
      signed_pdf_key: null,
    });
    assert.ok(await stored(initial.revision_key));
    const next = await database.query(
      "select status,signing_token_hash from signers where id=$1",
      [f.draft.casey.id],
    );
    assert.equal(next.rows[0]?.status, "notified");
    assert.equal(
      next.rows[0]?.signing_token_hash,
      createHash("sha256").update(token).digest("hex"),
    );
    const events = await database.query(
      "select event from audit_events where envelope_id=$1 and event in ('signed','completed')",
      [f.draft.envelopeId],
    );
    assert.deepEqual(events.rows, [{ event: "signed" }]);
    for (const key of finalKeys) assert.equal(await stored(key), false);
  }
  const changed = await start();
  await assert.rejects(
    completeLocalA1Disposable(token, signChallenge(changed), {
      ...f.options,
      validator: {
        ...f.options.validator,
        async preflight(request) {
          const report = await f.options.validator.preflight(request);
          return request.signerId === f.draft.riley.id
            ? { ...report, signerBindingRef: "synthetic:changed" }
            : report;
        },
      },
    }),
  );
  assert.equal((await localSession(changed.sessionId)).state, "failed");
  await assertIntermediate();

  const candidate = await start();
  const session = await localSession(candidate.sessionId);
  let injected = false;
  const fault = afterStatement(
    database,
    (sql) => !injected && sql.includes("signed_pdf_sha256 = $6"),
    async () => {
      injected = true;
      throw new Error("synthetic final transaction fault");
    },
  );
  await assert.rejects(
    completeLocalA1Disposable(token, signChallenge(candidate), {
      ...f.options,
      database: fault,
    }),
    /synthetic final transaction fault/,
  );
  assert.ok(injected);
  await assertIntermediate();
  assert.equal((await localSession(candidate.sessionId)).state, "failed");
  assert.equal(await stored(session.revision_key), false);
  const retry = await start();
  const completed = await completeLocalA1Disposable(
    token,
    signChallenge(retry),
    f.options,
  );
  assert.equal(completed.signatureCount, 2);
  for (const key of finalKeys) assert.ok(await stored(key));
  assert.equal((await verifyAuditChain(f.draft.envelopeId, database)).ok, true);
});

test("local A1 disposable completion rejects non-synthetic policy before touching session state", async () => {
  const f = await localFixture();
  const challenge = await f.start();
  await assert.rejects(
    completeLocalA1Disposable(f.token, f.signatureFor(challenge), {
      ...f.options,
      pin: { ...f.options.pin, policyVersion: "not-a-fixture" },
    }),
  );
  assert.equal((await localSession(challenge.sessionId)).state, "pending");
  await cancelLocalA1Staging(f.token, challenge.sessionId, f.options);
  await assertNotCommitted(f);
});

test("local A1 staging recipient payload refuses production activation and never advertises legacy redirect", async () => {
  const f = await localFixture();
  const payload = await getSigningPayloadForToken(f.token, { database });
  assert.deepEqual(payload.icpSigning, {
    status: "unavailable",
    method: "local_a1",
  });
  assert.equal(payload.providerSignature, null);
  assert.equal("endpoints" in payload.icpSigning!, false);
  await assert.rejects(
    submitSigningForToken(f.token, f.input.submission, {
      database,
      storageService,
    }),
    { statusCode: 503 },
  );
  await assertNotCommitted(f);
});
