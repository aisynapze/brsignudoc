import { expect, test } from "@playwright/test";
import { PDFDocument, PDFDict, PDFName, PDFHexString } from "pdf-lib";
import { signInAsFixtureAdmin } from "./support/fixture-admin";

test("composer exports an actual clickable URI annotation", async ({
  page,
  baseURL,
}) => {
  await signInAsFixtureAdmin(page, baseURL!);
  await page.goto("/templates/new");
  await page
    .getByRole("button", { name: "Escrever ou importar documento" })
    .click();
  await page.getByLabel("Título do documento").fill("Modelo com link");
  const editor = page.getByRole("textbox", { name: "Conteúdo do documento" });
  await expect(editor).toBeEditable();
  await editor.fill("Confira este endereço");
  await editor.press("ControlOrMeta+a");
  await page.getByRole("button", { name: "Inserir ou editar link" }).click();
  await page
    .getByLabel("Endereço do link")
    .fill("https://example.test/documento");
  await page.getByRole("button", { name: "Aplicar link" }).click();
  await expect(editor.locator("a")).toHaveAttribute(
    "href",
    "https://example.test/documento",
  );
  await page.getByRole("button", { name: "Gerar PDF para revisão" }).click();
  const preview = page.getByRole("link", { name: "Conferir PDF" });
  await expect(preview).toBeVisible();
  const bytes = await preview.evaluate(async (node) =>
    Array.from(
      new Uint8Array(
        await (await fetch((node as HTMLAnchorElement).href)).arrayBuffer(),
      ),
    ),
  );
  const pdf = await PDFDocument.load(Uint8Array.from(bytes));
  const annotations = pdf.getPage(0).node.Annots();
  expect(annotations?.size()).toBeGreaterThan(0);
  const link = annotations!.lookup(0, PDFDict);
  const action = link.lookup(PDFName.of("A"), PDFDict);
  expect(action.lookup(PDFName.of("S"), PDFName).asString()).toBe("/URI");
  expect(
    new TextDecoder().decode(
      action.lookup(PDFName.of("URI"), PDFHexString).asBytes(),
    ),
  ).toBe("https://example.test/documento");
});
