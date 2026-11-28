import assert from "node:assert/strict";
import { test } from "node:test";
import { settingsErrorMessage } from "./settings-error-message.ts";
test("settings errors translate known conflicts and preserve only a bounded numeric limit",()=>{
  assert.equal(settingsErrorMessage("There is already a team with that name."),"Já existe uma equipe com esse nome.");
  assert.match(settingsErrorMessage("You can have up to 10 keys. Revoke one you no longer use first."),/10 chaves/);
  assert.match(settingsErrorMessage("That endpoint does not exist."),/não existe mais/);
});
test("unknown response content and prototype names never reach the UI",()=>{
  for(const value of ["__proto__","constructor","<script>fixture-secret</script>","postgres://private:secret@host",{},null,undefined]){
    assert.equal(settingsErrorMessage(value),"Algo deu errado. Tente novamente.");
  }
});
