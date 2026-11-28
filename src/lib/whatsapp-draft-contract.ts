import { z } from "zod";
import {
  changeWhatsAppPermission,
  type WhatsAppPermission,
} from "./whatsapp-phone.ts";

// Deliberately separate from API v1 and the public signer schema.
// Server timestamps and attestation provenance are never caller-supplied.
export const draftWhatsAppSignerSchema = z.object({
  whatsappPhone: z.string().max(64).nullable().optional(),
  whatsappOptIn: z
    .object({
      confirmed: z.literal(true),
      source: z.literal("sender_attestation"),
    })
    .strict()
    .nullable()
    .optional(),
});
export const draftWhatsAppRequestSchema = z.object({
  signers: z.array(draftWhatsAppSignerSchema),
});
export type DraftWhatsAppEdit = z.infer<typeof draftWhatsAppSignerSchema>;

export function resolveDraftWhatsAppPermission(
  previous: WhatsAppPermission,
  edit: DraftWhatsAppEdit,
  options: {
    enabled: boolean;
    eligible: boolean;
    identityChanged: boolean;
    now: number;
  },
): WhatsAppPermission {
  const empty: WhatsAppPermission = {
    phone: null,
    optedInAt: null,
    source: null,
  };
  const baseline = options.identityChanged ? empty : previous;
  if (edit.whatsappOptIn === null || edit.whatsappPhone === null) {
    // Explicit opt-out clears both phone and permission, even when disabled.
    if (edit.whatsappOptIn !== undefined && edit.whatsappOptIn !== null)
      throw new Error("Confirme um celular válido.");
    return empty;
  }
  if (edit.whatsappPhone === undefined && edit.whatsappOptIn === undefined)
    return baseline;
  if (!options.enabled || !options.eligible)
    throw new Error("O WhatsApp não está disponível para este destinatário.");
  return changeWhatsAppPermission(
    baseline,
    {
      phone: edit.whatsappPhone,
      confirmed: edit.whatsappOptIn?.confirmed,
    },
    options.now,
  );
}
