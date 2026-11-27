import { expect, test } from "@playwright/test";

test("verification distinguishes a hash match from ICP-Brasil validation", async ({ page }) => {
  await page.route("**/api/verify", async (route) => {
    expect(route.request().postDataJSON()).toEqual({
      sha256: "e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855",
    });
    await route.fulfill({
      json: {
        match: true,
        envelopeDeleted: false,
        envelopeId: "synthetic-envelope",
        fileKind: "signed-document",
        finishedAt: null,
        signerCount: 1,
        approverCount: 0,
        status: "completed",
        title: "Documento de teste",
      },
    });
  });
  await page.goto("/verify");
  await page.getByLabel("PDF para conferência").setInputFiles({
    name: "fixture.pdf",
    mimeType: "application/pdf",
    buffer: Buffer.alloc(0),
  });
  await expect(page.getByRole("status")).toContainText("O SHA-256 corresponde");
  await expect(page.getByRole("status")).toContainText("não valida assinaturas digitais");
  await expect(page.getByRole("link", { name: "Acessar VALIDAR (ITI)" })).toHaveAttribute(
    "href", "https://validar.iti.gov.br/",
  );
  await expect(page.getByText("Nenhum arquivo é enviado automaticamente ao ITI.", { exact: false })).toBeVisible();
});

test("public contact and accessibility pages disclose limitations without claiming certification", async ({ page }) => {
  await page.goto("/accessibility");
  await expect(page.getByRole("heading", { name: "Acessibilidade", exact: true })).toBeVisible();
  await expect(page.getByText("Não declaramos conformidade", { exact: false })).toBeVisible();
  await page.getByRole("link", { name: "página de contato" }).click();
  await expect(page.getByRole("heading", { name: "Contato", exact: true })).toBeVisible();
});
