import { expect, test } from "@playwright/test";
import { signInAsAdministrator } from "./support/admin-session";
import { writeSamplePdf } from "./support/sample-pdf";

test("dashboard deletion requires explicit confirmation and affects only selected drafts", async ({
  page,
}, testInfo) => {
  await signInAsAdministrator(page);
  const pdfPath = await writeSamplePdf(
    testInfo.outputPath("dashboard-bulk.pdf"),
  );
  const title = "Rascunho seleção " + Date.now();
  for (const suffix of ["A", "B", "C"]) {
    await page.goto("/envelopes/new");
    await page.getByLabel("Título do envelope").fill(title + " " + suffix);
    await page.getByLabel("Enviar PDF").setInputFiles(pdfPath);
    await page.getByRole("button", { name: "Avançar →" }).click();
    await expect(page).toHaveURL(/\/signers$/);
  }
  await page.goto("/dashboard");
  await page.getByRole("button", { name: "Selecionar documentos" }).click();
  await page
    .getByRole("checkbox", { name: "Selecionar " + title + " A", exact: true })
    .check();
  await page
    .getByRole("checkbox", { name: "Selecionar " + title + " B", exact: true })
    .check();
  const action = page.getByRole("button", {
    name: "Excluir rascunhos (2)",
    exact: true,
  });
  await action.click();
  const dialog = page.getByRole("dialog", {
    name: "Excluir rascunhos selecionados?",
  });
  await dialog.getByRole("button", { name: "Cancelar", exact: true }).click();
  await expect(
    page.getByRole("heading", { name: title + " A", exact: true }),
  ).toBeVisible();
  await action.click();
  await dialog.getByRole("button", { name: "Confirmar exclusão" }).click();
  await expect(
    page.getByRole("heading", { name: title + " A", exact: true }),
  ).toHaveCount(0);
  await expect(
    page.getByRole("heading", { name: title + " B", exact: true }),
  ).toHaveCount(0);
  await expect(
    page.getByRole("heading", { name: title + " C", exact: true }),
  ).toBeVisible();
});
