import assert from "node:assert/strict";
import test from "node:test";

import {
  describePasswordRefusal,
  localizePasswordMessage,
  newPasswordLengthError,
  PASSWORD_BREACHED_MESSAGE,
  PASSWORD_TOO_LONG_MESSAGE,
  PASSWORD_TOO_SHORT_MESSAGE,
} from "./password-messages.ts";

const overLimit = `Ab7!${"rT9#".repeat(31)}Z`;

test("a new password over 128 characters is told the maximum, not the minimum (issue #57)", () => {
  assert.equal(overLimit.length, 129);
  assert.equal(newPasswordLengthError(overLimit), PASSWORD_TOO_LONG_MESSAGE);
  assert.equal(newPasswordLengthError(overLimit.slice(0, 128)), null);
  assert.equal(newPasswordLengthError("a".repeat(15)), null);
  assert.equal(
    newPasswordLengthError("a".repeat(14)),
    PASSWORD_TOO_SHORT_MESSAGE,
  );
  assert.equal(newPasswordLengthError("  12345678901  "), null);
  assert.equal(
    newPasswordLengthError(` ${"a".repeat(127)} `),
    PASSWORD_TOO_LONG_MESSAGE,
  );
});

test("Better Auth's password refusals get their own messages", () => {
  assert.equal(
    describePasswordRefusal({
      code: "PASSWORD_TOO_LONG",
      message: "Password too long",
    }),
    PASSWORD_TOO_LONG_MESSAGE,
  );
  assert.equal(
    describePasswordRefusal({ message: "Password too long" }),
    PASSWORD_TOO_LONG_MESSAGE,
  );
  assert.equal(
    describePasswordRefusal({
      code: "PASSWORD_TOO_SHORT",
      message: "Password too short",
    }),
    PASSWORD_TOO_SHORT_MESSAGE,
  );
  assert.equal(
    describePasswordRefusal({
      code: "PASSWORD_COMPROMISED",
      message: "The password you entered has been compromised.",
    }),
    PASSWORD_BREACHED_MESSAGE,
  );
  assert.equal(
    describePasswordRefusal({
      code: "INVALID_EMAIL_OR_PASSWORD",
      message: "Invalid email or password",
    }),
    null,
  );
  assert.equal(describePasswordRefusal(null), null);
});

test("Portuguese UI password messages preserve upstream classification and limits", () => {
  assert.equal(
    localizePasswordMessage(PASSWORD_TOO_SHORT_MESSAGE),
    "A senha deve ter pelo menos 15 caracteres",
  );
  assert.equal(
    localizePasswordMessage(PASSWORD_TOO_LONG_MESSAGE),
    "A senha deve ter no máximo 128 caracteres",
  );
  assert.equal(
    localizePasswordMessage(PASSWORD_BREACHED_MESSAGE),
    "Escolha uma senha que não tenha aparecido em um vazamento",
  );
  assert.equal(localizePasswordMessage("Outro erro"), "Outro erro");
  assert.equal(
    describePasswordRefusal({ code: "PASSWORD_TOO_LONG" }),
    "Password must be at most 128 characters",
  );
});
