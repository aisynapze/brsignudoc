import {
  type DbExecutor,
  type DbPool,
  getDb,
  queryMany,
  withTransaction,
} from "./db/connection.ts";
import {
  deletePendingFile,
  listEnvelopeStorageKeys,
  queueFileDeletions,
} from "./retention.ts";
import { createStorageService } from "./services/storage.ts";
import {
  scopeSignerAuditEvent,
  scopeWebhookParticipant,
} from "./signer-data-scope.ts";
import { emailSchema } from "./schemas/common.ts";
import { isMissingSchemaError } from "./settings.ts";

// What an administrator needs to answer a signer who asks for their data
// (GDPR Articles 15 and 20) or for it to be erased (Article 17).
//
// A signed document holds every party's signature, and its seal breaks if
// any part is removed, so erasure works on whole envelopes. Envelopes still
// out for signature are never touched: void them first.

export class SignerDataError extends Error {
  readonly statusCode: number;

  constructor(message: string, statusCode = 400) {
    super(message);
    this.name = "SignerDataError";
    this.statusCode = statusCode;
  }
}

type SignerEnvelopeRow = {
  declineReason: string | null;
  declinedAt: number | null;
  envelopeCreatedAt: number;
  envelopeId: string;
  envelopeStatus: string;
  envelopeTitle: string;
  /** Sent in Part 11 mode: never erased here. */
  part11: boolean;
  signedAt: number | null;
  signerEmail: string;
  signerId: string;
  signerName: string;
  signerStatus: string;
  /** "signer", "approver", or "cc" for someone who only received a copy. */
  role: string;
  whatsapp?: {
    phone: string | null;
    optedInAt: number | null;
    source: string | null;
    attempts: Record<string, unknown>[];
  } | null;
};

export type SignerWebhookPayload = {
  copyRecipients?: Record<string, unknown>[];
  envelopeStatus?: string;
  envelopeTitle?: string;
  reason?: string;
  signer?: Record<string, unknown>;
  signers?: Record<string, unknown>[];
  timestamp?: string;
  type?: string;
};

export type SignerWebhookDeliveryRow = {
  createdAt: number;
  deliveredAt: number | null;
  endpointId: string;
  envelopeId: string | null;
  eventType: string;
  id: string;
  /**
   * The parts of the stored JSON payload that belong to this signer, or null
   * when a pending delivery has not built its payload yet.
   */
  payload: SignerWebhookPayload | null;
  status: string;
};

type StoredWebhookDeliveryRow = {
  createdAt: number;
  deliveredAt: number | null;
  endpointId: string;
  envelopeId: string | null;
  eventType: string;
  id: string;
  payload: string | null;
  status: string;
};

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function recordMatchesEmail(
  record: Record<string, unknown>,
  normalizedEmail: string,
): boolean {
  return (
    typeof record.email === "string" &&
    record.email.trim().toLowerCase() === normalizedEmail
  );
}

/**
 * Checks whether a stored webhook delivery payload names `rawEmail` as a
 * signer, approver or copy recipient, and returns only that person's own
 * portions of the payload (leaving out other parties, owner details and
 * internal envelope metadata).
 */
export function extractSignerWebhookPayload(
  rawPayload: string | null,
  rawEmail: string,
): { matched: boolean; payload: SignerWebhookPayload | null } {
  if (rawPayload === null) {
    return { matched: false, payload: null };
  }

  let parsed: unknown;

  try {
    parsed = JSON.parse(rawPayload);
  } catch {
    return { matched: false, payload: null };
  }

  if (!isRecord(parsed) || !isRecord(parsed.data)) {
    return { matched: false, payload: null };
  }

  const normalizedEmail = rawEmail.trim().toLowerCase();
  const data = parsed.data;
  const envelope = isRecord(data.envelope) ? data.envelope : null;
  const matchingSigners = Array.isArray(envelope?.signers)
    ? envelope.signers.filter(
        (entry): entry is Record<string, unknown> =>
          isRecord(entry) && recordMatchesEmail(entry, normalizedEmail),
      )
    : [];
  const matchingCopyRecipients = Array.isArray(envelope?.copyRecipients)
    ? envelope.copyRecipients.filter(
        (entry): entry is Record<string, unknown> =>
          isRecord(entry) && recordMatchesEmail(entry, normalizedEmail),
      )
    : [];
  const matchingSigner =
    isRecord(data.signer) && recordMatchesEmail(data.signer, normalizedEmail)
      ? data.signer
      : undefined;

  if (
    matchingSigners.length === 0 &&
    matchingCopyRecipients.length === 0 &&
    !matchingSigner
  ) {
    return { matched: false, payload: null };
  }

  const payload: SignerWebhookPayload = {};

  if (typeof parsed.type === "string") {
    payload.type = parsed.type;
  }

  if (typeof parsed.timestamp === "string") {
    payload.timestamp = parsed.timestamp;
  }

  if (typeof envelope?.title === "string") {
    payload.envelopeTitle = envelope.title;
  }

  if (typeof envelope?.status === "string") {
    payload.envelopeStatus = envelope.status;
  }

  if (matchingSigners.length > 0) {
    payload.signers = matchingSigners.map(scopeWebhookParticipant);
  }

  if (matchingCopyRecipients.length > 0) {
    payload.copyRecipients = matchingCopyRecipients.map(
      scopeWebhookParticipant,
    );
  }

  if (matchingSigner) {
    payload.signer = scopeWebhookParticipant(matchingSigner);
  }

  if (
    parsed.type === "envelope.declined" &&
    matchingSigner &&
    typeof data.reason === "string" &&
    data.reason.length > 0
  ) {
    payload.reason = data.reason;
  }

  return { matched: true, payload };
}

