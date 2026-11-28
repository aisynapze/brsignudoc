import type { DbPool } from "./db/connection.ts";
import {
  readVerifiedWhatsAppReceipts,
  verifyWhatsAppChallenge,
  WhatsAppReceiptError,
  type WhatsAppAccount,
} from "./services/whatsapp-receipts.ts";
import {
  persistWhatsAppReceipts,
  type EarlyReceiptPolicy,
} from "./whatsapp-invites.ts";

export type WhatsAppWebhookConfig = WhatsAppAccount & {
  verifyToken: string;
  appSecret: string;
  earlyReceiptPolicy: EarlyReceiptPolicy;
};

// Route-independent handler allows real raw-body/database contract tests.
// Do not mount in production until D06 and retention policy are approved.
export function createWhatsAppWebhookHandlers(
  config: WhatsAppWebhookConfig | null,
  database: DbPool,
) {
  const response = (status: number, body = "") =>
    new Response(body, {
      status,
      headers: {
        "content-type": "text/plain; charset=utf-8",
        "cache-control": "no-store",
      },
    });
  return {
    GET(request: Request): Response {
      if (!config) return response(503);
      try {
        return response(
          200,
          verifyWhatsAppChallenge(new URL(request.url), config.verifyToken),
        );
      } catch (error) {
        return response(
          error instanceof WhatsAppReceiptError ? error.statusCode : 503,
        );
      }
    },
    async POST(request: Request): Promise<Response> {
      if (!config) return response(503);
      try {
        const receipts = await readVerifiedWhatsAppReceipts(request, config);
        await persistWhatsAppReceipts(
          config,
          receipts,
          config.earlyReceiptPolicy,
          database,
        );
        return response(200);
      } catch (error) {
        // Do not log raw webhook payload, query, tokens or provider error.
        return response(
          error instanceof WhatsAppReceiptError ? error.statusCode : 503,
        );
      }
    },
  };
}
