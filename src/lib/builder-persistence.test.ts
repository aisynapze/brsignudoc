import assert from "node:assert/strict";
import test from "node:test";
import {
  buildFieldRequest,
  serializeFieldRequest,
  readFieldSaveReceipt,
  builderSaveError,
  samePersistedPlacements,
} from "./builder-persistence.ts";

const a = {
  id: "a",
  signerId: "signer",
  type: "signature" as const,
  page: 2,
  x: 0.1,
  y: 0.2,
  width: 0.2,
  height: 0.1,
  required: true,
};
const b = { ...a, id: "b", page: 1 };
test("canonical equality is independent of server page ordering and normalizes field metadata", () => {
  assert.equal(serializeFieldRequest([a, b]), serializeFieldRequest([b, a]));
  assert.equal(
    serializeFieldRequest([{ ...a, label: "  Nome  " }]),
    serializeFieldRequest([{ ...a, label: "Nome" }]),
  );
  assert.notEqual(serializeFieldRequest([a, b]), serializeFieldRequest([a]));
  assert.notEqual(
    serializeFieldRequest([a]),
    serializeFieldRequest([{ ...a, x: 0.2 }]),
  );
  assert.deepEqual(
    buildFieldRequest([a, b]).fields.map((field) => field.id),
    ["a", "b"],
  );
});
test("undo to saved snapshot and copy on mixed pages can be compared without false dirty state", () => {
  const before = [a];
  const copied = [a, b];
  const serverOrder = [b, a];
  assert.equal(
    serializeFieldRequest(copied),
    serializeFieldRequest(serverOrder),
  );
  assert.equal(serializeFieldRequest(before), serializeFieldRequest([a]));
});
test("save receipt requires exact revision, envelope and review route", () => {
  const receipt = {
    envelopeId: "doc",
    fieldsRevision: 3,
    fields: [a],
    redirectPath: "/envelopes/doc/review",
    updatedAt: 10,
  };
  assert.ok(readFieldSaveReceipt(receipt, "doc", 2));
  for (const bad of [
    { ...receipt, fieldsRevision: 2 },
    { ...receipt, fieldsRevision: 4 },
    { ...receipt, envelopeId: "other" },
    { ...receipt, redirectPath: "https://example.test" },
    { ...receipt, fields: [{ ...a, width: 4 }] },
  ]) {
    assert.equal(readFieldSaveReceipt(bad, "doc", 2), null);
  }
  assert.equal(readFieldSaveReceipt(null, "doc", 2), null);
});
test("save errors distinguish conflict and do not leak unknown server text", () => {
  assert.match(builderSaveError(409, {}), /Recarregue/);
  assert.equal(
    builderSaveError(400, { error: "Each field must be unique." }),
    "Cada campo deve ter uma identificação exclusiva.",
  );
  assert.ok(
    !builderSaveError(500, { error: "private fixture secret" }).includes(
      "private",
    ),
  );
});

test("successful receipt cannot acknowledge a different placement snapshot", () => {
  const receipt = {
    envelopeId: "doc",
    fieldsRevision: 3,
    fields: [a],
    redirectPath: "/envelopes/doc/review",
    updatedAt: 10,
  };
  assert.ok(readFieldSaveReceipt(receipt, "doc", 2, [a]));
  assert.equal(readFieldSaveReceipt(receipt, "doc", 2, [b]), null);
});

test("real PostgreSQL float32 field round trip is accepted but changed geometry is rejected", () => {
  const field = {
    ...a,
    x: 0.543219,
    y: 0.112233,
    width: 0.123456,
    height: 0.078901,
  };
  const stored = {
    ...field,
    x: Math.fround(field.x),
    y: Math.fround(field.y),
    width: Math.fround(field.width),
    height: Math.fround(field.height),
  };
  assert.equal(samePersistedPlacements([field], [stored]), true);
  assert.equal(
    samePersistedPlacements([field], [{ ...stored, x: stored.x + 0.000002 }]),
    false,
  );
  assert.equal(
    samePersistedPlacements([field], [{ ...stored, signerId: "other" }]),
    false,
  );
  assert.equal(
    samePersistedPlacements([field, field], [stored, stored]),
    false,
  );
});
