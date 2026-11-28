import assert from "node:assert/strict";
import { createHmac } from "node:crypto";
import { test } from "node:test";
import {
  emptyReceiptState,
  mergeWhatsAppReceipt,
  projectWhatsAppStatus,
  readVerifiedWhatsAppReceipts,
  verifyWhatsAppChallenge,
  WhatsAppReceiptError,
  type WhatsAppReceipt,
} from "./whatsapp-receipts.ts";

const config = {
  wabaId: "123",
  phoneNumberId: "456",
  appSecret: "synthetic-test-secret",
};
const messageId = "wamid.synthetic_fixture";
const status = (value: string, timestamp: string) => ({
  id: messageId,
  status: value,
  timestamp,
  recipient_id: "5511999999999",
  errors: [{ code: 131026, title: "private provider data" }],
});
const body = (
  statuses: unknown[],
  phone = config.phoneNumberId,
  waba = config.wabaId,
) => ({
  object: "whatsapp_business_account",
  entry: [
    {
      id: waba,
      changes: [
        {
          field: "messages",
          value: {
            metadata: { phone_number_id: phone },
            statuses,
            messages: [{ text: "private" }],
          },
        },
      ],
    },
  ],
});
function request(payload: unknown, signature?: string) {
  const raw = typeof payload === "string" ? payload : JSON.stringify(payload);
  return new Request("https://example.test/webhook", {
    method: "POST",
    body: raw,
    headers: {
      "x-hub-signature-256":
        signature ??
        `sha256=${createHmac("sha256", config.appSecret).update(raw).digest("hex")}`,
    },
  });
}

test("challenge accepts only the configured independent token", () => {
  const url = new URL(
    "https://example.test/webhook?hub.mode=subscribe&hub.verify_token=fixture&hub.challenge=123",
  );
  assert.equal(verifyWhatsAppChallenge(url, "fixture"), "123");
  assert.throws(
    () => verifyWhatsAppChallenge(url, "wrong"),
    WhatsAppReceiptError,
  );
  assert.throws(
    () => verifyWhatsAppChallenge(url, undefined),
    WhatsAppReceiptError,
  );
  url.searchParams.append("hub.verify_token", "fixture");
  assert.throws(
    () => verifyWhatsAppChallenge(url, "fixture"),
    WhatsAppReceiptError,
  );
});

test("valid signed receipt batch retains only safe correlation fields", async () => {
  const result = await readVerifiedWhatsAppReceipts(
    request(
      body([
        status("read", "102"),
        status("failed", "101"),
        status("unsupported", "103"),
      ]),
    ),
    config,
  );
  assert.deepEqual(result, [
    { messageId, status: "read", timestamp: 102, failureCode: null },
    { messageId, status: "failed", timestamp: 101, failureCode: "131026" },
  ]);
  assert.deepEqual(
    await readVerifiedWhatsAppReceipts(
      request(body([status("read", "102")], "999")),
      config,
    ),
    [],
  );
  assert.deepEqual(
    await readVerifiedWhatsAppReceipts(
      request(body([status("read", "102")], "456", "999")),
      config,
    ),
    [],
  );
});

test("tampered, missing, malformed and oversized webhook bodies fail closed", async () => {
  const signed = request(body([status("sent", "100")]));
  const signature = signed.headers.get("x-hub-signature-256")!;
  for (const [input, expected] of [
    [request(body([status("read", "100")]), signature), 401],
    [request(body([]), "sha256=bad"), 401],
    [
      new Request("https://example.test/webhook", {
        method: "POST",
        body: "{}",
      }),
      401,
    ],
    [request("not json"), 400],
    [request(body([status("sent", "NaN")])), 400],
    [request("x".repeat(256 * 1024 + 1)), 413],
  ] as const) {
    await assert.rejects(
      readVerifiedWhatsAppReceipts(input, config),
      (error) =>
        error instanceof WhatsAppReceiptError && error.statusCode === expected,
    );
  }
});

test("out of order and replayed receipts never regress observed delivery", () => {
  const receipt = (
    status: WhatsAppReceipt["status"],
    timestamp: number,
  ): WhatsAppReceipt => ({
    messageId,
    status,
    timestamp,
    failureCode: status === "failed" ? "131026" : null,
  });
  const input = [
    receipt("read", 104),
    receipt("failed", 103),
    receipt("sent", 101),
    receipt("delivered", 102),
    receipt("sent", 105),
    receipt("read", 104),
  ];
  const state = input.reduce(mergeWhatsAppReceipt, { ...emptyReceiptState });
  const reversed = [...input]
    .reverse()
    .reduce(mergeWhatsAppReceipt, { ...emptyReceiptState });
  assert.deepEqual(state, reversed);
  assert.equal(projectWhatsAppStatus("accepted", state), "read");
  assert.deepEqual(state, {
    sentAt: 101,
    deliveredAt: 102,
    readAt: 104,
    failedAt: 103,
    failureCode: "131026",
  });
  const readOnly = mergeWhatsAppReceipt(
    emptyReceiptState,
    receipt("read", 104),
  );
  assert.equal(readOnly.deliveredAt, null);
  assert.equal(readOnly.sentAt, null);
  assert.equal(projectWhatsAppStatus("unknown", emptyReceiptState), "unknown");
  assert.equal(
    projectWhatsAppStatus("accepted", emptyReceiptState),
    "accepted",
  );
});

test("webhook enforces batch cardinality and content length before persistence", async () => {
  const valid = body([status("sent", "100")]);
  const raw = JSON.stringify(valid);
  const signed = request(valid);
  const mismatch = new Request("https://example.test/webhook", {
    method: "POST",
    body: raw,
    headers: {
      "x-hub-signature-256": signed.headers.get("x-hub-signature-256")!,
      "content-length": String(raw.length - 1),
    },
  });
  await assert.rejects(readVerifiedWhatsAppReceipts(mismatch, config), {
    statusCode: 400,
  });
  const oversized = new Request("https://example.test/webhook", {
    method: "POST",
    body: "{}",
    headers: { "content-length": "262145" },
  });
  await assert.rejects(readVerifiedWhatsAppReceipts(oversized, config), {
    statusCode: 413,
  });
  const batch = body(
    Array.from({ length: 1025 }, () => ({
      id: messageId,
      status: "read",
      timestamp: "100",
    })),
  );
  await assert.rejects(readVerifiedWhatsAppReceipts(request(batch), config), {
    statusCode: 413,
  });
});
