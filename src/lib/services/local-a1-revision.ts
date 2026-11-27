import { createHash } from "node:crypto";
import { findSignatures, fillSignature } from "./pdf-incremental.ts";
import { assembleLocalPolicyCms, type IcpPolicyPin } from "./icp-brasil-policy.ts";
import { checkExplicitPolicySignature } from "./signer-cms.ts";

const hash = (bytes: Uint8Array) => createHash("sha256").update(bytes).digest();
type Range = readonly [number, number, number, number];

function rangeDigest(bytes: Uint8Array, range: Range): Buffer {
  const [start, length, resume, remaining] = range;
  if (range.some(value => !Number.isSafeInteger(value) || value < 0) ||
      start !== 0 || length < 1 || resume <= length + 1 ||
      remaining < 1 || resume + remaining > bytes.length) {
    throw new Error("Invalid PDF signature byte range.");
  }
  return createHash("sha256").update(bytes.subarray(0, length))
    .update(bytes.subarray(resume, resume + remaining)).digest();
}

/** Checks both the complete stored prepared file and its exact signed range.
 * The digest of the entire prepared revision also covers the zero placeholder.
 */
export function checkPreparedLocalRevision(
  bytes: Uint8Array, expectedSha256: string, expectedContentDigest: Uint8Array,
) {
  if (hash(bytes).toString("hex") !== expectedSha256) throw new Error("Prepared PDF changed.");
  const signatures = findSignatures(bytes);
  const last = signatures.at(-1);
  if (!last || last.subFilter !== "ETSI.CAdES.detached" ||
      last.byteRange[2] + last.byteRange[3] !== bytes.length ||
      !rangeDigest(bytes, last.byteRange).equals(Buffer.from(expectedContentDigest))) {
    throw new Error("Prepared PDF signature range changed.");
  }
  const [, start, end] = last.byteRange;
  const slot = Buffer.from(bytes.subarray(start + 1, end - 1));
  if (slot.length === 0 || slot.some(value => value !== 0x30)) throw new Error("Signature slot is not empty.");
  return signatures;
}

export function fillValidatedLocalRevision(input: {
  prepared: Uint8Array; preparedSha256: string;
  pin: IcpPolicyPin; certificates: readonly Uint8Array[];
  contentDigest: Uint8Array; signedAttributesDer: Uint8Array;
  signature: Uint8Array; now: number;
}) {
  const previous = checkPreparedLocalRevision(input.prepared, input.preparedSha256, input.contentDigest);
  const cms = assembleLocalPolicyCms(input);
  const signed = fillSignature(input.prepared, cms);
  const signatures = findSignatures(signed);
  if (signatures.length !== previous.length) throw new Error("PDF signature count changed.");
  const last = signatures.at(-1)!;
  if (!last.contents.equals(cms) ||
      !rangeDigest(signed, last.byteRange).equals(Buffer.from(input.contentDigest))) {
    throw new Error("Filled PDF does not match the signed content.");
  }
  // Existing signatures and everything they covered must be byte-identical,
  // including their CMS slots. This is preservation, not trust certification.
  for (let index = 0; index < previous.length - 1; index++) {
    const before = previous[index]!;
    const after = signatures[index]!;
    if (before.byteRange.some((value, i) => value !== after.byteRange[i]) ||
        !before.contents.equals(after.contents) ||
        !rangeDigest(input.prepared, before.byteRange).equals(rangeDigest(signed, after.byteRange))) {
      throw new Error("An earlier signature was altered.");
    }
  }
  const checked = checkExplicitPolicySignature(last.contents, input.contentDigest, input.certificates[0]!,
    { oid: input.pin.policyOid, sha256: input.pin.policyDigest }, new Date(input.now * 1000));
  return { bytes: signed, sha256: hash(signed).toString("hex"), checked, signatureCount: signatures.length };
}
