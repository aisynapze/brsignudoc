import type { DbExecutor } from "./db/connection.ts";
import { queryOne } from "./db/connection.ts";
import {
  EmailNotAcceptedError,
  isEmailNotConnectedError,
  type EmailService,
  type TransactionalEmailMessage,
} from "./services/email.ts";
import { randomUUID } from "node:crypto";

export type CompletionEmailStatus =
  "pending" | "sending" | "accepted" | "failed" | "unknown";

export type CompletionEmailReceipt = {
  recipientKey: string;
  status: CompletionEmailStatus;
};

export function isCompletionEmailRetryable(
  status: CompletionEmailStatus,
): boolean {
  return status === "pending" || status === "failed";
}

export async function listCompletionEmailReceipts(
  ownerId: string,
  envelopeId: string,
  database: DbExecutor,
): Promise<CompletionEmailReceipt[]> {
  const row = await queryOne<{
    receipts: Record<string, CompletionEmailStatus>;
  }>(
    database,
    `SELECT completion_email_status AS receipts FROM envelopes
     WHERE user_id = $1 AND id = $2 AND status = 'completed'`,
    [ownerId, envelopeId],
  );

  return Object.entries(row?.receipts ?? {}).map(([recipientKey, status]) => ({
    recipientKey,
    status,
  }));
}

export async function sendCompletionEmail(
  input: {
    envelopeId: string;
    ownerId: string;
    recipientKey: string;
    emailService: EmailService;
    buildMessage: () => Promise<TransactionalEmailMessage>;
  },
  database: DbExecutor,
) {
  const { envelopeId, ownerId, recipientKey, emailService, buildMessage } =
    input;
  // Claim one current recipient before building links or calling the provider.
  const claim = await database.query(
    `UPDATE envelopes SET completion_email_status =
       jsonb_set(completion_email_status, ARRAY[$3::text], '"sending"'::jsonb, false)
     WHERE id = $1 AND user_id = $2 AND status = 'completed'
       AND completion_email_status ->> $3::text IN ('pending', 'failed')`,
    [envelopeId, ownerId, recipientKey],
  );
  if (claim.rowCount !== 1) return null;

  let status: CompletionEmailStatus = "failed";
  try {
    const message = await buildMessage();

    // Once transport starts, default to unknown. Retrying an ambiguous
    // submission with freshly issued links could send a duplicate.
    status = "unknown";
    try {
      const result = await emailService.send(message, {
        idempotencyKey: `completion/${envelopeId}/${randomUUID()}`,
      });
      const recipient = message.to.trim().toLowerCase();
      if (
        result.rejected.some(
          (value) => value.trim().toLowerCase() === recipient,
        )
      ) {
        status = "failed";
      } else if (
        result.accepted.some(
          (value) => value.trim().toLowerCase() === recipient,
        )
      ) {
        status = "accepted";
        return { messageId: result.messageId, recipient: message.to };
      }
    } catch (error) {
      if (
        error instanceof EmailNotAcceptedError ||
        isEmailNotConnectedError(error)
      ) {
        status = "failed";
      }
      throw error;
    }
    return null;
  } finally {
    await database.query(
      `UPDATE envelopes SET completion_email_status =
         jsonb_set(completion_email_status, ARRAY[$2::text], to_jsonb($3::text), false)
       WHERE id = $1 AND completion_email_status ->> $2::text = 'sending'`,
      [envelopeId, recipientKey, status],
    );
  }
}
