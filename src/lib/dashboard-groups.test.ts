import assert from "node:assert/strict";
import { test } from "node:test";
import { groupDashboardDocuments } from "./dashboard-groups.ts";

test("groups the loaded documents in date order without dropping rows", () => {
  const documents = [
    {
      id: "a",
      createdAt: Date.UTC(2026, 10, 27, 23) / 1000,
      createdAtLabel: "27 nov.",
    },
    {
      id: "b",
      createdAt: Date.UTC(2026, 10, 27, 1) / 1000,
      createdAtLabel: "27 nov.",
    },
    {
      id: "c",
      createdAt: Date.UTC(2026, 10, 26, 23) / 1000,
      createdAtLabel: "26 nov.",
    },
  ];
  assert.deepEqual(
    groupDashboardDocuments(documents).map((group) => [
      group.key,
      group.documents.map((row) => row.id),
    ]),
    [
      ["2026-11-27", ["a", "b"]],
      ["2026-11-26", ["c"]],
    ],
  );
  assert.deepEqual(groupDashboardDocuments([]), []);
});
test("static preview rows without Unix seconds remain renderable", () => {
  assert.equal(
    groupDashboardDocuments([
      { createdAtLabel: "Hoje" },
      { createdAtLabel: "Hoje" },
    ])[0]?.documents.length,
    2,
  );
});
