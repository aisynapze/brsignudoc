import { createHash } from "node:crypto";
import {
  getDb,
  queryOne,
  withTransaction,
  type DbPool,
} from "./db/connection.ts";
import { hashOpaqueToken } from "./services/opaque-tokens.ts";
import {
  buildWhatsAppTemplateRequest,
  sendWhatsAppSigningInvitation,
  type WhatsAppTransportConfig,
  type WhatsAppSendResult,
} from "./services/whatsapp.ts";
import {
  claimWhatsAppDispatch,
  finishWhatsAppAttempt,
  type WhatsAppPurpose,
} from "./whatsapp-invites.ts";

/** A narrow bridge for initial/next/correction/manual-reminder call sites.
 * Caller must already have an accepted PRIMARY email, with this exact link.
 * It is intentionally not called by the live lifecycle until D06 approval.
 * No auto-retry; an uncertain result stays unknown.
 */
export async function deliverWhatsAppAfterEmail(
  config: WhatsAppTransportConfig,
  input: {
    envelopeId: string;
    signerId: string;
    email: string;
    signingUrl: string;
    senderName: string;
    purpose: WhatsAppPurpose;
  },
  {
    database = getDb(),
    fetcher = fetch,
    now = Math.floor(Date.now() / 1000),
  }: { database?: DbPool; fetcher?: typeof fetch; now?: number } = {},
): Promise<{ attemptId: string; result: WhatsAppSendResult } | null> {
  const selected = await withTransaction(async (tx) => {
    const envelope = await queryOne<{
      delivery: string;
      part11: boolean;
      status: string;
      expiresAt: number | null;
    }>(
      tx,
      `
      select delivery,part11,status,expires_at as "expiresAt"
      from envelopes where id=$1 for no key update
    `,
      [input.envelopeId],
    );
    if (
      !envelope ||
      envelope.status !== "sent" ||
      envelope.delivery !== "email" ||
      envelope.part11 ||
      (envelope.expiresAt !== null && envelope.expiresAt <= now)
    )
      return null;
    const signer = await queryOne<{
      phone: string | null;
      optedInAt: number | null;
      source: string | null;
      role: "signer" | "approver" | "cc";
      email: string;
      status: string;
      tokenHash: string | null;
      tokenExpiresAt: number | null;
    }>(
      tx,
      `
      select whatsapp_phone as phone, whatsapp_opt_in_at as "optedInAt",
        whatsapp_opt_in_source as source, role, email, status,
        signing_token_hash as "tokenHash", signing_token_expires_at as "tokenExpiresAt"
      from signers where id=$1 and envelope_id=$2 for no key update
    `,
      [input.signerId, input.envelopeId],
    );
    if (
      !signer ||
      signer.role === "cc" ||
      signer.status !== "notified" ||
      signer.email.toLowerCase() !== input.email.toLowerCase() ||
      !signer.phone ||
      !signer.optedInAt ||
      signer.source !== "sender_attestation" ||
      !signer.tokenHash ||
      !signer.tokenExpiresAt ||
      signer.tokenExpiresAt <= now
    )
      return null;
    const invitation = {
      to: signer.phone,
      role: signer.role,
      senderName: input.senderName,
      signingUrl: input.signingUrl,
    };
    // Validate fixed origin, approved-template shape and recipient before
    // recording the attempt. Match the same current opaque token as email.
    const wire = buildWhatsAppTemplateRequest(config, invitation);
    const token = wire.template.components[1]?.parameters[0]?.text;
    if (!token || hashOpaqueToken(token) !== signer.tokenHash) return null;
    const dispatchKey = createHash("sha256")
      .update("brsignudoc:whatsapp:dispatch:v1:")
      .update(signer.tokenHash)
      .digest("hex");
    const attemptId = await claimWhatsAppDispatch(
      {
        signerId: input.signerId,
        purpose: input.purpose,
        account: config,
        dispatchKey,
      },
      tx,
      now,
    );
    return attemptId ? { attemptId, invitation } : null;
  }, database);
  if (!selected) return null;

  // Network I/O is outside the envelope/recipient transaction. Even if
  // the token is rotated after this point, the existing link validation
  // prevents stale links from signing. Never reconstruct it from a hash.
  const result = await sendWhatsAppSigningInvitation(
    config,
    selected.invitation,
    fetcher,
  );
  await finishWhatsAppAttempt(config, selected.attemptId, result, database);
  return { attemptId: selected.attemptId, result };
}
