import assert from "node:assert/strict";
import { test } from "node:test";
import {
  describeCopyRecipientDelivery,
  describeDeadlineDialogNote,
} from "./envelope-detail-copy.ts";
test("terminal copy status and embedded deadline copy are truthful", () => {
  assert.match(
    describeCopyRecipientDelivery("declined"),
    /Nenhuma cópia.*recusado/,
  );
  assert.match(
    describeCopyRecipientDelivery("voided"),
    /Nenhuma cópia.*cancelado/,
  );
  assert.match(
    describeCopyRecipientDelivery("completed"),
    /entrega por e-mail não é confirmada/,
  );
  assert.match(
    describeDeadlineDialogNote({ delivery: "embedded", expired: true }),
    /permanecem inválidos/,
  );
  assert.match(
    describeDeadlineDialogNote({ delivery: "email", expired: true }),
    /voltará a funcionar/,
  );
});
