import { expect, test } from "@playwright/test";

import { signInAsAdministrator } from "./support/admin-session";
import { extractLink, waitForEmail } from "./support/outbox";
import { writeSamplePdf } from "./support/sample-pdf";

// Runs after signing-flow.spec.ts, which sets up the install and its
// administrator.

const SIGNER_EMAIL = "reese.reload@example.com";
const ANSWER = "One answer before refresh";

test("a signer is asked before a reload throws away what they entered", async ({
  browser,
  page,
}, testInfo) => {
  await test.step("the sender sends a signature and a text field", async () => {
    await signInAsAdministrator(page);

    const pdfPath = await writeSamplePdf(testInfo.outputPath("reload.pdf"));

    await page.goto("/envelopes/new");
    await page.getByLabel("Título do envelope").fill("Reload before finishing");
    await page.getByLabel("Enviar PDF").setInputFiles(pdfPath);
    await page.getByRole("button", { name: "Avançar →" }).click();
    await expect(page).toHaveURL(/\/envelopes\/[^/]+\/signers$/);

    await page.getByLabel("Nome do signatário 1").fill("Reese Reload");
    await page.getByLabel("E-mail do signatário 1").fill(SIGNER_EMAIL);
    await page.getByRole("button", { name: "Avançar →" }).click();
    await expect(page).toHaveURL(/\/prepare$/);

    const placementTarget = page.getByLabel("Inserir Assinatura na página 1");

    await page.getByRole("button", { exact: true, name: "Assinatura" }).click();

    const box = await placementTarget.boundingBox();

    await placementTarget.click({
      position: { x: box!.width * 0.3, y: box!.height * 0.6 },
    });
    await page.getByRole("button", { exact: true, name: "Texto" }).click();
    await page.getByLabel("Inserir Texto na página 1").click({
      position: { x: box!.width * 0.3, y: box!.height * 0.3 },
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

  await test.step("the signer fills both in, tries to reload, and stays", async () => {
    const invitation = await waitForEmail({
      template: "signing_invitation",
      to: SIGNER_EMAIL,
    });
    const signerContext = await browser.newContext({
      viewport: { height: 900, width: 1440 },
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
    await signerPage
      .getByRole("button", { exact: true, name: "Assinatura" })
      .click();
    await signerPage
      .getByRole("dialog", { name: "Adicionar assinatura" })
      .getByRole("button", { name: "Aplicar assinatura" })
      .click();
    await signerPage.getByLabel("Digite o texto").fill(ANSWER);

    const finish = signerPage.getByRole("button", { name: "Finalizar" });

    await expect(finish).toBeEnabled();

    // The browser asks before leaving; the signer chooses to stay. The
    // question blocks the page, so it is answered as soon as it comes.
    const dialogTypes: string[] = [];

    signerPage.once("dialog", (dialog) => {
      dialogTypes.push(dialog.type());
      void dialog.dismiss();
    });
    await signerPage.evaluate(() => {
      window.location.reload();
    });
    await expect.poll(() => dialogTypes).toEqual(["beforeunload"]);

    await expect(signerPage.getByLabel("Digite o texto")).toHaveValue(ANSWER);
    await expect(finish).toBeEnabled();

    // Finishing leaves the page with no question asked.
    await finish.click();
    await signerPage
      .getByRole("dialog", { name: "Finalizar assinatura?" })
      .getByRole("button", { name: "Finalizar assinatura" })
      .click();
    await expect(signerPage).toHaveURL(/\/sign\/[^/]+\/done/);
    await signerContext.close();
  });
});
