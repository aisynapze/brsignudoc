import { createHash, X509Certificate } from "node:crypto";
import { z } from "zod";
import {
  buildExplicitPolicyAttributes,
  checkExplicitPolicySignature,
  assembleSignedData,
  CMS_OIDS,
  type ExplicitSignaturePolicyAttribute,
} from "./signer-cms.ts";
import { algorithm } from "./der.ts";

const hex = z.string().regex(/^[a-f0-9]{64}$/);
const epoch = z.number().int().positive().max(Number.MAX_SAFE_INTEGER);
const version = z.string().trim().min(1).max(128);
const oid = z.string().regex(/^[012](?:\.(?:0|[1-9][0-9]{0,8})){1,31}$/);
const policySchema = z
  .object({
    profile: z.enum(["AD-RB", "AD-RT"]),
    policyOid: oid,
    policyVersion: version,
    policyDigest: hex,
    trustBundleVersion: version,
    rootFingerprints: z.array(hex).min(1).max(64),
    validFrom: epoch,
    validUntil: epoch,
    // A digest of the reviewed approval artifact, not a user-provided flag.
    approvalDigest: hex,
  })
  .strict()
  .refine((p) => p.validUntil > p.validFrom);

export type IcpPolicyPin = z.infer<typeof policySchema>;
export type IcpMethod = "remote_psc" | "local_a1";
export type IcpValidationRequest = {
  method: IcpMethod;
  policy: IcpPolicyPin;
  certificateSha256: string;
  contentDigest: string;
  // Opaque reference to the application-side expected signer identity.
  // No name-only matching or arbitrary CPF extraction is implemented.
  signerBindingRef: string;
  now: number;
};
export type IcpValidationReport = {
  certificateSha256: string;
  contentDigest: string;
  signerBindingRef: string;
  policyOid: string;
  policyDigest: string;
  trustBundleVersion: string;
  rootFingerprint: string;
  path: "valid" | "invalid" | "unknown";
  certificatePolicy: "valid" | "invalid" | "unknown";
  identity: "match" | "mismatch" | "unknown";
  revocation: "good" | "revoked" | "unknown";
  profile: "valid" | "invalid" | "unknown";
  timestamp: "not_present" | "valid_act" | "invalid" | "unknown";
  validatedAt: number;
  validUntil: number;
};
export class IcpPolicyError extends Error {
  readonly code: string;

  constructor(code: string) {
    super("Não foi possível validar a assinatura ICP-Brasil.");
    this.code = code;
  }
}
const sha256 = (value: Uint8Array) =>
  createHash("sha256").update(value).digest("hex");

export function parseIcpPolicyPin(value: unknown, now: number): IcpPolicyPin {
  const result = policySchema.safeParse(value);
  if (
    !result.success ||
    !Number.isSafeInteger(now) ||
    now < result.data.validFrom ||
    now >= result.data.validUntil ||
    new Set(result.data.rootFingerprints).size !==
      result.data.rootFingerprints.length
  ) {
    throw new IcpPolicyError("policy_unavailable");
  }
  return result.data;
}

export function inspectLocalA1CertificateChain(
  certificates: readonly Uint8Array[],
  now: number,
): {
  certificateSha256: string;
  certificates: Buffer[];
} {
  if (
    certificates.length < 1 ||
    certificates.length > 8 ||
    !Number.isSafeInteger(now)
  ) {
    throw new IcpPolicyError("invalid_chain");
  }
  try {
    const bytes = certificates.map((value) => {
      if (value.length === 0 || value.length > 32768) throw new Error();
      const cert = new X509Certificate(value);
      // Accept only canonical DER, not PEM, trailing bytes or alternate encoding.
      if (!cert.raw.equals(Buffer.from(value))) throw new Error();
      return Buffer.from(value);
    });
    const hashes = bytes.map(sha256);
    if (new Set(hashes).size !== hashes.length) throw new Error();
    const leaf = new X509Certificate(bytes[0]!);
    if (
      leaf.ca ||
      leaf.publicKey.asymmetricKeyType !== "rsa" ||
      (leaf.publicKey.asymmetricKeyDetails?.modulusLength ?? 0) < 2048 ||
      now * 1000 < Date.parse(leaf.validFrom) ||
      now * 1000 >= Date.parse(leaf.validTo)
    )
      throw new Error();
    return { certificateSha256: hashes[0]!, certificates: bytes };
  } catch {
    throw new IcpPolicyError("invalid_certificate");
  }
}

