import { test, expect, type Page } from "@playwright/test";
import { createHash, generateKeyPairSync, verify } from "node:crypto";
import forge from "node-forge";
import { buildExplicitPolicyAttributes } from "../../src/lib/services/signer-cms.ts";
import { localA1StartSchema } from "../../src/lib/local-a1-session-contract.ts";
import {
  localA1CompleteSchema,
  localA1CancelSchema,
} from "../../src/lib/local-a1-contract.ts";

const password = "synthetic-browser-password-never-send";
const filename = "local-private-fixture.p12";
const token = "a".repeat(43),
  base = "/api/signing/" + token + "/local-a1",
  donePath = "/sign/" + token + "/done";
const sessionId = "fixture_session_0123456789";
let bundle: Buffer, certificate: Buffer, attrs: Buffer, publicKey: string;
test.beforeAll(() => {
  const keys = generateKeyPairSync("rsa", {
    modulusLength: 2048,
    privateKeyEncoding: { format: "pem", type: "pkcs8" },
    publicKeyEncoding: { format: "pem", type: "spki" },
  });
  publicKey = keys.publicKey;
  const key = forge.pki.privateKeyFromPem(keys.privateKey);
  const cert = forge.pki.createCertificate();
  cert.publicKey = forge.pki.publicKeyFromPem(publicKey);
  cert.serialNumber = "01";
  cert.validity.notBefore = new Date(Date.now() - 60000);
  cert.validity.notAfter = new Date(Date.now() + 3600000);
  cert.setSubject([{ name: "commonName", value: "Synthetic Browser Fixture" }]);
  cert.setIssuer(cert.subject.attributes);
  cert.sign(key, forge.md.sha256.create());
  certificate = Buffer.from(
    forge.asn1.toDer(forge.pki.certificateToAsn1(cert)).getBytes(),
    "binary",
  );
  bundle = Buffer.from(
    forge.asn1
      .toDer(
        forge.pkcs12.toPkcs12Asn1(key, [cert], password, {
          algorithm: "aes256",
        }),
      )
      .getBytes(),
    "binary",
  );
  attrs = buildExplicitPolicyAttributes({
    certificate,
    contentDigest: createHash("sha256").update("fixture PDF").digest(),
    policy: { oid: "1.3.6.1.4.1.32473.1", sha256: "a".repeat(64) },
  });
});
async function harness(page: Page, mode: "success" | "unknown" = "success") {
  const calls: string[] = [];
  const forbidden: string[] = [];
  const networkBodies: Buffer[] = [];
  page.on("request", (request) => {
    const body = request.postDataBuffer();
    if (body) networkBodies.push(body);
    if (!request.url().startsWith("http://localhost:3191/"))
      forbidden.push("unexpected origin");
    if (request.url().includes(password) || request.url().includes(filename))
      forbidden.push("local secret in URL");
  });
  await page.route("**/api/signing/**/local-a1/*", async (route) => {
    const path = new URL(route.request().url()).pathname;
    const data = route.request().postDataJSON();
    if (path === base + "/start") {
      calls.push("start");
      const parsed = localA1StartSchema.parse(data);
      expect(parsed.certificates).toEqual([certificate.toString("base64")]);
      expect(Object.keys(data).sort()).toEqual(["certificates", "submission"]);
      await route.fulfill({
        json: {
          sessionId,
          signedAttributesDer: attrs.toString("base64"),
          algorithm: "RSASSA-PKCS1-v1_5-SHA256",
          expiresAt: Math.floor(Date.now() / 1000) + 60,
        },
      });
    } else if (path === base + "/complete") {
      calls.push("complete");
      const parsed = localA1CompleteSchema.parse(data);
      expect(parsed.sessionId).toBe(sessionId);
      expect(
        verify(
          "sha256",
          attrs,
          publicKey,
          Buffer.from(parsed.signature, "base64"),
        ),
      ).toBe(true);
      if (mode === "unknown") {
        await route.abort("connectionreset");
        return;
      }
      await route.fulfill({
        json: {
          envelopeId: "fixture",
          redirectPath: donePath,
          submittedAt: Math.floor(Date.now() / 1000),
        },
      });
    } else if (path === base + "/cancel") {
      calls.push("cancel");
      expect(localA1CancelSchema.parse(data).sessionId).toBe(sessionId);
      await route.fulfill({ json: { cancelled: true } });
    } else {
      await route.abort();
      throw new Error("Unexpected A1 request");
    }
  });
  await page.goto("/");
  async function select(secret = password) {
    await page.getByLabel("Arquivo do certificado A1").setInputFiles({
      name: filename,
      mimeType: "application/x-pkcs12",
      buffer: bundle,
    });
    await page.getByLabel("Senha do certificado").fill(secret);
    await page.getByRole("button", { name: "Preparar assinatura" }).click();
  }
  function assertPrivacy() {
    expect(forbidden).toEqual([]);
    for (const body of networkBodies) {
      expect(body.includes(bundle)).toBe(false);
      expect(body.toString().includes(bundle.toString("base64"))).toBe(false);
      expect(body.toString().includes(password)).toBe(false);
      expect(body.toString().includes(filename)).toBe(false);
      expect(body.toString().includes("PRIVATE KEY")).toBe(false);
    }
  }
  return { calls, select, assertPrivacy };
}
test("actual Chromium worker opens PKCS12 locally and requires separate confirmation on a phone viewport", async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  const f = await harness(page);
  await f.select();
  await expect(
    page.getByRole("button", { name: "Confirmar e assinar" }),
  ).toBeVisible();
  expect(f.calls).toEqual(["start"]);
  await expect(page.getByLabel("Senha do certificado")).toHaveCount(0);
  await page.getByRole("button", { name: "Confirmar e assinar" }).click();
  await expect(page.getByText("Conclusão sintética confirmada")).toBeVisible();
  expect(f.calls).toEqual(["start", "complete"]);
  f.assertPrivacy();
  expect(
    await page.evaluate(() => ({
      local: localStorage.length,
      session: sessionStorage.length,
    })),
  ).toEqual({ local: 0, session: 0 });
});
test("wrong password sends nothing; cancellation of known challenge never sends signature", async ({
  page,
}) => {
  const f = await harness(page);
  await f.select("wrong-password-fixture");
  await expect(
    page.getByText(/Não foi possível preparar ou gerar/),
  ).toBeVisible();
  expect(f.calls).toEqual([]);
  await f.select();
  await expect(
    page.getByRole("button", { name: "Confirmar e assinar" }),
  ).toBeVisible();
  await page.getByRole("button", { name: "Cancelar sessão" }).click();
  await expect(page.getByText(/Sessão cancelada/)).toBeVisible();
  await expect.poll(() => f.calls).toEqual(["start", "cancel"]);
  f.assertPrivacy();
});
test("lost completion response requires status reload and refuses duplicate action", async ({
  page,
}) => {
  const f = await harness(page, "unknown");
  await f.select();
  await page.getByRole("button", { name: "Confirmar e assinar" }).click();
  await expect(
    page.getByRole("button", { name: "Reabrir link e verificar resultado" }),
  ).toBeVisible();
  await expect(
    page.getByRole("button", { name: "Confirmar e assinar" }),
  ).toHaveCount(0);
  await expect(
    page.getByRole("button", { name: "Preparar assinatura" }),
  ).toHaveCount(0);
  expect(f.calls).toEqual(["start", "complete"]);
  f.assertPrivacy();
});
