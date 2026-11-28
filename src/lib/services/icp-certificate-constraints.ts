import {
  linkPinnedIcpChain,
  type LinkedIcpChain,
} from "./icp-chain-preflight.ts";
import {
  children,
  contentBytes,
  contextTag,
  der,
  elementBytes,
  expectTag,
  readOid,
  readTlv,
  TAG,
  type Tlv,
} from "./der.ts";

const OID = {
  constraints: "2.5.29.19",
  usage: "2.5.29.15",
  policies: "2.5.29.32",
  anyPolicy: "2.5.29.32.0",
} as const;
// These extensions change path/policy semantics. A partial preflight cannot
// ignore them even when a certificate marks them noncritical.
const unsupported = new Set([
  "2.5.29.30",
  "2.5.29.33",
  "2.5.29.36",
  "2.5.29.54",
  "2.5.29.37",
]);
const understood = new Set<string>([OID.constraints, OID.usage, OID.policies]);
const reject = () =>
  new Error("As restrições do certificado não puderam ser verificadas.");

type Extension = { critical: boolean; value: Buffer };

function sequence(bytes: Buffer, node: Tlv | undefined) {
  return children(bytes, expectTag(node, TAG.sequence, "sequence"));
}
function entire(bytes: Buffer, tag: number): Tlv {
  const node = expectTag(readTlv(bytes), tag, "extension");
  if (node.end !== bytes.length) throw reject();
  return node;
}
function oid(bytes: Buffer, node: Tlv) {
  const value = readOid(bytes, node);
  if (!der.oid(value).equals(elementBytes(bytes, node))) throw reject();
  return value;
}
function boolean(bytes: Buffer, node: Tlv) {
  const value = contentBytes(bytes, expectTag(node, TAG.boolean, "boolean"));
  if (value.length !== 1 || (value[0] !== 0 && value[0] !== 255))
    throw reject();
  return value[0] === 255;
}
function extensions(bytes: Buffer): Map<string, Extension> {
  const fields = sequence(
    bytes,
    sequence(bytes, entire(bytes, TAG.sequence))[0],
  );
  const wrappers = fields.filter((field) => field.tag === contextTag(3));
  if (wrappers.length !== 1) throw reject();
  const wrapped = children(bytes, wrappers[0]!);
  if (wrapped.length !== 1) throw reject();
  const result = new Map<string, Extension>();
  for (const item of sequence(bytes, wrapped[0])) {
    const parts = sequence(bytes, item);
    if (parts.length !== 2 && parts.length !== 3) throw reject();
    const id = oid(bytes, parts[0]!);
    const critical = parts.length === 3 && boolean(bytes, parts[1]!);
    if (
      result.has(id) ||
      unsupported.has(id) ||
      (critical && !understood.has(id))
    )
      throw reject();
    const value = contentBytes(
      bytes,
      expectTag(parts.at(-1), TAG.octetString, "extension value"),
    );
    result.set(id, { critical, value });
  }
  return result;
}
function basic(extension: Extension | undefined) {
  if (!extension) throw reject();
  const bytes = extension.value;
  const fields = sequence(bytes, entire(bytes, TAG.sequence));
  const ca = fields[0]?.tag === TAG.boolean && boolean(bytes, fields.shift()!);
  let limit: number | null = null;
  if (fields.length) {
    const value = contentBytes(
      bytes,
      expectTag(fields.shift(), TAG.integer, "path length"),
    );
    if (!ca || value.length !== 1 || value[0]! > 127) throw reject();
    limit = value[0]!;
  }
  if (fields.length) throw reject();
  return { ca, limit, critical: extension.critical };
}
function keyUsage(extension: Extension | undefined) {
  if (!extension?.critical) throw reject();
  const bits = contentBytes(
    extension.value,
    entire(extension.value, TAG.bitString),
  );
  if (
    bits.length < 2 ||
    bits.length > 3 ||
    bits[0]! > 7 ||
    (bits.at(-1)! & ((1 << bits[0]!) - 1)) !== 0
  )
    throw reject();
  return bits[1]!;
}
function policies(extension: Extension | undefined): string[] {
  if (!extension) return [];
  const bytes = extension.value;
  const entries = sequence(bytes, entire(bytes, TAG.sequence));
  if (!entries.length) throw reject();
  const ids = entries.map((entry) => {
    const parts = sequence(bytes, entry);
    if (parts.length < 1 || parts.length > 2) throw reject();
    // A critical policy qualifier requires semantics beyond this subset.
    if (
      parts.length === 2 &&
      (extension.critical || parts[1]!.tag !== TAG.sequence)
    )
      throw reject();
    return oid(bytes, parts[0]!);
  });
  if (new Set(ids).size !== ids.length || ids.includes(OID.anyPolicy))
    throw reject();
  return ids;
}

/** Narrow independent certificate profile checks, not RFC 5280 validation.
 * The allowlist is for certificate-policy OIDs, NOT PAdES signature OIDs.
 * No default or guessed ICP-Brasil OID, no identity matching, no production
 * acceptance. Unsupported constraints require a reviewed PKIX validator.
 */
export function checkIcpCertificateConstraints(
  input: Parameters<typeof linkPinnedIcpChain>[0] & {
    allowedLeafCertificatePolicies: readonly string[];
  },
): { chain: LinkedIcpChain; leafCertificatePolicy: string } {
  try {
    const allowed = input.allowedLeafCertificatePolicies;
    if (
      !allowed.length ||
      allowed.length > 64 ||
      new Set(allowed).size !== allowed.length ||
      allowed.some(
        (value) =>
          !/^[012](?:\.(?:0|[1-9][0-9]{0,8})){1,31}$/.test(value) ||
          value === OID.anyPolicy,
      )
    )
      throw reject();
    const chain = linkPinnedIcpChain(input);
    let matched: string[] = [];
    for (const [index, bytes] of chain.certificates.entries()) {
      const ext = extensions(bytes);
      const constraints = basic(ext.get(OID.constraints));
      const usage = keyUsage(ext.get(OID.usage));
      const ids = policies(ext.get(OID.policies));
      if (index === 0) {
        if (constraints.ca || (usage & 0xc0) === 0 || (usage & 0x06) !== 0)
          throw reject();
        matched = ids.filter((id) => allowed.includes(id));
        if (matched.length !== 1) throw reject();
      } else {
        if (
          !constraints.ca ||
          !constraints.critical ||
          (usage & 0x04) === 0 ||
          (constraints.limit !== null && index - 1 > constraints.limit)
        )
          throw reject();
      }
    }
    return { chain, leafCertificatePolicy: matched[0]! };
  } catch {
    throw reject();
  }
}