function parseEmail(email: unknown): string {
  const parsed = emailSchema.safeParse(email);

  if (!parsed.success) {
    throw new SignerDataError("Enter the signer's email address.");
  }

  return parsed.data.toLowerCase();
}

async function listSignerEnvelopes(
  email: string,
  database: DbExecutor,
  includeWhatsApp = false,
): Promise<SignerEnvelopeRow[]> {
  return queryMany<SignerEnvelopeRow>(
    database,
    `
      SELECT
        s.id AS "signerId",
        s.name AS "signerName",
        s.email AS "signerEmail",
        s.status AS "signerStatus",
        s.role AS "role",
        s.signed_at AS "signedAt",
        s.declined_at AS "declinedAt",
        s.decline_reason AS "declineReason",
        e.id AS "envelopeId",
        e.title AS "envelopeTitle",
        e.status AS "envelopeStatus",
        e.part11,
        e.created_at AS "envelopeCreatedAt"
        ${
          includeWhatsApp
            ? `,
        CASE WHEN s.whatsapp_phone IS NOT NULL OR EXISTS (
          SELECT 1 FROM whatsapp_invitation_attempts a
          WHERE a.signer_id = s.id AND a.recipient_revision = s.whatsapp_recipient_revision
        ) THEN jsonb_build_object(
          'phone', s.whatsapp_phone,
          'optedInAt', s.whatsapp_opt_in_at,
          'source', s.whatsapp_opt_in_source,
          'attempts', COALESCE((
            SELECT jsonb_agg(jsonb_build_object(
              'purpose', a.purpose,
              'attemptedAt', a.attempted_at,
              'outcome', a.outcome,
              'reasonCode', a.reason_code,
              'sentAt', c.sent_at,
              'deliveredAt', c.delivered_at,
              'readAt', c.read_at,
              'failedAt', c.failed_at,
              'failureCode', c.failure_code
            ) ORDER BY a.attempted_at, a.id)
            FROM whatsapp_invitation_attempts a
            LEFT JOIN whatsapp_receipt_correlations c ON c.attempt_id = a.id
            WHERE a.signer_id = s.id AND a.recipient_revision = s.whatsapp_recipient_revision
          ), '[]'::jsonb)
        ) ELSE NULL END AS whatsapp
        `
            : ""
        }
      FROM signers s
      JOIN envelopes e ON e.id = s.envelope_id
      WHERE lower(s.email) = $1
      ORDER BY e.created_at ASC, e.id ASC
    `,
    [email],
  );
}

/**
 * Stored webhook deliveries the install holds for this signer: pending ones
 * queued for their envelopes, and any delivery whose stored JSON payload names
 * them (including deliveries whose envelope was deleted earlier).
 */
