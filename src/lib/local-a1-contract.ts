import { z } from "zod";

// Strict wire contracts for the future token-bound start/complete routes.
// The browser never sends PKCS#12, password or private key material.
// No route is mounted pending actual browser and trust-policy feasibility.
export const LOCAL_A1_ALGORITHM = "RSASSA-PKCS1-v1_5-SHA256";
const base64 = (max: number) => z.string().min(4).max(max).regex(
  /^(?:[A-Za-z0-9+/]{4})*(?:[A-Za-z0-9+/]{2}==|[A-Za-z0-9+/]{3}=)?$/,
);
export const localA1PublicChainSchema = z.array(base64(43692)).min(1).max(8);
export const localA1ChallengeSchema = z.object({
  sessionId: z.string().regex(/^[A-Za-z0-9_-]{16,128}$/),
  signedAttributesDer: base64(32768),
  algorithm: z.literal(LOCAL_A1_ALGORITHM),
  expiresAt: z.number().int().positive().max(Number.MAX_SAFE_INTEGER),
}).strict();
export const localA1CompleteSchema = z.object({
  sessionId: localA1ChallengeSchema.shape.sessionId,
  signature: base64(1368),
}).strict();
export type LocalA1Challenge = z.infer<typeof localA1ChallengeSchema>;
