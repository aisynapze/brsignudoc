import assert from "node:assert/strict";
import { test } from "node:test";
import {
  copySelectionToPage,
  duplicatePageFields,
  movePageSelection,
  rectFromPoints,
} from "./builder-precision.ts";

const page = { widthPt: 600, heightPt: 800 };
const minimum = { width: 0.01, height: 0.01 };
const field = {
  id: "a",
  page: 1,
  type: "text",
  x: 0.1,
  y: 0.2,
  width: 0.2,
  height: 0.1,
  signerId: "signer",
  required: false,
};

test("point geometry preserves top-left coordinates and refuses invalid values", () => {
  assert.deepEqual(
    rectFromPoints({ x: 60, y: 160, width: 120, height: 80 }, page, minimum),
    { x: 0.1, y: 0.2, width: 0.2, height: 0.1 },
  );
  for (const points of [
    { x: -1, y: 0, width: 120, height: 80 },
    { x: 590, y: 0, width: 120, height: 80 },
    { x: 0, y: 0, width: 0, height: 80 },
    { x: 0, y: NaN, width: 120, height: 80 },
  ])
    assert.equal(rectFromPoints(points, page, minimum), null);
});

test("duplicate preserves metadata and offsets copies without mutating originals", () => {
  const copy = duplicatePageFields([field], ["a"], 1, page, () => "copy")!;
  assert.equal(copy[0]!.id, "copy");
  assert.equal(copy[0]!.signerId, field.signerId);
  assert.equal(copy[0]!.required, false);
  assert.ok(Math.abs(copy[0]!.x - 0.12) < 1e-9);
  assert.equal(field.x, 0.1);
  assert.equal(
    duplicatePageFields([field], ["a"], 2, page, () => "copy"),
    null,
  );
});

test("radio copies get a fresh shared group and partial or cross-page groups are refused", () => {
  const a = { ...field, type: "radio", groupId: "original" };
  const b = { ...a, id: "b", y: 0.4 };
  let seq = 0;
  const id = () => `new-${++seq}`;
  assert.equal(duplicatePageFields([a, b], ["a"], 1, page, id), null);
  assert.equal(
    duplicatePageFields([a, { ...b, page: 2 }], ["a", "b"], 1, page, id),
    null,
  );
  const copies = duplicatePageFields([a, b], ["a", "b"], 1, page, id)!;
  assert.notEqual(copies[0]!.groupId, a.groupId);
  assert.equal(copies[0]!.groupId, copies[1]!.groupId);
  assert.notEqual(copies[0]!.id, copies[1]!.id);
});

test("multi-field nudge clamps as a group, preserving relative spacing", () => {
  const b = { ...field, id: "b", x: 0.7, y: 0.7 };
  const other = { ...field, id: "c", page: 2 };
  const moved = movePageSelection(
    [field, b, other],
    ["a", "b"],
    1,
    page,
    120,
    240,
  )!;
  assert.ok(Math.abs(moved[1]!.x + moved[1]!.width - 1) < 1e-9);
  assert.ok(Math.abs(moved[1]!.y + moved[1]!.height - 1) < 1e-9);
  assert.ok(Math.abs(moved[1]!.x - moved[0]!.x - 0.6) < 1e-9);
  assert.equal(moved[2], other);
  assert.equal(field.x, 0.1);
  assert.equal(
    movePageSelection([field, other], ["a", "c"], 1, page, 1, 1),
    null,
  );
  assert.equal(movePageSelection([field], ["a"], 1, page, NaN, 1), null);
});

test("copy to another page preserves normalized geometry and fresh radio identity", () => {
  const a = { ...field, type: "radio", groupId: "old" };
  const b = { ...a, id: "b", x: 0.5 };
  let seq = 0;
  const copies = copySelectionToPage(
    [a, b],
    ["a", "b"],
    1,
    2,
    () => `copy-${++seq}`,
  )!;
  assert.equal(copies.length, 2);
  assert.equal(copies[0]!.page, 2);
  assert.equal(copies[0]!.x, a.x);
  assert.equal(copies[0]!.signerId, a.signerId);
  assert.equal(copies[0]!.groupId, copies[1]!.groupId);
  assert.notEqual(copies[0]!.groupId, "old");
  assert.notEqual(copies[0]!.id, copies[1]!.id);
  assert.equal(
    copySelectionToPage([a, b], ["a"], 1, 2, () => "x"),
    null,
  );
  assert.equal(
    copySelectionToPage([a, b], ["a", "b"], 1, 1, () => "x"),
    null,
  );
  assert.equal(a.page, 1);
});
