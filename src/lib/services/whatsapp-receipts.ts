import { createHmac, timingSafeEqual } from "node:crypto";
import { readLimitedBody } from "../utils/limited-body.ts";

// Staging-only contract implementation. No route invokes this until D06
// is approved and the durable receipt/acceptance handoff is implemented.
export type WhatsAppAccount = { wabaId: string; phoneNumberId: string };
export type WhatsAppReceipt = {
  messageId: string;
  status: "sent" | "delivered" | "read" | "failed";
  timestamp: number;
  failureCode: string | null;
};
export const MAX_WHATSAPP_RECEIPTS_PER_BATCH = 1024;
export type WhatsAppReceiptState = {
  sentAt: number | null;
  deliveredAt: number | null;
  readAt: number | null;
  failedAt: number | null;
  failureCode: string | null;
};
export const emptyReceiptState: Readonly<WhatsAppReceiptState> = {
  sentAt: null,
  deliveredAt: null,
  readAt: null,
  failedAt: null,
  failureCode: null,
};
export type WhatsAppOutcome = "accepted" | "failed" | "unknown";
export class WhatsAppReceiptError extends Error {
  readonly statusCode: 400 | 401 | 403 | 413 | 503;

  constructor(statusCode: 400 | 401 | 403 | 413 | 503) {
    super("WhatsApp webhook rejected");
    this.statusCode = statusCode;
  }
}

function sameSecret(left: string, right: string): boolean {
  const a = Buffer.from(left);
  const b = Buffer.from(right);
  return a.length === b.length && timingSafeEqual(a, b);
}

export function verifyWhatsAppChallenge(
  url: URL,
  verifyToken: string | undefined,
): string {
  if (!verifyToken) throw new WhatsAppReceiptError(503);
  const challenge = url.searchParams.get("hub.challenge");
  const token = url.searchParams.get("hub.verify_token");
  if (
    url.searchParams.getAll("hub.mode").length !== 1 ||
    url.searchParams.getAll("hub.verify_token").length !== 1 ||
    url.searchParams.getAll("hub.challenge").length !== 1 ||
    url.searchParams.get("hub.mode") !== "subscribe" ||
    token === null ||
    !sameSecret(token, verifyToken) ||
    challenge === null ||
    !/^[0-9]{1,128}$/.test(challenge)
  ) {
    throw new WhatsAppReceiptError(403);
  }
  return challenge;
}

export function verifyWhatsAppSignature(
  bytes: Uint8Array,
  header: string | null,
  appSecret: string | undefined,
): void {
  if (!appSecret) throw new WhatsAppReceiptError(503);
  if (!header || !/^sha256=[a-fA-F0-9]{64}$/.test(header)) {
    throw new WhatsAppReceiptError(401);
  }
  const actual = Buffer.from(header.slice(7), "hex");
  const expected = createHmac("sha256", appSecret).update(bytes).digest();
  if (!timingSafeEqual(actual, expected)) throw new WhatsAppReceiptError(401);
}

function record(value: unknown): Record<string, unknown> | null {
  return value !== null && typeof value === "object" && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : null;
}

export function isWhatsAppMessageId(value: unknown): value is string {
  return (
    typeof value === "string" && /^wamid\.[A-Za-z0-9_+=/-]{1,508}$/.test(value)
  );
}

/** Defence in depth for callers of the durable repository. */
export function validateWhatsAppReceipt(receipt: WhatsAppReceipt): void {
  if (
    !isWhatsAppMessageId(receipt.messageId) ||
    !["sent", "delivered", "read", "failed"].includes(receipt.status) ||
    !Number.isSafeInteger(receipt.timestamp) ||
    receipt.timestamp <= 0 ||
    receipt.timestamp > 253402300799 ||
    (receipt.failureCode !== null &&
      (receipt.status !== "failed" ||
        !/^[0-9]{1,9}$/.test(receipt.failureCode)))
  )
    throw new WhatsAppReceiptError(400);
}

function parseReceipt(value: unknown): WhatsAppReceipt | null {
  const item = record(value);
  if (!item) throw new WhatsAppReceiptError(400);
  const status = item.status;
  if (
    status !== "sent" &&
    status !== "delivered" &&
    status !== "read" &&
    status !== "failed"
  ) {
    return null;
  }
  if (
    !isWhatsAppMessageId(item.id) ||
    typeof item.timestamp !== "string" ||
    !/^[0-9]{1,12}$/.test(item.timestamp)
  ) {
    throw new WhatsAppReceiptError(400);
  }
  const timestamp = Number(item.timestamp);
  if (
    !Number.isSafeInteger(timestamp) ||
    timestamp <= 0 ||
    timestamp > 253402300799
  ) {
    throw new WhatsAppReceiptError(400);
  }
  // Only a bounded numeric provider error code; never retain error messages,
  // phone numbers, inbound contents or the original provider payload.
  const code =
    status === "failed" && Array.isArray(item.errors)
      ? record(item.errors[0])?.code
      : undefined;
  return {
    messageId: item.id,
    status,
    timestamp,
    failureCode:
      typeof code === "number" &&
      Number.isSafeInteger(code) &&
      code >= 0 &&
      code <= 999999999
        ? String(code)
        : null,
  };
}

