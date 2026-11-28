import { createHash, randomBytes, timingSafeEqual } from "node:crypto";
import { z } from "zod";
import {
  getDb,
  queryOne,
  withTransaction,
  type DbPool,
  type DbExecutor,
} from "./db/connection.ts";
import { prepareCertificateRevision } from "./certificate-revision.ts";
import {
  localA1ChallengeSchema,
  localA1CompleteSchema,
  localA1PublicChainSchema,
  type LocalA1Challenge,
} from "./local-a1-contract.ts";
import {
  localA1StartSchema,
  localA1SubmissionSchema,
} from "./local-a1-session-contract.ts";
import {
  prepareSignerSubmission,
  SigningMutationError,
  submitLocalA1ForDisposableTest,
  type PreparedSignerSubmission,
  type LocalA1TransactionProof,
} from "./signing.ts";
import { requireDisposableA1Database } from "./local-a1-test-boundary.ts";
import { findSignatures } from "./services/pdf-incremental.ts";
import { readCms } from "./services/pdf-ltv.ts";
import type { SignerCheckMethod } from "./signer-checks.ts";
import { hashOpaqueToken } from "./services/opaque-tokens.ts";
import {
  decryptPrivateKey,
  encryptPrivateKey,
  secretKeyFor,
} from "./services/seal-identity.ts";
import {
  createStorageService,
  type StorageService,
} from "./services/storage.ts";
import { buildSignerRevisionKey } from "./services/storage-keys.ts";
import {
  parseIcpPolicyPin,
  prepareLocalPolicyAttributes,
  requireIcpValidation,
  type IcpPolicyPin,
  type IcpValidationReport,
  type IcpValidationRequest,
} from "./services/icp-brasil-policy.ts";
import {
  checkPreparedLocalRevision,
  fillValidatedLocalRevision,
  checkLocalFinalArtifact,
  type ExpectedLocalFinalSignature,
} from "./services/local-a1-revision.ts";
import type { EnvSource } from "./utils/env.ts";
import {
  localA1EvidenceIsCurrent,
  matchesLocalA1Session,
} from "./local-a1-binding.ts";

// Intentionally unmounted. This staging lifecycle exercises the real
// revision/session code without permitting qualified signature completion.
// The approved PKIX/identity/revocation adapter and final PDF policy must
// exist before wiring it to a production route or submission.
const POLICY = "icp_brasil_pades_v1";
const PROVIDER = "local_a1";
const SESSION_SECONDS = 10 * 60;
const SECRET_CONTEXT = "brsignudoc/local-a1-session/v1";
const hex = z.string().regex(/^[a-f0-9]{64}$/);
const secretSchema = z
  .object({
    binding: z
      .object({
        id: localA1ChallengeSchema.shape.sessionId,
        envelopeId: z.string().min(1),
        signerId: z.string().min(1),
        baseSha256: hex.nullable(),
        contentDigest: hex,
        revisionKey: z.string().min(1),
        expiresAt: z.number().int().positive(),
        submittedAt: z.number().int().positive(),
      })
      .strict(),
    tokenHash: hex,
    certificateSha256: hex,
    certificates: localA1PublicChainSchema,
    signedAttributesDer: localA1ChallengeSchema.shape.signedAttributesDer,
    preparedSha256: hex,
    sourcePdfHash: hex,
    policyFingerprint: hex,
    signerBindingRef: z.string().min(1).max(256),
    submission: localA1SubmissionSchema,
  })
  .strict();
type Secret = z.infer<typeof secretSchema>;
type Session = {
  id: string;
  envelopeId: string;
  signerId: string;
  baseSha256: string | null;
  contentDigest: string;
  revisionKey: string;
  secretData: string;
  expiresAt: number;
  submittedAt: number;
  state: "pending" | "signing" | "failed" | "completed";
};
type LockedContext = {
  status: string;
  part11: boolean;
  delivery: string;
  signaturePolicy: string | null;
  signatureProvider: string | null;
  level: string;
  revisionSha256: string | null;
  sourcePdfHash: string;
  expiresAt: number | null;
  tokenHash: string | null;
  tokenExpiresAt: number | null;
  signerStatus: string;
  role: string;
  consentedAt: number | null;
};

