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
    await expect(page.getByRole("heading", { name: "Conferir documento" })).toBeVisible();
    await expect(page.getByLabel("PDF para conferência")).toBeVisible();
  });
}

test("an invalid signing link presents a Portuguese terminal screen", async ({ page }) => {
  await page.goto("/sign/invalid-localization-fixture");
  await expect(page.locator("html")).toHaveAttribute("lang", "pt-BR");
  await expect(page.getByRole("heading", { name: "Este link expirou" })).toBeVisible();
  await expect(page.getByText("Solicite um novo link de assinatura ao remetente.")).toBeVisible();
  await expect(page.getByRole("button", { name: "Finalizar" })).toHaveCount(0);
});
