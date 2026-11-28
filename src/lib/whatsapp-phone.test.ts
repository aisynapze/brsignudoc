import assert from "node:assert/strict";
import { test } from "node:test";
import {
  changeWhatsAppPermission,
  maskBrazilianWhatsAppPhone,
  normalizeBrazilianWhatsAppPhone,
} from "./whatsapp-phone.ts";

test("Brazilian mobile syntax requires explicit country and plausible DDD", () => {
  assert.equal(
    normalizeBrazilianWhatsAppPhone("+55 (16) 91234-5678"),
    "+5516912345678",
  );
  assert.equal(
    maskBrazilianWhatsAppPhone("+5516912345678"),
    "+55 •• •••••-5678",
  );
  for (const value of [
    "16912345678",
    "+55 00 912345678",
    "+55 16 12345678",
    "+1 555 1234",
    "+55 16 91234-5678 ext 1",
  ]) {
    assert.equal(normalizeBrazilianWhatsAppPhone(value), null);
  }
});

test("permission is explicit, omitted fields preserve it, changed number clears it", () => {
  const empty = { phone: null, optedInAt: null, source: null };
  const phone = changeWhatsAppPermission(
    empty,
    { phone: "+55 16 91234-5678" },
    100,
  );
  assert.equal(phone.optedInAt, null);
  const allowed = changeWhatsAppPermission(phone, { confirmed: true }, 101);
  assert.equal(allowed.optedInAt, 101);
  assert.equal(allowed.source, "sender_attestation");
  assert.deepEqual(changeWhatsAppPermission(allowed, {}, 102), allowed);
  assert.equal(
    changeWhatsAppPermission(allowed, { phone: "+55 16 99876-5432" }, 102)
      .optedInAt,
    null,
  );
  assert.equal(
    changeWhatsAppPermission(allowed, { confirmed: false }, 102).optedInAt,
    null,
  );
  assert.throws(() =>
    changeWhatsAppPermission(empty, { confirmed: true }, 103),
  );
});
