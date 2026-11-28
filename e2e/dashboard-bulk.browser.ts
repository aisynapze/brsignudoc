import { captureP1 } from "./support/p1-screenshots";
import { expect, test } from "@playwright/test";
import { PDFDocument } from "pdf-lib";
import { signInAsFixtureAdmin } from "./support/fixture-admin";

test("dashboard confirms exact visible drafts, reports partial outcomes and blocks ambiguous retries", async ({
  page,
  baseURL,
}) => {
  await signInAsFixtureAdmin(page, baseURL!);
  const pdf = await PDFDocument.create();
  pdf.addPage([612, 792]);
  const bytes = Buffer.from(await pdf.save());
  const prefix = "Lote painel " + Date.now();
  const ids: Record<string, string> = {};
  for (const suffix of ["A", "B", "C"]) {
    await page.goto("/envelopes/new");
    await page.getByLabel("Título do envelope").fill(prefix + " " + suffix);
    await page.getByLabel("Enviar PDF").setInputFiles({
      name: "dashboard.pdf",
      mimeType: "application/pdf",
      buffer: bytes,
    });
    await page.getByRole("button", { name: "Avançar →" }).click();
    await expect(page).toHaveURL(/\/signers$/);
    ids[suffix] = new URL(page.url()).pathname.split("/")[2]!;
  }
  await page.goto("/dashboard?q=" + encodeURIComponent(prefix));
  await page.getByRole("button", { name: "Selecionar documentos" }).click();
  await page
    .getByRole("checkbox", { name: "Selecionar " + prefix + " A", exact: true })
    .check();
  await page
    .getByRole("checkbox", { name: "Selecionar " + prefix + " B", exact: true })
    .check();
  const action = page.getByRole("button", {
    name: "Excluir rascunhos (2)",
    exact: true,
  });
  await action.click();
  const dialog = page.getByRole("dialog", {
    name: "Excluir rascunhos selecionados?",
  });
  await expect(dialog.getByText(prefix + " A", { exact: true })).toBeVisible();
  await expect(dialog.getByText(prefix + " B", { exact: true })).toBeVisible();
  await dialog.getByRole("button", { name: "Cancelar", exact: true }).click();
  await expect(
    page.getByRole("heading", { name: prefix + " A", exact: true }),
  ).toBeVisible();
  let ambiguous = 0;
  await page.route("**/api/envelopes/" + ids.B, async (route) => {
    if (route.request().method() === "DELETE") {
      ambiguous++;
      await route.fulfill({
        status: 503,
        json: { error: "fixture unavailable" },
      });
    } else await route.continue();
  });
  await action.click();
  await dialog.getByRole("button", { name: "Confirmar exclusão" }).click();
  await expect(
    page.getByRole("heading", { name: prefix + " A", exact: true }),
  ).toHaveCount(0);
  await expect(
    page.getByRole("heading", { name: prefix + " C", exact: true }),
  ).toBeVisible();
  await expect(
    page.getByRole("checkbox", {
      name: "Selecionar " + prefix + " B",
      exact: true,
    }),
  ).toBeDisabled();
  await expect(page.getByText(/1 sem confirmação/)).toBeVisible();
  await page.getByText("Detalhes do resultado", { exact: true }).click();
  await expect(
    page.getByText("Sem confirmação", { exact: true }),
  ).toBeVisible();
  await captureP1(page, "06-dashboard-bulk-results");
  expect(ambiguous).toBe(1);
  await page.unroute("**/api/envelopes/" + ids.B);
  await page.getByRole("button", { name: "Atualizar documentos" }).click();
  await expect(
    page.getByRole("heading", { name: prefix + " A", exact: true }),
  ).toHaveCount(0);
  await expect(
    page.getByRole("heading", { name: prefix + " B", exact: true }),
  ).toBeVisible();
});
