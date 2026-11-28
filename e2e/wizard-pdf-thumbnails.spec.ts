import { expect, test } from "@playwright/test";

import { signInAsAdministrator } from "./support/admin-session";
import { writeSamplePdf } from "./support/sample-pdf";

test("builder renders real PDF thumbnails and navigates without losing fields", async ({
  page,
}, testInfo) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await signInAsAdministrator(page);
  const pdfPath = await writeSamplePdf(testInfo.outputPath("thumbnails.pdf"));
  await page.goto("/envelopes/new");
  await page.getByLabel("Título do envelope").fill("Navegação de páginas");
  await page.getByLabel("Enviar PDF").setInputFiles(pdfPath);
  await page.getByRole("button", { name: "Avançar →" }).click();
  await expect(page).toHaveURL(/\/signers$/);
  await page.getByLabel("Nome do signatário 1").fill("Cliente");
  await page
    .getByLabel("E-mail do signatário 1")
    .fill("cliente.thumbnail@example.test");
  await page.getByRole("button", { name: "Avançar →" }).click();
  await expect(page).toHaveURL(/\/prepare$/);

  const nav = page.getByRole("navigation", { name: "Páginas do documento" });
  const first = nav.getByRole("button", { name: "Ir à página 1" });
  const second = nav.getByRole("button", { name: "Ir à página 2" });
  await expect(first).toHaveAttribute("aria-current", "page");
  await expect(
    first.locator('canvas[data-pdf-thumbnail="ready"]'),
  ).toBeVisible();
  await expect(
    second.locator('canvas[data-pdf-thumbnail="ready"]'),
  ).toBeVisible();
  const pixels = await second
    .locator("canvas")
    .evaluate((canvas: HTMLCanvasElement) => {
      const context = canvas.getContext("2d")!;
      const rgba = context.getImageData(0, 0, canvas.width, canvas.height).data;
      for (let i = 0; i < rgba.length; i += 4) {
        if (
          rgba[i + 3]! > 0 &&
          rgba[i]! < 200 &&
          rgba[i + 1]! < 200 &&
          rgba[i + 2]! < 200
        )
          return true;
      }
      return false;
    });
  expect(pixels).toBe(true);
  await second.click();
  await expect(second).toHaveAttribute("aria-current", "page");
  await expect(
    page.getByRole("img", { name: "Página PDF renderizada 2" }),
  ).toBeVisible();
  await page.getByRole("button", { name: "Assinatura", exact: true }).click();
  const target = page.getByLabel("Inserir Assinatura na página 2");
  const box = await target.boundingBox();
  expect(box).not.toBeNull();
  await target.click({
    position: { x: box!.width * 0.35, y: box!.height * 0.5 },
  });
  await expect(
    page.getByRole("button", { name: "Cliente · Assinar" }),
  ).toBeVisible();
  await first.click();
  await expect(
    page.getByRole("button", { name: "Cliente · Assinar" }),
  ).toHaveCount(0);
  await second.click();
  await expect(
    page.getByRole("button", { name: "Cliente · Assinar" }),
  ).toBeVisible();

  await page.setViewportSize({ width: 390, height: 844 });
  await expect(nav).toBeVisible();
  await first.click();
  await expect(first).toHaveAttribute("aria-current", "page");
  await expect(
    page.getByRole("img", { name: "Página PDF renderizada 1" }),
  ).toBeVisible();
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= window.innerWidth,
    ),
  ).toBe(true);
});
