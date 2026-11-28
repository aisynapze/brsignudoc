import { expect, test, type Page } from "@playwright/test";
import { mkdir } from "node:fs/promises";
import { createHash } from "node:crypto";
import path from "node:path";
import { signInAsFixtureAdmin } from "./support/fixture-admin";
import { writeSamplePdf } from "./support/sample-pdf";
import { extractLink, waitForEmail } from "./support/outbox";
import { PDFDocument } from "pdf-lib";

// Capture only explicitly selected synthetic fixture screens. No traces,
// outbox, storage, browser URL bar, credentials or raw response bodies.
async function capture(page: Page, name: string) {
  if (process.env.E2E_MVP_SCREENSHOTS !== "1") return;
  try {
    const dir = path.resolve("mvp-screenshots");
    await mkdir(dir, { recursive: true });
    await page.screenshot({
      path: path.join(dir, name + ".png"),
      animations: "disabled",
      timeout: 30000,
    });
    console.log("MVP_SCREENSHOT " + name);
  } catch (error) {
    throw new Error("MVP_SCREENSHOT_FAILED " + name, { cause: error });
  }
}
const navigation = { waitUntil: "domcontentloaded" as const, timeout: 90000 };

// Independent, actual happy path. Capture-only email, disposable PG, no PSC or WhatsApp.
test("MVP: upload PDF, assign signer, save field, send, sign and download evidence", async ({
  page,
  browser,
  baseURL,
}, testInfo) => {
  test.setTimeout(600000);
  page.setDefaultNavigationTimeout(navigation.timeout);
  await signInAsFixtureAdmin(page, baseURL!);
  await expect(
    page.getByRole("heading", { name: "Documentos", exact: true }),
  ).toBeVisible();
  await capture(page, "01-dashboard");
  const title = "MVP contrato " + Date.now();
  const email = "mvp-signer@example.test";
  const pdf = await writeSamplePdf(testInfo.outputPath("mvp.pdf"));
  await page.goto("/envelopes/new");
  await page.getByLabel("Título do envelope").fill(title);
  const upload = page.getByLabel("Enviar PDF");
  await expect(upload).toBeEnabled();
  await upload.setInputFiles(pdf);
  const advance = page.getByRole("button", { name: "Avançar →" });
  await expect(advance).toBeEnabled();
  const created = page.waitForResponse(
    (r) =>
      new URL(r.url()).pathname === "/api/envelopes" &&
      r.request().method() === "POST",
    { timeout: 45000 },
  );
  await capture(page, "02-upload");
  const signerPage = page.waitForURL(
    /\/envelopes\/[^/]+\/signers$/,
    navigation,
  );
  await advance.click();
  expect((await created).status(), "actual PDF upload response").toBe(201);
  await signerPage;
  console.log("MVP_STAGE upload-and-navigation");
  const id = new URL(page.url()).pathname.split("/")[2]!;
  await page.getByLabel("Nome do signatário 1").fill("MVP Signatário");
  await page.getByLabel("E-mail do signatário 1").fill(email);
  await capture(page, "03-recipients");
  const signers = page.waitForResponse(
    (r) =>
      new URL(r.url()).pathname === `/api/envelopes/${id}/signers` &&
      r.request().method() === "PUT",
  );
  // On a cold Next dev server the canvas layout may compile on this first
  // navigation. Observe the actual page response, not an intermediate URL.
  const preparation = page.waitForResponse(
    (r) =>
      new URL(r.url()).pathname === `/envelopes/${id}/prepare` &&
      r.request().isNavigationRequest(),
    { timeout: 90000 },
  );
  await advance.click();
  expect((await signers).status(), "actual signer write").toBe(200);
  const prepared = await preparation;
  expect(prepared.status(), "actual preparation page response").toBe(200);
  await page.waitForURL(/\/prepare$/, navigation);
  await expect(page.locator("[data-pdf-render-state=ready]")).toBeVisible({
    timeout: 60000,
  });
  await page.getByRole("button", { name: "Assinatura", exact: true }).click();
  const target = page.getByLabel("Inserir Assinatura na página 1");
  const box = await target.boundingBox();
  expect(box).not.toBeNull();
  const saved = page.waitForResponse(
    (r) =>
      new URL(r.url()).pathname === `/api/envelopes/${id}/fields` &&
      r.request().method() === "PUT",
  );
  await target.click({
    position: { x: box!.width * 0.3, y: box!.height * 0.6 },
  });
  expect((await saved).status()).toBe(200);
  await expect(page.locator("[data-field-save-state]")).toHaveAttribute(
    "data-field-save-state",
    "saved",
  );
  await capture(page, "04-field-placement");
  console.log("MVP_STAGE fields-saved");
  const review = page.waitForURL(/\/review$/, navigation);
  await advance.click();
  await review;
  const method = page.getByLabel("Tipo de assinatura");
  if (await method.count()) {
    await expect(method).toBeEnabled();
    await method.selectOption("simple");
  }
  await capture(page, "05-review");
  await page
    .getByRole("button", { name: "Enviar envelope", exact: true })
    .click();
  const confirm = page.getByRole("dialog", { name: "Enviar este envelope?" });
  await confirm.getByRole("checkbox").check();
  await capture(page, "06-send-confirmation");
  const sent = page.waitForResponse(
    (r) =>
      new URL(r.url()).pathname === `/api/envelopes/${id}/send` &&
      r.request().method() === "POST",
  );
  const detail = page.waitForURL(
    new RegExp("/envelopes/" + id + "$"),
    navigation,
  );
  await confirm.getByRole("button", { name: "Enviar agora" }).click();
  const sentResponse = await sent;
  expect(sentResponse.status(), "actual send response").toBe(200);
  expect(sentResponse.request().postDataJSON().permittedUseVersion).toBe(
    "2026-11-28-pt-BR",
  );
  await detail;
  // Wait for real hydrated detail, not the route loading skeleton.
  const cancelEnvelope = page.getByRole("button", {
    name: "Cancelar envelope",
    exact: true,
  });
  await expect(cancelEnvelope).toBeVisible();
  await expect(cancelEnvelope).toBeEnabled();
  await capture(page, "07-sent-envelope");
  // Keyboard opening/closing must restore the actual trigger, not body.
  const cancellationDialog = page.getByRole("dialog", {
    name: "Cancelar este envelope?",
  });
  let cancellationRequests = 0;
  const observeCancellation = (request: import("@playwright/test").Request) => {
    if (
      request.method() === "POST" &&
      new URL(request.url()).pathname === `/api/envelopes/${id}/void`
    )
      cancellationRequests++;
  };
  page.on("request", observeCancellation);
  try {
    await cancelEnvelope.focus();
    await expect(cancelEnvelope).toBeFocused();
    await cancelEnvelope.press("Enter");
    await expect(cancellationDialog).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(cancellationDialog).toHaveCount(0);
    await expect(cancelEnvelope).toBeFocused();
    await cancelEnvelope.press("Space");
    await expect(cancellationDialog).toBeVisible();
    await cancellationDialog
      .getByRole("button", { name: "Cancelar", exact: true })
      .click();
    await expect(cancellationDialog).toHaveCount(0);
    await expect(cancelEnvelope).toBeFocused();
    expect(cancellationRequests).toBe(0);
  } finally {
    page.off("request", observeCancellation);
  }
  console.log("MVP_STAGE sent");
  const mail = await waitForEmail({
    template: "signing_invitation",
    to: email,
  });
  const context = await browser.newContext({
    viewport: { width: 390, height: 844 },
  });
  try {
    const signer = await context.newPage();
    signer.setDefaultNavigationTimeout(navigation.timeout);
    await signer.goto(extractLink(mail.text, "/sign/"), navigation);
    const consent = signer.getByRole("dialog", { name: "Antes de assinar" });
    await expect(consent).toBeVisible();
    await expect(
      consent.getByText("Uso de documentos e assinaturas eletrônicas", {
        exact: true,
      }),
    ).toBeVisible();
    await expect(
      consent.getByRole("checkbox", {
        name: "Concordo com o uso de documentos e assinaturas eletrônicas",
      }),
    ).toBeVisible();
    await expect(consent.getByText(/Li as informações acima/)).toBeVisible();
    await capture(signer, "08-mobile-consent");
    await consent.getByRole("checkbox").check();
    const acceptedConsent = signer.waitForResponse(
      (response) =>
        new URL(response.url()).pathname.endsWith("/consent") &&
        response.request().method() === "POST",
    );
    await consent
      .getByRole("button", { name: "Concordar e continuar" })
      .click();
    const consentResponse = await acceptedConsent;
    expect(consentResponse.status()).toBe(200);
    const consentPayload = consentResponse.request().postDataJSON();
    expect(consentPayload.disclosureVersion).toBe("2026-11-28-pt-BR");
    expect(consentPayload.disclosureDigest).toMatch(/^[a-f0-9]{64}$/);
    await expect(consent).toBeHidden();
    await expect(signer.locator("[data-pdf-render-state=ready]")).toBeVisible({
      timeout: 60000,
    });
    await capture(signer, "09-mobile-signing");
    await signer
      .getByRole("button", { name: "Assinatura", exact: true })
      .click();
    const signatureDialog = signer.getByRole("dialog", {
      name: "Adicionar assinatura",
    });
    const typedTab = signatureDialog.getByRole("tab", { name: "Digitar" });
    const drawnTab = signatureDialog.getByRole("tab", { name: "Desenhar" });
    for (const tab of [typedTab, drawnTab]) {
      const panelId = await tab.getAttribute("aria-controls");
      expect(panelId).toBeTruthy();
      await expect(
        signatureDialog.locator(`[id="${panelId}"]`),
      ).toHaveAttribute("role", "tabpanel");
    }
    await drawnTab.click();
    await expect(signatureDialog.getByRole("tabpanel")).toBeVisible();
    await typedTab.click();
    await expect(signatureDialog.getByRole("tabpanel")).toBeVisible();
    await expect(
      signer.getByRole("dialog", { name: "Adicionar assinatura" }),
    ).toBeVisible();
    await expect(
      signer.getByText(
        "Revise sua assinatura eletrônica antes de aplicá-la ao documento.",
        { exact: false },
      ),
    ).toBeVisible();
    await capture(signer, "10-mobile-signature");
    await signer
      .getByRole("dialog", { name: "Adicionar assinatura" })
      .getByRole("button", { name: "Aplicar assinatura" })
      .click();
    await signer
      .getByRole("button", { name: "Finalizar", exact: true })
      .click();
    const done = signer.waitForURL(/\/done(?:\?|$)/, navigation);
    await signer
      .getByRole("dialog", { name: "Finalizar assinatura?" })
      .getByRole("button", { name: "Finalizar assinatura", exact: true })
      .click();
    await done;
    await expect(
      signer.getByRole("heading", { name: "Etapa concluída." }),
    ).toBeVisible();
    await capture(signer, "11-mobile-completed");
    console.log("MVP_STAGE signed");
  } finally {
    await context.close();
  }
  await page.reload(navigation);
  await expect(
    page.getByRole("button", { name: "Baixar PDF assinado", exact: true }),
  ).toBeVisible();
  await capture(page, "12-completed-envelope");
  // Real owner-facing download controls, then validate the returned PDF bytes.
  for (const label of ["Baixar PDF assinado", "Baixar certificado"]) {
    const control = page.getByRole("button", { name: label, exact: true });
    await expect(control).toBeVisible();
    await expect(control).toBeEnabled();
    const download = page.waitForEvent("download", { timeout: 45000 });
    await control.click();
    expect((await download).suggestedFilename()).toMatch(/\.pdf$/i);
  }
  const publicContext = await browser.newContext();
  try {
    for (const type of ["signed", "evidence"]) {
      const response = await page.request.get(
        `/api/envelopes/${id}/download?type=${type}`,
      );
      expect(response.status(), type + " download").toBe(200);
      expect(response.headers()["content-type"]).toContain("application/pdf");
      const bytes = await response.body();
      expect(bytes.subarray(0, 5).toString()).toBe("%PDF-");
      expect((await PDFDocument.load(bytes)).getPageCount()).toBeGreaterThan(0);
      const sha256 = createHash("sha256").update(bytes).digest("hex");
      const match = await publicContext.request.post(
        new URL("/api/verify", baseURL).toString(),
        { data: { sha256 } },
      );
      expect(match.status()).toBe(200);
      expect(await match.json()).toMatchObject({
        match: true,
        envelopeDeleted: false,
        envelopeId: id,
        fileKind: type === "signed" ? "signed-document" : "certificate",
      });
      const changed = createHash("sha256")
        .update(bytes)
        .update("synthetic tamper")
        .digest("hex");
      const mismatch = await publicContext.request.post(
        new URL("/api/verify", baseURL).toString(),
        { data: { sha256: changed } },
      );
      expect(mismatch.status()).toBe(200);
      expect(await mismatch.json()).toEqual({ match: false });
      const denied = await publicContext.request.get(
        new URL(
          `/api/envelopes/${id}/download?type=${type}`,
          baseURL,
        ).toString(),
        { maxRedirects: 0 },
      );
      expect([401, 403, 404]).toContain(denied.status());
    }
  } finally {
    await publicContext.close();
  }
  await page.goto("/dashboard?q=" + encodeURIComponent(title));
  await expect(
    page.getByRole("heading", { name: title, exact: true }),
  ).toBeVisible();
  await expect(
    page.getByLabel("Status: Concluído", { exact: true }),
  ).toBeVisible();
  await capture(page, "13-dashboard-completed");
  console.log("MVP_UPLOAD_TO_SIGNED_PDF_OK");
});
