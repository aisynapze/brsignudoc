import assert from "node:assert/strict";
import { test } from "node:test";
import { localizeEnvelopeError } from "./envelope-error-localization.ts";
test("sender errors use known pt-BR copy or safe fallback", () => {
  assert.equal(
    localizeEnvelopeError("Only draft envelopes can be sent.", "Falha."),
    "Somente rascunhos podem ser enviados.",
  );
  assert.equal(
    localizeEnvelopeError(
      "Os usos permitidos mudaram. Confirme a política atual antes de enviar.",
      "Falha.",
    ),
    "Os usos permitidos mudaram. Confirme a política atual antes de enviar.",
  );
  assert.equal(
    localizeEnvelopeError("unknown provider detail", "Falha."),
    "Falha.",
  );
});

test("download renewal keeps rate-limit and expiration guidance in Portuguese", () => {
  assert.equal(
    localizeEnvelopeError(
      "A new link was sent recently. Check your email.",
      "Falha.",
    ),
    "Um novo link foi enviado recentemente. Confira seu e-mail.",
  );
  assert.match(
    localizeEnvelopeError(
      "This download link is invalid or has expired.",
      "Falha.",
    ),
    /inválido ou expirou/,
  );
});
