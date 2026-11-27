import assert from "node:assert/strict";
import test from "node:test";

import { describeTwoFactorPanel } from "./two-factor-view.ts";

const input = { productName: "BRSignuDoc", required: true };

test("required password authentication cannot be disabled", () => {
  const view = describeTwoFactorPanel({
    ...input,
    enabled: true,
    hasPassword: true,
  });
  assert.equal(view.canManage, true);
  assert.equal(view.canDisable, false);
  assert.equal(view.statusLabel, "Ativada");
});

test("SSO-only account keeps management with its identity provider", () => {
  const view = describeTwoFactorPanel({
    ...input,
    enabled: false,
    hasPassword: false,
    ssoProviderName: "Acme",
  });
  assert.equal(view.canManage, false);
  assert.equal(view.canDisable, false);
  assert.equal(view.statusLabel, "Gerenciada pelo provedor de identidade");
  assert.match(view.description, /SSO\) \(Acme\)/);
});
