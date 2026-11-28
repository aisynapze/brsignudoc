import { captureP1 } from "./support/p1-screenshots";
import { waitForEmail } from "./support/outbox";
import pg from "pg";
import { e2eDatabaseUrl } from "../playwright.config";
import { expect, test } from "@playwright/test";
import { PDFDocument } from "pdf-lib";
import { signInAsFixtureAdmin } from "./support/fixture-admin";

test("template studio creates a reusable multipage model, inspects fields, creates a draft and preserves a lost bulk result", async ({
  page,
  baseURL,
}) => {
  await signInAsFixtureAdmin(page, baseURL!);
  const pdf = await PDFDocument.create();
  pdf.addPage([612, 792]);
  pdf.addPage([792, 612]);
  await page.goto("/templates/new");
  await page
    .getByLabel("Funções de assinatura (uma por linha)")
    .fill("Cliente");
  await page
    .getByLabel("Nome do modelo", { exact: true })
    .fill("Modelo de operações");
  await page.getByLabel("Enviar PDF").setInputFiles({
    name: "mixed-pages.pdf",
    mimeType: "application/pdf",
    buffer: Buffer.from(await pdf.save()),
  });
  const advance = page.getByRole("button", { name: "Avançar →" });
  await expect(advance).toBeEnabled();
  let rejected = false;
  await page.route("**/api/envelopes", async (route) => {
    if (route.request().method() === "POST" && !rejected) {
      rejected = true;
      await route.fulfill({
        status: 500,
        json: { error: "Unable to create the draft envelope." },
      });
    } else await route.continue();
  });
  await advance.click();
  await expect(
    page
      .getByRole("alert")
      .filter({ hasText: "Não foi possível criar o rascunho." }),
  ).toBeVisible();
  await expect(
    page.getByText("mixed-pages.pdf", { exact: true }),
  ).toBeVisible();
  await expect(advance).toBeEnabled();
  await expect(page.getByLabel("Nome do modelo", { exact: true })).toHaveValue(
    "Modelo de operações",
  );
  const created = page.waitForResponse(
    (response) =>
      new URL(response.url()).pathname === "/api/envelopes" &&
      response.request().method() === "POST",
  );
  await advance.click();
  const createdResponse = await created;
  expect(createdResponse.status(), "actual draft creation HTTP status").toBe(
    201,
  );
  // A full document navigation may dispose the old network response body.
  // Assert the actual destination and use its authenticated builder instead.
  await expect(page).toHaveURL(/\/envelopes\/[0-9a-f-]{36}\/prepare$/);
  await page.unroute("**/api/envelopes");
  await expect(
    page.getByRole("img", { name: "Página PDF renderizada 1" }),
  ).toBeVisible();
  const navigator = page.getByRole("navigation", {
    name: "Páginas do documento",
  });
  await expect(
    navigator.locator('[data-pdf-thumbnail="ready"]').first(),
  ).toBeVisible();
  await page.getByRole("button", { name: "Ir à página 2" }).click();
  await expect(
    navigator.getByRole("button", { name: "Ir à página 2" }),
  ).toHaveAttribute("aria-current", "page");
  await expect(
    navigator
      .getByRole("button", { name: "Ir à página 2" })
      .locator('[data-pdf-thumbnail="ready"]'),
  ).toBeVisible();
  await expect(page.locator("[data-pdf-render-state=ready]")).toBeVisible();
  await page.getByRole("button", { name: "Assinatura", exact: true }).click();
  const target = page.getByLabel("Inserir Assinatura na página 2");
  await expect(target).toBeVisible();
  const box = await target.boundingBox();
  expect(box).not.toBeNull();
  const firstWrite = page.waitForResponse(
    (response) =>
      /\/api\/envelopes\/[^/]+\/fields$/.test(
        new URL(response.url()).pathname,
      ) && response.request().method() === "PUT",
  );
  await target.click({
    position: { x: box!.width * 0.3, y: box!.height * 0.4 },
  });
  await expect(
    page.getByRole("button", { name: "Cliente · Assinar" }),
  ).toBeVisible();
  // Capture the actual field response before testing UI acknowledgement.
  const written = await firstWrite;
  const receipt = await written.json().catch(() => null);
  expect(written.status(), "initial field write HTTP status").toBe(200);
  expect(
    Number.isInteger(receipt?.fieldsRevision),
    "initial field revision returned",
  ).toBe(true);
  expect(
    Array.isArray(receipt?.fields) && receipt.fields.length === 1,
    "one persisted placement returned",
  ).toBe(true);
  await expect(
    page.locator("[data-field-save-state]"),
    "first save acknowledgement",
  ).toHaveAttribute("data-field-save-state", "saved");
  let failFieldSave = true;
  const fieldStatuses: number[] = [];
  page.on("response", (response) => {
    if (
      /\/api\/envelopes\/[^/]+\/fields$/.test(
        new URL(response.url()).pathname,
      ) &&
      response.request().method() === "PUT"
    )
      fieldStatuses.push(response.status());
  });
  await page.route("**/api/envelopes/*/fields", async (route) => {
    if (route.request().method() === "PUT" && failFieldSave) {
      failFieldSave = false;
      await route.fulfill({
        status: 503,
        json: { error: "Temporary fixture error" },
      });
    } else await route.continue();
  });
  await page.getByLabel("Copiar para página").selectOption("1");
  await page
    .getByRole("button", { name: "Copiar campos", exact: true })
    .click();
  await expect(
    page.getByRole("img", { name: "Página PDF renderizada 1" }),
  ).toBeVisible();
  await expect(
    page.getByRole("button", { name: "Cliente · Assinar" }),
  ).toBeVisible();
  await expect(
    page.getByRole("alert").filter({ hasText: "Falha ao salvar" }),
  ).toBeVisible();
  await page
    .getByRole("button", { name: "Tentar novamente", exact: true })
    .click();
  await expect(
    page.getByRole("status").filter({ hasText: "Salvo" }),
  ).toBeVisible();
  expect(fieldStatuses).toContain(503);
  expect(fieldStatuses).toContain(200);
  await page.getByRole("button", { name: "Desfazer", exact: true }).click();
  await expect(
    page.getByRole("button", { name: "Cliente · Assinar" }),
  ).toHaveCount(0);
  await page.getByRole("button", { name: "Refazer", exact: true }).click();
  await expect(
    page.getByRole("button", { name: "Cliente · Assinar" }),
  ).toBeVisible();
  // Keep the originally specified single field on page 2 for later checks.
  await page.getByRole("button", { name: "Desfazer", exact: true }).click();
  await page.getByRole("button", { name: "Revisar modelo →" }).click();
  await expect(page).toHaveURL(/\/review$/);
  await page.unroute("**/api/envelopes/*/fields");
  await page.getByLabel("Nome da função 1").fill("Comprador");
  await page
    .getByRole("button", { name: "Salvar modelo", exact: true })
    .click();
  await page.getByRole("link", { name: "Abrir modelo" }).click();
  await expect(
    page.getByRole("heading", { name: "Modelo de operações", exact: true }),
  ).toBeVisible();
  const detail = page.url();
  // Fail original-PDF loading for both navigator and main canvas until the
  // user explicitly retries; keep using the real private endpoint afterward.
  await page.route("**/api/templates/*/document", (route) =>
    route.fulfill({ status: 503, body: "Unavailable" }),
  );
  await page.reload();
  await expect(
    page.getByRole("button", { name: "Tentar carregar PDF" }),
  ).toBeVisible();
  await page.unroute("**/api/templates/*/document");
  await page.getByRole("button", { name: "Tentar carregar PDF" }).click();
  await expect(page.locator("[data-pdf-render-state=ready]")).toBeVisible();
  await page
    .getByRole("heading", { name: "Modelo de operações", exact: true })
    .scrollIntoViewIfNeeded();
  await captureP1(page, "03-template-preview-desktop");
  await page.getByRole("button", { name: "Renomear modelo" }).click();
  await page
    .getByLabel("Nome do modelo", { exact: true })
    .fill("Modelo de operações revisado");
  let uncertainRename = 0;
  await page.route("**/api/templates/*", async (route) => {
    if (route.request().method() === "PATCH") {
      uncertainRename++;
      await route.fulfill({
        status: 503,
        json: { error: "fixture unavailable" },
      });
    } else await route.continue();
  });
  await page.getByRole("button", { name: "Salvar nome" }).click();
  await expect(page.getByText(/Alteração sem confirmação/)).toBeVisible();
  await expect(
    page.getByRole("button", { name: "Salvar nome" }),
  ).toBeDisabled();
  expect(uncertainRename).toBe(1);
  await page.unroute("**/api/templates/*");
  await page.getByRole("button", { name: "Atualizar página" }).click();
  await expect(
    page.getByRole("heading", { name: "Modelo de operações", exact: true }),
  ).toBeVisible();
  await page.getByRole("button", { name: "Renomear modelo" }).click();
  await page
    .getByLabel("Nome do modelo", { exact: true })
    .fill("Modelo de operações revisado");
  await page.getByRole("button", { name: "Salvar nome" }).click();
  await expect(
    page.getByRole("heading", {
      name: "Modelo de operações revisado",
      exact: true,
    }),
  ).toBeVisible();
  await page.reload();
  await expect(
    page.getByRole("heading", {
      name: "Modelo de operações revisado",
      exact: true,
    }),
  ).toBeVisible();
  await page.getByRole("button", { name: "Renomear modelo" }).click();
  await page
    .getByLabel("Nome do modelo", { exact: true })
    .fill("Modelo de operações");
  await page.getByRole("button", { name: "Salvar nome" }).click();
  await expect(
    page.getByRole("heading", { name: "Modelo de operações", exact: true }),
  ).toBeVisible();
  await page.getByText("Índice de campos", { exact: true }).click();
  await page
    .getByRole("button", {
      name: "Comprador · Assinatura · Obrigatório",
      exact: true,
    })
    .click();
  await expect(
    page.getByRole("img", { name: "Comprador · Assinatura · Obrigatório" }),
  ).toBeVisible();
  await expect(page.locator("[data-pdf-render-state=ready]")).toBeVisible();
  await page.getByLabel("Somente campos obrigatórios").check();
  const viewport = page.locator("[data-field-viewport]");
  const size = await viewport.boundingBox();
  expect(size).not.toBeNull();
  expect(size!.width).toBeGreaterThan(size!.height);
  await page.getByRole("button", { name: "Ocultar campos" }).click();
  await expect(
    page.getByRole("img", { name: "Comprador · Assinatura · Obrigatório" }),
  ).toHaveCount(0);
  await page.getByRole("button", { name: "Mostrar campos" }).click();
  await page
    .getByLabel("Filtrar campos por função")
    .selectOption({ label: "Comprador" });
  await expect(
    page.getByRole("img", { name: "Comprador · Assinatura · Obrigatório" }),
  ).toBeVisible();
  await page.setViewportSize({ width: 390, height: 844 });
  await page
    .getByRole("button", { name: "Página anterior", exact: true })
    .click();
  await expect(
    page.getByRole("img", { name: "Página PDF renderizada 1" }),
  ).toBeVisible();
  expect(
    await page.evaluate(() => document.documentElement.scrollWidth),
  ).toBeLessThanOrEqual(391);
  const mobileTitle = page.getByRole("heading", {
    name: "Modelo de operações",
    exact: true,
  });
  await mobileTitle.scrollIntoViewIfNeeded();
  const mobileTitleBox = await mobileTitle.boundingBox();
  expect(mobileTitleBox).not.toBeNull();
  expect(
    mobileTitleBox!.width,
    "mobile title must have usable reading width",
  ).toBeGreaterThanOrEqual(260);
  expect(
    mobileTitleBox!.height,
    "title must not wrap one or two characters per line",
  ).toBeLessThanOrEqual(100);
  await captureP1(page, "04-template-preview-mobile");
  await page.goto("/templates");
  const search = page.getByRole("searchbox", { name: "Pesquisar modelos" });
  await search.fill("operacoes");
  await expect(
    page.getByRole("link", { name: "Modelo de operações" }),
  ).toBeVisible();
  await search.fill("inexistente");
  await expect(
    page.getByText("Nenhum modelo corresponde à busca."),
  ).toBeVisible();
  await search.press("Escape");
  await expect(search).toHaveValue("");
  await page.goto(detail);
  await page.getByRole("link", { name: "Usar modelo" }).click();
  await page.getByRole("button", { name: "Criar rascunho" }).click();
  await expect(page.getByLabel("Nome: Comprador")).toBeFocused();
  await page.getByLabel("Nome: Comprador").fill("Comprador de teste");
  await page.getByLabel("E-mail: Comprador").fill("comprador@example.test");
  await page.getByRole("button", { name: "Criar rascunho" }).click();
  await expect(page).toHaveURL(/\/envelopes\/[^/]+\/review$/);
  await page.goto(detail);
  await page.getByRole("link", { name: "Envio em lote" }).click();
  await page.getByLabel("Enviar CSV").setInputFiles({
    name: "large.csv",
    mimeType: "text/csv",
    buffer: Buffer.alloc(1024 * 1024 + 1, 65),
  });
  await expect(page.getByText(/CSV excede 1 MiB/)).toBeVisible();
  await page
    .getByLabel("Pessoas que devem assinar")
    .fill("name,email\nPessoa Teste,pessoa@example.test");
  await page.getByRole("button", { name: "Conferir lista" }).click();
  await expect(
    page.getByRole("button", { name: "Enviar 1 envelope" }),
  ).toBeEnabled();
  // First confirmation commits to disposable PostgreSQL and capture-only email.
  // Hide its reply, then distort one replay; the third reply comes from the real server.
  const confirmations: string[] = [];
  await page.route("**/api/templates/*/bulk-send", async (route) => {
    const body = route.request().postDataJSON();
    if (!body.confirm) {
      await route.continue();
      return;
    }
    confirmations.push(route.request().postData()!);
    if (confirmations.length === 1) {
      const result = await route.fetch();
      expect(result.status()).toBe(200);
      const body = await result.json();
      expect(body.summary.sent).toBe(1);
      await route.abort("connectionreset");
      return;
    }
    if (confirmations.length === 2) {
      const replay = await route.fetch();
      expect(replay.status()).toBe(200);
      expect((await replay.json()).summary.sent).toBe(1);
      await route.fulfill({
        json: {
          error: null,
          maxRows: 200,
          rows: [],
          summary: { ok: 0, sent: 1, failed: 0, skipped: 0 },
          templateId: new URL(route.request().url()).pathname.split("/")[3],
          templateName: "Modelo de operações",
        },
      });
      return;
    }
    await route.continue();
  });
  await page.getByRole("button", { name: "Enviar 1 envelope" }).click();
  let dialog = page.getByRole("dialog", { name: "Enviar estes envelopes?" });
  await dialog.getByRole("checkbox").check();
  await dialog.getByRole("button", { name: "Enviar agora" }).click();
  await expect(dialog.getByText(/resultado não foi confirmado/)).toBeVisible();
  await dialog.getByRole("button", { name: "Cancelar" }).click();
  await expect(page.getByLabel("Pessoas que devem assinar")).toBeDisabled();
  await page.getByRole("button", { name: "Consultar mesmo lote" }).click();
  dialog = page.getByRole("dialog", { name: "Enviar estes envelopes?" });
  await dialog.getByRole("checkbox").check();
  await dialog.getByRole("button", { name: "Enviar agora" }).click();
  await expect(dialog.getByText(/resultado não foi confirmado/)).toBeVisible();
  await dialog.getByRole("button", { name: "Enviar agora" }).click();
  await expect(
    page.getByRole("heading", { name: "Resultados", exact: true }),
  ).toBeVisible();
  await captureP1(page, "05-template-bulk-results");
  expect(confirmations.length).toBe(3);
  expect(confirmations.every((body) => body === confirmations[0])).toBe(true);
  await waitForEmail({
    template: "signing_invitation",
    to: "pessoa@example.test",
  });
  const db = new pg.Client({ connectionString: e2eDatabaseUrl });
  await db.connect();
  try {
    const rows = await db.query(
      "select count(*)::int as count from signers where email=$1",
      ["pessoa@example.test"],
    );
    expect(rows.rows[0]?.count).toBe(1);
  } finally {
    await db.end();
  }
});
