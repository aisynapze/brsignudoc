import {
  getDb,
  queryOne,
  withTransaction,
  type DbPool,
} from "./db/connection.ts";
import { readStoredSettings } from "./settings.ts";
import {
  changeWhatsAppPermission,
  maskBrazilianWhatsAppPhone,
  type WhatsAppPermission,
} from "./whatsapp-phone.ts";

// This is not a public endpoint. Only the approved authenticated sender
// workflow may call it once the permission policy is authorized.
export class WhatsAppPermissionError extends Error {
  readonly statusCode: 400 | 404 | 409;
  constructor(message: string, statusCode: 400 | 404 | 409) {
    super(message);
    this.statusCode = statusCode;
  }
}

export async function saveDraftWhatsAppPermission(
  input: {
    userId: string;
    envelopeId: string;
    signerId: string;
    expectedEmail: string;
    phone?: string | null;
    confirmed?: boolean;
  },
  database: DbPool = getDb(),
  now = Math.floor(Date.now() / 1000),
): Promise<WhatsAppPermission & { maskedPhone: string | null }> {
  return withTransaction(async (tx) => {
    const envelope = await queryOne<{
      status: string;
      delivery: string;
      part11: boolean;
    }>(
      tx,
      `
      select status, delivery, part11 from envelopes
      where id=$1 and user_id=$2 for no key update
    `,
      [input.envelopeId, input.userId],
    );
    if (!envelope)
      throw new WhatsAppPermissionError("Envelope não encontrado.", 404);
    if (
      envelope.status !== "draft" ||
      envelope.delivery === "embedded" ||
      envelope.part11 ||
      (await readStoredSettings(tx))?.part11Mode
    ) {
      throw new WhatsAppPermissionError(
        "O WhatsApp não está disponível para este envelope.",
        409,
      );
    }
    const signer = await queryOne<
      WhatsAppPermission & { email: string; role: string }
    >(
      tx,
      `
      select email, role, whatsapp_phone as phone, whatsapp_opt_in_at as "optedInAt",
        whatsapp_opt_in_source as source
      from signers where id=$1 and envelope_id=$2 for no key update
    `,
      [input.signerId, input.envelopeId],
    );
    if (!signer || signer.role === "cc")
      throw new WhatsAppPermissionError("Signatário não encontrado.", 404);
    if (
      signer.email.toLowerCase() !== input.expectedEmail.trim().toLowerCase()
    ) {
      throw new WhatsAppPermissionError(
        "O destinatário foi alterado. Confira os dados novamente.",
        409,
      );
    }
    let permission: WhatsAppPermission;
    try {
      permission = changeWhatsAppPermission(
        {
          phone: signer.phone,
          optedInAt: signer.optedInAt,
          source: signer.source,
        },
        { phone: input.phone, confirmed: input.confirmed },
        now,
      );
    } catch {
      throw new WhatsAppPermissionError(
        "Informe um celular válido e confirme a permissão.",
        400,
      );
    }
    await tx.query(
      `
      update signers set whatsapp_phone=$2, whatsapp_opt_in_at=$3, whatsapp_opt_in_source=$4,
        whatsapp_recipient_revision=whatsapp_recipient_revision + CASE WHEN whatsapp_phone IS DISTINCT FROM $2 THEN 1 ELSE 0 END
      where id=$1
    `,
      [
        input.signerId,
        permission.phone,
        permission.optedInAt,
        permission.source,
      ],
    );
    return {
      ...permission,
      maskedPhone: permission.phone
        ? maskBrazilianWhatsAppPhone(permission.phone)
        : null,
    };
  }, database);
}
