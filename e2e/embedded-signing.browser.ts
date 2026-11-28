import { expect, test } from "@playwright/test";
import { signInAsFixtureAdmin } from "./support/fixture-admin";
import { startEmbedParent } from "./support/embed-parent";
import { writeSamplePdf } from "./support/sample-pdf";
import { e2eOutboxDir } from "../playwright.config";
import { captureP1 } from "./support/p1-screenshots";

test("an app shows the signing page in its own site, only on a site an administrator allowed, and hears that it was signed", async ({
  baseURL,
  browser,
  page,
  playwright,
}) => {
  await signInAsFixtureAdmin(page, baseURL!);
  const api = await playwright.request.newContext({ baseURL });
  const portal = await startEmbedParent();
  const stranger = await startEmbedParent();
  let key = "";

  try {
    await test.step("an administrator makes a key and allows the app's site", async () => {
      await page.goto("/settings");
      await page.getByPlaceholder("Ex.: Aplicativo de cobrança").fill("Portal");
      await page.getByRole("button", { name: "Criar chave" }).click();
      key =
        (await page.getByTestId("new-api-key").locator("code").textContent()) ??
        "";
      expect(key).toMatch(/^sdk_/);
      await page.getByRole("button", { name: "Concluir" }).click();

      await page
        .getByPlaceholder("https://app.example.com", { exact: true })
        .fill(portal.origin);
      await page.getByRole("button", { name: "Autorizar site" }).click();
      await expect(
        page
          .getByRole("list", {
            name: "Sites autorizados para assinatura incorporada",
          })
          .getByText(portal.origin),
      ).toBeVisible();
    });

    const auth = () => ({ authorization: `Bearer ${key}` });
    const signerEmail = `embedded-signer+${String(Date.now())}@example.com`;
    let envelopeId = "";
    let signerId = "";

    await test.step("the app sends an envelope for embedded signing, and no email goes out", async () => {
      const pdfPath = await writeSamplePdf(
        test.info().outputPath("embedded-agreement.pdf"),
      );
      const { readFile } = await import("node:fs/promises");
      const created = await api.post("/api/v1/envelopes", {
        headers: auth(),
        multipart: {
          data: JSON.stringify({
            fields: [
              {
                height: 0.05,
                page: 1,
                signer: "client",
                type: "signature",
                width: 0.3,
                x: 0.1,
                y: 0.7,
              },
            ],
            send: { delivery: "embedded", permittedUseConfirmed: true },
            signers: [
              { email: signerEmail, name: "Robin Portal", ref: "client" },
            ],
            title: "Portal service agreement",
          }),
          file: {
            buffer: await readFile(pdfPath),
            mimeType: "application/pdf",
            name: "agreement.pdf",
          },
        },
      });

      expect(created.status()).toBe(201);

      const envelope = (await created.json()) as {
        delivery: string;
        id: string;
        signers: Array<{ id: string; status: string }>;
        status: string;
      };

      expect(envelope).toMatchObject({
        delivery: "embedded",
        signers: [{ status: "notified" }],
        status: "sent",
      });
      envelopeId = envelope.id;
      signerId = envelope.signers[0]!.id;
    });

    let link = "";

    await test.step("a signing link is made only for an allowed site", async () => {
      const path = `/api/v1/envelopes/${envelopeId}/signers/${signerId}/embed-link`;
      const refused = await api.post(path, {
        data: { origin: stranger.origin },
        headers: auth(),
      });

      expect(refused.status()).toBe(403);

      const made = await api.post(path, {
        data: { origin: portal.origin },
        headers: auth(),
      });

      expect(made.status()).toBe(201);

      const body = (await made.json()) as { object: string; url: string };

      expect(body.object).toBe("embed_link");
      link = body.url;
      expect(new URL(link).searchParams.get("origin")).toBe(portal.origin);
    });

    await test.step("another site cannot frame that link", async () => {
      const strangerPage = await page.context().newPage();
      const refusals: string[] = [];

      strangerPage.on("console", (message) => {
        if (/frame-ancestors/.test(message.text())) {
          refusals.push(message.text());
        }
      });
      await strangerPage.goto(stranger.pageFor(link));
      await expect.poll(() => refusals.length).toBeGreaterThan(0);
      await expect(
        strangerPage
          .frameLocator("#signing")
          .getByRole("dialog", { name: "Antes de assinar" }),
      ).toHaveCount(0);
      await strangerPage.close();
    });

    await test.step("the signer signs inside the app's page, and the app is told", async () => {
      const context = await browser.newContext();
      try {
        const portalPage = await context.newPage();

        await portalPage.goto(portal.pageFor(link));

        const frame = portalPage.frameLocator("#signing");
        const consent = frame.getByRole("dialog", { name: "Antes de assinar" });

        await consent
          .getByRole("checkbox", {
            name: "Concordo com o uso de documentos e assinaturas eletrônicas",
          })
          .check();
        await consent
          .getByRole("button", { name: "Concordar e continuar" })
          .click();
        await frame
          .getByRole("button", { exact: true, name: "Assinatura" })
          .click();
        await frame
          .getByRole("dialog", { name: "Adicionar assinatura" })
          .getByRole("button", { name: "Aplicar assinatura" })
          .click();
        await frame
          .getByRole("button", { name: "Finalizar", exact: true })
          .click();
        await frame
          .getByRole("dialog", { name: "Finalizar assinatura?" })
          .getByRole("button", { name: "Finalizar assinatura" })
          .click();

        await expect
          .poll(() =>
            portalPage.evaluate(() =>
              (
                window as unknown as {
                  signudocMessages: Array<{ data: { type?: string } }>;
                }
              ).signudocMessages.map((message) => message.data.type),
            ),
          )
          .toContain("signudoc:signed");

        const messages = await portalPage.evaluate(
          () =>
            (
              window as unknown as {
                signudocMessages: Array<{ data: unknown; origin: string }>;
              }
            ).signudocMessages,
        );

        expect(
          messages.find(
            (message) =>
              (message.data as { type?: string }).type === "signudoc:signed",
          ),
        ).toMatchObject({
          data: { envelopeId, signerId, type: "signudoc:signed" },
          origin: new URL(baseURL!).origin,
        });
        // The frame moves on to the embedded done page, still inside the app.
        await expect
          .poll(() =>
            portalPage
              .frames()
              .some((child) => /\/embed\/sign\/[^/]+\/done/.test(child.url())),
          )
          .toBe(true);
        await captureP1(portalPage, "09-embedded-completed");
      } finally {
        await context.close();
      }
    });

    await test.step("the envelope is completed, and the signer was never emailed an invitation", async () => {
      await expect
        .poll(async () => {
          const response = await api.get(`/api/v1/envelopes/${envelopeId}`, {
            headers: auth(),
          });

          return ((await response.json()) as { status: string }).status;
        })
        .toBe("completed");

      const { readdir, readFile } = await import("node:fs/promises");
      const invitations: string[] = [];

      for (const file of await readdir(e2eOutboxDir)) {
        const message = JSON.parse(
          await readFile(`${e2eOutboxDir}/${file}`, "utf8"),
        ) as { template?: string; to?: string | string[] };

        if (
          message.template === "signing_invitation" &&
          [message.to].flat().includes(signerEmail)
        ) {
          invitations.push(file);
        }
      }

      expect(invitations).toEqual([]);
    });

    await test.step("save a completed envelope as a real template and recover a lost reply", async () => {
      await page.goto(`/envelopes/${envelopeId}`);
      await page
        .getByRole("button", { name: "Salvar como modelo", exact: true })
        .click();
      const dialog = page.getByRole("dialog", { name: "Salvar como modelo" });
      const templateName = "Modelo de portal recuperado";
      await dialog
        .getByLabel("Nome do modelo", { exact: true })
        .fill(templateName);
      let saved = 0;
      await page.route(
        `**/api/envelopes/${envelopeId}/template`,
        async (route) => {
          if (route.request().method() !== "POST") {
            await route.continue();
            return;
          }
          const response = await route.fetch();
          expect(response.status()).toBe(201);
          expect((await response.json()).name).toBe(templateName);
          saved++;
          await route.abort("connectionreset");
        },
      );
      await dialog
        .getByRole("button", { name: "Salvar modelo", exact: true })
        .click();
      await expect(dialog.getByRole("alert")).toContainText(
        "Não foi possível confirmar a criação.",
      );
      await expect(
        dialog.getByRole("button", { name: "Salvar modelo", exact: true }),
      ).toBeDisabled();
      expect(saved).toBe(1);
      await page.unroute(`**/api/envelopes/${envelopeId}/template`);
      await dialog.getByRole("link", { name: "Conferir modelos" }).click();
      await expect(
        page.getByRole("link", { name: templateName, exact: true }),
      ).toHaveCount(1);
    });
  } finally {
    await api.dispose();
    await portal.close();
    await stranger.close();
  }
});
