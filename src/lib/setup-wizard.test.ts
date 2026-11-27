import assert from "node:assert/strict";
import { test } from "node:test";
import { setupErrorStep, setupSteps } from "./setup-wizard.ts";

test("create includes account stage and claim never exposes account fields", () => {
  assert.deepEqual(setupSteps(true), ["organization", "account", "delivery"]);
  assert.deepEqual(setupSteps(false), ["organization", "delivery"]);
});
test("server errors return to the earliest applicable stage", () => {
  assert.equal(setupErrorStep(setupSteps(true), { password: "invalid", supportAddress: "required", setupToken: "wrong" }), "organization");
  assert.equal(setupErrorStep(setupSteps(true), { password: "invalid" }), "account");
  assert.equal(setupErrorStep(setupSteps(false), { password: "invalid", setupToken: "wrong" }), "delivery");
  assert.equal(setupErrorStep(setupSteps(false), { password: "invalid" }), null);
  assert.equal(setupErrorStep(setupSteps(true), { email: undefined, unknown: "error" }), null);
});
