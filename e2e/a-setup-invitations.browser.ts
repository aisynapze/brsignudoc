import { expect, test } from "@playwright/test";
import { e2eSetupToken } from "../playwright.config";
import {
  fixtureAdminEmail,
  signInAsFixtureAdmin,
} from "./support/fixture-admin";
import { E2E_PASSWORD } from "./support/admin-session";
import { extractLink, waitForEmail } from "./support/outbox";

test("first-run wizard retains earlier steps, rejects a wrong token, then confirms real setup", async ({
  page,
  baseURL,
}) => {
  await page.goto("/setup");
  await expect(
    page.getByRole("heading", { name: "Configurar instalação" }),
  ).toBeVisible();
  const next = page.getByRole("button", { name: "Continuar", exact: true });
  await next.click();
  await expect(
    page.getByText("Confira os campos destacados.", { exact: true }),
  ).toBeVisible();
  await page.getByLabel("Nome da organização").fill("Settings fixture");
  const support = page.getByLabel("E-mail de suporte", { exact: true });
  if (await support.count()) await support.fill("support@example.test");
  await next.click();
  await expect(
    page.getByRole("heading", { name: "Conta administradora" }),
  ).toBeFocused();
  await page.getByLabel("Seu nome", { exact: true }).fill("Fixture Owner");
  await page.getByLabel("Seu e-mail", { exact: true }).fill(fixtureAdminEmail);
  await page.getByLabel("Senha", { exact: true }).fill(E2E_PASSWORD);
  await page.getByRole("button", { name: "Voltar", exact: true }).click();
  await expect(page.getByLabel("Nome da organização")).toHaveValue(
    "Settings fixture",
  );
  await next.click();
  await expect(page.getByLabel("Seu e-mail", { exact: true })).toHaveValue(
    fixtureAdminEmail,
  );
  await next.click();
  await expect(
    page.getByText("Resumo da configuração", { exact: true }),
  ).toBeVisible();
  const domain = page.getByLabel("Seu domínio", { exact: true });
  if (await domain.count()) await domain.fill("");
  const token = page.getByLabel("Token de configuração", { exact: true });
  await token.fill("incorrect-fixture-token");
  const finish = page.getByRole("button", { name: "Concluir configuração" });
  const refused = page.waitForResponse(
    (response) =>
      new URL(response.url()).pathname === "/api/setup" &&
      response.request().method() === "POST",
  );
  await finish.click();
  expect((await refused).status()).toBe(403);
  await expect(finish).toBeEnabled();
  await token.fill(e2eSetupToken);
  const completed = page.waitForResponse(
    (response) =>
      new URL(response.url()).pathname === "/api/setup" &&
      response.request().method() === "POST",
  );
  await finish.click();
  expect((await completed).status()).toBe(201);
  await expect(page).toHaveURL(
    /\/(?:settings|login|dashboard)(?:#organization)?$/,
  );
  await signInAsFixtureAdmin(page, baseURL!);
});

test("admin invitation review confirms actual capture receipts and refuses policy-disallowed recipients", async ({
  page,
  baseURL,
}) => {
  await signInAsFixtureAdmin(page, baseURL!);
  await page.goto("/settings#settings-people");
  const panel = page.getByRole("region", { name: "Convidar pessoas" });
  const input = panel.getByLabel("E-mails dos convidados");
  const review = panel.getByRole("button", { name: "Revisar convites" });
  await input.fill("bad-address");
  await review.click();
  await expect(panel.getByRole("alert")).toHaveText(
    "Informe de 1 a 10 e-mails válidos.",
  );
  await input.fill(
    "invite-one@example.test, INVITE-ONE@example.test; invite-two@example.test",
  );
  await review.click();
  const dialog = page.getByRole("dialog", {
    name: "Confirmar convites de cadastro",
  });
  await expect(
    dialog.getByText("invite-one@example.test", { exact: true }),
  ).toHaveCount(1);
  await expect(
    dialog.getByText("invite-two@example.test", { exact: true }),
  ).toBeVisible();
  await dialog.getByRole("button", { name: "Cancelar", exact: true }).click();
  await review.click();
  const accepted = page.waitForResponse(
    (response) =>
      new URL(response.url()).pathname === "/api/admin/invitations" &&
      response.request().method() === "POST",
  );
  await dialog
    .getByRole("button", { name: "Enviar convites", exact: true })
    .click();
  const response = await accepted;
  expect(response.status()).toBe(200);
  const body = await response.json();
  expect(body).toEqual({
    accepted: 2,
    unconfirmed: 0,
    results: [
      { index: 0, state: "accepted" },
      { index: 1, state: "accepted" },
    ],
  });
  await expect(
    panel.getByText("Aceito pelo serviço", { exact: true }),
  ).toHaveCount(2);
  const email = await waitForEmail({
    template: "team_invitation",
    to: "invite-one@example.test",
  });
  const url = new URL(extractLink(email.text, "/signup"));
  expect(url.search).toBe("");
  expect(url.pathname).toBe("/signup");
  const refused = await page.request.post("/api/admin/invitations", {
    headers: { origin: baseURL! },
    data: { emails: ["allowed@example.test", "outside@other.example"] },
  });
  expect(refused.status(), "saved domain policy rejects mixed batch").toBe(400);
});
