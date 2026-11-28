import { expect, test } from "@playwright/test";

test("verification distinguishes a hash match from ICP-Brasil validation", async ({
  page,
}) => {
  await page.route("**/api/verify", async (route) => {
    expect(route.request().postDataJSON()).toEqual({
      sha256:
        "e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855",
    });
    await route.fulfill({
      json: {
        match: true,
        envelopeDeleted: false,
        envelopeId: "synthetic-envelope",
        fileKind: "signed-document",
        finishedAt: null,
        signerCount: 1,
        approverCount: 0,
        status: "completed",
        title: "Documento de teste",
      },
    });
  });
  await page.goto("/verify");
  await page.getByLabel("PDF para conferência").setInputFiles({
    name: "fixture.pdf",
    mimeType: "application/pdf",
    buffer: Buffer.alloc(0),
  });
  await expect(page.getByRole("status")).toContainText("O SHA-256 corresponde");
  await expect(page.getByRole("status")).toContainText(
    "não valida assinaturas digitais",
  );
  await expect(
    page.getByRole("link", { name: "Acessar VALIDAR (ITI)" }),
  ).toHaveAttribute("href", "https://validar.iti.gov.br/");
  await expect(
    page.getByText("Nenhum arquivo é enviado automaticamente ao ITI.", {
      exact: false,
    }),
  ).toBeVisible();
});

test("public contact and accessibility pages disclose limitations without claiming certification", async ({
  page,
}) => {
  await page.goto("/accessibility");
  await expect(
    page.getByRole("heading", { name: "Acessibilidade", exact: true }),
  ).toBeVisible();
  await expect(
    page.getByText("Não declaramos conformidade", { exact: false }),
  ).toBeVisible();
  await page.getByRole("link", { name: "página de contato" }).click();
  await expect(
    page.getByRole("heading", { name: "Contato", exact: true }),
  ).toBeVisible();
});

test("anonymous callers cannot read or change legal drafts or request personal-data export", async ({
  request,
}) => {
  for (const response of [
    await request.get("/api/admin/br-legal"),
    await request.put("/api/admin/br-legal", { data: {} }),
    await request.post("/api/admin/signer-data", {
      data: { email: "fixture@example.test", identityConfirmed: true },
    }),
    await request.delete("/api/admin/signer-data", {
      data: {
        email: "fixture@example.test",
        confirmation: "fixture@example.test",
        legalReviewConfirmed: true,
      },
    }),
  ])
    expect([401, 403]).toContain(response.status());
});

test("production public and signing routes enforce browser security headers", async ({
  request,
}) => {
  for (const route of ["/verify", "/sign/invalid-production-probe-link"]) {
    const response = await request.get(route, { maxRedirects: 0 });
    expect(response.ok()).toBe(true);
    const headers = response.headers();
    expect(headers["strict-transport-security"]).toMatch(/max-age=[1-9][0-9]*/);
    expect(headers["content-type"]).toContain("text/html");
    expect(headers["x-content-type-options"]).toBe("nosniff");
    expect(headers["content-security-policy"]).toContain(
      "frame-ancestors 'none'",
    );
    if (route.startsWith("/sign/")) {
      expect(headers["referrer-policy"]).toBe("no-referrer");
      expect(headers["cache-control"]).toContain("no-store");
      expect(headers["x-robots-tag"]).toContain("noindex");
    }
  }
});
