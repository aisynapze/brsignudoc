import assert from "node:assert/strict";
import { createHash, generateKeyPairSync, sign } from "node:crypto";
import { test } from "node:test";
import forge from "node-forge";
import {
  assembleLocalPolicyCms,
  inspectLocalA1CertificateChain,
  parseIcpPolicyPin,
  prepareLocalPolicyAttributes,
  requireIcpValidation,
  type IcpPolicyPin,
  type IcpValidationRequest,
  type IcpValidationReport,
} from "./icp-brasil-policy.ts";
import {
  checkExplicitPolicySignature,
  checkSignerSignature,
  assembleSignedData,
  buildSignedAttributes,
  CMS_OIDS,
} from "./signer-cms.ts";
import { algorithm } from "./der.ts";
import {
  localA1CompleteSchema,
  localA1ChallengeSchema,
} from "../local-a1-contract.ts";

// Synthetic only. This enterprise OID and these hashes are not ICP policy
// artifacts. No production root or actual A1 identity is included.
const now = Math.floor(Date.now() / 1000);
const pin: IcpPolicyPin = {
  profile: "AD-RB",
  policyOid: "1.3.6.1.4.1.32473.1",
  policyVersion: "fixture-only",
  policyDigest: "a".repeat(64),
  trustBundleVersion: "fixture-only",
  rootFingerprints: ["b".repeat(64)],
  validFrom: now - 60,
  validUntil: now + 600,
  approvalDigest: "c".repeat(64),
};
function certificateFixture() {
  const { privateKey, publicKey } = generateKeyPairSync("rsa", {
    modulusLength: 2048,
    privateKeyEncoding: { format: "pem", type: "pkcs8" },
    publicKeyEncoding: { format: "pem", type: "spki" },
  });
  const certificate = forge.pki.createCertificate();
  certificate.publicKey = forge.pki.publicKeyFromPem(publicKey);
  certificate.serialNumber = "01";
  certificate.validity.notBefore = new Date((now - 120) * 1000);
  certificate.validity.notAfter = new Date((now + 3600) * 1000);
  certificate.setSubject([{ name: "commonName", value: "Synthetic signer" }]);
  certificate.setIssuer([{ name: "commonName", value: "Synthetic signer" }]);
  certificate.setExtensions([
    { name: "basicConstraints", cA: false },
    { name: "keyUsage", digitalSignature: true },
  ]);
  certificate.sign(
    forge.pki.privateKeyFromPem(privateKey),
    forge.md.sha256.create(),
  );
  return {
    privateKey,
    certificate: Buffer.from(
      forge.asn1.toDer(forge.pki.certificateToAsn1(certificate)).getBytes(),
      "binary",
    ),
  };
}

test("canonical policy attributes, local signature value and detached CMS agree", () => {
  const fixture = certificateFixture();
  const certificates = [fixture.certificate];
  const contentDigest = createHash("sha256")
    .update("synthetic document")
    .digest();
  const prepared = prepareLocalPolicyAttributes(
    pin,
    certificates,
    contentDigest,
    now,
  );
  const signature = sign(
    "sha256",
    prepared.signedAttributesDer,
    fixture.privateKey,
  );
  const cms = assembleLocalPolicyCms({
    pin,
    certificates,
    contentDigest,
    signedAttributesDer: prepared.signedAttributesDer,
    signature,
    now,
  });
  const checked = checkExplicitPolicySignature(
    cms,
    contentDigest,
    fixture.certificate,
    { oid: pin.policyOid, sha256: pin.policyDigest },
    new Date(now * 1000),
  );
  assert.equal(checked.checked.qualified, false);
  assert.throws(() =>
    checkSignerSignature(cms, contentDigest, {
      level: "qualified",
      now: new Date(now * 1000),
    }),
  );
  assert.throws(() =>
    checkExplicitPolicySignature(cms, Buffer.alloc(32), fixture.certificate, {
      oid: pin.policyOid,
      sha256: pin.policyDigest,
    }),
  );
  assert.throws(() =>
    checkExplicitPolicySignature(cms, contentDigest, fixture.certificate, {
      oid: pin.policyOid,
      sha256: "d".repeat(64),
    }),
  );
  const modified = Buffer.from(signature);
  modified[0] = modified[0]! ^ 1;
  assert.throws(() =>
    assembleLocalPolicyCms({
      pin,
      certificates,
      contentDigest,
      signedAttributesDer: prepared.signedAttributesDer,
      signature: modified,
      now,
    }),
  );
  assert.throws(() =>
    assembleLocalPolicyCms({
      pin: { ...pin, profile: "AD-RT" },
      certificates,
      contentDigest,
      signedAttributesDer: prepared.signedAttributesDer,
      signature,
      now,
    }),
  );
  assert.throws(() =>
    inspectLocalA1CertificateChain(
      [Buffer.concat([fixture.certificate, Buffer.from([0])])],
      now,
    ),
  );
  assert.throws(() =>
    inspectLocalA1CertificateChain(
      [fixture.certificate, fixture.certificate],
      now,
    ),
  );
  const basic = buildSignedAttributes({
    certificate: fixture.certificate,
    contentDigest,
  });
  const legacy = assembleSignedData({
    certificates,
    signedAttributes: basic,
    signature: sign("sha256", basic, fixture.privateKey),
    signatureAlgorithm: algorithm(CMS_OIDS.sha256WithRsa),
  });
  assert.throws(() =>
    checkExplicitPolicySignature(legacy, contentDigest, fixture.certificate, {
      oid: pin.policyOid,
      sha256: pin.policyDigest,
    }),
  );
});

