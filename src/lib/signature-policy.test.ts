import assert from "node:assert/strict";
import { test } from "node:test";
import {
  resolveSendSignaturePolicy,
  SignaturePolicyError,
  describeRequestedSignaturePolicy,
} from "./signature-policy.ts";

test("legacy callers and explicit simple requests retain distinct policy semantics", () => {
  for (const level of ["simple", "advanced", "qualified"] as const) {
    assert.deepEqual(resolveSendSignaturePolicy({ signatureLevel: level }), {
      level,
      policy: null,
    });
  }
  assert.deepEqual(
    resolveSendSignaturePolicy({ signaturePolicy: "br_simple_v1" }),
    {
      level: "simple",
      policy: "br_simple_v1",
    },
  );
  assert.equal(describeRequestedSignaturePolicy(null), null);
  assert.match(
    describeRequestedSignaturePolicy("icp_brasil_pades_v1")!,
    /não é prova de validação/,
  );
});

test("ICP method cannot fall back to simple or an EU provider", () => {
  const inputs = [
    { signatureMethod: "local_a1" },
    { signaturePolicy: "br_simple_v1", signatureLevel: "qualified" },
    { signaturePolicy: "br_simple_v1", signatureMethod: "remote_psc" },
    {
      signaturePolicy: "icp_brasil_pades_v1",
      signatureLevel: "simple",
      signatureMethod: "local_a1",
    },
    { signaturePolicy: "icp_brasil_pades_v1", signatureLevel: "qualified" },
  ] as const;
  for (const input of inputs) {
    assert.throws(
      () => resolveSendSignaturePolicy(input),
      (error) =>
        error instanceof SignaturePolicyError && error.statusCode === 400,
    );
  }
  for (const signatureMethod of ["local_a1", "remote_psc"] as const) {
    assert.throws(
      () =>
        resolveSendSignaturePolicy({
          signatureLevel: "qualified",
          signaturePolicy: "icp_brasil_pades_v1",
          signatureMethod,
        }),
      (error) =>
        error instanceof SignaturePolicyError && error.statusCode === 503,
    );
  }
});
