import { createHash } from "node:crypto";
import { findSignatures, fillSignature } from "./pdf-incremental.ts";
import {
  assembleLocalPolicyCms,
  parseIcpPolicyPin,
  requireIcpValidation,
  type IcpPolicyPin,
  type IcpValidationReport,
} from "./icp-brasil-policy.ts";
import { checkExplicitPolicySignature } from "./signer-cms.ts";

const hash = (bytes: Uint8Array) => createHash("sha256").update(bytes).digest();
type Range = readonly [number, number, number, number];

function rangeDigest(bytes: Uint8Array, range: Range): Buffer {
  const [start, length, resume, remaining] = range;
  if (
    range.some((value) => !Number.isSafeInteger(value) || value < 0) ||
    start !== 0 ||
    length < 1 ||
    resume <= length + 1 ||
    remaining < 1 ||
    resume + remaining > bytes.length
  ) {
    throw new Error("Invalid PDF signature byte range.");
  }
  return createHash("sha256")
    .update(bytes.subarray(0, length))
    .update(bytes.subarray(resume, resume + remaining))
    .digest();
}

/** Checks both the complete stored prepared file and its exact signed range.
 * The digest of the entire prepared revision also covers the zero placeholder.
 */
export function checkPreparedLocalRevision(
  bytes: Uint8Array,
  expectedSha256: string,
  expectedContentDigest: Uint8Array,
) {
  if (hash(bytes).toString("hex") !== expectedSha256)
    throw new Error("Prepared PDF changed.");
  const signatures = findSignatures(bytes);
  const last = signatures.at(-1);
  if (
    !last ||
    last.subFilter !== "ETSI.CAdES.detached" ||
    last.byteRange[2] + last.byteRange[3] !== bytes.length ||
    !rangeDigest(bytes, last.byteRange).equals(
      Buffer.from(expectedContentDigest),
    )
  ) {
    throw new Error("Prepared PDF signature range changed.");
  }
  const [, start, end] = last.byteRange;
  const slot = Buffer.from(bytes.subarray(start + 1, end - 1));
  if (slot.length === 0 || slot.some((value) => value !== 0x30))
    throw new Error("Signature slot is not empty.");
  return signatures;
}

export function fillValidatedLocalRevision(input: {
  prepared: Uint8Array;
  preparedSha256: string;
  pin: IcpPolicyPin;
  certificates: readonly Uint8Array[];
  contentDigest: Uint8Array;
  signedAttributesDer: Uint8Array;
  signature: Uint8Array;
  now: number;
}) {
  const previous = checkPreparedLocalRevision(
    input.prepared,
    input.preparedSha256,
    input.contentDigest,
  );
  const cms = assembleLocalPolicyCms(input);
  const signed = fillSignature(input.prepared, cms);
  const signatures = findSignatures(signed);
  if (signatures.length !== previous.length)
    throw new Error("PDF signature count changed.");
  const last = signatures.at(-1)!;
  if (
    !last.contents.equals(cms) ||
    !rangeDigest(signed, last.byteRange).equals(
      Buffer.from(input.contentDigest),
    )
  ) {
    throw new Error("Filled PDF does not match the signed content.");
  }
  // Existing signatures and everything they covered must be byte-identical,
  // including their CMS slots. This is preservation, not trust certification.
  for (let index = 0; index < previous.length - 1; index++) {
    const before = previous[index]!;
    const after = signatures[index]!;
    if (
      before.byteRange.some((value, i) => value !== after.byteRange[i]) ||
      !before.contents.equals(after.contents) ||
      !rangeDigest(input.prepared, before.byteRange).equals(
        rangeDigest(signed, after.byteRange),
      )
    ) {
      throw new Error("An earlier signature was altered.");
    }
  }
  const checked = checkExplicitPolicySignature(
    last.contents,
    input.contentDigest,
    input.certificates[0]!,
    { oid: input.pin.policyOid, sha256: input.pin.policyDigest },
    new Date(input.now * 1000),
  );
  return {
    bytes: signed,
    sha256: hash(signed).toString("hex"),
    checked,
    signatureCount: signatures.length,
  };
}

export type ExpectedLocalFinalSignature = {
  // Server-owned expected order and identity binding, never request JSON.
  signerBindingRef: string;
  certificate: Uint8Array;
  contentDigest: string;
  report: IcpValidationReport & { pdfSha256: string };
};

/** Candidate for a reviewed AD-RB finalization contract. The final file must
 * be exactly the last signed revision, without a generic install seal, LTV
 * append or unsigned changes. Every expected signer needs an independent
 * trusted report bound to this exact final file. No persistence or live
 * qualification is authorized by this staging helper.
 */
export function checkLocalFinalArtifact(input: {
  bytes: Uint8Array;
  expectedRevisionSha256: string;
  pin: IcpPolicyPin;
  expected: readonly ExpectedLocalFinalSignature[];
  now: number;
}) {
  const pin = parseIcpPolicyPin(input.pin, input.now);
  const sha256 = hash(input.bytes).toString("hex");
  if (
    pin.profile !== "AD-RB" ||
    sha256 !== input.expectedRevisionSha256 ||
    !input.expected.length ||
    new Set(input.expected.map((item) => item.signerBindingRef)).size !==
      input.expected.length
  ) {
    throw new Error("Final PDF context does not match.");
  }
  const signatures = findSignatures(input.bytes);
  if (signatures.length !== input.expected.length)
    throw new Error("Unexpected final signature count.");
  let previousEnd = 0;
  let validUntil = pin.validUntil;
  for (const [index, expected] of input.expected.entries()) {
    const signature = signatures[index]!;
    const [, start, resume, remaining] = signature.byteRange;
    const revisionEnd = resume + remaining;
    if (
      signature.subFilter !== "ETSI.CAdES.detached" ||
      start < previousEnd ||
      revisionEnd <= previousEnd ||
      !signature.contents.length
    ) {
      throw new Error("Final signature order or type does not match.");
    }
    const digest = rangeDigest(input.bytes, signature.byteRange);
    if (
      digest.toString("hex") !== expected.contentDigest ||
      expected.report.pdfSha256 !== sha256 ||
      expected.report.timestamp !== "not_present"
    ) {
      throw new Error("Final signature evidence does not match.");
    }
    const { checked } = checkExplicitPolicySignature(
      signature.contents,
      digest,
      expected.certificate,
      { oid: pin.policyOid, sha256: pin.policyDigest },
      new Date(input.now * 1000),
    );
    if (checked.timestamped) throw new Error("Unexpected signature timestamp.");
    requireIcpValidation(
      {
        method: "local_a1",
        policy: pin,
        certificateSha256: hash(expected.certificate).toString("hex"),
        contentDigest: expected.contentDigest,
        signerBindingRef: expected.signerBindingRef,
        now: input.now,
      },
      expected.report,
    );
    validUntil = Math.min(
      validUntil,
      expected.report.validUntil,
      Math.floor(checked.validTo.getTime() / 1000),
    );
    previousEnd = revisionEnd;
  }
  if (previousEnd !== input.bytes.length || validUntil <= input.now)
    throw new Error("Final artifact is not current or fully covered.");
  return { sha256, signatureCount: signatures.length, validUntil };
}