test("policy activation window and trusted validation boundary fail closed", () => {
  assert.throws(() => parseIcpPolicyPin(pin, now + 601));
  assert.throws(() => parseIcpPolicyPin({ ...pin, rootFingerprints: [] }, now));
  const request: IcpValidationRequest = {
    method: "local_a1",
    policy: pin,
    certificateSha256: "e".repeat(64),
    contentDigest: "f".repeat(64),
    signerBindingRef: "synthetic-binding",
    now,
  };
  const report: IcpValidationReport = {
    certificateSha256: request.certificateSha256,
    contentDigest: request.contentDigest,
    signerBindingRef: request.signerBindingRef,
    policyOid: pin.policyOid,
    policyDigest: pin.policyDigest,
    trustBundleVersion: pin.trustBundleVersion,
    rootFingerprint: pin.rootFingerprints[0]!,
    path: "valid",
    certificatePolicy: "valid",
    identity: "match",
    revocation: "good",
    profile: "valid",
    timestamp: "not_present",
    validatedAt: now,
    validUntil: now + 30,
  };
  // Tests only acceptance of a trusted validator report, not PKIX or revocation.
  assert.equal(requireIcpValidation(request, report).timestamped, false);
  for (const changed of [
    { path: "unknown" },
    { identity: "mismatch" },
    { certificatePolicy: "invalid" },
    { revocation: "unknown" },
    { revocation: "revoked" },
    { profile: "unknown" },
    { rootFingerprint: "1".repeat(64) },
    { certificateSha256: "2".repeat(64) },
    { contentDigest: "3".repeat(64) },
    { signerBindingRef: "another-person" },
    { policyDigest: "4".repeat(64) },
    { trustBundleVersion: "other" },
    { validUntil: now },
    { validatedAt: now + 1 },
    { timestamp: "unknown" },
  ] as const)
    assert.throws(() =>
      requireIcpValidation(request, { ...report, ...changed }),
    );
  assert.throws(() =>
    requireIcpValidation(
      { ...request, policy: { ...pin, profile: "AD-RT" } },
      report,
    ),
  );
  assert.equal(
    requireIcpValidation(
      { ...request, policy: { ...pin, profile: "AD-RT" } },
      { ...report, timestamp: "valid_act" },
    ).timestamped,
    true,
  );
});

test("wire contracts reject private inputs and client-selected algorithms", () => {
  const sessionId = "synthetic_session_id_012345";
  assert.ok(
    localA1CompleteSchema.safeParse({ sessionId, signature: "YQ==" }).success,
  );
  for (const secret of [
    { password: "fixture" },
    { p12: "fixture" },
    { privateKey: "fixture" },
    { cms: "fixture" },
  ]) {
    assert.ok(
      !localA1CompleteSchema.safeParse({
        sessionId,
        signature: "YQ==",
        ...secret,
      }).success,
    );
  }
  assert.ok(
    !localA1ChallengeSchema.safeParse({
      sessionId,
      signedAttributesDer: "YQ==",
      algorithm: "SHA1",
      expiresAt: now + 100,
    }).success,
  );
});