export function prepareLocalPolicyAttributes(
  pin: IcpPolicyPin,
  certificates: readonly Uint8Array[],
  digest: Uint8Array,
  now: number,
) {
  const policy = parseIcpPolicyPin(pin, now);
  const chain = inspectLocalA1CertificateChain(certificates, now);
  if (digest.length !== 32) throw new IcpPolicyError("invalid_digest");
  const explicit: ExplicitSignaturePolicyAttribute = {
    oid: policy.policyOid,
    sha256: policy.policyDigest,
  };
  return {
    ...chain,
    signedAttributesDer: buildExplicitPolicyAttributes({
      certificate: chain.certificates[0]!,
      contentDigest: digest,
      policy: explicit,
    }),
    algorithm: "RSASSA-PKCS1-v1_5-SHA256" as const,
  };
}

/**
 * Check only trusted server-side validator output. This is an acceptance
 * boundary, not an implementation of PKIX, OCSP, CRL or ACT verification.
 * Never deserialize this report from the browser or untrusted PSC callback.
 * No production adapter is installed or authorized yet.
 */
export function requireIcpValidation(
  request: IcpValidationRequest,
  report: IcpValidationReport,
) {
  const policy = parseIcpPolicyPin(request.policy, request.now);
  if (
    !hex.safeParse(request.certificateSha256).success ||
    !hex.safeParse(request.contentDigest).success ||
    !request.signerBindingRef ||
    report.certificateSha256 !== request.certificateSha256 ||
    report.contentDigest !== request.contentDigest ||
    report.signerBindingRef !== request.signerBindingRef ||
    report.policyOid !== policy.policyOid ||
    report.policyDigest !== policy.policyDigest ||
    report.trustBundleVersion !== policy.trustBundleVersion ||
    !policy.rootFingerprints.includes(report.rootFingerprint) ||
    report.path !== "valid" ||
    report.certificatePolicy !== "valid" ||
    report.identity !== "match" ||
    report.revocation !== "good" ||
    report.profile !== "valid" ||
    !Number.isSafeInteger(report.validatedAt) ||
    report.validatedAt <= 0 ||
    report.validatedAt > request.now ||
    !Number.isSafeInteger(report.validUntil) ||
    report.validUntil <= request.now ||
    (policy.profile === "AD-RT"
      ? report.timestamp !== "valid_act"
      : report.timestamp !== "not_present" && report.timestamp !== "valid_act")
  ) {
    throw new IcpPolicyError("validation_not_established");
  }
  return {
    policy: "icp_brasil_pades_v1" as const,
    method: request.method,
    policyOid: policy.policyOid,
    policyVersion: policy.policyVersion,
    policyDigest: policy.policyDigest,
    trustBundleVersion: policy.trustBundleVersion,
    certificateFingerprintSha256: request.certificateSha256,
    validation: "valid" as const,
    validatedAt: report.validatedAt,
    timestamped: report.timestamp === "valid_act",
  };
}

/** Local A1 exact signature value -> detached CMS. This does not commit a
 * signing session or confer qualification; trusted validation is still
 * required. AD-RT requires an approved ACT integration before use. */
export function assembleLocalPolicyCms(input: {
  pin: IcpPolicyPin;
  certificates: readonly Uint8Array[];
  contentDigest: Uint8Array;
  signedAttributesDer: Uint8Array;
  signature: Uint8Array;
  now: number;
}): Buffer {
  if (input.pin.profile !== "AD-RB")
    throw new IcpPolicyError("act_unavailable");
  const prepared = prepareLocalPolicyAttributes(
    input.pin,
    input.certificates,
    input.contentDigest,
    input.now,
  );
  if (
    !prepared.signedAttributesDer.equals(
      Buffer.from(input.signedAttributesDer),
    ) ||
    input.signature.length < 256 ||
    input.signature.length > 1024
  ) {
    throw new IcpPolicyError("signature_context_mismatch");
  }
  const cms = assembleSignedData({
    certificates: prepared.certificates,
    signature: Buffer.from(input.signature),
    signatureAlgorithm: algorithm(CMS_OIDS.sha256WithRsa),
    signedAttributes: prepared.signedAttributesDer,
  });
  checkExplicitPolicySignature(
    cms,
    input.contentDigest,
    prepared.certificates[0]!,
    { oid: input.pin.policyOid, sha256: input.pin.policyDigest },
    new Date(input.now * 1000),
  );
  return cms;
}
