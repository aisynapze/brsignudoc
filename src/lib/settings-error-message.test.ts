import assert from "node:assert/strict";
import { test } from "node:test";
import { settingsErrorMessage } from "./settings-error-message.ts";
test("settings errors translate known conflicts and preserve only a bounded numeric limit", () => {
  assert.equal(
    settingsErrorMessage("There is already a team with that name."),
    "Já existe uma equipe com esse nome.",
  );
  assert.match(
    settingsErrorMessage(
      "You can have up to 10 keys. Revoke one you no longer use first.",
    ),
    /10 chaves/,
  );
  assert.match(
    settingsErrorMessage("That endpoint does not exist."),
    /não existe mais/,
  );
});
test("unknown response content and prototype names never reach the UI", () => {
  for (const value of [
    "__proto__",
    "constructor",
    "<script>fixture-secret</script>",
    "postgres://private:secret@host",
    {},
    null,
    undefined,
  ]) {
    assert.equal(
      settingsErrorMessage(value),
      "Algo deu errado. Tente novamente.",
    );
  }
});

test("team and rate-limit failures use fixed Portuguese messages", () => {
  assert.equal(
    settingsErrorMessage("That change could not be saved."),
    "Não foi possível salvar a alteração.",
  );
  assert.equal(
    settingsErrorMessage("Too many requests. Try again shortly."),
    "Muitas solicitações. Tente novamente em instantes.",
  );
});

test("profile failures are localized without exposing raw server details", () => {
  assert.equal(
    settingsErrorMessage("Unauthorized."),
    "Sua sessão expirou. Entre novamente.",
  );
  assert.equal(
    settingsErrorMessage("Unable to update your profile."),
    "Não foi possível atualizar seu perfil.",
  );
  assert.equal(
    settingsErrorMessage("Informe seu nome completo"),
    "Informe seu nome completo",
  );
});

test("last administrator closure restriction remains explicit in Portuguese", () => {
  assert.match(
    settingsErrorMessage(
      "You are the only administrator. Make someone else an administrator first, then close your account.",
    ),
    /única pessoa administradora/,
  );
});

test("administration messages retain actionable Portuguese guidance", () => {
  assert.equal(
    settingsErrorMessage("The logo must be 512 KB or smaller."),
    "O logotipo deve ter até 512 KB.",
  );
  assert.match(
    settingsErrorMessage(
      "There has to be at least one administrator. Make someone else an administrator first.",
    ),
    /pelo menos um administrador/,
  );
  assert.match(
    settingsErrorMessage("This person does not use two-step sign-in."),
    /verificação em duas etapas/,
  );
  assert.ok(
    !settingsErrorMessage("provider private exception").includes("private"),
  );
});
