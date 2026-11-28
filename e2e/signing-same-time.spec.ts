import { expect, type Browser, test } from "@playwright/test";

import { signInAsAdministrator } from "./support/admin-session";
import { extractLink, waitForEmail } from "./support/outbox";
import { writeSamplePdf } from "./support/sample-pdf";

// Runs after signing-flow.spec.ts, which sets up the install and its
// administrator.

const SIGNERS = [
  { email: "avery.together@example.com", name: "Avery Together" },
  { email: "blake.together@example.com", name: "Blake Together" },
  { email: "casey.after@example.com", name: "Casey After" },
] as const;

/** Opens a signer's invitation, applies their signature and finishes. */
async function signFromInvitation(browser: Browser, email: string) {
  const invitation = await waitForEmail({
    template: "signing_invitation",
    to: email,
  });
  const context = await browser.newContext({
    viewport: { height: 900, width: 1440 },
  });
  const signerPage = await context.newPage();

  await signerPage.goto(extractLink(invitation.text, "/sign/"));

  const consent = signerPage.getByRole("dialog", { name: "Antes de assinar" });

  await consent
    .getByRole("checkbox", {
      name: "Concordo com o uso de documentos e assinaturas eletrônicas",
    })
    .check();
  await consent.getByRole("button", { name: "Concordar e continuar" }).click();
  await expect(consent).toBeHidden();
  await signerPage
    .getByRole("button", { exact: true, name: "Assinatura" })
    .click();
  await signerPage
    .getByRole("dialog", { name: "Adicionar assinatura" })
    .getByRole("button", { name: "Aplicar assinatura" })
    .click();
  await signerPage.getByRole("button", { name: "Finalizar" }).click();
  await signerPage
    .getByRole("dialog", { name: "Finalizar assinatura?" })
    .getByRole("button", { name: "Finalizar assinatura" })
    .click();
  await expect(signerPage).toHaveURL(/\/sign\/[^/]+\/done/);
  await context.close();
}

async function waitForNoEmail(input: { template: string; to: string }) {
  await expect(waitForEmail(input, 1_500)).rejects.toThrow(/No "/);
}

test("two signers of one step sign in any order, then the next step is invited", async ({
  browser,
  page,
}, testInfo) => {
  await test.step("the sender puts the first two signers in one step", async () => {
    await signInAsAdministrator(page);

    const pdfPath = await writeSamplePdf(testInfo.outputPath("together.pdf"));

    await page.goto("/envelopes/new");
    await page
      .getByLabel("Título do envelope")
      .fill("Signing at the same time");
    await page.getByLabel("Enviar PDF").setInputFiles(pdfPath);
    await page.getByRole("button", { name: "Avançar →" }).click();
    await expect(page).toHaveURL(/\/envelopes\/[^/]+\/signers$/);

    for (const [index, signer] of SIGNERS.entries()) {
      if (index > 0) {
        await page
          .getByRole("button", { name: "+ Adicionar signatário" })
          .click();
      }

      await page
        .getByLabel(`Nome do signatário ${String(index + 1)}`)
        .fill(signer.name);
      await page
        .getByLabel(`E-mail do signatário ${String(index + 1)}`)
        .fill(signer.email);
    }

    await page
      .getByRole("checkbox", { name: "Assinar junto com o signatário 1" })
      .check();
    await expect(
      page.getByRole("checkbox", { name: "Assinar junto com o signatário 2" }),
    ).not.toBeChecked();
    await page.getByRole("button", { name: "Avançar →" }).click();
    await expect(page).toHaveURL(/\/prepare$/);

    const placementTarget = page.getByLabel("Inserir Assinatura na página 1");

    for (const [index, signer] of SIGNERS.entries()) {
      await page
        .getByRole("button", {
          name: new RegExp(`${signer.name} \\d+ campos? inseridos?`),
        })
        .click();
      await page
        .getByRole("button", { exact: true, name: "Assinatura" })
        .click();

      const box = await placementTarget.boundingBox();

      await placementTarget.click({
        position: {
          x: box!.width * 0.3,
          y: box!.height * (0.2 + index * 0.25),
        },
      });
      await expect(page.getByRole("status")).toHaveText("Salvo");
    }

    await page.getByRole("button", { name: "Avançar →" }).click();
    await expect(page).toHaveURL(/\/review$/);
    await expect(
      page.getByText("todos da etapa 1 recebem um e-mail", { exact: false }),
    ).toBeVisible();
    await page.getByRole("button", { name: "Enviar envelope" }).click();

    const confirmation = page.getByRole("dialog", {
      name: "Enviar este envelope?",
    });

    await expect(confirmation).toContainText(
      "Avery Together e Blake Together receberão a notificação imediatamente para assinar ao mesmo tempo.",
    );
    await confirmation.getByRole("checkbox").check();
    await confirmation.getByRole("button", { name: "Enviar agora" }).click();
    await expect(page).toHaveURL(/\/envelopes\/[^/]+$/);
  });

  await test.step("both of the first step are invited, the third is not yet", async () => {
    await waitForEmail({
      template: "signing_invitation",
      to: SIGNERS[0].email,
    });
    await waitForEmail({
      template: "signing_invitation",
      to: SIGNERS[1].email,
    });
    await waitForNoEmail({
      template: "signing_invitation",
      to: SIGNERS[2].email,
    });
  });

  await test.step("the second signer signs first; the third still waits", async () => {
    await signFromInvitation(browser, SIGNERS[1].email);
    await waitForNoEmail({
      template: "signing_invitation",
      to: SIGNERS[2].email,
    });
  });

  await test.step("once the first signs too, the third is invited and finishes it", async () => {
    await signFromInvitation(browser, SIGNERS[0].email);
    await signFromInvitation(browser, SIGNERS[2].email);
    await waitForEmail({
      template: "completion_notification",
      to: SIGNERS[2].email,
    });
  });
});
