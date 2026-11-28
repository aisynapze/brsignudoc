import forge from "node-forge";

// Browser-compatible primitive, deliberately independent of Node crypto,
// storage, HTTP, analytics, and server-side installation seal identities.
const MAX_PKCS12_BYTES = 2 * 1024 * 1024;
const MAX_CERT_BYTES = 32768;

function binary(bytes: Uint8Array): string {
  let result = "";
  for (let i = 0; i < bytes.length; i += 8192) {
    result += String.fromCharCode(...bytes.subarray(i, i + 8192));
  }
  return result;
}

export type LocalA1FailureCode =
  | "invalid_bundle"
  | "unsupported_key"
  | "ambiguous_identity"
  | "certificate_mismatch"
  | "invalid_challenge";
export class LocalA1Error extends Error {
  readonly code: LocalA1FailureCode;

  constructor(code: LocalA1FailureCode) {
    super("Não foi possível utilizar o certificado A1.");
    this.code = code;
  }
}

export type OpenLocalA1 = {
  certificates: readonly string[];
  signAttributes(attributes: string): string;
  close(): void;
};

export function openLocalA1(bundle: Uint8Array, password: string): OpenLocalA1 {
  if (
    bundle.length < 1 ||
    bundle.length > MAX_PKCS12_BYTES ||
    password.length > 1024
  ) {
    bundle.fill(0);
    throw new LocalA1Error("invalid_bundle");
  }
  let parsed: ReturnType<typeof forge.pkcs12.pkcs12FromAsn1>;
  try {
    parsed = forge.pkcs12.pkcs12FromAsn1(
      forge.asn1.fromDer(binary(bundle), true),
      true,
      password,
    );
  } catch {
    throw new LocalA1Error("invalid_bundle");
  } finally {
    // Best effort only: JS strings and library copies cannot be reliably wiped.
    bundle.fill(0);
  }

  const keyBags = [
    forge.pki.oids.pkcs8ShroudedKeyBag,
    forge.pki.oids.keyBag,
  ].flatMap((bagType) => parsed.getBags({ bagType })[bagType] ?? []);
  if (keyBags.length !== 1) throw new LocalA1Error("ambiguous_identity");
  let privateKey = keyBags[0]?.key as forge.pki.rsa.PrivateKey | undefined;
  if (
    !privateKey?.n ||
    !privateKey.e ||
    !privateKey.d ||
    typeof privateKey.sign !== "function" ||
    privateKey.n.bitLength() < 2048 ||
    privateKey.n.bitLength() > 8192
  ) {
    throw new LocalA1Error("unsupported_key");
  }

  const certificates = (
    parsed.getBags({ bagType: forge.pki.oids.certBag })[
      forge.pki.oids.certBag
    ] ?? []
  )
    .map((bag) => bag.cert)
    .filter((cert): cert is forge.pki.Certificate => Boolean(cert));
  if (certificates.length < 1 || certificates.length > 8)
    throw new LocalA1Error("invalid_bundle");
  const matches = certificates.filter((certificate) => {
    const pub = certificate.publicKey as forge.pki.rsa.PublicKey;
    return (
      pub.n &&
      pub.e &&
      privateKey &&
      pub.n.compareTo(privateKey.n) === 0 &&
      pub.e.compareTo(privateKey.e) === 0
    );
  });
  if (matches.length !== 1) throw new LocalA1Error("certificate_mismatch");
  const leaf = matches[0]!;
  const publicChain = [
    leaf,
    ...certificates.filter((cert) => cert !== leaf),
  ].map((cert) => {
    const encoded = forge.asn1
      .toDer(forge.pki.certificateToAsn1(cert))
      .getBytes();
    if (!encoded.length || encoded.length > MAX_CERT_BYTES)
      throw new LocalA1Error("invalid_bundle");
    return forge.util.encode64(encoded);
  });
  if (new Set(publicChain).size !== publicChain.length)
    throw new LocalA1Error("invalid_bundle");

  return {
    certificates: publicChain,
    signAttributes(attributes) {
      const key = privateKey;
      // One use per opened key; release reference even on malformed challenge.
      privateKey = undefined;
      if (
        !key ||
        attributes.length < 4 ||
        attributes.length > 32768 ||
        !/^(?:[A-Za-z0-9+/]{4})*(?:[A-Za-z0-9+/]{2}==|[A-Za-z0-9+/]{3}=)?$/.test(
          attributes,
        )
      ) {
        throw new LocalA1Error("invalid_challenge");
      }
      try {
        const bytes = forge.util.decode64(attributes);
        if (forge.util.encode64(bytes) !== attributes) throw new Error();
        const node = forge.asn1.fromDer(bytes, true);
        // Sign the exact DER SET bytes; never hash a hash supplied by the UI.
        if (
          node.tagClass !== forge.asn1.Class.UNIVERSAL ||
          node.type !== forge.asn1.Type.SET ||
          !node.constructed ||
          forge.asn1.toDer(node).getBytes() !== bytes
        )
          throw new Error();
        const md = forge.md.sha256.create();
        md.update(bytes, "raw");
        return forge.util.encode64(key.sign(md, "RSASSA-PKCS1-V1_5"));
      } catch {
        throw new LocalA1Error("invalid_challenge");
      }
    },
    close() {
      privateKey = undefined;
    },
  };
}
