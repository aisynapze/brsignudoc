import assert from "node:assert/strict";
import { test } from "node:test";
import { describeSsoError } from "./sso-errors.ts";
test("unlinked account guidance follows password configuration", () => {
  for (const code of [
    "account_not_linked",
    "unable_to_link_account",
    "email_not_verified",
  ]) {
    assert.match(describeSsoError(code, { passwordSignIn: "on" }), /senha/);
    for (const passwordSignIn of ["off", "fallback"] as const) {
      assert.doesNotMatch(describeSsoError(code, { passwordSignIn }), /senha/);
      assert.match(
        describeSsoError(code, { passwordSignIn }),
        /link de verificação/,
      );
    }
  }
});