type IdentityCheck = {
  envelopeId: string;
  signerId: string;
  certificates: readonly Uint8Array[];
  certificateSha256: string;
  policy: IcpPolicyPin;
  now: number;
};
type PreflightResult = {
  signerBindingRef: string;
  certificateSha256: string;
  policyOid: string;
  policyDigest: string;
  trustBundleVersion: string;
  rootFingerprint: string;
  identity: "match" | "mismatch" | "unknown";
  path: "valid" | "invalid" | "unknown";
  certificatePolicy: "valid" | "invalid" | "unknown";
  revocation: "good" | "revoked" | "unknown";
  validatedAt: number;
  validUntil: number;
};

/** This is a server-side integration contract, not provider wire data.
 * No production adapter is registered. Never create reports from client
 * JSON or accept a validation boolean from a certificate/PSC response.
 */
export interface LocalA1StagingValidator {
  preflight(input: IdentityCheck): Promise<PreflightResult>;
  validateRevision(
    input: IdentityCheck & {
      signerBindingRef: string;
      contentDigest: string;
      signedPdf: Uint8Array;
      pdfSha256: string;
    },
  ): Promise<IcpValidationReport & { pdfSha256: string }>;
}

type Options = {
  pin: IcpPolicyPin;
  validator: LocalA1StagingValidator;
  database?: DbPool;
  storageService?: StorageService;
  env?: EnvSource;
  verifiedMethods?: readonly SignerCheckMethod[];
};

function unavailable(): never {
  throw new SigningMutationError(
    "A sessão de assinatura A1 não está disponível. Abra o link novamente.",
    409,
  );
}
function timestamp() {
  return Math.floor(Date.now() / 1000);
}
function sha256(bytes: Uint8Array | string) {
  return createHash("sha256").update(bytes).digest("hex");
}
function policyFingerprint(pin: IcpPolicyPin) {
  // parseIcpPolicyPin returns the schema's canonical field order.
  return sha256(JSON.stringify(pin));
}
function sameHash(a: string, b: string) {
  return (
    /^[a-f0-9]{64}$/.test(a) &&
    /^[a-f0-9]{64}$/.test(b) &&
    timingSafeEqual(Buffer.from(a, "hex"), Buffer.from(b, "hex"))
  );
}
function fromBase64(value: string) {
  const bytes = Buffer.from(value, "base64");
  if (bytes.toString("base64") !== value) unavailable();
  return bytes;
}

function seal(secret: Secret, env: EnvSource) {
  return encryptPrivateKey(
    JSON.stringify(secret),
    secretKeyFor(SECRET_CONTEXT, env),
  );
}
function open(value: string, env: EnvSource): Secret {
  try {
    const decrypted = decryptPrivateKey(
      value,
      secretKeyFor(SECRET_CONTEXT, env),
    );
    if (!decrypted) unavailable();
    return secretSchema.parse(JSON.parse(decrypted));
  } catch {
    return unavailable();
  }
}

function assertMethod(prepared: PreparedSignerSubmission) {
  const { envelope, signer } = prepared.context;
  if (
    envelope.signaturePolicy !== POLICY ||
    envelope.signatureProvider !== PROVIDER ||
    envelope.signatureLevel !== "qualified" ||
    envelope.part11 ||
    signer.role === "approver"
  )
    unavailable();
}

