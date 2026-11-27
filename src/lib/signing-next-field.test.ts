import assert from "node:assert/strict";
import { test } from "node:test";
import { findNextSigningField } from "./signing-next-field.ts";

const fields = [
  { id: "later", page: 2, x: 0.2, y: 0.1, required: true, type: "signature" },
  { id: "date", page: 1, x: 0.1, y: 0.1, required: true, type: "date" },
  { id: "optional", page: 1, x: 0.1, y: 0.2, required: false, type: "text" },
  { id: "first", page: 1, x: 0.1, y: 0.3, required: true, type: "signature" },
];

test("next field uses reading order and skips optional and automatic answers", () => {
  assert.equal(findNextSigningField(fields, () => false, () => false)?.id, "first");
  assert.equal(findNextSigningField(fields, f => f.id === "first", () => false)?.id, "later");
  assert.equal(findNextSigningField(fields, () => true, () => false), undefined);
});
test("an invalid optional answer takes priority over unfinished required answers", () => {
  assert.equal(findNextSigningField(fields, () => false, f => f.id === "optional")?.id, "optional");
});
