import { z } from "zod";

const name = z.string().trim().min(1).max(200);
const policy = z.string().trim().max(16000);

export const BR_LEGAL_PROFILE_VERSION = "br-legal-review-v1";
export const BR_LEGAL_ACKNOWLEDGMENT =
  "Confirmo que estes dados são para revisão jurídica, não constituem aprovação e não ativam uma política brasileira de assinatura.";

export const brLegalProfileSchema = z.object({
  operatorName: name,
  controllerName: name,
  privacyEmail: z.email().trim().max(254),
  terms: policy,
  privacy: policy,
  permittedUse: policy,
}).strict();
export type BrLegalProfile = z.infer<typeof brLegalProfileSchema>;

export const brLegalSaveSchema = z.object({
  profile: brLegalProfileSchema,
  acknowledgmentVersion: z.literal(BR_LEGAL_PROFILE_VERSION),
  acknowledged: z.literal(true),
  expectedDigest: z.string().regex(/^[a-f0-9]{64}$/).nullable(),
}).strict();

export type BrLegalProfileView = {
  profile: BrLegalProfile | null;
  digest: string | null;
  approved: boolean;
  /** Fingerprint of all candidate legal text, for the external D02 review. */
  reviewDigest: string | null;
};
