import { z } from "zod";

export const signaturePolicySchema = z.enum([
  "br_simple_v1",
  "icp_brasil_pades_v1",
]);
export const signatureMethodSchema = z.enum(["remote_psc", "local_a1"]);
export type SignaturePolicy = z.infer<typeof signaturePolicySchema>;
export type SignatureMethod = z.infer<typeof signatureMethodSchema>;
type Level = "simple" | "advanced" | "qualified";

export class SignaturePolicyError extends Error {
  readonly statusCode: 400 | 503;
  constructor(message: string, statusCode: 400 | 503) {
    super(message);
    this.statusCode = statusCode;
  }
}

/**
 * The only production-enabled explicit policy is the platform's simple
 * signature. It does not assert Brazilian qualified status or change the
 * current disclosure. Legacy callers omitting policy retain old semantics.
 * Never turn a configuration flag alone into proof of accreditation.
 */
export function resolveSendSignaturePolicy(input: {
  signatureLevel?: Level;
  signaturePolicy?: SignaturePolicy;
  signatureMethod?: SignatureMethod;
}): { level: Level; policy: SignaturePolicy | null } {
  const level = input.signatureLevel ?? "simple";
  if (!input.signaturePolicy) {
    if (input.signatureMethod)
      throw new SignaturePolicyError(
        "O método ICP-Brasil exige uma política explícita.",
        400,
      );
    return { level, policy: null };
  }
  if (input.signaturePolicy === "br_simple_v1") {
    if (level !== "simple" || input.signatureMethod)
      throw new SignaturePolicyError(
        "A assinatura simples não utiliza um método ICP-Brasil.",
        400,
      );
    return { level, policy: input.signaturePolicy };
  }
  if (
    input.signaturePolicy !== "icp_brasil_pades_v1" ||
    level !== "qualified" ||
    !input.signatureMethod ||
    !signatureMethodSchema.safeParse(input.signatureMethod).success
  ) {
    throw new SignaturePolicyError(
      "Selecione a modalidade qualificada e um método ICP-Brasil.",
      400,
    );
  }
  throw new SignaturePolicyError(
    "A assinatura qualificada ICP-Brasil ainda não está disponível nesta instalação.",
    503,
  );
}

export function describeRequestedSignaturePolicy(
  policy: SignaturePolicy | null | undefined,
): string | null {
  if (policy === "br_simple_v1")
    return "Assinatura eletrônica simples da plataforma";
  if (policy === "icp_brasil_pades_v1")
    return "Política ICP-Brasil solicitada (não é prova de validação)";
  return null;
}
