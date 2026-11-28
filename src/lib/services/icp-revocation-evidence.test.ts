import assert from "node:assert/strict";
import { test } from "node:test";
import { startTestPki } from "./pki-test-support.ts";
import { parseCertificate, buildOcspRequest } from "./pdf-ltv.ts";
import { verifyIcpRevocationEvidence } from "./icp-revocation-evidence.ts";

test("offline ICP evidence checks signed OCSP and CRL and refuses unknown status", async () => {
  const pki = await startTestPki();
  try {
    const signer = pki.issueSigner({ commonName: "Synthetic revocation test" });
    const cert = parseCertificate(signer.certificate);
    const issuer = parseCertificate(pki.caCertificate);
    const input = {
      certificates: [signer.certificate],
      trustAnchors: [pki.caCertificate],
      rootFingerprints: [issuer.fingerprint],
    };
    const getOcsp = async () =>
      Buffer.from(
        await (
          await fetch(cert.ocspUrls[0]!, {
            method: "POST",
            headers: { "content-type": "application/ocsp-request" },
            body: new Uint8Array(buildOcspRequest(cert, issuer)),
          })
        ).arrayBuffer(),
      );
    const getCrl = async () =>
      Buffer.from(await (await fetch(cert.crlUrls[0]!)).arrayBuffer());
    const verify = (kind: "ocsp" | "crl", der: Uint8Array) =>
      verifyIcpRevocationEvidence({
        ...input,
        now: Math.floor(Date.now() / 1000),
        evidence: [{ certificateSha256: cert.fingerprint, kind, der }],
      });
    const goodOcsp = await getOcsp();
    assert.equal(verify("ocsp", goodOcsp).status, "good");
    assert.equal(verify("crl", await getCrl()).status, "good");
    const corrupted = Buffer.from(goodOcsp);
    corrupted[corrupted.length - 1] = corrupted[corrupted.length - 1]! ^ 1;
    assert.equal(verify("ocsp", corrupted).status, "unknown");
    assert.equal(
      verify("ocsp", Buffer.concat([goodOcsp, Buffer.from([0])])).status,
      "unknown",
    );
    pki.state.ocspNextUpdate = false;
    assert.equal(verify("ocsp", await getOcsp()).status, "unknown");
    pki.state.ocspNextUpdate = true;
    pki.state.ocspSigner = "delegated";
    assert.equal(verify("ocsp", await getOcsp()).status, "unknown");
    pki.state.ocspSigner = "ca";
    pki.state.staleByMs = 2 * 24 * 3600 * 1000;
    assert.equal(verify("crl", await getCrl()).status, "unknown");
    pki.state.staleByMs = 0;
    pki.state.revoked.add(cert.serial.toString("hex").replace(/^0+/, ""));
    assert.equal(verify("ocsp", await getOcsp()).status, "revoked");
    assert.equal(verify("crl", await getCrl()).status, "revoked");
    assert.equal(
      verifyIcpRevocationEvidence({
        ...input,
        now: Math.floor(Date.now() / 1000),
        evidence: [],
      }).status,
      "unknown",
    );
  } finally {
    await pki.close();
  }
});
