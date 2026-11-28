import assert from "node:assert/strict";
import { generateKeyPairSync, verify, createHash } from "node:crypto";
import { test } from "node:test";
import forge from "node-forge";
import { openLocalA1 } from "./local-a1-crypto.ts";
import { buildExplicitPolicyAttributes } from "./signer-cms.ts";

const password = "synthetic-test-password-never-transmitted";
function bundleFixture() {
  const { privateKey, publicKey } = generateKeyPairSync("rsa", {
    modulusLength: 2048,
    privateKeyEncoding: { format: "pem", type: "pkcs8" },
    publicKeyEncoding: { format: "pem", type: "spki" },
  });
  const key = forge.pki.privateKeyFromPem(privateKey);
  const cert = forge.pki.createCertificate();
  cert.publicKey = forge.pki.publicKeyFromPem(publicKey);
  cert.serialNumber = "01";
  cert.validity.notBefore = new Date(Date.now() - 60000);
  cert.validity.notAfter = new Date(Date.now() + 60000);
  cert.setSubject([{ name: "commonName", value: "Fixture" }]);
  cert.setIssuer([{ name: "commonName", value: "Fixture" }]);
  cert.sign(key, forge.md.sha256.create());
  const p12 = forge.pkcs12.toPkcs12Asn1(key, [cert], password, {
    algorithm: "aes256",
  });
  const bundle = Buffer.from(forge.asn1.toDer(p12).getBytes(), "binary");
  return {
    bundle,
    publicKey,
    certificate: Buffer.from(
      forge.asn1.toDer(forge.pki.certificateToAsn1(cert)).getBytes(),
      "binary",
    ),
  };
}
test("local P12 produces only a public chain and one signature over exact DER", () => {
  const fixture = bundleFixture();
  const bytes = Uint8Array.from(fixture.bundle);
  const local = openLocalA1(bytes, password);
  assert.ok(bytes.every((value) => value === 0));
  assert.deepEqual(local.certificates, [
    fixture.certificate.toString("base64"),
  ]);
  const attrs = buildExplicitPolicyAttributes({
    certificate: fixture.certificate,
    contentDigest: createHash("sha256").update("fixture").digest(),
    policy: { oid: "1.3.6.1.4.1.32473.1", sha256: "a".repeat(64) },
  });
  const signature = local.signAttributes(attrs.toString("base64"));
  assert.ok(
    verify(
      "sha256",
      attrs,
      fixture.publicKey,
      Buffer.from(signature, "base64"),
    ),
  );
  assert.ok(
    !verify(
      "sha256",
      Buffer.from("different"),
      fixture.publicKey,
      Buffer.from(signature, "base64"),
    ),
  );
  assert.throws(() => local.signAttributes(attrs.toString("base64")));
  local.close();
});
test("wrong password and corrupt input fail without returning any certificate or key", () => {
  const fixture = bundleFixture();
  const bytes = Uint8Array.from(fixture.bundle);
  assert.throws(() => openLocalA1(bytes, "incorrect"), /Não foi possível/);
  assert.ok(bytes.every((value) => value === 0));
  assert.throws(
    () => openLocalA1(Uint8Array.from([1, 2, 3]), password),
    /Não foi possível/,
  );
});

test("local A1 rejects trailing DER data in both bundle and challenge", () => {
  const fixture = bundleFixture();
  const trailingBundle = Uint8Array.from(
    Buffer.concat([fixture.bundle, Buffer.from([0])]),
  );
  assert.throws(() => openLocalA1(trailingBundle, password), {
    code: "invalid_bundle",
  });
  assert.ok(trailingBundle.every((value) => value === 0));
  const local = openLocalA1(Uint8Array.from(fixture.bundle), password);
  const attrs = buildExplicitPolicyAttributes({
    certificate: fixture.certificate,
    contentDigest: createHash("sha256").update("fixture").digest(),
    policy: { oid: "1.3.6.1.4.1.32473.1", sha256: "a".repeat(64) },
  });
  assert.throws(
    () =>
      local.signAttributes(
        Buffer.concat([attrs, Buffer.from([0])]).toString("base64"),
      ),
    { code: "invalid_challenge" },
  );
  assert.throws(() => local.signAttributes(attrs.toString("base64")), {
    code: "invalid_challenge",
  });
  local.close();
});
