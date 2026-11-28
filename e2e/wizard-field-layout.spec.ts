import { expect, test } from "@playwright/test";

import { signInAsAdministrator } from "./support/admin-session";
import { writeSamplePdf } from "./support/sample-pdf";

test("arrange selected fields as one undoable edit and keep it on reload", async ({
  page,
}, testInfo) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await signInAsAdministrator(page);
  const pdfPath = await writeSamplePdf(testInfo.outputPath("layout.pdf"));
  await page.goto("/envelopes/new");
  await page.getByLabel("Título do envelope").fill("Alinhamento de campos");
  await page.getByLabel("Enviar PDF").setInputFiles(pdfPath);
  await page.getByRole("button", { name: "Avançar →" }).click();
  await expect(page).toHaveURL(/\/signers$/);
  await page.getByLabel("Nome do signatário 1").fill("Cliente");
  await page
    .getByLabel("E-mail do signatário 1")
    .fill("cliente.layout@example.test");
  await page.getByRole("button", { name: "Avançar →" }).click();
  await expect(page).toHaveURL(/\/prepare$/);

  const tool = page.getByRole("button", { name: "Assinatura", exact: true });
  const viewport = page.locator("[data-field-viewport]");
  const bounds = await viewport.boundingBox();
  expect(bounds).not.toBeNull();
  await tool.dragTo(viewport, {
    targetPosition: {
      x: bounds!.width * 0.25,
      y: Math.min(bounds!.height * 0.25, 100),
    },
  });
  await expect(page.locator('[data-placed-field="true"]')).toHaveCount(1);
  for (const [x, y] of [[0.65, 0.65]]) {
    await page.getByRole("button", { name: "Assinatura", exact: true }).click();
    const target = page.getByLabel("Inserir Assinatura na página 1");
    const box = await target.boundingBox();
    expect(box).not.toBeNull();
    await target.click({
      position: { x: box!.width * x!, y: box!.height * y! },
    });
  }
  const fields = page.locator('[data-placed-field="true"]');
  await expect(fields).toHaveCount(2);
  const positions = () =>
    fields.evaluateAll((nodes) =>
      nodes.map((node) => (node as HTMLElement).style.left),
    );
  const before = await positions();
  expect(before[0]).not.toBe(before[1]);

  await page.getByText("Alinhamento e distribuição", { exact: true }).click();
  const controls = page.getByRole("group", {
    name: "Posicionar campos selecionados",
  });
  await expect(
    controls.getByRole("button", { name: "Esquerda", exact: true }),
  ).toBeDisabled();
  await page
    .getByRole("button", { name: "Selecionar todos", exact: true })
    .click();
  await controls.getByRole("button", { name: "Esquerda", exact: true }).click();
  await expect.poll(positions).toEqual([before[0], before[0]]);
  await page.getByRole("button", { name: "Desfazer", exact: true }).click();
  await expect.poll(positions).toEqual(before);
  await page.getByRole("button", { name: "Refazer", exact: true }).click();
  await expect.poll(positions).toEqual([before[0], before[0]]);

  // Duplication uses a single history edit, and the inspector accepts PDF points.
  await fields.first().focus();
  await fields.first().press("Enter");
  await page
    .getByRole("group", { name: "Ações dos campos" })
    .getByRole("button", { name: "Duplicar", exact: true })
    .click();
  await expect(fields).toHaveCount(3);
  const inspector = page
    .getByRole("region", { name: "Configurações do campo" })
    .filter({ visible: true });
  await inspector.getByLabel("X (pt)", { exact: true }).fill("-1");
  await inspector
    .getByRole("button", { name: "Aplicar posição e tamanho" })
    .click();
  await expect(inspector.getByRole("alert")).toBeVisible();
  await inspector.getByLabel("X (pt)", { exact: true }).fill("72");
  await inspector
    .getByRole("button", { name: "Aplicar posição e tamanho" })
    .click();
  await expect(inspector.getByRole("alert")).toHaveCount(0);
  const precise = await fields
    .last()
    .evaluate((node) => Number.parseFloat((node as HTMLElement).style.left));
  await fields.last().focus();
  await fields.last().press("Shift+ArrowRight");
  await expect
    .poll(() =>
      fields
        .last()
        .evaluate((node) =>
          Number.parseFloat((node as HTMLElement).style.left),
        ),
    )
    .toBeGreaterThan(precise);
  await page.getByRole("button", { name: "Desfazer", exact: true }).click();
  await page.getByRole("button", { name: "Desfazer", exact: true }).click();
  await page.getByRole("button", { name: "Desfazer", exact: true }).click();
  await expect(fields).toHaveCount(2);
  await expect.poll(positions).toEqual([before[0], before[0]]);

  // Back must flush the edit through the existing revision-aware save.
  await page.getByRole("link", { name: "Voltar", exact: true }).click();
  await expect(page).toHaveURL(/\/signers$/);
  await page.getByRole("button", { name: "Avançar →" }).click();
  await expect(page).toHaveURL(/\/prepare$/);
  await expect.poll(positions).toEqual([before[0], before[0]]);
});