async function listSignerWebhookDeliveries(
  email: string,
  envelopeIds: readonly string[],
  database: DbExecutor,
): Promise<SignerWebhookDeliveryRow[]> {
  let rows: StoredWebhookDeliveryRow[];

  try {
    rows = await queryMany<StoredWebhookDeliveryRow>(
      database,
      `
        SELECT
          id,
          endpoint_id AS "endpointId",
          envelope_id AS "envelopeId",
          event_type AS "eventType",
          status,
          payload,
          created_at AS "createdAt",
          delivered_at AS "deliveredAt"
        FROM webhook_deliveries
        WHERE event_type <> 'webhook.test'
          AND (
            envelope_id = ANY($1::text[])
            OR (payload IS NOT NULL AND strpos(lower(payload), $2) > 0)
          )
        ORDER BY created_at ASC, id ASC
      `,
      [envelopeIds, email],
    );
  } catch (error) {
    if (isMissingSchemaError(error)) {
      return [];
    }

    throw error;
  }

  const signerEnvelopeIds = new Set(envelopeIds);
  const deliveries: SignerWebhookDeliveryRow[] = [];

  for (const row of rows) {
    if (row.payload === null) {
      if (row.envelopeId !== null && signerEnvelopeIds.has(row.envelopeId)) {
        deliveries.push({
          createdAt: row.createdAt,
          deliveredAt: row.deliveredAt,
          endpointId: row.endpointId,
          envelopeId: row.envelopeId,
          eventType: row.eventType,
          id: row.id,
          payload: null,
          status: row.status,
        });
      }

      continue;
    }

    const extracted = extractSignerWebhookPayload(row.payload, email);

    if (extracted.matched) {
      deliveries.push({
        createdAt: row.createdAt,
        deliveredAt: row.deliveredAt,
        endpointId: row.endpointId,
        envelopeId: row.envelopeId,
        eventType: row.eventType,
        id: row.id,
        payload: extracted.payload,
        status: row.status,
      });
    }
  }

  return deliveries;
}

/**
 * Deletes stored webhook deliveries for erased envelopes (including pending
 * retries so stale signer data is never sent later) as well as deliveries whose
 * stored payload names this signer for already-deleted envelopes or non-Part-11
 * envelopes they are no longer on. Active and Part 11 envelopes stay intact.
 */
async function deleteSignerWebhookDeliveries(
  email: string,
  erasedEnvelopeIds: readonly string[],
  database: DbExecutor,
  options?: { inTransaction?: boolean },
): Promise<number> {
  const useSavepoint = options?.inTransaction === true;

  if (useSavepoint) {
    await database.query("SAVEPOINT signer_webhook_cleanup");
  }

  try {
    const candidates = await queryMany<{ id: string; payload: string }>(
      database,
      `
        SELECT wd.id, wd.payload
        FROM webhook_deliveries wd
        WHERE wd.event_type <> 'webhook.test'
          AND wd.payload IS NOT NULL
          AND strpos(lower(wd.payload), $1) > 0
          AND NOT EXISTS (
            SELECT 1 FROM envelopes e
            WHERE e.id = wd.envelope_id AND (e.part11 OR e.status = 'sent')
          )
          AND NOT EXISTS (
            SELECT 1 FROM envelopes e
            JOIN signers s ON s.envelope_id = e.id
            WHERE e.id = wd.envelope_id AND lower(s.email) = $1
          )
      `,
      [email],
    );
    const matchingPayloadIds = candidates
      .filter((row) => extractSignerWebhookPayload(row.payload, email).matched)
      .map((row) => row.id);

    if (erasedEnvelopeIds.length === 0 && matchingPayloadIds.length === 0) {
      if (useSavepoint) {
        await database.query("RELEASE SAVEPOINT signer_webhook_cleanup");
      }

      return 0;
    }

    const deleted = await database.query(
      `
        DELETE FROM webhook_deliveries
        WHERE (
          webhook_deliveries.envelope_id = ANY($1::text[])
          AND NOT EXISTS (
            SELECT 1 FROM envelopes e
            WHERE e.id = webhook_deliveries.envelope_id
          )
        )
        OR (
          webhook_deliveries.id = ANY($2::text[])
          AND NOT EXISTS (
            SELECT 1 FROM envelopes e
            WHERE e.id = webhook_deliveries.envelope_id AND (e.part11 OR e.status = 'sent')
          )
          AND NOT EXISTS (
            SELECT 1 FROM envelopes e
            JOIN signers s ON s.envelope_id = e.id
            WHERE e.id = webhook_deliveries.envelope_id AND lower(s.email) = $3
          )
        )
      `,
      [erasedEnvelopeIds, matchingPayloadIds, email],
    );

    if (useSavepoint) {
      await database.query("RELEASE SAVEPOINT signer_webhook_cleanup");
    }

    return deleted.rowCount ?? 0;
  } catch (error) {
    if (isMissingSchemaError(error)) {
      if (useSavepoint) {
        await database.query("ROLLBACK TO SAVEPOINT signer_webhook_cleanup");
        await database.query("RELEASE SAVEPOINT signer_webhook_cleanup");
      }

      return 0;
    }

    throw error;
  }
}

export type SignerDataExport = {
  auditEvents: Record<string, unknown>[];
  email: string;
  envelopes: SignerEnvelopeRow[];
  exportedAt: string;
  fields: Record<string, unknown>[];
  note: string;
  webhookDeliveries: SignerWebhookDeliveryRow[];
};

