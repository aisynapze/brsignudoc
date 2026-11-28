import { z } from "zod";

// Strict wire contracts for the future token-bound start/complete routes.
// The browser never sends PKCS#12, password or private key material.
// No route is mounted pending actual browser and trust-policy feasibility.
export const LOCAL_A1_ALGORITHM = "RSASSA-PKCS1-v1_5-SHA256";
const base64 = (max: number) =>
  z
    .string()
    .min(4)
    .max(max)
    .regex(/^(?:[A-Za-z0-9+/]{4})*(?:[A-Za-z0-9+/]{2}==|[A-Za-z0-9+/]{3}=)?$/);
export const localA1PublicChainSchema = z.array(base64(43692)).min(1).max(8);
export const localA1ChallengeSchema = z
  .object({
    sessionId: z.string().regex(/^[A-Za-z0-9_-]{16,128}$/),
    signedAttributesDer: base64(32768),
    algorithm: z.literal(LOCAL_A1_ALGORITHM),
    expiresAt: z.number().int().positive().max(Number.MAX_SAFE_INTEGER),
  })
  .strict();
export const localA1CompleteSchema = z
  .object({
    sessionId: localA1ChallengeSchema.shape.sessionId,
    signature: base64(1368),
  })
  .strict();
export type LocalA1Challenge = z.infer<typeof localA1ChallengeSchema>;

export const localA1CancelSchema = z
  .object({ sessionId: localA1ChallengeSchema.shape.sessionId })
  .strict();
export const localA1CompletionResponseSchema = z
  .object({
    envelopeId: z.string().min(1).max(128),
    redirectPath: z.string().min(1).max(512),
    submittedAt: z.number().int().positive().max(Number.MAX_SAFE_INTEGER),
  })
  .strict();
export const localA1CancelResponseSchema = z
  .object({ cancelled: z.literal(true) })
  .strict();
export const LOCAL_A1_START_MAX_BYTES = 16 * 1024 * 1024;
export const LOCAL_A1_COMPLETE_MAX_BYTES = 4096;
export const LOCAL_A1_CANCEL_MAX_BYTES = 512;
export const LOCAL_A1_RESPONSE_MAX_BYTES = 64 * 1024;
export const localA1EndpointsSchema = z
  .object({
    startUrl: z.string().max(512),
    completeUrl: z.string().max(512),
    cancelUrl: z.string().max(512),
    donePath: z.string().max(512),
  })
  .strict()
  .superRefine((paths, ctx) => {
    const match = /^\/api\/signing\/([A-Za-z0-9_-]{43})\/local-a1\/start$/.exec(
      paths.startUrl,
    );
    if (
      !match ||
      paths.completeUrl !== `/api/signing/${match[1]}/local-a1/complete` ||
      paths.cancelUrl !== `/api/signing/${match[1]}/local-a1/cancel` ||
      paths.donePath !== `/sign/${match[1]}/done`
    ) {
      ctx.addIssue({
        code: "custom",
        message: "Endereços da sessão A1 inválidos.",
      });
    }
  });
export type LocalA1Endpoints = z.infer<typeof localA1EndpointsSchema>;
export type LocalA1CompletionResponse = z.infer<
  typeof localA1CompletionResponseSchema
>;