export async function readVerifiedWhatsAppReceipts(
  request: Request,
  config: WhatsAppAccount & { appSecret: string },
): Promise<WhatsAppReceipt[]> {
  if (
    !config.appSecret ||
    !/^\d{1,32}$/.test(config.wabaId) ||
    !/^\d{1,32}$/.test(config.phoneNumberId)
  ) {
    throw new WhatsAppReceiptError(503);
  }
  if (request.method !== "POST") throw new WhatsAppReceiptError(400);
  const length = request.headers.get("content-length");
  if (
    length !== null &&
    (!/^\d+$/.test(length) || !Number.isSafeInteger(Number(length)))
  )
    throw new WhatsAppReceiptError(400);
  if (length !== null && Number(length) > 256 * 1024)
    throw new WhatsAppReceiptError(413);
  const bytes = await readLimitedBody(request, 256 * 1024);
  if (bytes === null) throw new WhatsAppReceiptError(413);
  if (length !== null && bytes.byteLength !== Number(length))
    throw new WhatsAppReceiptError(400);
  verifyWhatsAppSignature(
    bytes,
    request.headers.get("x-hub-signature-256"),
    config.appSecret,
  );
  let payload: Record<string, unknown> | null;
  try {
    payload = record(
      JSON.parse(new TextDecoder("utf-8", { fatal: true }).decode(bytes)),
    );
  } catch {
    throw new WhatsAppReceiptError(400);
  }
  if (!payload || typeof payload.object !== "string")
    throw new WhatsAppReceiptError(400);
  if (payload.object !== "whatsapp_business_account") return [];
  if (!Array.isArray(payload.entry)) throw new WhatsAppReceiptError(400);
  const receipts: WhatsAppReceipt[] = [];
  for (const value of payload.entry) {
    const entry = record(value);
    if (!entry || typeof entry.id !== "string")
      throw new WhatsAppReceiptError(400);
    if (entry.id !== config.wabaId) continue;
    if (!Array.isArray(entry.changes)) throw new WhatsAppReceiptError(400);
    for (const value of entry.changes) {
      const change = record(value);
      if (!change) throw new WhatsAppReceiptError(400);
      if (change.field !== "messages") continue;
      const body = record(change.value);
      if (!body) throw new WhatsAppReceiptError(400);
      if (record(body.metadata)?.phone_number_id !== config.phoneNumberId)
        continue;
      if (body.statuses === undefined) continue;
      if (!Array.isArray(body.statuses)) throw new WhatsAppReceiptError(400);
      for (const value of body.statuses) {
        const receipt = parseReceipt(value);
        if (receipt) {
          if (receipts.length >= MAX_WHATSAPP_RECEIPTS_PER_BATCH)
            throw new WhatsAppReceiptError(413);
          receipts.push(receipt);
        }
      }
    }
  }
  return receipts;
}

function earliest(previous: number | null, timestamp: number): number {
  return previous === null ? timestamp : Math.min(previous, timestamp);
}

/** Merge only receipts already correlated to the same provider message ID. */
export function mergeWhatsAppReceipt(
  previous: Readonly<WhatsAppReceiptState>,
  receipt: WhatsAppReceipt,
): WhatsAppReceiptState {
  switch (receipt.status) {
    case "sent":
      return {
        ...previous,
        sentAt: earliest(previous.sentAt, receipt.timestamp),
      };
    case "delivered":
      return {
        ...previous,
        deliveredAt: earliest(previous.deliveredAt, receipt.timestamp),
      };
    case "read":
      return {
        ...previous,
        readAt: earliest(previous.readAt, receipt.timestamp),
      };
    case "failed": {
      if (previous.failedAt !== null && previous.failedAt < receipt.timestamp)
        return { ...previous };
      // Deterministic tie-breaking for the same timestamp and different codes.
      const codes =
        previous.failedAt === receipt.timestamp
          ? [previous.failureCode, receipt.failureCode]
              .filter((code): code is string => code !== null)
              .sort()
          : [receipt.failureCode];
      return {
        ...previous,
        failedAt: receipt.timestamp,
        failureCode: codes[0] ?? null,
      };
    }
  }
}

export function projectWhatsAppStatus(
  outcome: WhatsAppOutcome,
  receipts: Readonly<WhatsAppReceiptState>,
) {
  if (receipts.readAt !== null) return "read";
  if (receipts.deliveredAt !== null) return "delivered";
  if (receipts.failedAt !== null) return "failed";
  if (receipts.sentAt !== null) return "sent";
  return outcome;
}
