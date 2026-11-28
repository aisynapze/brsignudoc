import assert from "node:assert/strict";
import { test } from "node:test";

import { HOSTED_BRANDING } from "../branding.ts";
import { buildSigningInvitationEmail } from "./signing-invitation-email.ts";

const input = {
  branding: {
    ...HOSTED_BRANDING,
    hosted: false,
    termsUrl: null,
    privacyUrl: null,
    contactUrl: null,
    logoUrl: null,
  },
  envelopeTitle: "Contrato <Teste>",
  senderName: "Empresa & Cia",
  signerName: "Maria <Silva>",
  signerEmail: "maria@example.test",
  signingUrl: "https://example.test/sign/fixture",
  expiresAt: Date.UTC(2026, 10, 30, 12) / 1000,
};

test("Brazilian invitation preserves role, recipient, link and HTML escaping", () => {
  for (const role of ["signer", "approver"] as const) {
    const email = buildSigningInvitationEmail({ ...input, role });
    assert.equal(email.template, "signing_invitation");
    assert.equal(email.to, input.signerEmail);
    assert.ok(email.textBody.includes(input.signingUrl));
    assert.match(email.textBody, /Esta solicitação expira em .* UTC/);
    assert.match(
      email.subject,
      role === "approver"
        ? /solicitou sua aprovação/
        : /solicitou sua assinatura/,
    );
    assert.match(email.htmlBody ?? "", /Empresa &amp; Cia/);
    assert.doesNotMatch(email.htmlBody ?? "", /<Silva>|<Teste>/);
    assert.match(
      email.htmlBody ?? "",
      role === "approver"
        ? /Revisar e aprovar ou rejeitar o documento/
        : /Revisar e assinar o documento/,
    );
  }
});
