import assert from "node:assert/strict";
import test from "node:test";
import { brLegalSaveSchema, BR_LEGAL_PROFILE_VERSION } from "./br-legal-profile-contract.ts";
import { isApprovedLegalProfile, legalProfileDigest } from "./br-legal-profile.ts";

const profile = { operatorName: "Operador", controllerName: "Controlador", privacyEmail: "privacy@example.test", terms: "Minuta", privacy: "Minuta", permittedUse: "Minuta" };
test("legal draft acknowledgment is version-bound and cannot activate a policy", () => {
  const input = { profile, expectedDigest: null, acknowledged: true, acknowledgmentVersion: BR_LEGAL_PROFILE_VERSION };
  assert.equal(brLegalSaveSchema.safeParse(input).success, true);
  assert.equal(brLegalSaveSchema.safeParse({ ...input, acknowledgmentVersion: "old" }).success, false);
  assert.equal(brLegalSaveSchema.safeParse({ ...input, acknowledged: false }).success, false);
  assert.equal(brLegalSaveSchema.safeParse({ ...input, approved: true }).success, false);
  assert.equal(isApprovedLegalProfile(legalProfileDigest(profile)), false);
  assert.notEqual(legalProfileDigest(profile), legalProfileDigest({ ...profile, terms: "changed" }));
});
