import assert from "node:assert/strict";
import { test } from "node:test";
import {
  invitationPolicyProblems,
  normalizeInvitees,
  readInvitationBatchResult,
} from "./registration-invitations.ts";

test("invitation recipients are normalized and deduplicated", () => {
  assert.deepEqual(
    normalizeInvitees([
      " A@Example.com ",
      "a@example.com",
      "",
      "b@example.com",
    ]),
    ["a@example.com", "b@example.com"],
  );
});

test("registration invitations never bypass closed or domain signup", () => {
  const emails = ["a@example.com", "b@other.com", "c@sub.example.com"];
  assert.deepEqual(
    invitationPolicyProblems(emails, {
      signupMode: "closed",
      allowedEmailDomains: [],
    }),
    emails,
  );
  assert.deepEqual(
    invitationPolicyProblems(emails, {
      signupMode: "domains",
      allowedEmailDomains: ["example.com"],
    }),
    emails.slice(1),
  );
  assert.deepEqual(
    invitationPolicyProblems(emails, {
      signupMode: "open",
      allowedEmailDomains: [],
    }),
    [],
  );
});

test("invitation receipt covers normalized positions exactly and never projects addresses", () => {
  const result = {
    accepted: 1,
    unconfirmed: 1,
    results: [
      { index: 1, state: "unconfirmed", email: "private@example.test" },
      { index: 0, state: "accepted" },
    ],
  };
  assert.deepEqual(readInvitationBatchResult(result, 2), {
    accepted: 1,
    unconfirmed: 1,
    results: [
      { index: 0, state: "accepted" },
      { index: 1, state: "unconfirmed" },
    ],
  });
  for (const bad of [
    { ...result, accepted: 2 },
    { ...result, results: [result.results[0], result.results[0]] },
    {
      ...result,
      results: [{ index: 3, state: "accepted" }, result.results[0]],
    },
    {
      ...result,
      results: [{ index: 0, state: "delivered" }, result.results[0]],
    },
  ])
    assert.equal(readInvitationBatchResult(bad, 2), null);
  assert.equal(readInvitationBatchResult(result, 11), null);
  assert.equal(
    readInvitationBatchResult({ accepted: 2, unconfirmed: 0 }, 2),
    null,
  );
});
