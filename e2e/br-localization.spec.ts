import { expect, test } from "@playwright/test";

for (const viewport of [
  { width: 1440, height: 900 },
  { width: 360, height: 800 },
]) {
  test(`the document language is Brazilian Portuguese at ${viewport.width}px`, async ({
    page,
  }) => {
    await page.setViewportSize(viewport);
    await page.goto("/verify");
    await expect(page.locator("html")).toHaveAttribute("lang", "pt-BR");
    await expect(
      page.getByRole("heading", { name: "Conferir documento" }),
    ).toBeVisible();
    await expect(page.getByLabel("PDF para conferência")).toBeVisible();
  });
}

test("an invalid signing link presents a Portuguese terminal screen", async ({
  page,
}) => {
  await page.goto("/sign/invalid-localization-fixture");
  await expect(page.locator("html")).toHaveAttribute("lang", "pt-BR");
  await expect(
    page.getByRole("heading", { name: "Este link expirou" }),
  ).toBeVisible();
  await expect(
    page.getByText("Solicite um novo link de assinatura ao remetente."),
  ).toBeVisible();
  await expect(page.getByRole("button", { name: "Finalizar" })).toHaveCount(0);
});

test("expired download page keeps renewal available in Portuguese", async ({
  page,
}) => {
  await page.goto("/download/invalid-localization-fixture");
  await expect(
    page.getByRole("heading", { name: "Este link de download expirou" }),
  ).toBeVisible();
  await expect(
    page.getByRole("button", { name: "Enviar novos links por e-mail" }),
  ).toBeVisible();
});

test("unknown page displays a Portuguese recovery action", async ({ page }) => {
  await page.goto("/missing-localization-fixture");
  await expect(
    page.getByRole("heading", { name: "Página não encontrada" }),
  ).toBeVisible();
  await expect(
    page.getByRole("link", { name: "Ir para início" }),
  ).toHaveAttribute("href", "/");
});

test("permitted-use page displays Portuguese legacy limits without claiming legal approval", async ({
  page,
}) => {
  await page.goto("/electronic-signatures");
  await expect(
    page.getByRole("heading", {
      name: "Finalidade das assinaturas eletrônicas",
    }),
  ).toBeVisible();
  await expect(
    page.getByRole("heading", {
      name: "Não envie estes documentos (Estados Unidos)",
    }),
  ).toBeVisible();
  await expect(
    page.getByRole("heading", {
      name: "Atenção a estes documentos (União Europeia)",
    }),
  ).toBeVisible();
  await expect(
    page.getByText("Esta proposta não altera os usos atualmente permitidos", {
      exact: false,
    }),
  ).toBeVisible();
  await expect(
    page.getByText("Wills, codicils and testamentary trusts.", { exact: true }),
  ).toHaveCount(0);
});
