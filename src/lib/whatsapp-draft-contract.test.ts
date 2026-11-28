import assert from "node:assert/strict";
import { test } from "node:test";
import {
  draftWhatsAppSignerSchema,
  resolveDraftWhatsAppPermission,
} from "./whatsapp-draft-contract.ts";
import {
  configuredWhatsAppRuntime,
  whatsappDraftView,
  whatsappSendProblem,
} from "./whatsapp-runtime.ts";

const empty = { phone: null, optedInAt: null, source: null };
const allowed = {
  phone: "+5516912345678",
  optedInAt: 100,
  source: "sender_attestation" as const,
};
const options = {
  enabled: true,
  eligible: true,
  identityChanged: false,
  now: 200,
};
const edit = {
  whatsappPhone: "+55 16 91234-5678",
  whatsappOptIn: {
    confirmed: true as const,
    source: "sender_attestation" as const,
  },
};
const runtime = {
  transport: {
    wabaId: "123",
    phoneNumberId: "456",
    graphVersion: "v27.0",
    accessToken: "fixture",
    appUrl: "https://sign.example.test",
    inviteTemplate: "fixture_sign",
  },
};

test("draft permission is explicit, preserves omission and clears on identity change", () => {
  assert.deepEqual(resolveDraftWhatsAppPermission(empty, edit, options), {
    ...allowed,
    optedInAt: 200,
  });
  assert.deepEqual(
    resolveDraftWhatsAppPermission(allowed, {}, options),
    allowed,
  );
  assert.deepEqual(
    resolveDraftWhatsAppPermission(
      allowed,
      {},
      { ...options, identityChanged: true },
    ),
    empty,
  );
  assert.deepEqual(
    resolveDraftWhatsAppPermission(
      allowed,
      { whatsappOptIn: null },
      { ...options, enabled: false },
    ),
    empty,
  );
  assert.throws(() =>
    resolveDraftWhatsAppPermission(empty, edit, { ...options, enabled: false }),
  );
  assert.throws(() =>
    resolveDraftWhatsAppPermission(empty, edit, {
      ...options,
      eligible: false,
    }),
  );
  assert.throws(() =>
    resolveDraftWhatsAppPermission(
      empty,
      { ...edit, whatsappPhone: null },
      options,
    ),
  );
  assert.ok(
    !draftWhatsAppSignerSchema.safeParse({
      ...edit,
      whatsappOptIn: { ...edit.whatsappOptIn, optedInAt: 42 },
    }).success,
  );
});

test("send preflight fails closed while disabled; review never includes raw number", () => {
  const rows = [{ id: "signer", role: "signer", ...allowed }];
  assert.equal(configuredWhatsAppRuntime(), null);
  assert.equal(whatsappSendProblem([], null, "email", false), null);
  assert.ok(whatsappSendProblem(rows, null, "email", false));
  assert.ok(whatsappSendProblem(rows, runtime, "embedded", false));
  assert.ok(whatsappSendProblem(rows, runtime, "email", true));
  assert.ok(
    whatsappSendProblem(
      [{ ...rows[0]!, role: "approver" }],
      runtime,
      "email",
      false,
    ),
  );
  assert.equal(whatsappSendProblem(rows, runtime, "email", false), null);
  assert.equal(
    whatsappDraftView(rows, runtime, false).recipients.signer?.phone,
    undefined,
  );
  assert.equal(
    whatsappDraftView(rows, null, true).recipients.signer?.phone,
    undefined,
  );
  assert.equal(
    whatsappDraftView(rows, runtime, true).recipients.signer?.phone,
    allowed.phone,
  );
});
