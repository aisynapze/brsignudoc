import assert from "node:assert/strict";
import { test } from "node:test";
import { LocalA1Client } from "./local-a1-client.ts";

const challenge = () => ({
  sessionId: "fixture_session_0123456789",
  signedAttributesDer: "YQ==",
  algorithm: "RSASSA-PKCS1-v1_5-SHA256" as const,
  expiresAt: Math.floor(Date.now() / 1000) + 60,
});

class WorkerFixture {
  static latest: WorkerFixture;
  onmessage: ((event: { data: unknown }) => void) | null = null;
  onerror: (() => void) | null = null;
  onmessageerror: (() => void) | null = null;
  terminated = false;
  messages: { kind: string }[] = [];
  constructor() {
    WorkerFixture.latest = this;
  }
  postMessage(message: { kind: string }, transfer: ArrayBuffer[]) {
    this.messages.push(message);
    if (transfer.length) structuredClone(transfer, { transfer });
  }
  respond(data: unknown) {
    this.onmessage?.({ data });
  }
  terminate() {
    this.terminated = true;
  }
}

async function withClient(
  run: (client: LocalA1Client, worker: WorkerFixture) => Promise<void>,
) {
  const worker = Object.getOwnPropertyDescriptor(globalThis, "Worker");
  const secure = Object.getOwnPropertyDescriptor(globalThis, "isSecureContext");
  Object.defineProperty(globalThis, "Worker", {
    configurable: true,
    value: WorkerFixture,
  });
  Object.defineProperty(globalThis, "isSecureContext", {
    configurable: true,
    value: true,
  });
  let client: LocalA1Client | undefined;
  try {
    client = new LocalA1Client();
    await run(client, WorkerFixture.latest);
  } finally {
    client?.close();
    if (worker) Object.defineProperty(globalThis, "Worker", worker);
    else Reflect.deleteProperty(globalThis, "Worker");
    if (secure) Object.defineProperty(globalThis, "isSecureContext", secure);
    else Reflect.deleteProperty(globalThis, "isSecureContext");
  }
}

async function waitForMessage(worker: WorkerFixture, count: number) {
  for (let i = 0; i < 100 && worker.messages.length < count; i++)
    await new Promise((resolve) => setTimeout(resolve, 1));
  assert.equal(worker.messages.length, count);
}

test("worker client permits one open and one sign, and terminates after signature", async () => {
  await withClient(async (client, worker) => {
    const opening = client.open(
      new File(["fixture"], "fixture.p12"),
      "fixture",
    );
    await waitForMessage(worker, 1);
    worker.respond({ kind: "opened", certificates: ["YQ=="] });
    assert.deepEqual(await opening, ["YQ=="]);
    const pending = client.sign(challenge());
    await waitForMessage(worker, 2);
    worker.respond({
      kind: "signed",
      sessionId: challenge().sessionId,
      signature: "YQ==",
    });
    assert.equal((await pending).signature, "YQ==");
    assert.ok(worker.terminated);
    await assert.rejects(client.sign(challenge()));
    assert.equal(worker.messages.length, 2);
  });
});

test("cancellation during local file read prevents a worker message", async () => {
  await withClient(async (client, worker) => {
    const opening = client.open(
      new File(["fixture"], "fixture.pfx"),
      "fixture",
    );
    client.close();
    await assert.rejects(opening);
    assert.ok(worker.terminated);
    assert.equal(worker.messages.length, 0);
  });
});

test("cancellation during worker exchange rejects and prevents reuse", async () => {
  await withClient(async (client, worker) => {
    const opening = client.open(
      new File(["fixture"], "fixture.pfx"),
      "fixture",
    );
    await waitForMessage(worker, 1);
    client.close();
    await assert.rejects(opening);
    assert.ok(worker.terminated);
    await assert.rejects(
      client.open(new File(["fixture"], "fixture.pfx"), "fixture"),
    );
    assert.equal(worker.messages.length, 1);
  });
});
