import assert from "node:assert/strict";
import { test } from "node:test";
import {
  startHistory,
  editHistory,
  undoHistory,
  redoHistory,
} from "./builder-history.ts";

const same = (a: string[], b: string[]) =>
  JSON.stringify(a) === JSON.stringify(b);
test("undo and redo restore field snapshots, new edits discard redo", () => {
  const initial = startHistory<string[]>([]);
  const added = editHistory(initial, ["signature"], same);
  const moved = editHistory(added, ["signature-moved"], same);
  const undone = undoHistory(moved);
  assert.deepEqual(undone.present, ["signature"]);
  assert.deepEqual(redoHistory(undone).present, ["signature-moved"]);
  assert.deepEqual(editHistory(undone, ["text"], same).future, []);
  assert.equal(undoHistory(initial), initial);
});
test("history is bounded and identical field saves do not create edits", () => {
  let history = startHistory(["0"]);
  for (let n = 1; n < 10; n++)
    history = editHistory(history, [String(n)], same, 3);
  assert.equal(history.past.length, 3);
  assert.equal(editHistory(history, ["9"], same), history);
});
