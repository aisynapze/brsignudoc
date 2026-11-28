// Native Node ESM boundary for server-only modules used by Playwright.
// No application endpoint, provider network traffic or production database.
import { readFileSync } from "node:fs";
import pg from "pg";
import { createStorageService } from "../../src/lib/services/storage.ts";
import {
  beginWhatsAppAttempt,
  finishWhatsAppAttempt,
} from "../../src/lib/whatsapp-invites.ts";
import { createWhatsAppWebhookHandlers } from "../../src/lib/whatsapp-webhook.ts";

const connectionString = process.env.E2E_DATABASE_URL;
if (
  !connectionString ||
  !new URL(connectionString).pathname.toLowerCase().includes("e2e")
) {
  throw new Error("Disposable test database required");
}
const input = JSON.parse(readFileSync(0, "utf8"));
const db = new pg.Pool({ connectionString });
try {
  let result;
  switch (input.operation) {
    case "store":
      if (!process.env.E2E_FIXTURE_STORAGE_DIR)
        throw new Error("Fixture storage directory required");
      await createStorageService({
        env: {
          STORAGE_DRIVER: "local",
          STORAGE_LOCAL_DIR: process.env.E2E_FIXTURE_STORAGE_DIR,
        },
      }).putObject({
        body: Buffer.from(input.bytes, "base64"),
        key: input.key,
        contentType: "application/pdf",
      });
      result = true;
      break;
    case "begin":
      result = await beginWhatsAppAttempt(input.data, db, input.now);
      break;
    case "finish":
      await finishWhatsAppAttempt(
        input.account,
        input.attempt,
        input.result,
        db,
        input.now,
      );
      result = true;
      break;
    case "callback": {
      const handlers = createWhatsAppWebhookHandlers(input.config, db);
      const response = await handlers.POST(
        new Request("https://example.test/webhook", {
          method: "POST",
          body: input.raw,
          headers: { "x-hub-signature-256": input.signature },
        }),
      );
      result = response.status;
      break;
    }
    default:
      throw new Error("Unknown fixture operation");
  }
  process.stdout.write(JSON.stringify(result));
} finally {
  await db.end();
}
