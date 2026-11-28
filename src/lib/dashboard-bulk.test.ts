import assert from "node:assert/strict";
import { test } from "node:test";
import {
  eligibleBulkRows,
  runBulkMutation,
  resolveConfirmedBulkRows,
  summarizeBulkOutcomes,
  selectableDashboardIds,
  type BulkRow,
} from "./dashboard-bulk.ts";

const rows: BulkRow[] = [
  { id: "draft", status: "draft" },
  { id: "sent", status: "sent" },
  { id: "expired", status: "sent", expired: true },
  { id: "done", status: "completed" },
  { id: "declined", status: "declined" },
  { id: "embedded", status: "sent", delivery: "embedded" },
];
const ids = rows.map((row) => row.id);
test("only selected visible eligible rows can be acted on; team mutations hidden", () => {
  assert.deepEqual(
    eligibleBulkRows(rows, ids, "remind", true).map((row) => row.id),
    ["sent"],
  );
  assert.deepEqual(
    eligibleBulkRows(rows, ids, "delete", true).map((row) => row.id),
    ["draft"],
  );
  assert.deepEqual(eligibleBulkRows(rows, ids, "delete", false), []);
  assert.deepEqual(eligibleBulkRows(rows, ids, "remind", false), []);
  assert.deepEqual(
    eligibleBulkRows(rows, ids, "download", false).map((row) => row.id),
    ["done"],
  );
  assert.deepEqual(eligibleBulkRows(rows, ["missing"], "delete", true), []);
});
test("sequential mutations distinguish success, refusal, failure and unknown commit state", async () => {
  const calls: string[] = [];
  const request: typeof fetch = async (input, init) => {
    calls.push(String(input));
    assert.equal(init?.method, "POST");
    if (calls.length === 4) throw Error("network");
    return new Response(
      JSON.stringify({ envelopeId: rows[calls.length - 1]!.id }),
      {
        status: [200, 429, 400][calls.length - 1]!,
        headers: { "content-type": "application/json" },
      },
    );
  };
  const outcomes = await runBulkMutation(rows.slice(0, 4), "remind", request);
  assert.deepEqual(
    outcomes.map((outcome) => outcome.state),
    ["ok", "refused", "failed", "unknown"],
  );
  assert.deepEqual(
    calls,
    rows.slice(0, 4).map((row) => "/api/envelopes/" + row.id + "/nudge"),
  );
});

test("a success response must identify the same envelope and expected operation", async () => {
  const target = rows[0]!;
  const request =
    (body: unknown): typeof fetch =>
    async () =>
      new Response(JSON.stringify(body), {
        status: 200,
        headers: { "content-type": "application/json" },
      });
  assert.deepEqual(
    await runBulkMutation(
      [target],
      "delete",
      request({ deletedEnvelopeId: target.id }),
    ),
    [{ id: target.id, state: "ok" }],
  );
  for (const body of [
    null,
    {},
    { deletedEnvelopeId: "another" },
    { envelopeId: target.id },
  ]) {
    assert.deepEqual(await runBulkMutation([target], "delete", request(body)), [
      { id: target.id, state: "unknown" },
    ]);
  }
});

test("a confirmation does not silently replace or skip a changed target", () => {
  assert.deepEqual(
    resolveConfirmedBulkRows(rows, ["draft"], "delete", true)?.map(
      (row) => row.id,
    ),
    ["draft"],
  );
  assert.equal(
    resolveConfirmedBulkRows(rows, ["draft", "sent"], "delete", true),
    null,
  );
  assert.equal(
    resolveConfirmedBulkRows(rows, ["draft"], "delete", false),
    null,
  );
  assert.equal(resolveConfirmedBulkRows([], ["draft"], "delete", true), null);
  assert.equal(
    resolveConfirmedBulkRows(rows, ["draft", "draft"], "delete", true),
    null,
  );
  assert.equal(
    resolveConfirmedBulkRows([rows[0]!, rows[0]!], ["draft"], "delete", true),
    null,
  );
  assert.deepEqual(selectableDashboardIds(rows, ["draft", "expired"]), [
    "sent",
    "done",
    "declined",
    "embedded",
  ]);
});
test("sequential progress and outcome counts include ambiguous responses without duplicate requests", async () => {
  const progress: number[] = [];
  let calls = 0;
  const results = await runBulkMutation(
    [rows[0]!, rows[0]!, rows[1]!],
    "delete",
    async () => {
      calls++;
      return new Response(null, { status: 503 });
    },
    (_result, completed, total) => {
      assert.equal(total, 2);
      progress.push(completed);
    },
  );
  assert.equal(calls, 2);
  assert.deepEqual(progress, [1, 2]);
  assert.deepEqual(summarizeBulkOutcomes(results), {
    ok: 0,
    refused: 0,
    failed: 0,
    unknown: 2,
  });
});
