import assert from "node:assert/strict";
import { test } from "node:test";
import {
  bulkBodyFits,
  bulkMessage,
  MAX_BULK_SEND_BODY_BYTES,
  readBulkSendResult,
} from "./bulk-send-presentation.ts";
test("bulk body limit measures exact UTF-8 JSON, including escaping", () => {
  assert.equal(
    bulkBodyFits({ csv: "a".repeat(MAX_BULK_SEND_BODY_BYTES - 10) }),
    true,
  );
  assert.equal(
    bulkBodyFits({ csv: "a".repeat(MAX_BULK_SEND_BODY_BYTES - 9) }),
    false,
  );
  assert.equal(
    bulkBodyFits({ csv: "é".repeat(MAX_BULK_SEND_BODY_BYTES / 2) }),
    false,
  );
  assert.equal(
    bulkBodyFits({ csv: "\n".repeat(MAX_BULK_SEND_BODY_BYTES / 2) }),
    false,
  );
});
test("bulk UI localizes known row errors without leaking arbitrary response text", () => {
  assert.equal(
    bulkMessage("This row is the same as row 17."),
    "Esta linha é igual à linha 17.",
  );
  assert.equal(bulkMessage("Email is required."), "Informe o e-mail.");
  assert.ok(!bulkMessage("private fixture secret").includes("private"));
});

const row = {
  rowNumber: 1,
  status: "sent",
  title: "Contrato",
  reason: null,
  envelopeId: "draft-id",
  envelopePath: "/envelopes/draft-id",
  signers: [
    { email: "person@example.test", name: "Pessoa", roleName: "Cliente" },
  ],
};
const sent = {
  error: null,
  maxRows: 200,
  templateId: "template",
  templateName: "Modelo",
  rows: [row],
  summary: { ok: 0, sent: 1, failed: 0, skipped: 0 },
};
test("complete confirmed result is accepted only for the checked rows and template", () => {
  assert.deepEqual(readBulkSendResult(sent, "template", true, [1]), sent);
  assert.equal(readBulkSendResult(sent, "other", true, [1]), null);
  assert.equal(readBulkSendResult(sent, "template", true, [2]), null);
  assert.equal(readBulkSendResult(sent, "template", false), null);
});
test("inconsistent or incomplete success must retain the same batch recovery key", () => {
  for (const result of [
    { ...sent, rows: [] },
    { ...sent, summary: { ...sent.summary, sent: 2 } },
    { ...sent, rows: [row, row], summary: { ...sent.summary, sent: 2 } },
    { ...sent, rows: [{ ...row, envelopePath: "https://example.test" }] },
    { ...sent, rows: [{ ...row, envelopeId: null, envelopePath: null }] },
    { ...sent, rows: [{ ...row, signers: [null] }] },
  ])
    assert.equal(readBulkSendResult(result, "template", true, [1]), null);
});
test("preview cannot represent sent envelopes and confirmed result cannot retain ready rows", () => {
  const preview = {
    ...sent,
    rows: [{ ...row, status: "ok", envelopeId: null, envelopePath: null }],
    summary: { ok: 1, sent: 0, failed: 0, skipped: 0 },
  };
  assert.deepEqual(readBulkSendResult(preview, "template", false), preview);
  assert.equal(readBulkSendResult(preview, "template", true, [1]), null);
});

test("template errors retain Portuguese guidance without rendering provider or participant interpolation", () => {
  assert.equal(bulkMessage("Template not found."), "Modelo não encontrado.");
  assert.match(
    bulkMessage(
      "Every signer must have at least one Signature field before sending. Private Person is missing one.",
    ),
    /campo de assinatura/,
  );
  assert.ok(
    !bulkMessage(
      "Every signer must have at least one Signature field before sending. Private Person is missing one.",
    ).includes("Private Person"),
  );
});

test("save-as-template limits and choice failures are localized", () => {
  assert.match(
    bulkMessage(
      "You have 100 templates, which is the most an account can keep. Delete one to save another.",
    ),
    /100 modelos/,
  );
  assert.match(
    bulkMessage(
      "A dropdown for Cliente needs at least two choices. Select it and add them.",
    ),
    /duas opções/,
  );
});
