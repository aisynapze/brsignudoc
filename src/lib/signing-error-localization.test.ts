import assert from "node:assert/strict";
import {test} from "node:test";
import {localizeSigningError} from "./signing-error-localization.ts";
test("known errors translated and unknown raw errors hidden",()=>{
  assert.equal(localizeSigningError("That code has expired. Send a new one.","Falha."),"O código expirou. Solicite um novo.");
  assert.match(localizeSigningError("An answer on page 2 is too long to fit in its box on the document. Shorten it to 12 characters or fewer, or ask the sender for a bigger box.","Falha."),/página 2.*12 caracteres/);
  for(const value of [undefined,"__proto__","toString","secret provider detail"])assert.equal(localizeSigningError(value,"Falha."),"Falha.");
});
