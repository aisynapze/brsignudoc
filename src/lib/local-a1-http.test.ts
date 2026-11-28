import assert from "node:assert/strict";
import { test } from "node:test";
import {
  readLocalA1Cancel,
  readLocalA1Complete,
  readLocalA1Start,
} from "./local-a1-http.ts";
import { localA1EndpointsSchema } from "./local-a1-contract.ts";
const origin = "https://example.test";
const sessionId = "fixture_session_0123456789";
const request = (body: string, headers: Record<string, string> = {}) =>
  new Request(origin + "/api", {
    method: "POST",
    headers: { origin, "content-type": "application/json", ...headers },
    body,
  });
test("bounded same-origin local A1 contract rejects private or extraneous fields", async () => {
  assert.deepEqual(
    await readLocalA1Cancel(request(JSON.stringify({ sessionId })), origin),
    { sessionId },
  );
  assert.deepEqual(
    await readLocalA1Complete(
      request(JSON.stringify({ sessionId, signature: "YQ==" })),
      origin,
    ),
    { sessionId, signature: "YQ==" },
  );
  assert.deepEqual(
    await readLocalA1Start(
      request(
        JSON.stringify({
          submission: { fields: [], clientTimezoneOffsetMinutes: 0 },
          certificates: ["YQ=="],
        }),
      ),
      origin,
    ),
    {
      submission: { fields: [], clientTimezoneOffsetMinutes: 0 },
      certificates: ["YQ=="],
    },
  );
  for (const body of [
    { sessionId, password: "secret" },
    { sessionId, bundle: "YQ==" },
    { sessionId, privateKey: "YQ==" },
  ])
    await assert.rejects(
      readLocalA1Cancel(request(JSON.stringify(body)), origin),
      { status: 400 },
    );
  await assert.rejects(
    readLocalA1Cancel(
      request(JSON.stringify({ sessionId }), {
        origin: "https://elsewhere.test",
      }),
      origin,
    ),
    { status: 403 },
  );
  await assert.rejects(
    readLocalA1Cancel(
      request(JSON.stringify({ sessionId }), {
        "sec-fetch-site": "cross-site",
      }),
      origin,
    ),
    { status: 403 },
  );
  await assert.rejects(
    readLocalA1Cancel(
      request(JSON.stringify({ sessionId }), { "content-type": "text/plain" }),
      origin,
    ),
    { status: 415 },
  );
  await assert.rejects(readLocalA1Cancel(request("x".repeat(513)), origin), {
    status: 413,
  });
  await assert.rejects(
    readLocalA1Cancel(request("{}", { "content-length": "513" }), origin),
    { status: 413 },
  );
  await assert.rejects(
    readLocalA1Cancel(request("{}", { "content-length": "1" }), origin),
    { status: 400 },
  );
});
test("endpoint paths are token-bound, strictly local and cannot redirect elsewhere", () => {
  const token = "a".repeat(43);
  const base = "/api/signing/" + token + "/local-a1";
  const paths = {
    startUrl: base + "/start",
    completeUrl: base + "/complete",
    cancelUrl: base + "/cancel",
    donePath: "/sign/" + token + "/done",
  };
  assert.ok(localA1EndpointsSchema.safeParse(paths).success);
  for (const patch of [
    { startUrl: "//evil.test" },
    { completeUrl: base + "/complete?x=1" },
    { cancelUrl: base.replace(token, "b".repeat(43)) + "/cancel" },
    { donePath: "https://evil.test" },
  ])
    assert.equal(
      localA1EndpointsSchema.safeParse({ ...paths, ...patch }).success,
      false,
    );
});
