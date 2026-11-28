import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { checkIcpCertificateConstraints } from "./icp-certificate-constraints.ts";

const policy = "1.3.6.1.4.1.32473.11"; // synthetic certificate policy, not an ICP OID

test("certificate constraints check explicit policy, key usage, critical extensions and path length", () => {
  const cwd = mkdtempSync(join(tmpdir(), "icp-constraints-"));
  const openssl = (...args: string[]) =>
    execFileSync("openssl", args, { cwd, stdio: "ignore" });
  const read = (file: string) => readFileSync(join(cwd, file));
  function request(name: string) {
    openssl(
      "req",
      "-new",
      "-newkey",
      "rsa:2048",
      "-nodes",
      "-keyout",
      name + ".key",
      "-out",
      name + ".csr",
      "-subj",
      "/CN=" + name,
    );
  }
  function issue(name: string, issuer: string, ext: string) {
    writeFileSync(join(cwd, name + ".ext"), ext + "\n");
    openssl(
      "x509",
      "-req",
      "-in",
      name + ".csr",
      "-CA",
      issuer + ".pem",
      "-CAkey",
      issuer + ".key",
      "-CAcreateserial",
      "-out",
      name + ".pem",
      "-days",
      "1",
      "-extfile",
      name + ".ext",
    );
    openssl(
      "x509",
      "-in",
      name + ".pem",
      "-outform",
      "der",
      "-out",
      name + ".der",
    );
    return read(name + ".der");
  }
  try {
    openssl(
      "req",
      "-x509",
      "-newkey",
      "rsa:2048",
      "-nodes",
      "-keyout",
      "root.key",
      "-out",
      "root.pem",
      "-subj",
      "/CN=fixture-root",
      "-days",
      "2",
      "-addext",
      "basicConstraints=critical,CA:TRUE,pathlen:0",
      "-addext",
      "keyUsage=critical,keyCertSign,cRLSign",
    );
    openssl("x509", "-in", "root.pem", "-outform", "der", "-out", "root.der");
    const root = read("root.der");
    request("leaf");
    const base =
      "basicConstraints=critical,CA:FALSE\nkeyUsage=critical,digitalSignature\ncertificatePolicies=" +
      policy;
    const leaf = issue("leaf", "root", base);
    const input = {
      certificates: [leaf],
      trustAnchors: [root],
      rootFingerprints: [createHash("sha256").update(root).digest("hex")],
      now: Math.floor(Date.now() / 1000),
      allowedLeafCertificatePolicies: [policy],
    };
    assert.equal(
      checkIcpCertificateConstraints(input).leafCertificatePolicy,
      policy,
    );
    assert.throws(() =>
      checkIcpCertificateConstraints({
        ...input,
        allowedLeafCertificatePolicies: [],
      }),
    );
    assert.throws(() =>
      checkIcpCertificateConstraints({
        ...input,
        allowedLeafCertificatePolicies: ["1.2.3.4"],
      }),
    );
    for (const ext of [
      base.replace("digitalSignature", "keyEncipherment"),
      base.replace("digitalSignature", "digitalSignature,keyCertSign"),
      base.replace("critical,digitalSignature", "digitalSignature"),
      base.replace(policy, "2.5.29.32.0"),
      base + "\n1.2.3.4=critical,DER:05:00",
      base + "\nnameConstraints=permitted;DNS:example.test",
    ]) {
      const rejected = issue("leaf", "root", ext);
      assert.throws(
        () =>
          checkIcpCertificateConstraints({
            ...input,
            certificates: [rejected],
            now: Math.floor(Date.now() / 1000),
          }),
        ext,
      );
    }
    request("intermediate");
    const intermediate = issue(
      "intermediate",
      "root",
      "basicConstraints=critical,CA:TRUE,pathlen:0\nkeyUsage=critical,keyCertSign,cRLSign",
    );
    const nested = issue("leaf", "intermediate", base);
    assert.throws(() =>
      checkIcpCertificateConstraints({
        ...input,
        certificates: [nested, intermediate],
        now: Math.floor(Date.now() / 1000),
      }),
    );
  } finally {
    rmSync(cwd, { recursive: true, force: true });
  }
});
