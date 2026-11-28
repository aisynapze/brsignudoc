import assert from "node:assert/strict";
import { test } from "node:test";
import { describeSignerPrivacyDeployment } from "./signer-privacy-deployment.ts";
test("notice names configured hosting and storage only", () => {
  assert.doesNotMatch(
    describeSignerPrivacyDeployment({}),
    /Vercel|Neon|Resend/,
  );
  assert.match(describeSignerPrivacyDeployment({ VERCEL: "1" }), /Vercel Blob/);
  assert.doesNotMatch(
    describeSignerPrivacyDeployment({ VERCEL: "1", STORAGE_DRIVER: "local" }),
    /Vercel Blob/,
  );
  assert.match(
    describeSignerPrivacyDeployment({ STORAGE_DRIVER: "invalid" }),
    /não pôde ser identificada/,
  );
});
