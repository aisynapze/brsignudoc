import assert from "node:assert/strict";
import test from "node:test";
import {
  brLegalSaveSchema,
  BR_LEGAL_PROFILE_VERSION,
  hasCompleteProviderReview,
  providerDisclosureSchema,
} from "./br-legal-profile-contract.ts";
import {
  isApprovedLegalProfile,
  legalProfileDigest,
  legalPolicyDigest,
  resolveBrLegalPolicy,
  permittedUseVersionMatches,
} from "./br-legal-profile.ts";

const profile = {
  operatorName: "Operador",
  controllerName: "Controlador",
  privacyEmail: "privacy@example.test",
  terms: "Minuta",
  privacy: "Minuta",
  permittedUse: "Minuta",
  incidentContact: "incident@example.test",
  providers: (["hosting", "database", "storage", "email"] as const).map(
    (category) => ({
      category,
      provider: "Fixture",
      purpose: "Teste",
      dataCategories: "Dados de teste",
      location: "Brasil",
      transfer: "domestic" as const,
      mechanism: "",
    }),
  ),
};
test("legal draft acknowledgment is version-bound and cannot activate a policy", () => {
  const input = {
    profile,
    expectedDigest: null,
    acknowledged: true,
    acknowledgmentVersion: BR_LEGAL_PROFILE_VERSION,
  };
  assert.equal(brLegalSaveSchema.safeParse(input).success, true);
  assert.equal(
    brLegalSaveSchema.safeParse({ ...input, acknowledgmentVersion: "old" })
      .success,
    false,
  );
  assert.equal(
    brLegalSaveSchema.safeParse({ ...input, acknowledged: false }).success,
    false,
  );
  assert.equal(
    brLegalSaveSchema.safeParse({ ...input, approved: true }).success,
    false,
  );
  assert.equal(isApprovedLegalProfile(legalProfileDigest(profile)), false);
  assert.notEqual(
    legalProfileDigest(profile),
    legalProfileDigest({ ...profile, terms: "changed" }),
  );
});

test("only the reviewed fingerprint enables exact permitted-use and disclosure selection", () => {
  const digest = legalPolicyDigest(profile);
  assert.equal(resolveBrLegalPolicy(profile, null), null);
  const policy = resolveBrLegalPolicy(profile, digest);
  assert.ok(policy);
  assert.equal(
    permittedUseVersionMatches(policy.permittedUseVersion, policy),
    true,
  );
  assert.equal(permittedUseVersionMatches(undefined, policy), false);
  assert.equal(permittedUseVersionMatches("2026-11-14", policy), false);
  assert.equal(permittedUseVersionMatches("2026-11-28-pt-BR", policy), false);
  assert.equal(permittedUseVersionMatches("2026-11-28-pt-BR", null), true);
  assert.equal(permittedUseVersionMatches("2026-11-14", null), true);
  assert.equal(permittedUseVersionMatches("unknown", null), false);
  assert.throws(() =>
    resolveBrLegalPolicy({ ...profile, privacy: "Changed" }, digest),
  );
  assert.throws(() => resolveBrLegalPolicy(null, digest));
  assert.equal(isApprovedLegalProfile(digest), false);
});

test("provider disclosure requires actual inventory and resolved transfers before approval", () => {
  assert.equal(hasCompleteProviderReview(profile), true);
  assert.equal(
    hasCompleteProviderReview({
      providers: [],
      incidentContact: profile.incidentContact,
    }),
    false,
  );
  const international = { ...profile.providers[0], transfer: "international" };
  assert.equal(
    providerDisclosureSchema.safeParse(international).success,
    false,
  );
  assert.equal(
    providerDisclosureSchema.safeParse({
      ...international,
      mechanism: "Contrato em revisão",
    }).success,
    true,
  );
  const pending = {
    ...profile,
    providers: profile.providers.map((row) => ({
      ...row,
      transfer: "under_review" as const,
    })),
  };
  assert.equal(hasCompleteProviderReview(pending), false);
  assert.throws(() =>
    resolveBrLegalPolicy(pending, legalPolicyDigest(pending)),
  );
  assert.notEqual(
    legalPolicyDigest(profile),
    legalPolicyDigest({ ...profile, incidentContact: "changed@example.test" }),
  );
});
