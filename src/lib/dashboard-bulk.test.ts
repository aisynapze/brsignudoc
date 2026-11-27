import assert from "node:assert/strict";
import { test } from "node:test";
import { eligibleBulkRows, runBulkMutation, type BulkRow } from "./dashboard-bulk.ts";

const rows: BulkRow[] = [
  { id: "draft", status: "draft" },
  { id: "sent", status: "sent" },
  { id: "expired", status: "sent", expired: true },
  { id: "done", status: "completed" },
  { id: "declined", status: "declined" },
];
const ids = rows.map(row => row.id);
test("only selected visible eligible rows can be acted on; team mutations hidden", () => {
  assert.deepEqual(eligibleBulkRows(rows, ids, "remind", true).map(row => row.id), ["sent"]);
  assert.deepEqual(eligibleBulkRows(rows, ids, "delete", true).map(row => row.id), ["draft"]);
  assert.deepEqual(eligibleBulkRows(rows, ids, "delete", false), []);
  assert.deepEqual(eligibleBulkRows(rows, ids, "remind", false), []);
  assert.deepEqual(eligibleBulkRows(rows, ids, "download", false).map(row => row.id), ["done"]);
  assert.deepEqual(eligibleBulkRows(rows, ["missing"], "delete", true), []);
});
test("sequential mutations distinguish success, refusal, failure and unknown commit state", async () => {
  const calls: string[] = [];
  const request: typeof fetch = async (input, init) => {
    calls.push(String(input));
    assert.equal(init?.method, "POST");
    if (calls.length === 4) throw Error("network");
    return new Response(JSON.stringify({ envelopeId: rows[calls.length - 1]!.id }), { status: [200, 429, 400][calls.length - 1]!, headers: { "content-type": "application/json" } });
  };
  const outcomes = await runBulkMutation(rows.slice(0, 4), "remind", request);
  assert.deepEqual(outcomes.map(outcome => outcome.state), ["ok", "refused", "failed", "unknown"]);
  assert.deepEqual(calls, rows.slice(0, 4).map(row => "/api/envelopes/" + row.id + "/nudge"));
});

test("a success response must identify the same envelope and expected operation", async () => {
  const target = rows[0]!;
  const request = (body: unknown): typeof fetch => async () =>
    new Response(JSON.stringify(body), { status: 200, headers: { "content-type": "application/json" } });
  assert.deepEqual(await runBulkMutation([target], "delete", request({ deletedEnvelopeId: target.id })), [{ id: target.id, state: "ok" }]);
  for (const body of [null, {}, { deletedEnvelopeId: "another" }, { envelopeId: target.id }]) {
    assert.deepEqual(await runBulkMutation([target], "delete", request(body)), [{ id: target.id, state: "unknown" }]);
  }
});