async function lockContext(
  tx: DbExecutor,
  envelopeId: string,
  signerId: string,
) {
  // Keep the existing envelope -> signer lock ordering. No network or
  // storage access while locks are held.
  const envelope = await queryOne<
    Omit<
      LockedContext,
      "tokenHash" | "tokenExpiresAt" | "signerStatus" | "role" | "consentedAt"
    >
  >(
    tx,
    `
    select status, part11, delivery, signature_policy as "signaturePolicy",
      signature_provider as "signatureProvider", signature_level as level,
      revision_sha256 as "revisionSha256", source_pdf_hash as "sourcePdfHash",
      expires_at as "expiresAt"
    from envelopes where id=$1 for no key update
  `,
    [envelopeId],
  );
  if (!envelope) unavailable();
  const signer = await queryOne<
    Pick<
      LockedContext,
      "tokenHash" | "tokenExpiresAt" | "signerStatus" | "role" | "consentedAt"
    >
  >(
    tx,
    `
    select signing_token_hash as "tokenHash", signing_token_expires_at as "tokenExpiresAt",
      status as "signerStatus", role, consented_at as "consentedAt"
    from signers where id=$1 and envelope_id=$2 for no key update
  `,
    [signerId, envelopeId],
  );
  if (!signer) unavailable();
  return { ...envelope, ...signer };
}
function assertContext(
  row: LockedContext,
  tokenHash: string,
  baseSha256: string | null,
  now: number,
) {
  if (
    row.status !== "sent" ||
    row.part11 ||
    row.delivery !== "email" ||
    row.signaturePolicy !== POLICY ||
    row.signatureProvider !== PROVIDER ||
    row.level !== "qualified" ||
    row.revisionSha256 !== baseSha256 ||
    row.signerStatus !== "notified" ||
    row.role !== "signer" ||
    row.consentedAt === null ||
    !row.tokenHash ||
    !sameHash(row.tokenHash, tokenHash) ||
    (row.expiresAt !== null && row.expiresAt <= now) ||
    (row.tokenExpiresAt !== null && row.tokenExpiresAt <= now)
  )
    unavailable();
}
async function assertSequential(tx: DbExecutor, envelopeId: string) {
  const row = await queryOne<{ incompatible: boolean }>(
    tx,
    `
    select exists (
      select 1 from signers where envelope_id=$1 and role='approver'
      union all
      select 1 from signers where envelope_id=$1 and role='signer'
        group by signing_step having count(*) > 1
    ) as incompatible
  `,
    [envelopeId],
  );
  if (!row || row.incompatible) unavailable();
}

function checkPreflight(
  input: IdentityCheck,
  report: PreflightResult,
  expectedBinding?: string,
) {
  const p = input.policy;
  if (
    !report.signerBindingRef ||
    report.signerBindingRef.length > 256 ||
    (expectedBinding !== undefined &&
      report.signerBindingRef !== expectedBinding) ||
    report.certificateSha256 !== input.certificateSha256 ||
    report.policyOid !== p.policyOid ||
    report.policyDigest !== p.policyDigest ||
    report.trustBundleVersion !== p.trustBundleVersion ||
    !p.rootFingerprints.includes(report.rootFingerprint) ||
    report.identity !== "match" ||
    report.path !== "valid" ||
    report.certificatePolicy !== "valid" ||
    report.revocation !== "good" ||
    !Number.isSafeInteger(report.validatedAt) ||
    report.validatedAt <= 0 ||
    report.validatedAt > input.now ||
    !Number.isSafeInteger(report.validUntil) ||
    report.validUntil <= input.now
  )
    unavailable();
  return report.signerBindingRef;
}

const sessionProjection = `id, envelope_id as "envelopeId", signer_id as "signerId",
  base_sha256 as "baseSha256", content_digest as "contentDigest",
  revision_key as "revisionKey", secret_data as "secretData",
  expires_at as "expiresAt", submitted_at as "submittedAt", state`;
async function readSession(database: DbExecutor, id: string, lock = false) {
  return queryOne<Session>(
    database,
    `
    select ${sessionProjection} from provider_signing_sessions
    where id=$1 and provider='local_a1' and signature_policy='icp_brasil_pades_v1'
      and level='qualified' ${lock ? "for no key update" : ""}
  `,
    [id],
  );
}

