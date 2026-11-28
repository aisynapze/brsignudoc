import { createHash } from "node:crypto";
import { z } from "zod";

import {
  buildDisclosureSections,
  CONSENT_STATEMENT,
  PT_BR_LEGACY_DISCLOSURE_VERSION,
  PT_BR_LEGACY_CONSENT_STATEMENT,
  buildLocalizedLegacyDisclosure,
  disclosureSectionsAsText,
  getDisclosureVersion,
  normalizeCustomDisclosure,
  type DisclosureParty,
} from "./electronic-records-disclosure.ts";

// Only the legacy policy is selectable in production until counsel approval.
// The proposed Brazilian wording is a draft, not an active disclosure.
export const BR_DRAFT_DISCLOSURE_VERSION = "br-2026-11-v1";
export const BR_DRAFT_CONSENT_STATEMENT =
  "Li as informações sobre o uso de documentos eletrônicos e concordo em assinar este documento por meio eletrônico.";

export function buildBrazilianDraftDisclosure(party: DisclosureParty) {
  const contact = party.contactAddress
    ? `${party.senderName} (${party.contactAddress})`
    : party.senderName;
  return [
    {
      heading: "Documentos e assinaturas eletrônicas",
      text: `${party.senderName} solicita a revisão e assinatura deste documento por meio eletrônico. A modalidade utilizada e sua adequação dependem do documento e das exigências aplicáveis. Este aceite não equivale à validação de certificado ICP-Brasil.`,
    },
    {
      heading: "Acesso e cópias",
      text: "Use um navegador capaz de abrir e salvar PDF. Guarde a cópia concluída enviada por e-mail.",
    },
    {
      heading: "Dúvidas e alternativa",
      text: `Antes de assinar, você pode recusar ou entrar em contato com ${contact} para discutir outra forma de assinatura ou solicitar uma cópia.`,
    },
    {
      heading: "Limites deste aceite",
      text: "Este aceite se refere ao documento apresentado e ao uso de registros eletrônicos relacionados. Não é uma autorização para receber mensagens de WhatsApp nem um consentimento genérico para tratamento de dados pessoais.",
    },
  ];
}

const snapshotSchema = z
  .object({
    version: z.string().min(1).max(128),
    sections: z
      .array(z.object({ heading: z.string(), text: z.string().min(1) }))
      .min(1),
    statement: z.string().min(1),
    digest: z.string().regex(/^[a-f0-9]{64}$/),
  })
  .strict();

export type DisclosureSnapshot = z.infer<typeof snapshotSchema>;

function digestOf(value: Omit<DisclosureSnapshot, "digest">): string {
  // Explicit ordering also makes JSONB key reordering harmless.
  return createHash("sha256")
    .update(
      JSON.stringify([
        value.version,
        value.sections.map(({ heading, text }) => [heading, text]),
        value.statement,
      ]),
    )
    .digest("hex");
}

export function createDisclosureSnapshot(
  party: DisclosureParty,
  customText: string | null | undefined,
): DisclosureSnapshot {
  const sections = buildDisclosureSections(party, customText);
  const value = {
    version: getDisclosureVersion(
      normalizeCustomDisclosure(customText) === null
        ? null
        : disclosureSectionsAsText(sections),
    ),
    sections,
    statement: CONSENT_STATEMENT,
  };
  return { ...value, digest: digestOf(value) };
}

/** New send-time snapshot. Do not rewrite previous snapshots or the D02
 * proposal. Custom administrator words remain literal, with a separately
 * identified Portuguese acceptance statement. */
export function createLocalizedDisclosureSnapshot(
  party: DisclosureParty,
  customText: string | null | undefined,
): DisclosureSnapshot {
  const custom = normalizeCustomDisclosure(customText);
  const sections =
    custom === null
      ? buildLocalizedLegacyDisclosure(party)
      : buildDisclosureSections(party, custom);
  const statement = PT_BR_LEGACY_CONSENT_STATEMENT;
  const version =
    custom === null
      ? PT_BR_LEGACY_DISCLOSURE_VERSION
      : `custom-ptbr-${createHash("sha256")
          .update(JSON.stringify([sections, statement]))
          .digest("hex")
          .slice(0, 12)}`;
  const value = { version, sections, statement };
  return { ...value, digest: digestOf(value) };
}

/** Review fixture only. Never use this for a live send until D02 is approved. */
export function createBrazilianDraftDisclosureSnapshot(
  party: DisclosureParty,
): DisclosureSnapshot {
  const value = {
    version: BR_DRAFT_DISCLOSURE_VERSION,
    sections: buildBrazilianDraftDisclosure(party),
    statement: BR_DRAFT_CONSENT_STATEMENT,
  };
  return { ...value, digest: digestOf(value) };
}

export function parseDisclosureSnapshot(input: unknown): DisclosureSnapshot {
  const snapshot = snapshotSchema.parse(input);
  if (digestOf(snapshot) !== snapshot.digest) {
    throw new Error("Invalid disclosure snapshot digest");
  }
  return snapshot;
}
