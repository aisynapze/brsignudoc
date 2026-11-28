import assert from "node:assert/strict";
import { test } from "node:test";
import {
  findNextSigningField,
  orderedSigningFields,
  signingFieldStatus,
} from "./signing-next-field.ts";

const fields = [
  { id: "later", page: 2, x: 0.2, y: 0.1, required: true, type: "signature" },
  { id: "date", page: 1, x: 0.1, y: 0.1, required: true, type: "date" },
  { id: "optional", page: 1, x: 0.1, y: 0.2, required: false, type: "text" },
  { id: "first", page: 1, x: 0.1, y: 0.3, required: true, type: "signature" },
];

test("next field uses reading order and skips optional and automatic answers", () => {
  assert.equal(
    findNextSigningField(
      fields,
      () => false,
      () => false,
    )?.id,
    "first",
  );
  assert.equal(
    findNextSigningField(
      fields,
      (f) => f.id === "first",
      () => false,
    )?.id,
    "later",
  );
  assert.equal(
    findNextSigningField(
      fields,
      () => true,
      () => false,
    ),
    undefined,
  );
});
test("an invalid optional answer takes priority over unfinished required answers", () => {
  assert.equal(
    findNextSigningField(
      fields,
      () => false,
      (f) => f.id === "optional",
    )?.id,
    "optional",
  );
});

test("field index includes optional choices but counts radio groups once in reading order", () => {
  const radio = {
    id: "radio-late",
    page: 2,
    x: 0.1,
    y: 0.2,
    required: false,
    type: "radio",
    groupId: "group",
  };
  const first = { ...radio, id: "radio-first", page: 1 };
  const optionalCheckbox = {
    id: "check",
    page: 1,
    x: 0.2,
    y: 0.1,
    required: false,
    type: "checkbox",
  };
  assert.deepEqual(
    orderedSigningFields([radio, first, optionalCheckbox]).map(
      (field) => field.id,
    ),
    ["check", "radio-first"],
  );
  assert.equal(
    findNextSigningField(
      [radio, first, optionalCheckbox],
      () => false,
      () => false,
    ),
    undefined,
  );
});
test("optional, required, invalid and completed statuses remain distinct", () => {
  assert.equal(signingFieldStatus(false, false, false), "Opcional");
  assert.equal(signingFieldStatus(true, false, false), "Obrigatório");
  assert.equal(signingFieldStatus(false, true, false), "Preenchido");
  assert.equal(signingFieldStatus(false, true, true), "Corrigir");
});
