import assert from "node:assert/strict";
import { test } from "node:test";
import { arrangeFields, snapField } from "./builder-layout.ts";

const a = {
  id: "a",
  page: 1,
  x: 0.1,
  y: 0.1,
  width: 0.1,
  height: 0.1,
  signerId: "s1",
};
const b = { ...a, id: "b", x: 0.4, y: 0.3, width: 0.2, signerId: "s2" };
const c = { ...a, id: "c", x: 0.7, y: 0.6 };
const other = { ...b, id: "other", page: 2 };
const fields = [a, b, c, other];
const near = (a: number, b: number) => assert.ok(Math.abs(a - b) < 1e-9);

test("alignment changes only selected fields on the current page", () => {
  const next = arrangeFields(fields, ["a", "b", "other"], 1, "right");
  near(next[0]!.x + next[0]!.width, 0.6);
  assert.equal(next[0]!.signerId, "s1");
  assert.equal(next[1], b);
  assert.equal(next[2], c);
  assert.equal(next[3], other);
  assert.equal(a.x, 0.1);
  const centered = arrangeFields(fields, ["a", "b"], 1, "middle");
  near(centered[0]!.y + centered[0]!.height / 2, 0.25);
  near(centered[1]!.y + centered[1]!.height / 2, 0.25);
});

test("distribution maintains equal edge gaps and refuses insufficient space", () => {
  const next = arrangeFields(fields, ["a", "b", "c"], 1, "distribute-x");
  near(
    next[1]!.x - next[0]!.x - next[0]!.width,
    next[2]!.x - next[1]!.x - next[1]!.width,
  );
  const crowded = [a, { ...b, x: 0.1 }, { ...c, x: 0.15 }];
  assert.equal(
    arrangeFields(crowded, ["a", "b", "c"], 1, "distribute-x"),
    crowded,
  );
  assert.equal(arrangeFields(fields, ["a", "b"], 1, "distribute-y"), fields);
});

test("snapping is page-local, pixel-based, bounded and releases beyond threshold", () => {
  const viewport = { width: 1000, height: 1000 };
  const snapped = snapField({ ...a, x: 0.397, y: 0.297 }, a, fields, viewport);
  near(snapped.rect.x, 0.4);
  near(snapped.rect.y, 0.3);
  assert.ok(
    [0.4, 0.5].some((edge) => Math.abs(edge - snapped.guides.x!) < 1e-9),
  );
  const released = snapField({ ...a, x: 0.38, y: 0.28 }, a, fields, viewport);
  near(released.rect.x, 0.38);
  assert.equal(released.guides.x, undefined);
  const pageOnly = snapField(
    { ...a, x: 0.261 },
    a,
    [a, { ...other, x: 0.263 }],
    viewport,
  );
  near(pageOnly.rect.x, 0.261);
  const bounded = snapField({ ...a, x: 2, y: -1 }, a, fields, viewport);
  near(bounded.rect.x, 0.9);
  near(bounded.rect.y, 0);
});
