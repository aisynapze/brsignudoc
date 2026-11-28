import assert from "node:assert/strict";
import { test } from "node:test";
import { bulkBodyFits,bulkMessage,MAX_BULK_SEND_BODY_BYTES } from "./bulk-send-presentation.ts";
test("bulk body limit measures exact UTF-8 JSON, including escaping",()=>{
  assert.equal(bulkBodyFits({csv:"a".repeat(MAX_BULK_SEND_BODY_BYTES-10)}),true);
  assert.equal(bulkBodyFits({csv:"a".repeat(MAX_BULK_SEND_BODY_BYTES-9)}),false);
  assert.equal(bulkBodyFits({csv:"é".repeat(MAX_BULK_SEND_BODY_BYTES/2)}),false);
  assert.equal(bulkBodyFits({csv:"\n".repeat(MAX_BULK_SEND_BODY_BYTES/2)}),false);
});
test("bulk UI localizes known row errors without leaking arbitrary response text",()=>{
  assert.equal(bulkMessage("This row is the same as row 17."),"Esta linha é igual à linha 17.");
  assert.equal(bulkMessage("Email is required."),"Informe o e-mail.");
  assert.ok(!bulkMessage("private fixture secret").includes("private"));
});
