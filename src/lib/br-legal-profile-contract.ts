import { z } from "zod";

const name = z.string().trim().min(1).max(200);
const policy = z.string().trim().max(16000);

export const BR_LEGAL_PROFILE_VERSION = "br-legal-review-v2";
export const providerCategories = [
  "hosting",
  "database",
  "storage",
  "email",
  "backup",
  "whatsapp",
  "psc",
  "webhooks",
  "other",
] as const;
export const providerCategoryLabels = {
  hosting: "Hospedagem",
  database: "Banco de dados",
  storage: "Armazenamento",
  email: "E-mail",
  backup: "Backups",
  whatsapp: "WhatsApp",
  psc: "Serviço de assinatura",
  webhooks: "Integrações e webhooks",
  other: "Outro",
} satisfies Record<(typeof providerCategories)[number], string>;

const publicDetail = z.string().trim().min(1).max(1000);
export const providerDisclosureSchema = z
  .object({
    category: z.enum(providerCategories),
    provider: name,
    purpose: publicDetail,
    dataCategories: publicDetail,
    location: publicDetail,
    transfer: z.enum(["domestic", "international", "under_review"]),
    mechanism: z.string().trim().max(1000),
  })
  .strict()
  .refine(
    (row) => row.transfer !== "international" || row.mechanism.length > 0,
    {
      path: ["mechanism"],
      message: "Informe o mecanismo de transferência para revisão.",
    },
  );
export type ProviderDisclosure = z.infer<typeof providerDisclosureSchema>;

/** Historical saved profiles remain readable; missing inventory is not approval. */
export function hasCompleteProviderReview(
  profile: Pick<BrLegalProfile, "providers" | "incidentContact">,
): boolean {
  const rows = profile.providers ?? [];
  return (
    Boolean(profile.incidentContact) &&
    ["hosting", "database", "storage", "email"].every((category) =>
      rows.some((row) => row.category === category),
    ) &&
    rows.every((row) => row.transfer !== "under_review")
  );
}
export const BR_LEGAL_ACKNOWLEDGMENT =
  "Confirmo que estes dados são para revisão jurídica, não constituem aprovação e não ativam uma política brasileira de assinatura.";

export const brLegalProfileSchema = z
  .object({
    operatorName: name,
    controllerName: name,
    privacyEmail: z.email().trim().max(254),
    terms: policy,
    privacy: policy,
    permittedUse: policy,
    providers: z.array(providerDisclosureSchema).max(30).optional(),
    incidentContact: z.email().trim().max(254).optional(),
  })
  .strict();
export type BrLegalProfile = z.infer<typeof brLegalProfileSchema>;

export const brLegalSaveSchema = z
  .object({
    profile: brLegalProfileSchema,
    acknowledgmentVersion: z.literal(BR_LEGAL_PROFILE_VERSION),
    acknowledged: z.literal(true),
    expectedDigest: z
      .string()
      .regex(/^[a-f0-9]{64}$/)
      .nullable(),
  })
  .strict();

export type BrLegalProfileView = {
  profile: BrLegalProfile | null;
  digest: string | null;
  approved: boolean;
  /** Fingerprint of all candidate legal text, for the external D02 review. */
  reviewDigest: string | null;
};