// Match the existing retention behavior: only a state owner can fail and
// delete its prepared revision. Failed keys stay tracked for cleanup retry.
async function discard(
  session: Pick<Session, "id" | "revisionKey">,
  from: "pending" | "signing",
  database: DbPool,
  storage: StorageService,
) {
  const result = await database.query(
    `
    update provider_signing_sessions set state='failed', secret_data=''
    where id=$1 and state=$2 and provider='local_a1' and signature_policy='icp_brasil_pades_v1'
  `,
    [session.id, from],
  );
  if (result.rowCount === 1) {
    await storage.deleteObject(session.revisionKey).catch(() => undefined);
  }
  return result.rowCount === 1;
}

/** Prepares a token-bound local challenge for staging. No live route calls it. */
export async function startLocalA1Staging(
  token: string,
  input: unknown,
  options: Options,
): Promise<LocalA1Challenge> {
  const {
    database = getDb(),
    storageService = createStorageService(),
    env = process.env,
    verifiedMethods = [],
    validator,
  } = options;
  const parsed = localA1StartSchema.parse(input);
  const now = timestamp();
  const pin = parseIcpPolicyPin(options.pin, now);
  if (pin.profile !== "AD-RB") unavailable();
  const prepared = await prepareSignerSubmission(token, parsed.submission, {
    database,
    verifiedMethods,
    submittedAt: now,
  });
  assertMethod(prepared);
  const { envelope, signer } = prepared.context;
  const signerId = signer.id;
  if (!signerId) unavailable();
  const certificates = parsed.certificates.map(fromBase64);
  const revision = await prepareCertificateRevision(
    prepared,
    storageService,
    "Assinatura eletrônica com certificado A1",
  );
  const attrs = prepareLocalPolicyAttributes(
    pin,
    certificates,
    revision.digest,
    now,
  );
  const identity: IdentityCheck = {
    envelopeId: envelope.id,
    signerId,
    certificates,
    certificateSha256: attrs.certificateSha256,
    policy: pin,
    now,
  };
  const report = await validator.preflight(identity);
  const checkedAt = timestamp();
  const signerBindingRef = checkPreflight(
    { ...identity, now: checkedAt },
    report,
  );
  const expiresAt = Math.min(
    checkedAt + SESSION_SECONDS,
    pin.validUntil,
    report.validUntil,
    envelope.expiresAt ?? Number.MAX_SAFE_INTEGER,
    signer.signingTokenExpiresAt ?? Number.MAX_SAFE_INTEGER,
  );
  if (expiresAt <= checkedAt) unavailable();
  const sessionId = randomBytes(24).toString("base64url");
  const revisionKey = buildSignerRevisionKey({
    envelopeId: envelope.id,
    sessionId,
    sourcePdfKey: envelope.sourcePdfKey,
    userId: envelope.userId,
  });
  const secret: Secret = {
    binding: {
      id: sessionId,
      envelopeId: envelope.id,
      signerId,
      baseSha256: envelope.revisionSha256 ?? null,
      contentDigest: revision.digest.toString("hex"),
      revisionKey,
      expiresAt,
      submittedAt: prepared.submittedAt,
    },
    tokenHash: hashOpaqueToken(token),
    certificateSha256: attrs.certificateSha256,
    certificates: parsed.certificates,
    signedAttributesDer: attrs.signedAttributesDer.toString("base64"),
    preparedSha256: sha256(revision.bytes),
    sourcePdfHash: envelope.sourcePdfHash,
    policyFingerprint: policyFingerprint(pin),
    signerBindingRef,
    submission: parsed.submission,
  };
  checkPreparedLocalRevision(
    revision.bytes,
    secret.preparedSha256,
    revision.digest,
  );
  const secretData = seal(secret, env);
  await storageService.putObject({
    body: revision.bytes,
    contentType: "application/pdf",
    key: revisionKey,
  });
  let earlier: { revisionKey: string }[];
  try {
    earlier = await withTransaction(async (tx) => {
      const current = await lockContext(tx, envelope.id, signerId);
      const lockedAt = timestamp();
      assertContext(
        current,
        secret.tokenHash,
        envelope.revisionSha256 ?? null,
        lockedAt,
      );
      if (
        current.sourcePdfHash !== envelope.sourcePdfHash ||
        lockedAt >= expiresAt ||
        !localA1EvidenceIsCurrent(lockedAt, pin, {
          validFrom: report.validatedAt,
          validUntil: report.validUntil,
        })
      )
        unavailable();
      await assertSequential(tx, envelope.id);
      const active = await queryOne<{ id: string }>(
        tx,
        `
        select id from provider_signing_sessions where signer_id=$1 and state='signing' limit 1
      `,
        [signerId],
      );
      if (active) unavailable();
      const superseded = await tx.query<{ revisionKey: string }>(
        `
        update provider_signing_sessions set state='failed', secret_data=''
        where signer_id=$1 and state='pending' and provider='local_a1'
        returning revision_key as "revisionKey"
      `,
        [signerId],
      );
      await tx.query(
        `
        insert into provider_signing_sessions
          (id,envelope_id,signer_id,provider,level,signature_policy,state,base_sha256,
            revision_key,content_digest,secret_data,submitted_at,created_at,expires_at)
        values ($1,$2,$3,'local_a1','qualified','icp_brasil_pades_v1','pending',$4,$5,$6,$7,$8,$9,$10)
      `,
        [
          sessionId,
          envelope.id,
          signerId,
          envelope.revisionSha256 ?? null,
          revisionKey,
          revision.digest.toString("hex"),
          secretData,
          prepared.submittedAt,
          lockedAt,
          expiresAt,
        ],
      );
      return superseded.rows;
    }, database);
  } catch (error) {
    await storageService.deleteObject(revisionKey).catch(() => undefined);
    throw error;
  }
  for (const row of earlier)
    await storageService.deleteObject(row.revisionKey).catch(() => undefined);
  return localA1ChallengeSchema.parse({
    sessionId,
    signedAttributesDer: secret.signedAttributesDer,
    algorithm: attrs.algorithm,
    expiresAt,
  });
}

