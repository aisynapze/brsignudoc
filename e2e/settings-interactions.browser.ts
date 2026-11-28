import { captureP1 } from "./support/p1-screenshots";
import { expect, test } from "@playwright/test";
import {
  fixtureAdminEmail,
  signInAsFixtureAdmin,
} from "./support/fixture-admin";

test("admin teams and embedding controls support keyboard, retry, cancellation, mutation errors and real persistence", async ({
  page,
  baseURL,
}) => {
  await signInAsFixtureAdmin(page, baseURL!);
  let nativeDialogs = 0;
  page.on("dialog", (dialog) => {
    nativeDialogs++;
    void dialog.dismiss();
  });
  let fail = true;
  await page.route("**/api/admin/teams", async (route) => {
    if (route.request().method() === "GET" && fail) {
      await route.fulfill({
        status: 503,
        json: { error: "fixture private exception" },
      });
    } else await route.continue();
  });
  await page.goto("/settings#settings-teams");
  const teams = page.locator("#settings-teams");
  await expect(
    teams.getByText("Não foi possível carregar as equipes.", { exact: true }),
  ).toBeVisible();
  await expect(
    teams.getByRole("button", { name: "Adicionar equipe" }),
  ).toBeDisabled();
  fail = false;
  await teams.getByRole("button", { name: "Tentar novamente" }).click();
  await expect(teams.getByText(/Nenhuma equipe ainda/)).toBeVisible();
  const name = teams.getByLabel("Nome da equipe");
  await name.fill("Equipe comercial");
  await name.press("Enter");
  await expect(
    teams.getByRole("button", { name: "Renomear equipe Equipe comercial" }),
  ).toBeVisible();
  await name.fill("Equipe comercial");
  await name.press("Enter");
  await expect(
    teams.getByText("Já existe uma equipe com esse nome.", { exact: true }),
  ).toBeVisible();
  await name.fill("");
  const search = teams.getByRole("searchbox", {
    name: "Buscar equipe ou membro",
  });
  await search.fill("inexistente");
  await expect(
    teams.getByText("Nenhuma equipe encontrada.", { exact: true }),
  ).toBeVisible();
  await search.press("Escape");
  await expect(search).toHaveValue("");
  const rename = teams.getByRole("button", {
    name: "Renomear equipe Equipe comercial",
  });
  await rename.click();
  let dialog = page.getByRole("dialog", { name: "Renomear equipe" });
  await expect(
    dialog.getByRole("button", { name: "Salvar nome" }),
  ).toBeDisabled();
  await dialog.getByLabel("Novo nome da equipe").fill("Equipe de operações");
  await dialog.getByRole("button", { name: "Cancelar" }).click();
  await expect(rename).toBeVisible();
  await rename.click();
  await dialog.getByLabel("Novo nome da equipe").fill("Equipe de operações");
  await dialog.getByRole("button", { name: "Salvar nome" }).click();
  await expect(dialog).toHaveCount(0);
  await expect(
    teams.getByRole("button", { name: "Renomear equipe Equipe de operações" }),
  ).toBeVisible();
  await captureP1(page, "01-settings-desktop");
  const memberEmail = teams.getByLabel(
    "E-mail da pessoa a adicionar a Equipe de operações",
  );
  await memberEmail.fill("missing-fixture@example.test");
  const missing = page.waitForResponse(
    (response) =>
      /\/api\/admin\/teams\/[^/]+\/members$/.test(
        new URL(response.url()).pathname,
      ) && response.request().method() === "POST",
  );
  await memberEmail.press("Enter");
  expect((await missing).status(), "unknown member is rejected").toBe(404);
  await expect(
    teams.getByRole("alert").filter({ hasText: "Nenhuma conta encontrada" }),
  ).toBeVisible();
  await memberEmail.fill(fixtureAdminEmail);
  const added = page.waitForResponse(
    (response) =>
      /\/api\/admin\/teams\/[^/]+\/members$/.test(
        new URL(response.url()).pathname,
      ) && response.request().method() === "POST",
  );
  await memberEmail.press("Enter");
  expect((await added).status(), "actual team member mutation").toBe(200);
  const remove = teams.getByRole("button", {
    name: `Remover ${fixtureAdminEmail} de Equipe de operações`,
  });
  await expect(remove).toBeVisible();
  await remove.click();
  dialog = page.getByRole("dialog", { name: "Remover membro" });
  await expect(dialog.getByRole("button", { name: "Cancelar" })).toBeFocused();
  await page.keyboard.press("Escape");
  await expect(remove).toBeVisible();
  await remove.click();
  await dialog.getByRole("button", { name: "Remover membro" }).click();
  await expect(remove).toHaveCount(0);
  await page.reload();
  const deleteButton = teams.getByRole("button", {
    name: "Excluir equipe Equipe de operações",
  });
  await expect(deleteButton).toBeVisible();
  await page.setViewportSize({ width: 390, height: 844 });
  await deleteButton.click();
  dialog = page.getByRole("dialog", { name: "Excluir equipe" });
  await expect(dialog.getByRole("button", { name: "Cancelar" })).toBeFocused();
  await dialog.getByRole("button", { name: "Excluir equipe" }).click();
  await expect(deleteButton).toHaveCount(0);
  const embedding = page.locator("#settings-embedding");
  await expect(embedding.getByLabel("Site", { exact: true })).toBeEnabled();
  await embedding
    .getByLabel("Site", { exact: true })
    .fill("https://fixture.example.test");
  await embedding.getByLabel("Site", { exact: true }).press("Enter");
  const removeSite = embedding.getByRole("button", {
    name: "Remover https://fixture.example.test",
  });
  await expect(removeSite).toBeVisible();
  await removeSite.click();
  dialog = page.getByRole("dialog", { name: "Revogar autorização do site" });
  await dialog.getByRole("button", { name: "Cancelar" }).click();
  await expect(removeSite).toBeVisible();
  await removeSite.click();
  await dialog.getByRole("button", { name: "Revogar autorização" }).click();
  await expect(removeSite).toHaveCount(0);
  await page
    .getByRole("button", { name: "Sair de todos os dispositivos" })
    .click();
  dialog = page.getByRole("dialog", { name: "Encerrar todas as sessões?" });
  await dialog.getByRole("button", { name: "Cancelar" }).click();
  await expect(page).toHaveURL(/\/settings/);
  await expect
    .poll(() =>
      page.evaluate(
        () => document.documentElement.scrollWidth - window.innerWidth,
      ),
    )
    .toBeLessThanOrEqual(1);
  const legalDraft = page.getByRole("button", {
    name: "Preencher campos vazios com minutas de referência",
  });
  await expect(legalDraft).toBeVisible();
  const legalBounds = await legalDraft.boundingBox();
  expect(legalBounds).not.toBeNull();
  expect(legalBounds!.x + legalBounds!.width).toBeLessThanOrEqual(391);
  await captureP1(page, "02-settings-mobile");
  expect(nativeDialogs).toBe(0);
  await expect(
    page.getByRole("link", { name: "Pular para o conteúdo" }),
  ).toHaveCount(1);
});
