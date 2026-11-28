import { expect, test } from "@playwright/test";
import { signInAsAdministrator } from "./support/admin-session";

test("compose a PDF and create a role-only template without sending it", async ({
  page,
}) => {
  await signInAsAdministrator(page);
  await page.goto("/templates/new");
  await page
    .getByLabel("Funções de assinatura (uma por linha)")
    .fill("Cliente");
  await page
    .getByRole("button", { name: "Escrever ou importar documento" })
    .click();
  await page.getByLabel("Título do documento").fill("Modelo de teste");
  await page
    .getByRole("textbox", { name: "Conteúdo do documento" })
    .fill("Contrato de prestação de serviços.\nSão Paulo, Brasil.");
  await page
    .getByRole("textbox", { name: "Conteúdo do documento" })
    .press("End");
  await page.getByRole("button", { name: "Inserir ou editar link" }).click();
  await page.getByLabel("Endereço do link").fill("javascript:alert(1)");
  await page.getByRole("button", { name: "Aplicar link" }).click();
  await expect(
    page.getByText(
      "Informe um endereço https://, http://, mailto: ou tel: válido.",
    ),
  ).toBeVisible();
  await page.getByLabel("Endereço do link").fill("https://example.com");
  await page.getByRole("button", { name: "Aplicar link" }).click();
  await expect(
    page.getByRole("textbox", { name: "Conteúdo do documento" }).locator("a"),
  ).toHaveAttribute("href", "https://example.com/");
  await page.getByText("Mais opções de edição", { exact: true }).click();
  await page
    .getByRole("button", { name: "Linhas para assinatura", exact: true })
    .click();
  await expect(
    page.getByRole("textbox", { name: "Conteúdo do documento" }),
  ).toContainText("Nome completo");
  await page.getByRole("button", { name: "Gerar PDF para revisão" }).click();
  await expect(page.getByRole("region", { name: "PDF gerado" })).toBeVisible();
  await page.getByRole("button", { name: "Usar este PDF" }).click();
  await expect(page.getByLabel("Nome do modelo")).toHaveValue(
    "Modelo de teste",
  );
  await page.getByRole("button", { name: "Avançar →" }).click();
  await expect(page).toHaveURL(/\/envelopes\/[^/]+\/prepare$/);
  await expect(
    page.getByRole("img", { name: "Página PDF renderizada 1" }),
  ).toBeVisible();
  await page.getByRole("button", { name: "Assinatura", exact: true }).click();
  const target = page.getByLabel("Inserir Assinatura na página 1");
  const box = await target.boundingBox();
  expect(box).not.toBeNull();
  await target.click({
    position: { x: box!.width * 0.3, y: box!.height * 0.5 },
  });
  const field = page.getByRole("button", { name: "Cliente · Assinar" });
  await expect(field).toBeVisible();
  await page.getByRole("button", { name: "Desfazer", exact: true }).click();
  await expect(field).toHaveCount(0);
  await page.getByRole("button", { name: "Refazer", exact: true }).click();
  await expect(field).toBeVisible();
  await page.getByRole("button", { name: "Revisar modelo →" }).click();
  await expect(page).toHaveURL(/\/review$/);
  await expect(
    page.getByRole("heading", { name: "Revisar modelo" }),
  ).toBeVisible();
  await page
    .getByRole("button", { name: "Salvar modelo", exact: true })
    .click();
  await expect(page.getByRole("link", { name: "Abrir modelo" })).toBeVisible();
  await page.getByRole("link", { name: "Abrir modelo" }).click();
  await expect(
    page.getByRole("heading", { name: "Modelo de teste", exact: true }),
  ).toBeVisible();
  await expect(page.getByRole("link", { name: "Usar modelo" })).toBeVisible();
});
