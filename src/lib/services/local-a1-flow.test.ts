import assert from "node:assert/strict";
import { test } from "node:test";
import { LocalA1Flow, type LocalA1FlowState } from "./local-a1-flow.ts";
import {
  createLocalA1Transport,
  type LocalA1Transport,
} from "./local-a1-transport.ts";
const challenge = () => ({
  sessionId: "fixture_session_0123456789",
  signedAttributesDer: "YQ==",
  algorithm: "RSASSA-PKCS1-v1_5-SHA256" as const,
  expiresAt: Math.floor(Date.now() / 1000) + 60,
});
const submission = { fields: [], clientTimezoneOffsetMinutes: 0 };
const token = "a".repeat(43),
  base = "/api/signing/" + token + "/local-a1";
const paths = {
  startUrl: base + "/start",
  completeUrl: base + "/complete",
  cancelUrl: base + "/cancel",
  donePath: "/sign/" + token + "/done",
};
const result = {
  envelopeId: "fixture",
  redirectPath: paths.donePath,
  submittedAt: 1,
};
function fixture(overrides: Partial<LocalA1Transport> = {}) {
  const states: LocalA1FlowState[] = [];
  const calls: string[] = [];
  const transport: LocalA1Transport = {
    async start() {
      calls.push("start");
      return challenge();
    },
    async complete() {
      calls.push("complete");
      return result;
    },
    async cancel() {
      calls.push("cancel");
    },
    ...overrides,
  };
  const flow = new LocalA1Flow(
    transport,
    (state) => states.push(state),
    () => ({
      async open() {
        calls.push("open");
        return ["YQ=="];
      },
      async sign(c) {
        calls.push("sign");
        return { sessionId: c.sessionId, signature: "YQ==" };
      },
      close() {
        calls.push("close");
      },
    }),
  );
  const prepare = () =>
    flow.prepare(
      new File(["fixture"], "fixture.p12"),
      "local-only",
      submission,
    );
  return { states, calls, flow, prepare };
}
test("local flow separates preparation from explicit one-use confirmation", async () => {
  const f = fixture();
  try {
    await f.prepare();
    assert.equal(f.states.at(-1)?.stage, "ready");
    assert.deepEqual(f.calls, ["open", "start"]);
    await Promise.all([f.flow.confirm(), f.flow.confirm()]);
    assert.equal(f.states.at(-1)?.stage, "complete");
    assert.equal(f.calls.filter((x) => x === "complete").length, 1);
  } finally {
    f.flow.dispose();
  }
});
test("cancellation before challenge arrival cancels only the late known session", async () => {
  let release!: (value: ReturnType<typeof challenge>) => void;
  const f = fixture({
    start: () =>
      new Promise((resolve) => {
        release = resolve;
      }),
  });
  try {
    const pending = f.prepare();
    await Promise.resolve();
    assert.equal(f.states.at(-1)?.stage, "preparing");
    f.flow.cancel();
    release(challenge());
    await pending;
    assert.equal(f.states.at(-1)?.stage, "cancelled");
    assert.ok(f.calls.includes("cancel"));
    assert.ok(!f.calls.includes("sign"));
  } finally {
    f.flow.dispose();
  }
});
test("ambiguous completion never retries or cancels the claimed session", async () => {
  const f = fixture({
    async complete() {
      throw new Error("connection lost");
    },
  });
  try {
    await f.prepare();
    await f.flow.confirm();
    assert.equal(f.states.at(-1)?.stage, "uncertain");
    await f.prepare();
    await f.flow.confirm();
    f.flow.cancel();
    assert.equal(f.states.at(-1)?.stage, "uncertain");
    assert.ok(!f.calls.includes("cancel"));
  } finally {
    f.flow.dispose();
  }
});
test("transport posts only strict public wire fields and rejects unsafe completion target", async () => {
  const seen: { url: string; init?: RequestInit }[] = [];
  const transport = createLocalA1Transport(
    paths,
    "fixture",
    async (url, init) => {
      seen.push({ url: String(url), init });
      return Response.json(
        String(url) === paths.startUrl
          ? challenge()
          : { ...result, redirectPath: "//evil.test" },
      );
    },
  );
  const signal = new AbortController().signal;
  await transport.start(submission, ["YQ=="], signal);
  assert.deepEqual(JSON.parse(String(seen[0]?.init?.body)), {
    submission,
    certificates: ["YQ=="],
  });
  assert.equal(seen[0]?.init?.redirect, "error");
  await assert.rejects(
    transport.complete(
      { sessionId: challenge().sessionId, signature: "YQ==" },
      signal,
    ),
  );
  assert.deepEqual(JSON.parse(String(seen[1]?.init?.body)), {
    sessionId: challenge().sessionId,
    signature: "YQ==",
  });
});
