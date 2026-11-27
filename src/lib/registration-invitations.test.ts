import assert from "node:assert/strict";
import { test } from "node:test";
import { invitationPolicyProblems, normalizeInvitees } from "./registration-invitations.ts";

test("invitation recipients are normalized and deduplicated", () => {
  assert.deepEqual(normalizeInvitees([" A@Example.com ", "a@example.com", "", "b@example.com"]), ["a@example.com", "b@example.com"]);
});

test("registration invitations never bypass closed or domain signup", () => {
  const emails = ["a@example.com", "b@other.com", "c@sub.example.com"];
  assert.deepEqual(invitationPolicyProblems(emails, { signupMode: "closed", allowedEmailDomains: [] }), emails);
  assert.deepEqual(invitationPolicyProblems(emails, { signupMode: "domains", allowedEmailDomains: ["example.com"] }), emails.slice(1));
  assert.deepEqual(invitationPolicyProblems(emails, { signupMode: "open", allowedEmailDomains: [] }), []);
});
