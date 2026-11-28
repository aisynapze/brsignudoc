import assert from "node:assert/strict";
import { test } from "node:test";

import {
  buildWhatsAppTemplateRequest,
  sendWhatsAppSigningInvitation,
  type WhatsAppTransportConfig,
} from "./whatsapp.ts";

const config: WhatsAppTransportConfig = {
  wabaId: "123",
  phoneNumberId: "456",
  graphVersion: "v27.0",
  accessToken: "synthetic_test_only",
  appUrl: "https://sign.example.test",
  inviteTemplate: "fixture_sign",
  approvalTemplate: "fixture_approve",
};
const invitation = {
  to: "+55 16 91234-5678",
  role: "signer" as const,
  senderName: "Empresa Ágil",
  signingUrl: "https://sign.example.test/sign/opaque-fixture-token-012345",
};

test("the template contains the opaque current link suffix, no sensitive document fields", () => {
  const payload = buildWhatsAppTemplateRequest(config, invitation);
  assert.deepEqual(payload, {
    messaging_product: "whatsapp",
    to: "5516912345678",
    type: "template",
    template: {
      name: "fixture_sign",
      language: { code: "pt_BR" },
      components: [
        { type: "body", parameters: [{ type: "text", text: "Empresa Ágil" }] },
        {
          type: "button",
          sub_type: "url",
          index: "0",
          parameters: [{ type: "text", text: "opaque-fixture-token-012345" }],
        },
      ],
    },
  });
  assert.equal(
    buildWhatsAppTemplateRequest(config, { ...invitation, role: "approver" })
      .template.name,
    "fixture_approve",
  );
  for (const signingUrl of [
    "https://evil.example/sign/opaque-fixture-token-012345",
    "http://sign.example.test/sign/opaque-fixture-token-012345",
    "https://sign.example.test/other/opaque-fixture-token-012345",
    "https://sign.example.test/sign/opaque-fixture-token-012345?extra=1",
    "https://sign.example.test/sign/opaque-fixture-token-012345%2fextra",
  ]) {
    assert.throws(() =>
      buildWhatsAppTemplateRequest(config, { ...invitation, signingUrl }),
    );
  }
});

test("success means acceptance, never delivery; the request is pinned to Graph", async () => {
  let calls = 0;
  const fakeFetch: typeof fetch = async (url, init) => {
    calls++;
    assert.equal(url, "https://graph.facebook.com/v27.0/456/messages");
    assert.equal(init?.redirect, "error");
    assert.equal(init?.method, "POST");
    assert.equal(
      new Headers(init?.headers).get("authorization"),
      "Bearer synthetic_test_only",
    );
    assert.deepEqual(
      JSON.parse(String(init?.body)),
      buildWhatsAppTemplateRequest(config, invitation),
    );
    return Response.json({
      messaging_product: "whatsapp",
      messages: [{ id: "wamid.synthetic_accepted" }],
    });
  };
  assert.deepEqual(
    await sendWhatsAppSigningInvitation(config, invitation, fakeFetch),
    { outcome: "accepted", messageId: "wamid.synthetic_accepted" },
  );
  assert.equal(calls, 1);
});

test("explicit rejection fails; ambiguous responses stay unknown, with no automatic retries", async () => {
  for (const code of [400, 401, 403, 429, 500, 503]) {
    let calls = 0;
    const fakeFetch: typeof fetch = async () => {
      calls++;
      return Response.json(
        { error: "sensitive provider response must not escape" },
        { status: code },
      );
    };
    const result = await sendWhatsAppSigningInvitation(
      config,
      invitation,
      fakeFetch,
    );
    assert.deepEqual(result, {
      outcome: code < 500 ? "failed" : "unknown",
      reasonCode: `http_${code}`,
    });
    assert.equal(calls, 1);
  }
  for (const response of [
    Response.json({ messages: [{ id: "not-valid" }] }),
    new Response("x".repeat(65537)),
    new Response("malformed"),
  ]) {
    assert.deepEqual(
      await sendWhatsAppSigningInvitation(
        config,
        invitation,
        async () => response,
      ),
      { outcome: "unknown", reasonCode: "malformed_success" },
    );
  }
  const throwing: typeof fetch = async () => {
    throw new Error("private token in transport error");
  };
  assert.deepEqual(
    await sendWhatsAppSigningInvitation(config, invitation, throwing),
    { outcome: "unknown", reasonCode: "transport_ambiguous" },
  );
  const noCall: typeof fetch = async () => {
    assert.fail("invalid request reached network");
  };
  assert.deepEqual(
    await sendWhatsAppSigningInvitation(
      { ...config, approvalTemplate: undefined },
      { ...invitation, role: "approver" },
      noCall,
    ),
    { outcome: "failed", reasonCode: "invalid_configuration_or_input" },
  );
});
