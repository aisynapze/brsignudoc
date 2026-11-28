import assert from "node:assert/strict";
import { test } from "node:test";
import {
  localA1EvidenceIsCurrent,
  matchesLocalA1Session,
  type LocalA1SessionBinding,
} from "./local-a1-binding.ts";

const binding: LocalA1SessionBinding = {
  id: "session",
  envelopeId: "envelope",
  signerId: "signer",
  baseSha256: null,
  contentDigest: "a".repeat(64),
  revisionKey: "test/revision.pdf",
  expiresAt: 200,
  submittedAt: 100,
};
test("all immutable session fields are bound, including null base and time", () => {
  assert.ok(matchesLocalA1Session(binding, { ...binding }));
  for (const patch of [
    { id: "other" },
    { envelopeId: "other" },
    { signerId: "other" },
    { baseSha256: "b".repeat(64) },
    { contentDigest: "c".repeat(64) },
    { revisionKey: "other.pdf" },
    { expiresAt: 201 },
    { submittedAt: 101 },
  ])
    assert.equal(
      matchesLocalA1Session(binding, { ...binding, ...patch }),
      false,
    );
});
test("every validity window must include the final locked time", () => {
  const policy = { validFrom: 100, validUntil: 300 };
  const report = { validFrom: 120, validUntil: 200 };
  const preflight = { validFrom: 110, validUntil: 180 };
  assert.ok(localA1EvidenceIsCurrent(120, policy, report, preflight));
  assert.ok(localA1EvidenceIsCurrent(179, policy, report, preflight));
  assert.equal(localA1EvidenceIsCurrent(180, policy, report, preflight), false);
  assert.equal(localA1EvidenceIsCurrent(119, policy, report, preflight), false);
  assert.equal(
    localA1EvidenceIsCurrent(150, { validFrom: 100, validUntil: Infinity }),
    false,
  );
  assert.equal(localA1EvidenceIsCurrent(150), false);
});
