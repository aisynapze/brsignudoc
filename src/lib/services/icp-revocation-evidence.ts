import { linkPinnedIcpChain } from "./icp-chain-preflight.ts";
import { parseCertificate, readCrl, readOcspResponse } from "./pdf-ltv.ts";
import {
  children,
  contentBytes,
  contextTag,
  readOid,
  readTlv,
  TAG,
} from "./der.ts";

type ChainInput = Parameters<typeof linkPinnedIcpChain>[0];
export type IcpRevocationEvidence = {
  certificateSha256: string;
  kind: "crl" | "ocsp";
  der: Uint8Array;
};

/** Require an explicit cRLSign bit on the issuer for the narrow CRL subset. */
function allowsCrlSigning(bytes: Buffer): boolean {
  const tbs = children(bytes, readTlv(bytes))[0]!;
  const extension = children(bytes, tbs).find(
    (field) => field.tag === contextTag(3),
  );
  if (!extension) return false;
  const list = children(bytes, extension)[0]!;
  const usages = children(bytes, list)
    .map((item) => children(bytes, item))
    .filter((parts) => readOid(bytes, parts[0]!) === "2.5.29.15");
  if (usages.length !== 1) return false;
  const octets = usages[0]!.at(-1)!;
  const bits = readTlv(bytes, octets.contentStart, octets.end);
  const value = contentBytes(bytes, bits);
  return (
    octets.tag === TAG.octetString &&
    bits.tag === TAG.bitString &&
    bits.end === octets.end &&
    value.length >= 2 &&
    (value[1]! & 0x02) !== 0
  );
}

/** Offline staging check only. Never accepts client status booleans.
 * Every non-root certificate needs exactly one signed, current evidence
 * item. The root is an independently configured trust anchor. No network,
 * cache or fallback to best-effort LTV. This is NOT full PKIX or ICP policy
 * certification; delegated OCSP and missing nextUpdate are unsupported.
 */
export function verifyIcpRevocationEvidence(
  input: ChainInput & {
    evidence: readonly IcpRevocationEvidence[];
  },
): { status: "good" | "revoked" | "unknown"; validUntil: number | null } {
  try {
    const linked = linkPinnedIcpChain(input);
    const certificates = linked.certificates.map(parseCertificate);
    if (input.evidence.length !== certificates.length - 1)
      return { status: "unknown", validUntil: null };
    let validUntil = linked.validUntil;
    let revoked = false;
    for (let index = 0; index < certificates.length - 1; index++) {
      const cert = certificates[index]!;
      const issuer = certificates[index + 1]!;
      const matches = input.evidence.filter(
        (item) => item.certificateSha256 === cert.fingerprint,
      );
      if (matches.length !== 1) return { status: "unknown", validUntil: null };
      const item = matches[0]!;
      if (item.der.length < 1 || item.der.length > 4 * 1024 * 1024)
        return { status: "unknown", validUntil: null };
      const now = new Date(input.now * 1000);
      const body = Buffer.from(item.der);
      const answer =
        item.kind === "ocsp"
          ? readOcspResponse(body, cert, issuer, now, {
              strictIssuerEvidence: true,
            })
          : item.kind === "crl" && allowsCrlSigning(issuer.der)
            ? readCrl(body, cert, issuer, now, { strictIssuerEvidence: true })
            : null;
      if (!answer || !answer.data.equals(body))
        return { status: "unknown", validUntil: null };
      const expires = Math.floor(answer.staleAt.getTime() / 1000);
      if (!Number.isSafeInteger(expires) || expires <= input.now)
        return { status: "unknown", validUntil: null };
      validUntil = Math.min(validUntil, expires);
      revoked ||= answer.status === "revoked";
    }
    return { status: revoked ? "revoked" : "good", validUntil };
  } catch {
    return { status: "unknown", validUntil: null };
  }
}
