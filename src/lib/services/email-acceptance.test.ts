import assert from "node:assert/strict";
import { test } from "node:test";
import {
  sendAcceptedEmail,
  type EmailDeliveryResult,
  type EmailService,
  type TransactionalEmailMessage,
} from "./email.ts";

const message: TransactionalEmailMessage = {
  to: "recipient@example.test",
  subject: "Fixture",
  template: "signing_invitation",
  textBody: "Synthetic",
};
const service = (result: EmailDeliveryResult): EmailService => ({
  async send() {
    return result;
  },
  async sendBatch() {
    throw new Error("Unexpected batch");
  },
});

test("primary email requires recipient-specific acceptance, not resolved transport", async () => {
  const accepted = {
    accepted: ["RECIPIENT@example.test"],
    rejected: [],
    messageId: "fixture",
  };
  assert.deepEqual(
    await sendAcceptedEmail(service(accepted), message),
    accepted,
  );
  for (const result of [
    { accepted: [], rejected: [] },
    { accepted: ["other@example.test"], rejected: [] },
    { accepted: [], rejected: [message.to] },
    { accepted: [message.to], rejected: [message.to] },
  ])
    await assert.rejects(
      sendAcceptedEmail(service(result), message),
      /não aceitou/,
    );
});
