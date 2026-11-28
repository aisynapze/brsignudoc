import assert from "node:assert/strict";
import { test } from "node:test";
import { localizeSigningError } from "./signing-error-localization.ts";
test("known errors translated and unknown raw errors hidden", () => {
  assert.equal(
    localizeSigningError("That code has expired. Send a new one.", "Falha."),
    "O código expirou. Solicite um novo.",
  );
  assert.match(
    localizeSigningError(
      "An answer on page 2 is too long to fit in its box on the document. Shorten it to 12 characters or fewer, or ask the sender for a bigger box.",
      "Falha.",
    ),
    /página 2.*12 caracteres/,
  );
  for (const value of [
    undefined,
    "__proto__",
    "toString",
    "secret provider detail",
  ])
    assert.equal(localizeSigningError(value, "Falha."), "Falha.");
});

test("credential failures retain remaining attempt count", () => {
  assert.match(
    localizeSigningError(
      "That email address or password is not right. 1 try is left before the account is locked for signing.",
      "Falha.",
    ),
    /Resta 1 tentativa/,
  );
  assert.match(
    localizeSigningError(
      "That email address or password is not right. 3 tries are left before the account is locked for signing.",
      "Falha.",
    ),
    /Restam 3 tentativas/,
  );
  assert.match(
    localizeSigningError(
      "This account is locked for signing after 5 wrong passwords. Ask an administrator to unlock it.",
      "Falha.",
    ),
    /5 tentativas/,
  );
});

test("signing choice validation messages remain understandable in Portuguese", () => {
  assert.match(
    localizeSigningError("Enter a number, such as 1250 or 12.5.", "Falha."),
    /ponto decimal/,
  );
  assert.equal(
    localizeSigningError(
      "Choose one of the listed options in each dropdown.",
      "Falha.",
    ),
    "Escolha uma das opções de cada lista.",
  );
});