/** Attributable personal data for one signer email, as JSON; ambiguous historical evidence is omitted. */
export async function exportSignerData(
  rawEmail: unknown,
  database: DbExecutor = getDb(),
): Promise<SignerDataExport> {
  const email = parseEmail(rawEmail);
  const envelopes = (await listSignerEnvelopes(email, database, true)).map(
    ({ whatsapp, ...envelope }) =>
      whatsapp ? { ...envelope, whatsapp } : envelope,
  );
  const signerIds = envelopes.map((row) => row.signerId);
  const envelopeIds = envelopes.map((row) => row.envelopeId);
  const [fields, auditEvents, webhookDeliveries] = await Promise.all([
    queryMany<Record<string, unknown>>(
      database,
      `
        SELECT
          envelope_id AS "envelopeId",
          type,
          label,
          input_method AS "inputMethod",
          value,
          checked,
          image_key IS NOT NULL AS "hasImage",
          submitted_at AS "submittedAt"
        FROM fields
        WHERE signer_id = ANY($1::text[])
        ORDER BY envelope_id, page, y, x
      `,
      [signerIds],
    ),
    queryMany<Record<string, unknown>>(
      database,
      `
        SELECT
          envelope_id AS "envelopeId",
          event,
          actor_type AS "actorType",
          actor_email AS "actorEmail",
          ip_address AS "ipAddress",
          user_agent AS "userAgent",
          metadata,
          created_at AS "createdAt"
        FROM audit_events
        WHERE (actor_type = 'signer' AND lower(actor_email) = $1)
          OR lower(metadata->>'signerEmail') = $1
          OR (event = 'email_sent' AND lower(metadata->>'recipient') = $1)
          OR (event = 'signer_corrected' AND lower(metadata->>'previousEmail') = $1)
        ORDER BY created_at, sequence NULLS LAST
      `,
      [email],
    ),
    listSignerWebhookDeliveries(email, envelopeIds, database),
  ]);

  return {
    auditEvents: auditEvents.flatMap((row) => {
      const scoped = scopeSignerAuditEvent(row, email);
      return scoped ? [scoped] : [];
    }),
    email,
    envelopes,
    exportedAt: new Date().toISOString(),
    fields,
    note: "Exportação de dados atribuíveis ao e-mail informado. PDFs assinados e certificados de auditoria não estão incluídos. Evidências históricas sem atribuição inequívoca exigem revisão pelo responsável. Solicite documentos e informações complementares ao remetente.",
    webhookDeliveries,
  };
}

export type SignerErasureResult = {
  deletedEnvelopes: number;
  /** Stored webhook deliveries deleted for this signer, when any were removed. */
  deletedWebhookDeliveries?: number;
  /** Failed physical removals remain on the durable cleanup queue. */
  pendingFileDeletions?: number;
  /** Part 11 records, which an erasure request does not delete. */
  keptPart11: { id: string; title: string }[];
  removedFromDrafts: number;
  skippedInProgress: { id: string; title: string }[];
};

/**
 * Erases one signer email: drops them from drafts and deletes every
 * finished envelope they took part in, with its files, audit trail and
 * stored webhook deliveries. The caller must have confirmed that no law
 * requires those records kept.
 */