/**
 * Validate a candidate PDF revision, but DO NOT mark a signer signed.
 * This function deliberately discards staging artifacts on success too:
 * completed in the shared session table means a committed signature.
 * Production finalization requires reviewed policy-compatible final PDF
 * sealing/validation and an approved validator, not an injected fixture.
 */
export async function completeLocalA1Staging(
  token: string,
  input: unknown,
  options: Options,
) {
  const result = await completeLocalA1(token, input, options, false);
  if (result.stage !== "validated_not_committed") unavailable();
  return result;
}

/** Synthetic commit exercise: no production caller or public route. */
export async function completeLocalA1Disposable(
  token: string,
  input: unknown,
  options: Options & { database: DbPool },
) {
  await requireDisposableA1Database(options.database);
  if (
    options.pin.policyVersion !== "synthetic-only" ||
    options.pin.trustBundleVersion !== "synthetic-only"
  )
    unavailable();
  const result = await completeLocalA1(token, input, options, true);
  if (result.stage !== "committed_in_disposable_test") unavailable();
  return result;
}

async function completeLocalA1(
  token: string,
  input: unknown,
  options: Options,
  commit: boolean,
) {
  const {
    database = getDb(),
    storageService = createStorageService(),
    env = process.env,
    verifiedMethods = [],
    validator,
  } = options;
  const parsed = localA1CompleteSchema.parse(input);
  const session = await readSession(database, parsed.sessionId);
  if (!session || session.state !== "pending") unavailable();
  const secret = open(session.secretData, env);
  if (!sameHash(secret.tokenHash, hashOpaqueToken(token))) unavailable();
  if (session.expiresAt <= timestamp()) {
    await discard(session, "pending", database, storageService);
    unavailable();
  }
  if (!matchesLocalA1Session(secret.binding, session)) unavailable();
  const pin = parseIcpPolicyPin(options.pin, timestamp());
  if (
    pin.profile !== "AD-RB" ||
    policyFingerprint(pin) !== secret.policyFingerprint
  )
    unavailable();
  // Recheck consent, signer checks, assignment and field validity before claim.
  const prepared = await prepareSignerSubmission(token, secret.submission, {
    database,
    verifiedMethods,
    submittedAt: session.submittedAt,
  });
  assertMethod(prepared);
  if (
    prepared.context.envelope.id !== session.envelopeId ||
    prepared.context.signer.id !== session.signerId
  )
    unavailable();
  await withTransaction(async (tx) => {
    const row = await lockContext(tx, session.envelopeId, session.signerId);
    const now = timestamp();
    assertContext(row, secret.tokenHash, session.baseSha256, now);
    if (row.sourcePdfHash !== secret.sourcePdfHash) unavailable();
    await assertSequential(tx, session.envelopeId);
    const current = await readSession(tx, session.id, true);
    if (
      !current ||
      current.state !== "pending" ||
      current.secretData !== session.secretData ||
      !matchesLocalA1Session(secret.binding, current)
    )
      unavailable();
    const claim = await tx.query(
      `
      update provider_signing_sessions set state='signing'
      where id=$1 and signer_id=$2 and envelope_id=$3 and state='pending'
        and provider='local_a1' and signature_policy='icp_brasil_pades_v1' and expires_at>$4
    `,
      [session.id, session.signerId, session.envelopeId, now],
    );
    if (claim.rowCount !== 1) unavailable();
  }, database);
  let committed = false;
  try {
    const certificates = secret.certificates.map(fromBase64);
    const digest = Buffer.from(hex.parse(session.contentDigest), "hex");
    const now = timestamp();
    const identity: IdentityCheck = {
      envelopeId: session.envelopeId,
      signerId: session.signerId,
      certificates,
      certificateSha256: secret.certificateSha256,
      policy: pin,
      now,
    };
    const preflight = await validator.preflight(identity);
    checkPreflight(
      { ...identity, now: timestamp() },
      preflight,
      secret.signerBindingRef,
    );
    const stored = (await storageService.getObject(session.revisionKey)).body;
    const filled = fillValidatedLocalRevision({
      prepared: stored,
      preparedSha256: secret.preparedSha256,
      pin,
      certificates,
      contentDigest: digest,
      signedAttributesDer: fromBase64(secret.signedAttributesDer),
      signature: fromBase64(parsed.signature),
      now: timestamp(),
    });
    const request: IcpValidationRequest = {
      method: "local_a1",
      policy: pin,
      certificateSha256: secret.certificateSha256,
      contentDigest: session.contentDigest,
      signerBindingRef: secret.signerBindingRef,
      now: timestamp(),
    };
    const validation = await validator.validateRevision({
      ...identity,
      now: request.now,
      signerBindingRef: request.signerBindingRef,
      contentDigest: request.contentDigest,
      signedPdf: filled.bytes,
      pdfSha256: filled.sha256,
    });
    if (
      validation.pdfSha256 !== filled.sha256 ||
      sha256(filled.bytes) !== filled.sha256 ||
      validation.rootFingerprint !== preflight.rootFingerprint ||
      validation.timestamp !== "not_present"
    )
      unavailable();
    const evidence = requireIcpValidation(
      { ...request, now: timestamp() },
      validation,
    );
    // Re-check state after validator I/O (no lock was held during it).
    const checkLocked = async (tx: DbExecutor) => {
      const row = await lockContext(tx, session.envelopeId, session.signerId);
      await assertSequential(tx, session.envelopeId);
      const current = await readSession(tx, session.id, true);
      const lockedAt = timestamp();
      assertContext(row, secret.tokenHash, session.baseSha256, lockedAt);
      if (
        row.sourcePdfHash !== secret.sourcePdfHash ||
        !current ||
        current.state !== "signing" ||
        current.secretData !== session.secretData ||
        !matchesLocalA1Session(secret.binding, current) ||
        current.expiresAt <= lockedAt ||
        !localA1EvidenceIsCurrent(
          lockedAt,
          pin,
          {
            validFrom: preflight.validatedAt,
            validUntil: preflight.validUntil,
          },
          {
            validFrom: validation.validatedAt,
            validUntil: validation.validUntil,
          },
        )
      )
        unavailable();
    };
    if (!commit) {
      await withTransaction(checkLocked, database);
      return {
        stage: "validated_not_committed" as const,
        pdfSha256: filled.sha256,
        signatureCount: filled.signatureCount,
      };
    }
    const finalArtifact = await finalArtifactForCommit(
      prepared,
      session,
      pin,
      validator,
      filled,
      {
        signerBindingRef: secret.signerBindingRef,
        certificate: certificates[0]!,
        contentDigest: session.contentDigest,
        report: {
          ...validation,
          validUntil: Math.min(validation.validUntil, preflight.validUntil),
        },
      },
      database,
    );
    if (sha256(filled.bytes) !== filled.sha256) unavailable();
    await storageService.putObject({
      body: filled.bytes,
      contentType: "application/pdf",
      key: session.revisionKey,
    });
    if (
      sha256((await storageService.getObject(session.revisionKey)).body) !==
      filled.sha256
    )
      unavailable();
    const audit: LocalA1TransactionProof["audit"] = {
      synthetic: true,
      certificateSha256: evidence.certificateFingerprintSha256,
      contentDigest: session.contentDigest,
      signerBindingSha256: sha256(secret.signerBindingRef),
      policyFingerprint: secret.policyFingerprint,
      revisionSha256: filled.sha256,
      validatedAt: validation.validatedAt,
      validUntil: Math.min(
        pin.validUntil,
        preflight.validUntil,
        validation.validUntil,
      ),
      rootFingerprint: validation.rootFingerprint,
    };
    const result = await submitLocalA1ForDisposableTest(
      token,
      secret.submission,
      {
        database,
        storageService,
        verifiedMethods,
        whatsappRuntime: null,
        providerSignature: {
          baseSha256: session.baseSha256,
          sessionId: session.id,
          submittedAt: session.submittedAt,
          revision: {
            bytes: filled.bytes,
            key: session.revisionKey,
            sha256: filled.sha256,
          },
          // Internal transport type only; the actual audit uses the minimized synthetic evidence above.
          evidence: {
            certificateIssuer: "",
            certificateSerialNumber: "",
            certificateSubject: "",
            certificateValidTo: Math.floor(
              filled.checked.checked.validTo.getTime() / 1000,
            ),
            level: "qualified",
            method: "local_a1",
            provider: "local_a1",
            qualified: false,
            timestamped: false,
          },
        },
      },
      {
        envelopeId: session.envelopeId,
        signerId: session.signerId,
        audit,
        finalArtifact,
        async checkLocked(tx) {
          await checkLocked(tx);
          if (finalArtifact && finalArtifact.validUntil <= timestamp())
            unavailable();
        },
      },
    );
    committed = true;
    return {
      stage: "committed_in_disposable_test" as const,
      result,
      pdfSha256: filled.sha256,
      signatureCount: filled.signatureCount,
    };
  } finally {
    if (!committed) await discard(session, "signing", database, storageService);
  }
}

