import { expect, test } from "@playwright/test";

import { signInAsAdministrator } from "./support/admin-session";
import { writeSamplePdf } from "./support/sample-pdf";

test("arrange selected fields as one undoable edit and keep it on reload", async ({ page }, testInfo) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await signInAsAdministrator(page);
  const pdfPath = await writeSamplePdf(testInfo.outputPath("layout.pdf"));
  await page.goto("/envelopes/new");
  await page.getByLabel("Título do envelope").fill("Alinhamento de campos");
  await page.getByLabel("Enviar PDF").setInputFiles(pdfPath);
  await page.getByRole("button", { name: "Avançar →" }).click();
  await expect(page).toHaveURL(/\/signers$/);
  await page.getByLabel("Nome do signatário 1").fill("Cliente");
  await page.getByLabel("E-mail do signatário 1").fill("cliente.layout@example.test");
  await page.getByRole("button", { name: "Avançar →" }).click();
  await expect(page).toHaveURL(/\/prepare$/);

  for (const [x, y] of [[0.25, 0.25], [0.65, 0.65]]) {
    await page.getByRole("button", { name: "Assinatura", exact: true }).click();
    const target = page.getByLabel("Inserir Assinatura na página 1");
    const box = await target.boundingBox();
    expect(box).not.toBeNull();
    await target.click({ position: { x: box!.width * x!, y: box!.height * y! } });
  }
  const fields = page.locator('[data-placed-field="true"]');
  await expect(fields).toHaveCount(2);
  const positions = () => fields.evaluateAll(nodes => nodes.map(node => (node as HTMLElement).style.left));
  const before = await positions();
  expect(before[0]).not.toBe(before[1]);

  await page.getByText("Alinhamento e distribuição", { exact: true }).click();
  const controls = page.getByRole("group", { name: "Posicionar campos selecionados" });
  await expect(controls.getByRole("button", { name: "Esquerda", exact: true })).toBeDisabled();
  await page.getByRole("button", { name: "Selecionar todos", exact: true }).click();
  await controls.getByRole("button", { name: "Esquerda", exact: true }).click();
  await expect.poll(positions).toEqual([before[0], before[0]]);
  await page.getByRole("button", { name: "Desfazer", exact: true }).click();
  await expect.poll(positions).toEqual(before);
  await page.getByRole("button", { name: "Refazer", exact: true }).click();
  await expect.poll(positions).toEqual([before[0], before[0]]);

  // Back must flush the edit through the existing revision-aware save.
  await page.getByRole("link", { name: "Voltar", exact: true }).click();
  await expect(page).toHaveURL(/\/signers$/);
  await page.getByRole("button", { name: "Avançar →" }).click();
  await expect(page).toHaveURL(/\/prepare$/);
  await expect.poll(positions).toEqual([before[0], before[0]]);
});
