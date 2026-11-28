import { expect, test } from "@playwright/test";

import { signInAsAdministrator } from "./support/admin-session";
import { extractLink, waitForEmail } from "./support/outbox";
import { writeSamplePdf } from "./support/sample-pdf";

// Runs after signing-flow.spec.ts, which sets up the install and its
// administrator.

const SIGNER_EMAIL = "fern.focus@example.com";

test("closing the signature dialog puts focus back on the field that opened it", async ({
  browser,
  page,
}, testInfo) => {
  await test.step("the sender sends a signature field", async () => {
    await signInAsAdministrator(page);

    const pdfPath = await writeSamplePdf(testInfo.outputPath("focus.pdf"));

    await page.goto("/envelopes/new");
    await page.getByLabel("Título do envelope").fill("Keyboard focus");
    await page.getByLabel("Enviar PDF").setInputFiles(pdfPath);
    await page.getByRole("button", { name: "Avançar →" }).click();
    await expect(page).toHaveURL(/\/envelopes\/[^/]+\/signers$/);

    await page.getByLabel("Nome do signatário 1").fill("Fern Focus");
    await page.getByLabel("E-mail do signatário 1").fill(SIGNER_EMAIL);
    await page.getByRole("button", { name: "Avançar →" }).click();
    await expect(page).toHaveURL(/\/prepare$/);

    const placementTarget = page.getByLabel("Inserir Assinatura na página 1");

    await page.getByRole("button", { exact: true, name: "Assinatura" }).click();

    const box = await placementTarget.boundingBox();

    await placementTarget.click({
      position: { x: box!.width * 0.3, y: box!.height * 0.6 },
    });
    await expect(page.getByRole("status")).toHaveText("Salvo");
    await page.getByRole("button", { name: "Avançar →" }).click();
    await expect(page).toHaveURL(/\/review$/);
    await page.getByRole("button", { name: "Enviar envelope" }).click();

    const confirmation = page.getByRole("dialog", {
      name: "Enviar este envelope?",
    });

    await confirmation.getByRole("checkbox").check();
    await confirmation.getByRole("button", { name: "Enviar agora" }).click();
    await expect(page).toHaveURL(/\/envelopes\/[^/]+$/);
  });

  await test.step("Escape and Apply both return focus to the field", async () => {
    const invitation = await waitForEmail({
      template: "signing_invitation",
      to: SIGNER_EMAIL,
    });
    const signerContext = await browser.newContext({
      viewport: { height: 844, width: 390 },
    });
    const signerPage = await signerContext.newPage();

    await signerPage.goto(extractLink(invitation.text, "/sign/"));

    const consent = signerPage.getByRole("dialog", {
      name: "Antes de assinar",
    });

    await consent
      .getByRole("checkbox", {
        name: "Concordo com o uso de documentos e assinaturas eletrônicas",
      })
      .check();
    await consent
      .getByRole("button", { name: "Concordar e continuar" })
      .click();
    await expect(consent).toBeHidden();

    const field = signerPage.getByRole("button", {
      exact: true,
      name: "Assinatura",
    });
    const dialog = signerPage.getByRole("dialog", {
      name: "Adicionar assinatura",
    });

    // Mobile navigation should focus the field without opening its dialog
    // or entering any answer. Keep the existing focus assertions below.
    const nextField = signerPage.getByRole("button", {
      name: "Próximo campo",
      exact: true,
    });
    await expect(nextField).toBeVisible();
    await nextField.click();
    await expect(field).toBeFocused();
    await expect(dialog).toBeHidden();

    await field.focus();
    await expect(field).toBeFocused();
    await signerPage.keyboard.press("Enter");
    await expect(dialog).toBeVisible();
    await signerPage.keyboard.press("Escape");
    await expect(dialog).toBeHidden();
    await expect(field).toBeFocused();

    // The next Tab carries on from the field, not from the top of the page.
    await signerPage.keyboard.press("Tab");
    expect(
      await signerPage.evaluate(
        () => document.activeElement?.closest("header") === null,
      ),
    ).toBe(true);

    await field.focus();
    await signerPage.keyboard.press("Enter");
    await dialog.getByRole("button", { name: "Aplicar assinatura" }).click();
    await expect(dialog).toBeHidden();
    await expect(field).toBeFocused();

    const finish = signerPage.getByRole("button", {
      name: "Finalizar",
      exact: true,
    });
    await signerPage
      .getByRole("button", { name: "Ir para finalizar", exact: true })
      .click();
    await expect(finish).toBeFocused();
    await expect(signerPage.getByRole("dialog")).toBeHidden();

    await signerContext.close();
  });
});