export async function eraseSignerData(
  rawEmail: unknown,
  confirmation: unknown,
  database: DbPool = getDb(),
): Promise<SignerErasureResult> {
  const email = parseEmail(rawEmail);

  if (
    typeof confirmation !== "string" ||
    confirmation.trim().toLowerCase() !== email
  ) {
    throw new SignerDataError(
      "Type the signer's email address again to confirm.",
    );
  }

  const envelopes = await listSignerEnvelopes(email, database);
  const drafts = envelopes.filter((row) => row.envelopeStatus === "draft");
  const allFinished = envelopes.filter((row) =>
    ["completed", "declined", "voided"].includes(row.envelopeStatus),
  );
  // Part 11 records are kept for as long as their own rules require, which
  // an erasure request does not override. They are reported instead.
  const keptPart11 = allFinished.filter((row) => row.part11);
  const finished = allFinished.filter((row) => !row.part11);
  const inProgress = envelopes.filter((row) => row.envelopeStatus === "sent");

  // Lock the drafts and look again, at their status and at who is on them.
  // The list above was read a moment ago: a draft that was sent since is
  // skipped, not stripped of a signer mid-signing, and a signer's row that
  // was given someone else's address since is left alone. Saving a draft's
  // signers takes the same lock on the envelope first, so no save is half
  // done while the rows are read here.
  const draftEnvelopeIds = [...new Set(drafts.map((row) => row.envelopeId))];
  const erasedFromDrafts =
    draftEnvelopeIds.length === 0
      ? { removed: 0, stillDrafts: new Set<string>() }
      : await withTransaction(async (tx) => {
          const stillDrafts = await tx.query<{ id: string }>(
            `
              SELECT id FROM envelopes
              WHERE id = ANY($1::text[]) AND status = 'draft'
              FOR UPDATE
            `,
            [draftEnvelopeIds],
          );
          const draftIds = stillDrafts.rows.map((row) => row.id);
          const signers = await tx.query<{ id: string }>(
            `
              SELECT id FROM signers
              WHERE envelope_id = ANY($1::text[]) AND lower(email) = $2
              FOR UPDATE
            `,
            [draftIds, email],
          );
          const signerIds = signers.rows.map((row) => row.id);

          await tx.query(
            `DELETE FROM fields WHERE signer_id = ANY($1::text[])`,
            [signerIds],
          );
          await tx.query(`DELETE FROM signers WHERE id = ANY($1::text[])`, [
            signerIds,
          ]);
          if (signerIds.length) {
            await tx.query(
              "UPDATE bulk_send_batch_rows SET reason = NULL WHERE reason IS NOT NULL AND envelope_id = ANY($1::text[])",
              [draftIds],
            );
          }

          return { removed: signerIds.length, stillDrafts: new Set(draftIds) };
        }, database);
  const raced = drafts.filter(
    (row) => !erasedFromDrafts.stillDrafts.has(row.envelopeId),
  );

  const finishedEnvelopeIds = [
    ...new Set(finished.map((row) => row.envelopeId)),
  ];
  const result = await withTransaction(async (tx) => {
    // Revalidate status, retention protection and the current recipient under
    // the same envelope lock used by correction and scheduled deletion.
    const eligible = await queryMany<{ id: string }>(
      tx,
      `
      SELECT e.id FROM envelopes e
      WHERE e.id = ANY($1::text[]) AND e.status IN ('completed','declined','voided')
        AND NOT e.part11
        AND EXISTS (SELECT 1 FROM signers s WHERE s.envelope_id=e.id AND lower(s.email)=$2)
      ORDER BY e.id FOR UPDATE OF e
    `,
      [finishedEnvelopeIds, email],
    );
    const ids = eligible.map((row) => row.id);
    const keys: string[] = [];
    for (const id of ids) {
      const envelopeKeys = await listEnvelopeStorageKeys(id, tx);
      await queueFileDeletions(
        id,
        envelopeKeys,
        Math.floor(Date.now() / 1000),
        tx,
      );
      keys.push(...envelopeKeys);
    }
    if (ids.length) {
      await tx.query(
        "UPDATE bulk_send_batch_rows SET reason = NULL WHERE reason IS NOT NULL AND envelope_id = ANY($1::text[])",
        [ids],
      );
    }
    const removed = ids.length
      ? await tx.query("DELETE FROM envelopes WHERE id = ANY($1::text[])", [
          ids,
        ])
      : { rowCount: 0 };
    const deletedWebhookDeliveries = await deleteSignerWebhookDeliveries(
      email,
      ids,
      tx,
      { inTransaction: true },
    );
    return {
      deletedEnvelopes: removed.rowCount ?? 0,
      deletedWebhookDeliveries,
      keys,
    };
  }, database);
  let pendingFileDeletions = 0;
  if (result.keys.length) {
    const keys = new Set(result.keys);
    let storage: ReturnType<typeof createStorageService> | null = null;
    try {
      storage = createStorageService();
    } catch {
      /* The committed cleanup queue remains durable. */
    }
    if (!storage) {
      pendingFileDeletions = keys.size;
    } else {
      for (const key of keys) {
        if (!(await deletePendingFile(key, database, storage)))
          pendingFileDeletions++;
      }
    }
  }
  const { deletedEnvelopes, deletedWebhookDeliveries } = result;

  return {
    deletedEnvelopes,
    ...(pendingFileDeletions ? { pendingFileDeletions } : {}),
    ...(deletedWebhookDeliveries > 0 ? { deletedWebhookDeliveries } : {}),
    keptPart11: keptPart11.map((row) => ({
      id: row.envelopeId,
      title: row.envelopeTitle,
    })),
    removedFromDrafts: erasedFromDrafts.removed,
    skippedInProgress: [...inProgress, ...raced].map((row) => ({
      id: row.envelopeId,
      title: row.envelopeTitle,
    })),
  };
}
