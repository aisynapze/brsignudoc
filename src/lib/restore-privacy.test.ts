import assert from "node:assert/strict";
import test from "node:test";
import {
  mayRestoreFile,
  parseRestorePrivacyReview,
} from "./restore-privacy.ts";

const backupPath = "database/fixture.ndjson.gz";
const review = {
  backupPath,
  reviewedAt: "2026-01-01T00:00:00Z",
  reference: "PRIV-001",
  excludedEnvelopeIds: ["env-1"],
  excludedFileKeys: ["users/u/envelopes/env-1/original.pdf"],
};
test("restore review is explicit and bound to the selected backup", () => {
  assert.deepEqual(parseRestorePrivacyReview(review, backupPath), review);
  for (const input of [
    null,
    { ...review, backupPath: "database/other" },
    { ...review, reference: "person@example.test" },
    { ...review, excludedFileKeys: ["../secret"] },
    { ...review, excludedEnvelopeIds: null },
    { ...review, reviewedAt: "2999-01-01" },
  ]) {
    assert.throws(() => parseRestorePrivacyReview(input, backupPath));
  }
});
test("only safe referenced files survive restore filtering, with denial taking priority", () => {
  const allowed = new Set([
    "keep.pdf",
    "deleted.pdf",
    "../unsafe.pdf",
    "uploads/u/pending.pdf",
  ]);
  const denied = new Set(["deleted.pdf", "uploads/u/pending.pdf"]);
  assert.equal(mayRestoreFile("keep.pdf", allowed, denied), true);
  for (const key of [
    "deleted.pdf",
    "orphan.pdf",
    "../unsafe.pdf",
    "uploads/u/pending.pdf",
    "/keep.pdf",
  ]) {
    assert.equal(mayRestoreFile(key, allowed, denied), false);
  }
});
