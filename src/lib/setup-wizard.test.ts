import assert from "node:assert/strict";
import { test } from "node:test";
import {
  setupErrorStep,
  setupSteps,
  setupSuccessPath,
  setupRecoveryKind,
} from "./setup-wizard.ts";

test("create includes account stage and claim never exposes account fields", () => {
  assert.deepEqual(setupSteps(true), ["organization", "account", "delivery"]);
  assert.deepEqual(setupSteps(false), ["organization", "delivery"]);
});
test("server errors return to the earliest applicable stage", () => {
  assert.equal(
    setupErrorStep(setupSteps(true), {
      password: "invalid",
      supportAddress: "required",
      setupToken: "wrong",
    }),
    "organization",
  );
  assert.equal(
    setupErrorStep(setupSteps(true), { password: "invalid" }),
    "account",
  );
  assert.equal(
    setupErrorStep(setupSteps(false), {
      password: "invalid",
      setupToken: "wrong",
    }),
    "delivery",
  );
  assert.equal(
    setupErrorStep(setupSteps(false), { password: "invalid" }),
    null,
  );
  assert.equal(
    setupErrorStep(setupSteps(true), { email: undefined, unknown: "error" }),
    null,
  );
});

test("setup accepts only the actual known success destinations", () => {
  assert.equal(
    setupSuccessPath({ redirectTo: "/settings#organization" }),
    "/settings#organization",
  );
  assert.equal(setupSuccessPath({ redirectTo: "/login" }), "/login");
  for (const target of [
    "/dashboard",
    "//example.test",
    "https://example.test",
    null,
  ])
    assert.equal(setupSuccessPath({ redirectTo: target }), null);
});
test("setup mutation failures distinguish safe retries and unknown commit state", () => {
  assert.equal(setupRecoveryKind(201, { redirectTo: "/login" }), "confirmed");
  for (const code of [null, 200, 201, 409, 500, 503])
    assert.equal(setupRecoveryKind(code, null), "reconcile");
  for (const code of [400, 403, 429])
    assert.equal(setupRecoveryKind(code, null), "retryable");
});
