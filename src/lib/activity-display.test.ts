import assert from "node:assert/strict";
import { test } from "node:test";
import { activityDay, activitySentence } from "./activity-display.ts";
import type { ActivityItem } from "./activity.ts";

const item: ActivityItem = {
  actorName: "Riley",
  actorEmail: "riley@example.test",
  at: 1_800_000_000,
  automatic: false,
  envelopeId: "env-1",
  envelopeStatus: "sent",
  envelopeTitle: "Contrato",
  id: "evt-1",
  kind: "signed",
  reason: null,
};

test("activity wording distinguishes approvals from signatures", () => {
  assert.equal(activitySentence(item), "Riley assinou Contrato");
  assert.equal(
    activitySentence({ ...item, kind: "approved" }),
    "Riley aprovou Contrato",
  );
  assert.equal(
    activitySentence({ ...item, kind: "rejected" }),
    "Riley rejeitou Contrato",
  );
  assert.equal(
    activitySentence({ ...item, kind: "reminded", automatic: true }),
    "Lembrete automático para Riley sobre Contrato",
  );
});

test("send and completion wording does not invent a recipient or claim everybody signed", () => {
  assert.equal(
    activitySentence({
      ...item,
      kind: "sent",
      actorName: null,
      actorEmail: null,
    }),
    "Contrato foi enviado",
  );
  assert.equal(
    activitySentence({ ...item, kind: "completed" }),
    "Contrato foi concluído",
  );
});

test("activity groups by the viewer's calendar day rather than server UTC", () => {
  const at = Date.UTC(2026, 10, 27, 1, 0, 0) / 1000;
  assert.equal(activityDay(at, "UTC"), "2026-11-27");
  assert.equal(activityDay(at, "America/Sao_Paulo"), "2026-11-26");
});
