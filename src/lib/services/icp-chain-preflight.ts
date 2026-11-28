import { createHash, X509Certificate } from "node:crypto";

export type LinkedIcpChain = {
  /** Leaf first, independently supplied trust anchor last. Not PKIX validation. */
  certificates: Buffer[];
  certificateSha256: string;
  rootFingerprint: string;
  validFrom: number;
  validUntil: number;
};

const fingerprint = (bytes: Uint8Array) =>
  createHash("sha256").update(bytes).digest("hex");
const reject = () =>
  new Error(
    "Não foi possível vincular a cadeia de certificados à âncora de confiança.",
  );

function decode(bytes: Uint8Array, now: number) {
  if (!bytes.length || bytes.length > 32768) throw reject();
  const cert = new X509Certificate(bytes);
  if (!cert.raw.equals(Buffer.from(bytes))) throw reject();
  const validFrom = Math.ceil(Date.parse(cert.validFrom) / 1000);
  const validUntil = Math.floor(Date.parse(cert.validTo) / 1000);
  if (
    !Number.isSafeInteger(validFrom) ||
    !Number.isSafeInteger(validUntil) ||
    now < validFrom ||
    now >= validUntil
  )
    throw reject();
  return { cert, digest: fingerprint(cert.raw), validFrom, validUntil };
}

/** Structural preflight only. No AIA fetching, implicit platform roots, or
 * trust in a root solely because it arrived in the signer's PKCS#12.
 * Path constraints, certificate policies, revocation and identity still
 * require a reviewed validator; do not map this result to path="valid".
 */
export function linkPinnedIcpChain(input: {
  certificates: readonly Uint8Array[];
  trustAnchors: readonly Uint8Array[];
  rootFingerprints: readonly string[];
  now: number;
}): LinkedIcpChain {
  try {
    const { certificates, trustAnchors, rootFingerprints, now } = input;
    if (
      !Number.isSafeInteger(now) ||
      now <= 0 ||
      certificates.length < 1 ||
      certificates.length > 8 ||
      trustAnchors.length < 1 ||
      trustAnchors.length > 64 ||
      rootFingerprints.length !== trustAnchors.length ||
      new Set(rootFingerprints).size !== rootFingerprints.length
    )
      throw reject();
    // Unused anchors may be outside their own validity window; validate the
    // selected path at the requested time, not unrelated rollover roots.
    const anchors = new Map<string, Uint8Array>();
    for (const raw of trustAnchors) {
      if (!raw.length || raw.length > 32768) throw reject();
      const cert = new X509Certificate(raw);
      const digest = fingerprint(raw);
      if (
        !cert.raw.equals(Buffer.from(raw)) ||
        !cert.ca ||
        !cert.checkIssued(cert) ||
        !cert.verify(cert.publicKey) ||
        !rootFingerprints.includes(digest) ||
        anchors.has(digest)
      )
        throw reject();
      anchors.set(digest, raw);
    }
    const supplied = certificates.map((raw) => decode(raw, now));
    if (new Set(supplied.map((item) => item.digest)).size !== supplied.length)
      throw reject();
    const leaf = supplied[0]!;
    const key = leaf.cert.publicKey;
    if (
      leaf.cert.ca ||
      key.asymmetricKeyType !== "rsa" ||
      (key.asymmetricKeyDetails?.modulusLength ?? 0) < 2048 ||
      (key.asymmetricKeyDetails?.modulusLength ?? 0) > 8192
    )
      throw reject();
    const remaining = new Map(
      supplied.slice(1).map((item) => [item.digest, item]),
    );
    const path = [leaf];
    let current = leaf;
    for (let depth = 0; depth < 8; depth++) {
      if (anchors.has(current.digest)) {
        if (remaining.size || path.length < 2) throw reject();
        return {
          certificates: path.map((item) => Buffer.from(item.cert.raw)),
          certificateSha256: leaf.digest,
          rootFingerprint: current.digest,
          validFrom: Math.max(...path.map((item) => item.validFrom)),
          validUntil: Math.min(...path.map((item) => item.validUntil)),
        };
      }
      const candidates = new Map(remaining);
      for (const [digest, raw] of anchors) {
        if (
          candidates.has(digest) ||
          path.some((item) => item.digest === digest)
        )
          continue;
        const anchor = new X509Certificate(raw);
        if (
          !current.cert.checkIssued(anchor) ||
          !current.cert.verify(anchor.publicKey)
        )
          continue;
        candidates.set(digest, decode(raw, now));
      }
      const issuers = [...candidates.values()].filter(
        (item) =>
          item.cert.ca &&
          current.cert.checkIssued(item.cert) &&
          current.cert.verify(item.cert.publicKey),
      );
      if (issuers.length !== 1) throw reject();
      current = issuers[0]!;
      remaining.delete(current.digest);
      path.push(current);
    }
    throw reject();
  } catch {
    throw reject();
  }
}