/** Revalidate each earlier committed signer against the exact final file.
 * The earlier audit stores only a hash of the opaque identity reference,
 * not the reference itself or certificate identity fields. Recover the
 * public certificate chain from its CMS and require the same binding.
 */
async function finalArtifactForCommit(
  prepared: PreparedSignerSubmission,
  session: Session,
  pin: IcpPolicyPin,
  validator: LocalA1StagingValidator,
  filled: ReturnType<typeof fillValidatedLocalRevision>,
  current: ExpectedLocalFinalSignature,
  database: DbPool,
) {
  // Never infer a routing order for a qualified-signature revision.
  const ordered = prepared.context.signers
    .map((signer) => {
      const signOrder = signer.signOrder;
      if (
        signOrder === undefined ||
        !Number.isSafeInteger(signOrder) ||
        signOrder <= 0
      )
        unavailable();
      return { ...signer, signOrder };
    })
    .sort((a, b) => a.signOrder - b.signOrder);
  if (
    new Set(ordered.map((signer) => signer.signOrder)).size !== ordered.length
  )
    unavailable();
  const earlier = ordered.filter((signer) => signer.status === "signed");
  const signatures = findSignatures(filled.bytes);
  if (
    signatures.length !== earlier.length + 1 ||
    ordered[earlier.length]?.id !== session.signerId
  )
    unavailable();
  if (earlier.length + 1 !== ordered.length) return null;
  const expected: ExpectedLocalFinalSignature[] = [];
  for (const [index, signer] of earlier.entries()) {
    const events = await database.query<{
      evidence: LocalA1TransactionProof["audit"];
    }>(
      `
      select metadata->'localA1Evidence' as evidence from audit_events
      where envelope_id=$1 and event='signed' and metadata->>'signerId'=$2 limit 2
    `,
      [session.envelopeId, signer.id],
    );
    if (events.rows.length !== 1) unavailable();
    const proof = events.rows[0]?.evidence;
    if (
      !proof ||
      proof.synthetic !== true ||
      proof.policyFingerprint !== policyFingerprint(pin) ||
      !hex.safeParse(proof.certificateSha256).success ||
      !hex.safeParse(proof.contentDigest).success
    )
      unavailable();
    const signature = signatures[index]!;
    const revisionEnd = signature.byteRange[2] + signature.byteRange[3];
    if (sha256(filled.bytes.subarray(0, revisionEnd)) !== proof.revisionSha256)
      unavailable();
    const chain = readCms(signature.contents).certificates;
    const leaf = chain.find((cert) => sha256(cert) === proof.certificateSha256);
    if (!leaf || !signer.id) unavailable();
    const identity: IdentityCheck = {
      envelopeId: session.envelopeId,
      signerId: signer.id,
      certificates: [leaf, ...chain.filter((cert) => cert !== leaf)],
      certificateSha256: proof.certificateSha256,
      policy: pin,
      now: timestamp(),
    };
    const preflight = await validator.preflight(identity);
    const binding = checkPreflight(
      { ...identity, now: timestamp() },
      preflight,
    );
    if (sha256(binding) !== proof.signerBindingSha256) unavailable();
    const report = await validator.validateRevision({
      ...identity,
      now: timestamp(),
      signerBindingRef: binding,
      contentDigest: proof.contentDigest,
      signedPdf: filled.bytes,
      pdfSha256: filled.sha256,
    });
    if (
      report.rootFingerprint !== proof.rootFingerprint ||
      report.rootFingerprint !== preflight.rootFingerprint
    )
      unavailable();
    // Do not extend the identity/path/revocation evidence window, and do
    // not mutate a report supplied by the validator.
    expected.push({
      signerBindingRef: binding,
      certificate: leaf,
      contentDigest: proof.contentDigest,
      report: {
        ...report,
        validUntil: Math.min(report.validUntil, preflight.validUntil),
      },
    });
  }
  expected.push(current);
  return checkLocalFinalArtifact({
    bytes: filled.bytes,
    expectedRevisionSha256: filled.sha256,
    pin,
    expected,
    now: timestamp(),
  });
}

export async function cancelLocalA1Staging(
  token: string,
  sessionId: string,
  options: Pick<Options, "database" | "storageService" | "env"> = {},
) {
  const {
    database = getDb(),
    storageService = createStorageService(),
    env = process.env,
  } = options;
  const id = localA1ChallengeSchema.shape.sessionId.parse(sessionId);
  const session = await readSession(database, id);
  if (!session || session.state !== "pending") unavailable();
  const secret = open(session.secretData, env);
  if (
    !sameHash(secret.tokenHash, hashOpaqueToken(token)) ||
    !matchesLocalA1Session(secret.binding, session)
  )
    unavailable();
  if (!(await discard(session, "pending", database, storageService)))
    unavailable();
}
