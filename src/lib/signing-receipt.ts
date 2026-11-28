import { getDb, queryOne, type DbExecutor } from "./db/connection.ts";
import { hashOpaqueToken } from "./services/opaque-tokens.ts";

/** A retired invitation can report status, never reopen document evidence. */
export type SigningReceipt = {
  approved: boolean;
  state: "waiting" | "completed" | "declined" | "voided";
};

export async function readSigningReceipt(
  token: string,
  channel: { kind: "email" } | { kind: "embedded"; origin: string },
  database: DbExecutor = getDb(),
): Promise<SigningReceipt | null> {
  if (!/^[A-Za-z0-9_-]{43}$/.test(token)) return null;
  const row = await queryOne<{ role: string; status: string }>(
    database,
    `
      SELECT s.role, e.status
      FROM signers s
      JOIN envelopes e ON e.id = s.envelope_id
      WHERE s.spent_signing_token_hash = $1
        AND s.status = 'signed'
        AND s.signed_at IS NOT NULL
        AND e.delivery = $2
        AND ($2 = 'email' OR (
          s.embed_origin = $3 AND EXISTS (
            SELECT 1 FROM embed_allowed_origins a WHERE a.origin = s.embed_origin
          )
        ))
      LIMIT 1
    `,
    [
      hashOpaqueToken(token),
      channel.kind,
      channel.kind === "embedded" ? channel.origin : null,
    ],
  );
  if (!row || (row.role !== "signer" && row.role !== "approver")) return null;
  switch (row.status) {
    case "sent":
      return { approved: row.role === "approver", state: "waiting" };
    case "completed":
    case "declined":
    case "voided":
      return { approved: row.role === "approver", state: row.status };
    default:
      return null;
  }
}

/** The existing high-entropy provider session capability exposes only a
 * committed receipt, never document/title/identity or an active signing token. */
export async function readCompletedProviderReceipt(
  sessionId: string,
  database: DbExecutor = getDb(),
): Promise<SigningReceipt | null> {
  if (!/^[A-Za-z0-9_-]{32}$/.test(sessionId)) return null;
  const row = await queryOne<{ status: string }>(
    database,
    `SELECT e.status FROM provider_signing_sessions p JOIN envelopes e ON e.id=p.envelope_id JOIN signers s ON s.id=p.signer_id AND s.envelope_id=e.id WHERE p.id=$1 AND p.state='completed' AND p.signature_policy IS NULL AND e.delivery='email' AND s.status='signed' AND s.signed_at IS NOT NULL LIMIT 1`,
    [sessionId],
  );
  if (!row) return null;
  if (row.status === "sent") return { approved: false, state: "waiting" };
  if (
    row.status === "completed" ||
    row.status === "declined" ||
    row.status === "voided"
  )
    return { approved: false, state: row.status };
  return null;
}
