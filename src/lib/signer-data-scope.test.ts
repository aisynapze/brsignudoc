import assert from "node:assert/strict";
import test from "node:test";
import {
  scopeSignerAuditEvent,
  scopeWebhookParticipant,
} from "./signer-data-scope.ts";

test("reused signer ID does not expose the previous recipient or sender", () => {
  const correction = {
    envelopeId: "env",
    event: "signer_corrected",
    actorType: "sender",
    actorEmail: "owner@example.test",
    ipAddress: "192.0.2.1",
    userAgent: "owner agent",
    createdAt: 123,
    metadata: {
      signerId: "reused",
      previousEmail: "old@example.test",
      previousName: "Old",
      signerEmail: "new@example.test",
      signerName: "New",
    },
  };
  const old = scopeSignerAuditEvent(correction, "old@example.test");
  const next = scopeSignerAuditEvent(correction, "new@example.test");
  assert.deepEqual(old?.metadata, {
    previousEmail: "old@example.test",
    previousName: "Old",
  });
  assert.deepEqual(next?.metadata, {
    signerEmail: "new@example.test",
    signerName: "New",
  });
  assert.equal(next?.actorEmail, null);
  assert.equal(next?.ipAddress, null);
  assert.equal(scopeSignerAuditEvent(correction, "other@example.test"), null);
  assert.equal(
    scopeSignerAuditEvent(
      {
        ...correction,
        event: "viewed",
        actorType: "signer",
        actorEmail: "old@example.test",
        metadata: { signerId: "reused" },
      },
      "new@example.test",
    ),
    null,
  );
});
test("own consent evidence is retained, arbitrary operational metadata is not", () => {
  const row = {
    event: "consented",
    actorType: "signer",
    actorEmail: "signer@example.test",
    metadata: {
      signerEmail: "signer@example.test",
      disclosureVersion: "v1",
      statement: "Aceito",
      otherEmail: "other@example.test",
      token: "secret",
    },
  };
  const scoped = scopeSignerAuditEvent(row, "SIGNER@example.test");
  assert.deepEqual(scoped?.metadata, {
    signerEmail: "signer@example.test",
    disclosureVersion: "v1",
    statement: "Aceito",
  });
  assert.equal(
    scopeSignerAuditEvent(
      { ...row, metadata: { signerEmail: "other@example.test" } },
      "signer@example.test",
    ),
    null,
  );
});

test("webhook participant export admits only known scalar fields", () => {
  assert.deepEqual(
    scopeWebhookParticipant({
      email: "signer@example.test",
      name: "Signer",
      status: "signed",
      signedAt: "2026-11-27T00:00:00Z",
      declineReason: null,
      token: "secret",
      metadata: { otherEmail: "other@example.test" },
      ref: { embeddedSecret: "secret" },
    }),
    {
      email: "signer@example.test",
      name: "Signer",
      status: "signed",
      signedAt: "2026-11-27T00:00:00Z",
      declineReason: null,
    },
  );
});
