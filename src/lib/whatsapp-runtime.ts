import type { DbExecutor, DbPool } from "./db/connection.ts";
import { queryMany, queryOne, withTransaction } from "./db/connection.ts";
import { recordAuditEvent } from "./services/audit.ts";
import { deliverWhatsAppAfterEmail } from "./whatsapp-delivery.ts";
import {
  normalizeBrazilianWhatsAppPhone,
  maskBrazilianWhatsAppPhone,
} from "./whatsapp-phone.ts";
import {
  buildWhatsAppTemplateRequest,
  type WhatsAppTransportConfig,
} from "./services/whatsapp.ts";
import type { WhatsAppPurpose } from "./whatsapp-invites.ts";

// D06 and retention/template approval are still open. Production callers
// use this resolver, which deliberately cannot activate from env alone.
// Explicit injected runtime is only for synthetic integration fixtures.
export type WhatsAppRuntime = {
  transport: WhatsAppTransportConfig;
  fetcher?: typeof fetch;
};
export function configuredWhatsAppRuntime(): WhatsAppRuntime | null {
  return null;
}

type PermissionRow = {
  id: string;
  phone: string | null;
  optedInAt: number | null;
  source: string | null;
  role: string;
};
export async function readEnvelopeWhatsAppPermissions(
  envelopeId: string,
  database: DbExecutor,
) {
  return queryMany<PermissionRow>(
    database,
    `
    select id,role,whatsapp_phone as phone,whatsapp_opt_in_at as "optedInAt",
      whatsapp_opt_in_source as source
    from signers where envelope_id=$1 and role<>'cc'
  `,
    [envelopeId],
  );
}

export type WhatsAppDraftView = {
  enabled: boolean;
  approvalAvailable: boolean;
  recipients: Record<
    string,
    { maskedPhone: string | null; optedIn: boolean; phone?: string }
  >;
};

/** Call only after owner authentication. Raw phone is only needed in the
 * enabled owner editor; review and detail use masked values. */
export function whatsappDraftView(
  rows: readonly PermissionRow[],
  runtime: WhatsAppRuntime | null,
  editable: boolean,
): WhatsAppDraftView {
  return {
    enabled: runtime !== null,
    approvalAvailable: Boolean(runtime?.transport.approvalTemplate),
    recipients: Object.fromEntries(
      rows
        .filter((row) => row.phone !== null || row.optedInAt !== null)
        .map((row) => [
          row.id,
          {
            maskedPhone: row.phone
              ? maskBrazilianWhatsAppPhone(row.phone)
              : null,
            optedIn:
              row.optedInAt !== null && row.source === "sender_attestation",
            ...(editable && runtime && row.phone ? { phone: row.phone } : {}),
          },
        ]),
    ),
  };
}

export const WHATSAPP_UNAVAILABLE =
  "O envio por WhatsApp ainda não está habilitado nesta instalação.";

export function whatsappSendProblem(
  rows: readonly PermissionRow[],
  runtime: WhatsAppRuntime | null,
  delivery: "email" | "embedded",
  part11: boolean,
): string | null {
  const selected = rows.filter((row) => row.optedInAt !== null);
  if (!selected.length) return null;
  if (delivery !== "email" || part11)
    return "O WhatsApp não está disponível para este tipo de envelope.";
  if (!runtime)
    return (
      WHATSAPP_UNAVAILABLE +
      " Volte à etapa de destinatários e desmarque a opção para enviar apenas por e-mail."
    );
  for (const row of selected) {
    if (
      !row.phone ||
      !normalizeBrazilianWhatsAppPhone(row.phone) ||
      row.source !== "sender_attestation" ||
      (row.role !== "signer" && row.role !== "approver")
    )
      return "Confira o celular e a permissão do destinatário.";
    if (row.role === "approver" && !runtime.transport.approvalTemplate)
      return "O modelo de WhatsApp para aprovadores não está disponível.";
    try {
      const url = new URL(
        "/sign/preflight_fixture_token_123456",
        runtime.transport.appUrl,
      ).toString();
      buildWhatsAppTemplateRequest(runtime.transport, {
        to: row.phone,
        role: row.role,
        senderName: "Preflight",
        signingUrl: url,
      });
    } catch {
      return WHATSAPP_UNAVAILABLE;
    }
  }
  return null;
}

/** Only called after the actual primary email succeeds and its transaction
 * commits. Optional-channel failures must never turn accepted email or a
 * committed signature back into a failed request. No retry or raw logging. */
export async function optionalWhatsAppAfterEmail(
  runtime: WhatsAppRuntime | null,
  input: {
    envelopeId: string;
    signerId: string;
    email: string;
    signingUrl: string;
    senderName: string;
    purpose: WhatsAppPurpose;
  },
  database: DbPool,
) {
  if (!runtime) return;
  try {
    const attempt = await deliverWhatsAppAfterEmail(runtime.transport, input, {
      database,
      fetcher: runtime.fetcher,
    });
    if (!attempt) return;
    await withTransaction(async (tx) => {
      // Do not append to a finalized document's evidence chain. An attempt
      // which finishes after completion remains in the operational store.
      const envelope = await queryOne<{ status: string }>(
        tx,
        "select status from envelopes where id=$1 for no key update",
        [input.envelopeId],
      );
      if (envelope?.status !== "sent") return;
      const current = await queryOne<{ id: string }>(
        tx,
        `
        select a.id from whatsapp_invitation_attempts a
        join signers s on s.id=a.signer_id
        where a.id=$1 and s.id=$2 and s.envelope_id=$3
          and a.recipient_revision=s.whatsapp_recipient_revision
      `,
        [attempt.attemptId, input.signerId, input.envelopeId],
      );
      if (!current) return;
      await recordAuditEvent(
        {
          actorType: "system",
          envelopeId: input.envelopeId,
          event: "whatsapp_invitation_outcome",
          metadata: {
            signerId: input.signerId,
            attemptId: attempt.attemptId,
            channel: "whatsapp",
            purpose: input.purpose,
            outcome: attempt.result.outcome,
            ...(attempt.result.outcome === "accepted"
              ? {}
              : { reasonCode: attempt.result.reasonCode }),
          },
        },
        tx,
      );
    }, database);
  } catch {
    console.error("Optional WhatsApp delivery could not be recorded.");
  }
}
