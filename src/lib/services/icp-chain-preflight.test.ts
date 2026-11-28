import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { linkPinnedIcpChain } from "./icp-chain-preflight.ts";

function withFixture(
  run: (
    input: Parameters<typeof linkPinnedIcpChain>[0],
    root: Buffer,
    leaf: Buffer,
  ) => void,
) {
  const cwd = mkdtempSync(join(tmpdir(), "icp-chain-fixture-"));
  const openssl = (...args: string[]) =>
    execFileSync("openssl", args, { cwd, stdio: "ignore" });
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
      "/CN=Fixture Root",
      "-days",
      "2",
      "-addext",
      "basicConstraints=critical,CA:TRUE",
      "-addext",
      "keyUsage=critical,keyCertSign,cRLSign",
    );
    openssl(
      "req",
      "-new",
      "-newkey",
      "rsa:2048",
      "-nodes",
      "-keyout",
      "leaf.key",
      "-out",
      "leaf.csr",
      "-subj",
      "/CN=Fixture Signer",
    );
    writeFileSync(
      join(cwd, "leaf.ext"),
      "basicConstraints=critical,CA:FALSE\nkeyUsage=critical,digitalSignature\n",
    );
    openssl(
      "x509",
      "-req",
      "-in",
      "leaf.csr",
      "-CA",
      "root.pem",
      "-CAkey",
      "root.key",
      "-CAcreateserial",
      "-out",
      "leaf.pem",
      "-days",
      "1",
      "-extfile",
      "leaf.ext",
    );
    openssl("x509", "-in", "root.pem", "-outform", "der", "-out", "root.der");
    openssl("x509", "-in", "leaf.pem", "-outform", "der", "-out", "leaf.der");
    const root = readFileSync(join(cwd, "root.der"));
    const leaf = readFileSync(join(cwd, "leaf.der"));
    run(
      {
        certificates: [leaf],
        trustAnchors: [root],
        rootFingerprints: [createHash("sha256").update(root).digest("hex")],
        now: Math.floor(Date.now() / 1000),
      },
      root,
      leaf,
    );
  } finally {
    rmSync(cwd, { recursive: true, force: true });
  }
}

test("structural chain linkage uses an independently supplied pinned root", () => {
  withFixture((input, root, leaf) => {
    const linked = linkPinnedIcpChain(input);
    assert.deepEqual(linked.certificates, [leaf, root]);
    assert.equal(linked.rootFingerprint, input.rootFingerprints[0]);
    assert.equal(
      linked.certificateSha256,
      createHash("sha256").update(leaf).digest("hex"),
    );
    assert.ok(linked.validFrom <= input.now && input.now < linked.validUntil);
    assert.deepEqual(
      linkPinnedIcpChain({ ...input, certificates: [leaf, root] }),
      linked,
    );
  });
});

test("missing trust, unrelated pins, duplicate DER, invalid role and expired chain are rejected", () => {
  withFixture((input, root, leaf) => {
    for (const patch of [
      { rootFingerprints: ["a".repeat(64)] },
      { trustAnchors: [] },
      { certificates: [leaf, root, root] },
      { certificates: [root] },
      { certificates: [Buffer.concat([leaf, Buffer.from([0])])] },
      { now: input.now + 3 * 86400 },
    ])
      assert.throws(() => linkPinnedIcpChain({ ...input, ...patch }));
  });
});
