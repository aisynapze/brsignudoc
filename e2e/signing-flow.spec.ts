import { expect, test, type Page } from "@playwright/test";
import pg from "pg";
import { randomUUID } from "node:crypto";
import { createBrazilianDraftDisclosureSnapshot } from "../src/lib/disclosure-snapshot";
import { issueOpaqueToken } from "../src/lib/services/opaque-tokens";

import {
  e2eDatabaseUrl,
  e2eOutboxDir,
  e2eSetupToken,
} from "../playwright.config";
import { extractLink, extractLinks, waitForEmail } from "./support/outbox";
import { totpCode } from "./support/totp";
import { startEmbedParent } from "./support/embed-parent";
import { writeLargePdf, writeSamplePdf } from "./support/sample-pdf";
import { startSignInWindowAfresh } from "./support/sign-in-limit";
import {
  hasValidSignature,
  startWebhookReceiver,
} from "./support/webhook-receiver";

const PASSWORD = "correct horse battery staple 42";
// The ampersand is on purpose: the name goes into HTML emails and page titles.
const ORGANIZATION_NAME = "Harbour & Finch Legal";
// The accent and the em dash are on purpose: download file names are built
// from the title, and a header value cannot carry the em dash as it is.
const ENVELOPE_TITLE = "Façade works agreement — phase 1";
// Dark enough to carry white text, so it is used exactly as entered.
const BRAND_COLOR = "#0b7a53";
// A one-pixel PNG: the smallest thing that is honestly an image.
const LOGO_PNG = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==",
  "base64",
);

function readAccentColor(page: Page): Promise<string> {
  return page.evaluate(() =>
    getComputedStyle(document.documentElement)
      .getPropertyValue("--accent")
      .trim(),
  );
}

function watchForContentSecurityPolicyViolations(page: Page, sink: string[]) {
  page.on("console", (message) => {
    const text = message.text();

    if (/content security policy/i.test(text)) {
      sink.push(text);
    }
  });
}

async function expectPdfResponse(response: {
  body(): Promise<Buffer>;
  headers(): Record<string, string>;
  status(): number;
}) {
  expect(response.status()).toBe(200);
  expect(response.headers()["content-type"]).toContain("application/pdf");
  expect(response.headers()["content-disposition"]).toContain("attachment");
  expect((await response.body()).subarray(0, 5).toString()).toBe("%PDF-");
}

test("a new install is set up, a sender sends a PDF and a recipient signs it", async ({
  baseURL,
  browser,
  page,
}, testInfo) => {
  const runId = String(Date.now());
  const adminEmail = `admin+${runId}@example.com`;
  // Not the administrator's own address, so the two cannot be mixed up.
  const supportEmail = `help+${runId}@example.com`;
  const senderEmail = `sender+${runId}@example.com`;
  const outsiderEmail = `outsider+${runId}@elsewhere.example`;
  const signerEmail = `signer+${runId}@example.com`;
  const copyEmail = `copy+${runId}@example.com`;
  const secondSignerEmail = `second+${runId}@example.com`;
  const cspViolations: string[] = [];
  let envelopeId = "";

  watchForContentSecurityPolicyViolations(page, cspViolations);

  await test.step("the first visitor sets the site up", async () => {
    const adminContext = await browser.newContext({
      viewport: { height: 900, width: 1440 },
    });
    const adminPage = await adminContext.newPage();

    watchForContentSecurityPolicyViolations(adminPage, cspViolations);

    // Until someone has set it up, every front door leads to the setup page
    // and nobody can create an ordinary account.
    for (const frontDoor of ["/", "/login", "/signup"]) {
      await adminPage.goto(frontDoor);
      await expect(adminPage).toHaveURL(/\/setup$/);
    }

    const earlySignup = await adminContext.request.post(
      "/api/auth/sign-up/email",
      {
        data: {
          email: outsiderEmail,
          name: "Olive Outsider",
          password: PASSWORD,
        },
        headers: { origin: new URL(adminPage.url()).origin },
      },
    );

    expect(earlySignup.status()).toBe(403);
    expect(await earlySignup.json()).toMatchObject({ code: "setup_required" });

    await adminPage.getByLabel("Nome da organização").fill(ORGANIZATION_NAME);
    // Required support is checked before progressing; the server also enforces it.
    await adminPage
      .getByRole("button", { name: "Continuar", exact: true })
      .click();
    await expect(
      adminPage.getByText("Informe um e-mail de suporte"),
    ).toBeVisible();
    await expect(adminPage).toHaveURL(/\/setup$/);
    await adminPage.getByLabel("E-mail de suporte").fill(supportEmail);
    await adminPage
      .getByRole("button", { name: "Continuar", exact: true })
      .click();
    await expect(
      adminPage.getByRole("heading", { name: "Conta administradora" }),
    ).toBeFocused();
    await adminPage.getByLabel("Seu nome").fill("Ada Admin");
    await adminPage.getByLabel("Seu e-mail").fill(adminEmail);
    await adminPage.getByLabel("Senha").fill(PASSWORD);
    await adminPage
      .getByRole("button", { name: "Voltar", exact: true })
      .click();
    await expect(adminPage.getByLabel("Nome da organização")).toHaveValue(
      ORGANIZATION_NAME,
    );
    await adminPage
      .getByRole("button", { name: "Continuar", exact: true })
      .click();
    await expect(adminPage.getByLabel("Seu e-mail")).toHaveValue(adminEmail);
    await adminPage
      .getByRole("button", { name: "Continuar", exact: true })
      .click();
    await expect(
      adminPage.getByRole("heading", { name: "Revisar e concluir" }),
    ).toBeVisible();

    // The deployment sets SETUP_TOKEN, so knowing the URL is not enough.
    await adminPage.getByLabel("Token de configuração").fill("not the token");
    await adminPage
      .getByRole("button", { name: "Concluir configuração" })
      .click();
    await expect(
      adminPage.getByText(
        "Este não é o token de configuração desta instalação",
      ),
    ).toBeVisible();

    await adminPage.getByLabel("Token de configuração").fill(e2eSetupToken);
    await adminPage
      .getByRole("button", { name: "Concluir configuração" })
      .click();

    // Setup ends signed in, on the administrator's settings.
    await expect(adminPage).toHaveURL(/\/settings#organization$/);
    await expect(
      adminPage.getByRole("link", { exact: true, name: ORGANIZATION_NAME }),
    ).toBeVisible();
    await expect(adminPage.getByLabel("Nome da organização")).toHaveValue(
      ORGANIZATION_NAME,
    );
    await expect(adminPage.getByLabel("E-mail de suporte")).toHaveValue(
      supportEmail,
    );
    // M2: exercise the real administrator routes and draft editor. Draft
    // provider identity is never shown to a public visitor before approval.
    await expect(
      adminPage.getByRole("button", { name: "Salvar minuta jurídica" }),
    ).toBeDisabled();
    await adminPage
      .getByLabel("Operador da instalação")
      .fill("Operador fixture M2");
    await adminPage
      .getByLabel("Controlador informado para revisão")
      .fill("Controlador fixture M2");
    await adminPage
      .getByLabel("E-mail para solicitações de privacidade")
      .fill("privacy-m2@example.test");
    await adminPage
      .getByRole("button", {
        name: "Preencher campos vazios com minutas de referência",
      })
      .click();
    await adminPage
      .getByRole("button", { name: "Adicionar fornecedor" })
      .click();
    await adminPage
      .getByLabel("Nome do fornecedor")
      .fill("Fornecedor fixture privado");
    await adminPage
      .getByLabel("Finalidade", { exact: true })
      .fill("Hospedagem de teste");
    await adminPage
      .getByLabel("Categorias de dados")
      .fill("Registros de teste");
    await adminPage
      .getByLabel("Países ou regiões de tratamento")
      .fill("Brasil");
    await adminPage
      .getByLabel("Transferência", { exact: true })
      .selectOption("domestic");
    await adminPage
      .getByLabel("Canal de comunicação de incidentes")
      .fill("incident-m2@example.test");
    await adminPage
      .getByText("Confirmo que estes dados são para revisão jurídica", {
        exact: false,
      })
      .click();
    await adminPage
      .getByRole("button", { name: "Salvar minuta jurídica" })
      .click();
    await expect(
      adminPage.getByText(
        "Minuta salva para revisão. Nenhuma política foi ativada.",
      ),
    ).toBeVisible();
    const legal = await adminContext.request.get("/api/admin/br-legal");
    expect(legal.status()).toBe(200);
    const savedLegal = await legal.json();
    expect(savedLegal.approved).toBe(false);
    expect(savedLegal.profile.providers[0].provider).toBe(
      "Fornecedor fixture privado",
    );
    expect(
      (
        await adminContext.request.put("/api/admin/br-legal", {
          data: {
            profile: savedLegal.profile,
            expectedDigest: null,
            acknowledgmentVersion: "br-legal-review-v2",
            acknowledged: true,
          },
        })
      ).status(),
    ).toBe(409);
    const publicLegal = await adminContext.request.get("/privacy");
    expect(await publicLegal.text()).not.toContain(
      "Fornecedor fixture privado",
    );
    const rightsEmail = "no-record-m2@example.test";
    await adminPage.getByLabel("E-mail do signatário").fill(rightsEmail);
    await expect(
      adminPage.getByRole("button", { name: "Baixar dados (JSON)" }),
    ).toBeDisabled();
    expect(
      (
        await adminContext.request.post("/api/admin/signer-data", {
          data: { email: rightsEmail },
        })
      ).status(),
    ).toBe(400);
    await adminPage
      .getByText("Confirmo que verifiquei a identidade e a autorização", {
        exact: false,
      })
      .click();
    const downloadPromise = adminPage.waitForEvent("download");
    await adminPage
      .getByRole("button", { name: "Baixar dados (JSON)" })
      .click();
    const exported = await downloadPromise;
    expect(exported.suggestedFilename()).toBe("signer-data.json");
    await adminPage.getByLabel("Confirmar exclusão").fill(rightsEmail);
    await expect(
      adminPage.getByRole("button", {
        name: "Excluir registros deste signatário",
      }),
    ).toBeDisabled();
    expect(
      (
        await adminContext.request.delete("/api/admin/signer-data", {
          data: { email: rightsEmail, confirmation: rightsEmail },
        })
      ).status(),
    ).toBe(400);
    await adminPage
      .getByText(
        "Confirmo que verifiquei a identidade do solicitante, as obrigações de guarda",
        { exact: false },
      )
      .click();
    await adminPage
      .getByRole("button", { name: "Excluir registros deste signatário" })
      .click();
    await expect(
      adminPage.getByText("Envelopes concluídos excluídos: 0.", {
        exact: false,
      }),
    ).toBeVisible();

    // The starting sign-up rule is the administrator's own email domain.
    await expect(adminPage.getByLabel("Domínios de e-mail")).toHaveValue(
      "example.com",
    );
    await expect(
      adminPage.getByText("E-mails capturados, não enviados"),
    ).toBeVisible();

    // Registration invitation never changes the saved signup policy or creates an account.
    const invitedEmail = `invite+${runId}@example.com`;
    const anonymousInvite = await page.request.post("/api/admin/invitations", {
      data: { emails: [invitedEmail] },
    });
    expect(anonymousInvite.status()).toBe(401);
    const refusedInvite = await adminContext.request.post(
      "/api/admin/invitations",
      { data: { emails: [invitedEmail, outsiderEmail] } },
    );
    expect(refusedInvite.status()).toBe(400);
    await adminPage
      .getByLabel("E-mails dos convidados")
      .fill(invitedEmail + "\n" + invitedEmail.toUpperCase());
    await adminPage
      .getByRole("button", { name: "Enviar convites", exact: true })
      .click();
    await expect(
      adminPage.getByText(
        "1 aceito(s) pelo serviço de envio; 0 sem confirmação.",
        { exact: false },
      ),
    ).toBeVisible();
    const invitation = await waitForEmail({
      template: "team_invitation",
      to: invitedEmail,
    });
    const invitationLink = extractLinks(invitation.text).find(
      (link) => new URL(link).pathname === "/signup",
    );
    expect(invitationLink).toBeDefined();
    expect(new URL(invitationLink!).search).toBe("");
    const invitationDb = new pg.Client({ connectionString: e2eDatabaseUrl });
    await invitationDb.connect();
    try {
      const accounts = await invitationDb.query(
        'SELECT id FROM public."user" WHERE email = $1',
        [invitedEmail],
      );
      expect(accounts.rowCount).toBe(0);
    } finally {
      await invitationDb.end();
    }

    const testEmailResponse = await adminContext.request.post(
      "/api/admin/email",
      { data: { action: "send_test" } },
    );

    expect(testEmailResponse.status()).toBe(200);

    const testEmail = await waitForEmail({
      template: "test_email",
      to: adminEmail,
    });

    expect(testEmail.subject).toBe(`E-mail de teste do ${ORGANIZATION_NAME}`);
    // Replies and questions go to the address given at setup.
    expect(testEmail.replyTo).toBe(supportEmail);
    expect(testEmail.text).toContain(
      `Dúvidas? Entre em contato: ${supportEmail}.`,
    );

    // The organization puts its own logo and color on the site. The logo
    // is saved the moment it is chosen, the color with the form.
    await adminPage.getByLabel("Imagem do logotipo").setInputFiles({
      buffer: LOGO_PNG,
      mimeType: "image/png",
      name: "logo.png",
    });
    await expect(
      adminPage.getByRole("button", { name: "Substituir logotipo" }),
    ).toBeVisible();
    await adminPage.getByLabel("Cor da marca").fill(BRAND_COLOR);
    await adminPage
      .getByRole("button", { name: "Salvar configurações da organização" })
      .click();
    await expect(
      adminPage.getByText("Configurações da organização salvas."),
    ).toBeVisible();
    await expect.poll(() => readAccentColor(adminPage)).toBe(BRAND_COLOR);

    // Words of the administrator's own in place of the standard disclosure
    // are saved only after they agree to the notice about E-SIGN. Cancel
    // saves nothing, and going back to the standard text needs no notice.
    const disclosureBox = adminPage.getByLabel("Texto de consentimento");
    const saveOrganization = adminPage.getByRole("button", {
      name: "Salvar configurações da organização",
    });
    const notice = adminPage.getByRole("dialog", {
      name: "Antes de alterar o texto de aceite dos signatários",
    });

    await expect(
      adminPage.getByText(
        "O texto padrão e as minutas não substituem orientação jurídica",
      ),
    ).toBeVisible();
    await disclosureBox.fill("## Signing online\nWe send this online.");
    await saveOrganization.click();
    await expect(notice).toBeVisible();
    await expect(notice).toContainText("E-SIGN");
    await expect(notice).toContainText(
      "O software não oferece aconselhamento jurídico",
    );
    await notice.getByRole("button", { name: "Cancelar" }).click();
    await expect(notice).toBeHidden();
    await expect(
      adminPage.getByText("Configurações da organização salvas."),
    ).toBeHidden();

    await saveOrganization.click();
    await notice.getByRole("button", { name: "Concordo" }).click();
    await expect(
      adminPage.getByText("Configurações da organização salvas."),
    ).toBeVisible();

    await adminPage.reload();
    await expect(disclosureBox).toHaveValue(
      "## Signing online\nWe send this online.",
    );

    await adminPage.getByRole("button", { name: "Usar texto padrão" }).click();
    await saveOrganization.click();
    await expect(notice).toBeHidden();
    await expect(
      adminPage.getByText("Configurações da organização salvas."),
    ).toBeVisible();
    await adminPage.reload();
    await expect(disclosureBox).toHaveValue("");

    // Setup can only happen once.
    await adminPage.goto("/setup");
    await expect(adminPage).not.toHaveURL(/\/setup/);

    const secondSetup = await adminContext.request.post("/api/setup", {
      data: {
        email: outsiderEmail,
        fullName: "Olive Outsider",
        organizationName: "Someone Else",
        password: PASSWORD,
        setupToken: e2eSetupToken,
      },
    });

    expect(secondSetup.status()).toBe(409);

    await adminContext.close();
  });

  await test.step("pages a signer can reach carry the organization's name and its own links", async () => {
    // These sit outside the signed-in app. None of them may fall back to the
    // hosted service's name, or link to pages only the hosted service has.
    for (const publicPath of [
      "/signer-privacy",
      "/electronic-signatures",
      "/verify",
      "/download/not-a-real-link",
    ]) {
      await page.goto(publicPath);

      // The link still carries the name, and now shows the logo.
      const brandLink = page.getByRole("link", {
        exact: true,
        name: ORGANIZATION_NAME,
      });

      await expect(brandLink).toBeVisible();
      await expect(brandLink.locator("img")).toHaveAttribute(
        "src",
        /^\/api\/brand\/logo\?v=[0-9a-f]{16}$/,
      );
      expect(await readAccentColor(page)).toBe(BRAND_COLOR);

      const footer = page.getByRole("contentinfo");

      await expect(
        footer.getByRole("link", { exact: true, name: "Privacidade" }),
      ).toHaveAttribute("href", "/signer-privacy");

      for (const hostedOnly of ["Termos", "Acessibilidade", "Contato"]) {
        await expect(
          footer.getByRole("link", { exact: true, name: hostedOnly }),
        ).toHaveCount(0);
      }

      // The product's own link goes to its repository. There is no site
      // run by the project to send anyone to.
      await expect(
        footer.getByRole("link", { name: "Com tecnologia SignuDoc" }),
      ).toHaveAttribute("href", "https://github.com/NYLLON-SOFTWARE/SignuDoc");
    }

    // A signer with a question is sent to the organization's own address.
    await page.goto("/signer-privacy");
    await expect(
      page.getByRole("link", { exact: true, name: supportEmail }),
    ).toHaveAttribute("href", `mailto:${supportEmail}`);
  });

  await test.step("an address outside the organization cannot sign up", async () => {
    await page.goto("/signup");
    await expect(page).toHaveTitle(ORGANIZATION_NAME);
    await page.getByLabel("Nome completo").fill("Olive Outsider");
    await page.getByLabel("E-mail").fill(outsiderEmail);
    await page.getByLabel("Senha").fill(PASSWORD);
    await page.getByRole("button", { name: "Criar conta" }).click();
    await expect(
      page.getByRole("alert").filter({
        hasText: "É possível criar uma conta com um e-mail de @example.com.",
      }),
    ).toBeVisible();
  });

  await test.step("sign up and verify the email address", async () => {
    await page.goto("/signup");
    await page.getByLabel("Nome completo").fill("Sam Sender");
    await page.getByLabel("E-mail").fill(senderEmail);
    await page.getByLabel("Senha").fill(PASSWORD);
    await page.getByRole("button", { name: "Criar conta" }).click();
    await expect(
      page.getByText("Confira seu e-mail para confirmar sua conta."),
    ).toBeVisible();

    const verificationEmail = await waitForEmail({
      template: "email_verification",
      to: senderEmail,
    });

    // Emails carry the organization's name, not the product's.
    expect(verificationEmail.text).toContain(
      `Enviado por ${ORGANIZATION_NAME} com SignuDoc.`,
    );

    await page.goto(
      extractLink(verificationEmail.text, "/api/auth/verify-email"),
    );
    await expect(page).toHaveURL(/\/login/);
  });

  await test.step("log in", async () => {
    await expect(page.locator("html")).toHaveAttribute("lang", "pt-BR");
    await expect(
      page.getByRole("heading", { name: "Boas-vindas" }),
    ).toBeVisible();
    await page.getByLabel("E-mail").fill(senderEmail);
    await page.getByLabel("Senha").fill(PASSWORD);
    await page.getByRole("button", { name: "Entrar" }).click();
    await expect(page).toHaveURL(/\/dashboard$/);
    await expect(
      page.getByRole("heading", { name: "Nenhum documento ainda" }),
    ).toBeVisible();

    // An ordinary account gets none of the administrator's controls.
    await page.goto("/settings");
    await expect(
      page.getByRole("heading", { name: "Organização" }),
    ).toHaveCount(0);
    expect((await page.request.get("/api/admin/email")).status()).toBe(403);
    expect(
      (
        await page.request.put("/api/admin/settings", {
          data: { organizationName: "Taken Over", signupMode: "open" },
        })
      ).status(),
    ).toBe(403);

    // Signed in, the login page has nothing to offer and sends them on.
    await page.goto("/login");
    await expect(page).toHaveURL(/\/dashboard$/);
  });

  await test.step("a cookie left from a session that is gone still reaches the login page", async () => {
    // Signed out elsewhere, expired, or from a database since replaced:
    // the browser keeps the cookie either way. Treating it as signed in
    // would send the visitor to the dashboard, which sends them back.
    const staleContext = await browser.newContext();

    await staleContext.addCookies([
      {
        name: "better-auth.session_token",
        url: baseURL ?? "",
        value: "no-such-session.c2lnbmF0dXJl",
      },
    ]);

    const stalePage = await staleContext.newPage();

    for (const authPage of ["/login", "/signup"]) {
      await stalePage.goto(authPage);
      await expect(stalePage).toHaveURL(new RegExp(`${authPage}$`));
    }

    await stalePage.goto("/login");
    await expect(
      stalePage.getByRole("button", { name: "Entrar" }),
    ).toBeVisible();
    await staleContext.close();
  });

  await test.step("upload a PDF", async () => {
    const pdfPath = await writeSamplePdf(testInfo.outputPath("sample.pdf"));

    await page.goto("/envelopes/new");
    await page.getByLabel("Título do envelope").fill(ENVELOPE_TITLE);
    await page.getByLabel("Enviar PDF").setInputFiles(pdfPath);
    await expect(page.getByText("sample.pdf")).toBeVisible();
    await page.getByRole("button", { name: "Avançar →" }).click();
    await expect(page).toHaveURL(/\/envelopes\/[^/]+\/signers$/);

    envelopeId = /\/envelopes\/([^/]+)\/signers$/.exec(page.url())?.[1] ?? "";
    expect(envelopeId).not.toBe("");
  });

  await test.step("add a signer", async () => {
    await page.getByLabel("Nome do signatário 1").fill("Riley Recipient");
    await page.getByLabel("E-mail do signatário 1").fill(signerEmail);
    // Someone who gets the finished document without signing it.
    await page
      .getByRole("button", { name: "+ Adicionar destinatário de cópia" })
      .click();
    await page.getByLabel("Nome do destinatário de cópia 1").fill("Casey Copy");
    await page.getByLabel("E-mail do destinatário de cópia 1").fill(copyEmail);

    // One extra check per signer. Each choice is saved, read back, and
    // replaced by the next one; the recipient later signs with no check,
    // which shows the server dropped the earlier ones.
    const accessCode = page.getByLabel("Código de acesso do signatário 1");
    const choice = (label: string) =>
      page.getByLabel(`Verificação do signatário 1: ${label}`);
    const none = choice("Sem verificação adicional");
    const emailCode = choice(
      "Enviar um código de uso único por e-mail ao abrir o link",
    );
    const ownCode = choice("Solicitar um código de acesso fornecido por você");
    const saveAndReopen = async () => {
      await page.getByRole("button", { name: "Avançar →" }).click();
      await expect(page).toHaveURL(/\/prepare$/);
      await page.goto(`/envelopes/${envelopeId}/signers`);
    };

    await expect(none).toBeChecked();
    await expect(accessCode).toHaveCount(0);

    await ownCode.check();
    await expect(accessCode).toBeVisible();
    // Picking an access code without typing one blocks the next step.
    await expect(
      page.getByText("Informe o código que será fornecido ao signatário"),
    ).toBeVisible();
    await expect(
      page.getByRole("button", { name: "Avançar →" }),
    ).toBeDisabled();
    await accessCode.fill("4444");
    await saveAndReopen();
    await expect(ownCode).toBeChecked();
    await expect(page.getByText("(há um código definido;")).toBeVisible();

    await emailCode.check();
    await expect(accessCode).toHaveCount(0);
    await saveAndReopen();
    await expect(emailCode).toBeChecked();
    await expect(ownCode).not.toBeChecked();

    await none.check();
    await saveAndReopen();
    await expect(none).toBeChecked();
    await page.getByRole("button", { name: "Avançar →" }).click();
    await expect(page).toHaveURL(/\/prepare$/);
  });

  await test.step("place a signature field on the rendered page", async () => {
    await expect(
      page.getByRole("img", { name: "Página PDF renderizada 1" }),
    ).toBeVisible();
    await page.getByRole("button", { exact: true, name: "Assinatura" }).click();

    const placementTarget = page.getByLabel("Inserir Assinatura na página 1");
    const box = await placementTarget.boundingBox();

    expect(box).not.toBeNull();
    await placementTarget.click({
      position: { x: box!.width * 0.3, y: box!.height * 0.7 },
    });
    await expect(
      page.getByRole("button", { name: "Riley Recipient · Assinar" }),
    ).toBeVisible();
    await expect(page.getByText("Assinatura pronta")).toBeVisible();
    await expect(page.getByRole("status")).toHaveText("Salvo");

    // One of each field the signer answers by typing a number or choosing.
    const placeField = async (tool: string, x: number, y: number) => {
      await page.getByRole("button", { exact: true, name: tool }).click();
      await page.getByLabel(`Inserir ${tool} na página 1`).click({
        position: { x: box!.width * x, y: box!.height * y },
      });
    };

    await placeField("Número", 0.25, 0.3);
    await placeField("Lista suspensa", 0.5, 0.3);

    // Until a dropdown has choices the draft is saved but cannot go on.
    await expect(
      page.getByRole("button", { name: "Avançar →" }),
    ).toBeDisabled();
    await page.getByRole("textbox", { name: "Opções" }).fill("Monthly\nYearly");

    // The field editor is on the page twice, for narrow and for wide
    // windows. The one that was not typed in shows what was saved, so
    // typing in it after the window changes width cannot undo the choices.
    await page.setViewportSize({ height: 900, width: 800 });
    await expect(page.getByRole("textbox", { name: "Opções" })).toHaveValue(
      "Monthly\nYearly",
    );
    await page.setViewportSize({ height: 900, width: 1440 });
    await expect(page.getByRole("textbox", { name: "Opções" })).toHaveValue(
      "Monthly\nYearly",
    );

    await placeField("Botão de opção", 0.25, 0.4);
    await page
      .getByRole("textbox", { name: "Significado desta opção" })
      .fill("Yes");
    await page
      .getByRole("button", { name: "+ Adicionar opção ao grupo" })
      .click();
    await page
      .getByRole("textbox", { name: "Significado desta opção" })
      .fill("No");
    await page.setViewportSize({ height: 900, width: 800 });
    await expect(
      page.getByRole("textbox", { name: "Significado desta opção" }),
    ).toHaveValue("No");
    await page.setViewportSize({ height: 900, width: 1440 });
    await expect(page.getByRole("button", { name: "Avançar →" })).toBeEnabled();
    await page.getByRole("button", { name: "Avançar →" }).click();
    await expect(page).toHaveURL(/\/review$/);
  });

  await test.step("review and send", async () => {
    await expect(
      page.getByRole("heading", { name: ENVELOPE_TITLE }),
    ).toBeVisible();
    // The sender decides how long signers get and how often to nudge them.
    await page.getByLabel("Prazo para assinatura").selectOption("7");
    await page.getByLabel("Lembretes automáticos").selectOption("2");
    await page.getByRole("button", { name: "Enviar envelope" }).click();

    const confirmation = page.getByRole("dialog", {
      name: "Enviar este envelope?",
    });

    await expect(
      confirmation.getByRole("button", { name: "Enviar agora" }),
    ).toBeDisabled();
    const stale = await page.request.post(`/api/envelopes/${envelopeId}/send`, {
      data: {
        permittedUseConfirmed: true,
        permittedUseVersion: "stale-m2-fixture",
        expiresInDays: 7,
        reminderIntervalDays: 2,
      },
    });
    expect(stale.status()).toBe(409);
    await confirmation.getByRole("checkbox").check();
    await confirmation.getByRole("button", { name: "Enviar agora" }).click();

    await expect(page).toHaveURL(new RegExp(`/envelopes/${envelopeId}$`));
    await expect(page.getByText(/^Expira em .+\.$/)).toBeVisible();
    await expect(
      page.getByText("Lembretes automáticos: a cada 2 dias."),
    ).toBeVisible();
    await expect(page.getByText("Casey Copy")).toBeVisible();

    // A real draft-to-sent transition freezes the disclosure, not merely
    // a fixture that inserts a snapshot directly.
    const snapshotDb = new pg.Client({ connectionString: e2eDatabaseUrl });
    await snapshotDb.connect();
    try {
      const result = await snapshotDb.query<{
        version: string;
        digest: string;
        statement: string;
        sectionCount: number;
      }>(
        `select disclosure_snapshot->>'version' as version,
                disclosure_snapshot->>'digest' as digest,
                disclosure_snapshot->>'statement' as statement,
                jsonb_array_length(disclosure_snapshot->'sections') as "sectionCount"
           from envelopes where id = $1`,
        [envelopeId],
      );
      expect(result.rows[0]?.digest).toMatch(/^[a-f0-9]{64}$/);
      expect(result.rows[0]?.version).toBeTruthy();
      expect(result.rows[0]?.statement).toBeTruthy();
      expect(result.rows[0]?.sectionCount).toBeGreaterThan(0);
    } finally {
      await snapshotDb.end();
    }
  });

  await test.step("Brazilian disclosure browser acceptance uses an isolated synthetic snapshot", async () => {
    const db = new pg.Client({ connectionString: e2eDatabaseUrl });
    const fixture = randomUUID();
    const slot = randomUUID();
    const link = issueOpaqueToken({ expiresInSeconds: 600 });
    const snapshot = createBrazilianDraftDisclosureSnapshot({
      senderName: "Empresa de teste",
      contactAddress: "support@example.test",
    });
    const isolated = await browser.newContext();
    await db.connect();
    try {
      // The real send above remains legacy. This synthetic snapshot is only
      // a disposable browser fixture; it does not activate D02 or send mail.
      await db.query(
        `INSERT INTO envelopes
        (id,user_id,title,status,source_pdf_key,source_pdf_filename,source_pdf_size_bytes,page_count,source_pdf_hash,sent_at,disclosure_snapshot)
        SELECT $1,user_id,'Fixture brasileira','sent',source_pdf_key,source_pdf_filename,source_pdf_size_bytes,page_count,source_pdf_hash,$3,$4::jsonb
        FROM envelopes WHERE id=$2`,
        [fixture, envelopeId, link.iat, JSON.stringify(snapshot)],
      );
      await db.query(
        `INSERT INTO signers
        (id,envelope_id,name,email,sign_order,status,signing_token_hash,signing_token_expires_at,last_notified_at)
        VALUES ($1,$2,'Fixture','br-consent-fixture@example.test',1,'notified',$3,$4,$5)`,
        [slot, fixture, link.tokenHash, link.exp, link.iat],
      );
      await db.query(
        `INSERT INTO fields (id,envelope_id,signer_id,type,page,x,y,width,height)
        VALUES ($1,$2,$3,'signature',1,0.1,0.1,0.2,0.1)`,
        [randomUUID(), fixture, slot],
      );
      const signerPage = await isolated.newPage();
      await signerPage.goto(`/sign/${link.token}`);
      const consent = signerPage.getByRole("dialog", {
        name: "Antes de assinar",
      });
      await expect(consent.getByText(snapshot.statement)).toBeVisible();
      await expect(
        consent.getByText(
          "Não é uma autorização para receber mensagens de WhatsApp",
          { exact: false },
        ),
      ).toBeVisible();
      const consentUrl = `/api/signing/${link.token}/consent`;
      const wrong = await isolated.request.post(consentUrl, {
        data: {
          disclosureVersion: snapshot.version,
          disclosureDigest: "f".repeat(64),
        },
      });
      expect(wrong.status()).toBe(409);
      await consent.getByRole("checkbox", { name: snapshot.statement }).check();
      const response = signerPage.waitForResponse(
        (r) => r.url().endsWith("/consent") && r.request().method() === "POST",
      );
      await consent
        .getByRole("button", { name: "Concordar e continuar" })
        .click();
      const accepted = await response;
      expect(accepted.status()).toBe(200);
      expect(accepted.request().postDataJSON()).toEqual({
        disclosureVersion: snapshot.version,
        disclosureDigest: snapshot.digest,
      });
      await expect(consent).toBeHidden();
      const evidence = await db.query(
        "SELECT metadata FROM audit_events WHERE envelope_id=$1 AND event='consented'",
        [fixture],
      );
      expect(evidence.rows).toHaveLength(1);
      expect(evidence.rows[0].metadata).toMatchObject({
        disclosureDigest: snapshot.digest,
        statement: snapshot.statement,
      });
    } finally {
      await isolated.close();
      // Only remove fixture rows; its source file is referenced by the real envelope.
      await db.query("DELETE FROM webhook_deliveries WHERE envelope_id=$1", [
        fixture,
      ]);
      await db.query("DELETE FROM envelopes WHERE id=$1", [fixture]);
      await db.end();
    }
  });

  const invitation = await waitForEmail({
    template: "signing_invitation",
    to: signerEmail,
  });
  const signingLink = extractLink(invitation.text, "/sign/");

  expect(invitation.text).toContain(`pelo ${ORGANIZATION_NAME}.`);
  expect(invitation.replyTo).toBe(supportEmail);
  // The logo opens the message, fetched from this site.
  expect(invitation.html).toMatch(
    new RegExp(
      `<img src="${baseURL ?? ""}/api/brand/logo\\?v=[0-9a-f]{16}" alt="Harbour &amp; Finch Legal"`,
    ),
  );

  await test.step("the recipient signs without an account", async () => {
    const recipientContext = await browser.newContext({
      viewport: { height: 900, width: 1440 },
    });
    const recipientPage = await recipientContext.newPage();

    watchForContentSecurityPolicyViolations(recipientPage, cspViolations);

    await recipientPage.goto(signingLink);

    // Agreement to electronic records comes before anything else.
    const consent = recipientPage.getByRole("dialog", {
      name: "Antes de assinar",
    });

    await expect(
      consent.getByRole("button", { name: "Concordar e continuar" }),
    ).toBeDisabled();
    await consent
      .getByRole("checkbox", {
        name: "Concordo com o uso de documentos e assinaturas eletrônicas",
      })
      .check();
    await consent
      .getByRole("button", { name: "Concordar e continuar" })
      .click();
    await expect(consent).toBeHidden();
    await expect(
      recipientPage.getByRole("img", { name: "Página PDF renderizada 1" }),
    ).toBeVisible();
    expect(await readAccentColor(recipientPage)).toBe(BRAND_COLOR);
    // The signature, the dropdown and the radio group. The number is
    // optional, and the two radio buttons are one question.
    await expect(
      recipientPage.getByText("3 obrigatórios restantes"),
    ).toBeVisible();
    await recipientPage
      .getByRole("button", { exact: true, name: "Assinatura" })
      .click();
    await recipientPage
      .getByRole("dialog", { name: "Adicionar assinatura" })
      .getByRole("button", { name: "Aplicar assinatura" })
      .click();
    await recipientPage.getByLabel("Escolha uma opção").selectOption("Yearly");
    await recipientPage.getByRole("radio", { name: "No" }).click();
    await recipientPage.getByRole("radio", { name: "Yes" }).click();
    await expect(
      recipientPage.getByRole("radio", { name: "No" }),
    ).toHaveAttribute("aria-checked", "false");

    // A comma as a decimal mark could be read two ways, so it is not taken.
    await recipientPage.getByLabel("Digite um número").fill("12,5");
    await expect(
      recipientPage.getByRole("button", { name: "Finalizar" }),
    ).toBeDisabled();
    await recipientPage.getByLabel("Digite um número").fill("1,250.5");
    await recipientPage.getByRole("button", { name: "Finalizar" }).click();
    await recipientPage
      .getByRole("dialog", { name: "Finalizar assinatura?" })
      .getByRole("button", { name: "Finalizar assinatura" })
      .click();
    await expect(recipientPage).toHaveURL(/\/sign\/[^/]+\/done/);
    await expect(
      recipientPage.getByText("Sua assinatura foi registrada.", {
        exact: true,
      }),
    ).toBeVisible();
    await expect(
      recipientPage.getByText("Documento concluído", { exact: true }),
    ).toBeVisible();
    expect(new URL(recipientPage.url()).search).toBe("");

    const completionEmail = await waitForEmail({
      template: "completion_notification",
      to: signerEmail,
    });
    const downloadLinks = extractLinks(completionEmail.text).filter((link) =>
      new URL(link).pathname.startsWith("/api/download/"),
    );

    expect(downloadLinks.length).toBeGreaterThanOrEqual(1);

    for (const downloadLink of downloadLinks) {
      await expectPdfResponse(await recipientContext.request.get(downloadLink));
    }

    // The signer's copy comes attached, and the Verify page knows it.
    const signedAttachment = completionEmail.attachments?.find(
      (attachment) => !attachment.filename.includes("certificate"),
    );

    expect(completionEmail.attachments?.length).toBe(2);
    expect(signedAttachment).toBeDefined();

    const verification = await recipientContext.request.post("/api/verify", {
      data: { sha256: signedAttachment?.sha256 },
    });

    expect(verification.ok()).toBe(true);
    expect(await verification.json()).toMatchObject({ match: true });

    await recipientContext.close();
  });

  await test.step("the copy recipient gets the finished document and nothing before it", async () => {
    const copyEmailMessage = await waitForEmail({
      template: "completion_notification",
      to: copyEmail,
    });

    expect(copyEmailMessage.attachments?.length).toBe(2);
    expect(
      extractLinks(copyEmailMessage.text).some((link) =>
        new URL(link).pathname.startsWith("/sign/"),
      ),
    ).toBe(false);
  });

  await test.step("the sender sees it completed and can download", async () => {
    await waitForEmail({
      template: "completion_notification",
      to: senderEmail,
    });
    await page.goto(`/envelopes/${envelopeId}`);
    await expect(page.getByText("Concluído", { exact: true })).toBeVisible();
    await expect(
      page.getByRole("button", { name: "Baixar PDF assinado" }),
    ).toBeVisible();

    for (const type of ["signed", "evidence"]) {
      await expectPdfResponse(
        await page.request.get(
          `/api/envelopes/${envelopeId}/download?type=${type}`,
        ),
      );
    }
  });

  await test.step("redesign activity, contacts and private command search", async () => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto("/activity");
    await expect(
      page.getByRole("heading", { name: "Atividade", exact: true }),
    ).toBeVisible();
    await page.getByLabel("Filtrar atividade").selectOption("signed");
    await expect(
      page.getByRole("link", {
        name: new RegExp("assinou.*" + ENVELOPE_TITLE),
      }),
    ).toBeVisible();
    const activity = await page.request.get("/api/activity?filter=signed");
    expect(activity.status()).toBe(200);
    expect(activity.headers()["cache-control"]).toBe("private, no-store");
    expect(
      (await activity.json()).items.some(
        (item: { envelopeId: string }) => item.envelopeId === envelopeId,
      ),
    ).toBe(true);
    expect((await page.request.get("/api/activity?cursor=")).status()).toBe(
      400,
    );

    await page.goto("/contacts");
    await page.getByLabel("Pesquisar contatos").fill(signerEmail);
    await page.getByRole("button", { name: "Pesquisar", exact: true }).click();
    await page
      .getByRole("button", { name: /Riley Recipient/ })
      .filter({ hasText: signerEmail })
      .click();
    const contact = page.getByRole("dialog", { name: "Riley Recipient" });
    await expect(
      contact.getByRole("link", { name: new RegExp(ENVELOPE_TITLE) }),
    ).toBeVisible();
    await expect(
      contact.getByRole("link", { name: "Enviar um documento" }),
    ).toBeVisible();
    await contact.getByRole("button", { name: "Fechar", exact: true }).click();

    await page.keyboard.press("Control+k");
    const command = page.getByRole("dialog", {
      name: "Pesquisar na área de trabalho",
    });
    await command
      .getByLabel("Pesquisar documentos e modelos")
      .fill(signerEmail);
    await expect(
      command.getByRole("button", { name: new RegExp(ENVELOPE_TITLE) }),
    ).toBeVisible();
    await command
      .getByRole("button", { name: new RegExp(ENVELOPE_TITLE) })
      .click();
    await expect(page).toHaveURL(new RegExp("/envelopes/" + envelopeId + "$"));
    expect(
      await page.evaluate(() =>
        localStorage.getItem("signudoc:command-recent"),
      ),
    ).toBeNull();

    await page.goto("/dashboard");
    await expect(
      page.getByRole("region", { name: "Visão geral dos meus documentos" }),
    ).toBeVisible();
    await page
      .getByRole("region", { name: "Visão geral dos meus documentos" })
      .getByRole("link", { name: /Concluídos/ })
      .click();
    await expect(page).toHaveURL(/status=completed/);
    await page.getByRole("button", { name: "Tema da interface" }).click();
    await page.getByRole("menuitem", { name: "Escuro" }).click();
    await expect(page.locator("html")).toHaveClass(/dark/);
    await page.goto("/privacy");
    await expect(page.locator("html")).not.toHaveClass(/dark/);
    await page.goto("/dashboard");
    await expect(page.locator("html")).toHaveClass(/dark/);
    await page.getByRole("button", { name: "Tema da interface" }).click();
    await page.getByRole("menuitem", { name: "Claro" }).click();

    const anonymous = await browser.newContext();
    try {
      for (const path of ["/api/activity", "/api/contacts", "/api/command"]) {
        expect((await anonymous.request.get(path)).status()).toBe(401);
      }
    } finally {
      await anonymous.close();
    }
  });

  await test.step("the dashboard shows the first page as a thumbnail", async () => {
    const thumbnailPath = `/api/envelopes/${envelopeId}/thumbnail`;

    await page.goto("/dashboard");

    const thumbnail = page.getByRole("img", {
      name: `First page of ${ENVELOPE_TITLE}`,
    });

    await expect(thumbnail).toBeVisible();
    await expect
      .poll(() =>
        thumbnail.evaluate((image: HTMLImageElement) => image.naturalWidth),
      )
      .toBeGreaterThan(0);

    // The picture is stored beside the PDF, as a JPEG, and only the account
    // that sent the document can read it. The browser may keep its copy,
    // but has to ask before showing it again.
    await expect
      .poll(async () => (await page.request.get(thumbnailPath)).status())
      .toBe(200);

    const thumbnailHeaders = (await page.request.get(thumbnailPath)).headers();

    expect(thumbnailHeaders["content-type"]).toBe("image/jpeg");
    expect(thumbnailHeaders["cache-control"]).toBe("private, no-cache");
    expect(thumbnailHeaders["etag"]).toBeTruthy();

    // Asking again with the picture's name is answered "still good", with
    // no picture in the answer.
    const revalidation = await page.request.get(thumbnailPath, {
      headers: { "if-none-match": thumbnailHeaders["etag"] },
    });

    expect(revalidation.status()).toBe(304);
    expect((await revalidation.body()).byteLength).toBe(0);
    expect(revalidation.headers()["cache-control"]).toBe("private, no-cache");

    // Signed out, the same question gets no answer at all.
    const anonymousContext = await browser.newContext();

    expect((await anonymousContext.request.get(thumbnailPath)).status()).toBe(
      401,
    );
    expect(
      (
        await anonymousContext.request.get(thumbnailPath, {
          headers: { "if-none-match": thumbnailHeaders["etag"] },
        })
      ).status(),
    ).toBe(401);
    await anonymousContext.close();
  });

  await test.step("the document is saved as a template and used for the next one", async () => {
    await page.goto(`/envelopes/${envelopeId}`);
    await page.getByRole("button", { name: "Salvar como modelo" }).click();

    const saveDialog = page.getByRole("dialog", { name: "Salvar como modelo" });

    await saveDialog.getByLabel("Nome do modelo").fill("Works agreement");
    await saveDialog
      .getByRole("textbox", { name: /^Signatário 1/ })
      .fill("Contractor");
    await saveDialog.getByRole("button", { name: "Salvar modelo" }).click();
    await expect(page.getByText("Salvo como modelo")).toBeVisible();

    await page.getByRole("link", { name: "Ver modelos" }).click();
    await expect(page).toHaveURL(/\/templates$/);
    await expect(
      page.getByRole("heading", { name: "Works agreement" }),
    ).toBeVisible();
    // The template names a role, not the person who signed the original.
    await expect(page.getByText("1. Contractor")).toBeVisible();
    await expect(page.getByText("Riley Recipient")).toHaveCount(0);

    await page.getByRole("link", { name: "Usar modelo" }).click();
    await expect(page).toHaveURL(/\/templates\/[^/]+\/use$/);
    await page
      .getByLabel("Título do envelope")
      .fill("Works agreement, phase 2");
    await page.getByLabel("Nome: Contractor").fill("Sasha Second");
    await page.getByLabel("E-mail: Contractor").fill(secondSignerEmail);
    await page.getByRole("button", { name: "Criar rascunho" }).click();

    // A new draft with the same fields, on the person named this time,
    // one click from being sent.
    await expect(page).toHaveURL(/\/envelopes\/[^/]+\/review$/);
    expect(page.url()).not.toContain(envelopeId);
    await expect(
      page.getByRole("heading", { name: "Works agreement, phase 2" }),
    ).toBeVisible();
    await expect(page.getByText("Sasha Second")).toBeVisible();
    await expect(page.getByText("(4 campos)")).toBeVisible();
    await expect(
      page.getByRole("button", { name: "Enviar envelope" }),
    ).toBeEnabled();
  });

  // An install from before there were administrators has accounts but
  // nobody in charge. One of its users takes charge with the setup token.
  await test.step("an install with no administrator is claimed with the setup token", async () => {
    const database = new pg.Client({ connectionString: e2eDatabaseUrl });

    await database.connect();

    try {
      await database.query(`update public."user" set role = 'user'`);
      await database.query("delete from public.app_settings");
    } finally {
      await database.end();
    }

    const claim = {
      organizationName: "Second Wind Partners",
      supportAddress: `desk+${runId}@example.com`,
    };
    const anonymousContext = await browser.newContext();

    expect(
      (
        await anonymousContext.request.post("/api/setup", {
          data: { ...claim, setupToken: e2eSetupToken },
        })
      ).status(),
    ).toBe(401);
    await anonymousContext.close();

    // Someone signed in to the wrong account is offered a way to switch.
    // The login page sends signed-in visitors to the dashboard, so the
    // link has to end the session before going there.
    const wrongAccountContext = await browser.newContext();
    const wrongAccountPage = await wrongAccountContext.newPage();

    await wrongAccountPage.goto("/login");
    await wrongAccountPage.getByLabel("E-mail").fill(senderEmail);
    await wrongAccountPage.getByLabel("Senha").fill(PASSWORD);
    await wrongAccountPage.getByRole("button", { name: "Entrar" }).click();
    await expect(wrongAccountPage).toHaveURL(/\/dashboard$/);
    await wrongAccountPage.goto("/setup");
    // The settings went with the administrator, the support address among
    // them, so whoever takes charge is asked for one.
    await expect(
      wrongAccountPage.getByLabel("E-mail de suporte"),
    ).toBeVisible();
    await wrongAccountPage
      .getByRole("button", { name: "Entrar com outra conta" })
      .click();
    await expect(wrongAccountPage).toHaveURL(/\/login$/);
    await expect(
      wrongAccountPage.getByRole("button", { name: "Entrar" }),
    ).toBeVisible();
    await wrongAccountContext.close();

    expect(
      (await page.request.post("/api/setup", { data: claim })).status(),
    ).toBe(403);
    expect(
      (
        await page.request.post("/api/setup", {
          data: { ...claim, setupToken: "not the token" },
        })
      ).status(),
    ).toBe(403);

    const claimed = await page.request.post("/api/setup", {
      data: { ...claim, setupToken: e2eSetupToken },
    });

    expect(claimed.status()).toBe(201);

    await page.goto("/settings");
    await expect(
      page.getByRole("heading", { name: "Organização" }),
    ).toBeVisible();
    await expect(page.getByLabel("Nome da organização")).toHaveValue(
      claim.organizationName,
    );
    await expect(page.getByLabel("E-mail de suporte")).toHaveValue(
      claim.supportAddress,
    );
    // Sign-up stays as it was before anyone was in charge: open.
    await expect(
      page.getByRole("radio", { name: /^Qualquer pessoa/ }),
    ).toBeChecked();
  });

  expect(cspViolations).toEqual([]);
});

// Runs after the test above, on the install it left behind: one
// administrator, sign-up open to anyone, no retention period.
test("in Part 11 mode a verified account signs, with its password and a stated meaning", async ({
  browser,
  page,
}, testInfo) => {
  const runId = String(Date.now());
  const signerEmail = `part11+${runId}@example.com`;
  const signerName = "Pat Part";
  const database = new pg.Client({ connectionString: e2eDatabaseUrl });
  let adminEmail = "";

  await database.connect();

  try {
    const admin = await database.query<{ email: string }>(
      `select email from public."user" where role = 'admin' limit 1`,
    );

    adminEmail = admin.rows[0]?.email ?? "";
  } finally {
    await database.end();
  }

  expect(adminEmail).not.toBe("");

  await test.step("the administrator turns Part 11 mode on", async () => {
    await page.goto("/login");
    await page.getByLabel("E-mail").fill(adminEmail);
    await page.getByLabel("Senha").fill(PASSWORD);
    await page.getByRole("button", { name: "Entrar" }).click();
    await expect(page).toHaveURL(/\/dashboard$/);
    await page.goto("/settings");
    await page.getByRole("button", { name: "Ativar modo Part 11" }).click();
    await expect(
      page.getByRole("button", { name: "Desativar modo Part 11" }),
    ).toBeVisible();
    // A retention period would delete regulated records on a timer.
    await expect(page.getByLabel("Dias de retenção")).toBeDisabled();
    // Part 11 signers need an account, so the sign-up rule covers them too.
    await expect(
      page.getByText(
        "O modo Part 11 está ativo, portanto esta regra também vale para signatários.",
      ),
    ).toBeVisible();
    await expect(
      page.getByText(
        "Quem recebe um documento para assinar não precisa de conta",
      ),
    ).toHaveCount(0);
  });

  await test.step("the signer makes an account and confirms their email", async () => {
    const signerContext = await browser.newContext();
    const signerPage = await signerContext.newPage();

    await signerPage.goto("/signup");
    await signerPage.getByLabel("Nome completo").fill(signerName);
    await signerPage.getByLabel("E-mail").fill(signerEmail);
    await signerPage.getByLabel("Senha").fill(PASSWORD);
    await signerPage.getByRole("button", { name: "Criar conta" }).click();

    const verificationEmail = await waitForEmail({
      template: "email_verification",
      to: signerEmail,
    });

    await signerPage.goto(
      extractLink(verificationEmail.text, "/api/auth/verify-email"),
    );
    await expect(signerPage).toHaveURL(/\/login/);
    await signerContext.close();
  });

  let envelopeId = "";

  await test.step("a draft names the signer and what their signature means", async () => {
    const pdfPath = await writeSamplePdf(testInfo.outputPath("batch.pdf"));

    await page.goto("/envelopes/new");
    await page.getByLabel("Título do envelope").fill("Batch record 42");
    await page.getByLabel("Enviar PDF").setInputFiles(pdfPath);
    await page.getByRole("button", { name: "Avançar →" }).click();
    await expect(page).toHaveURL(/\/envelopes\/[^/]+\/signers$/);
    envelopeId = /\/envelopes\/([^/]+)\/signers$/.exec(page.url())?.[1] ?? "";

    await page.getByLabel("Nome do signatário 1").fill(signerName);
    await page.getByLabel("E-mail do signatário 1").fill(signerEmail);
    // No meaning, no way on.
    await expect(
      page.getByRole("button", { name: "Avançar →" }),
    ).toBeDisabled();
    await page
      .getByLabel("Significado da assinatura do signatário 1")
      .selectOption("approval");
    await expect(page.getByText("I approve this document.")).toBeVisible();
    await page.getByRole("button", { name: "Avançar →" }).click();
    await expect(page).toHaveURL(/\/prepare$/);

    await page.getByRole("button", { exact: true, name: "Assinatura" }).click();

    const placementTarget = page.getByLabel("Inserir Assinatura na página 1");
    const box = await placementTarget.boundingBox();

    await placementTarget.click({
      position: { x: box!.width * 0.3, y: box!.height * 0.6 },
    });
    await expect(page.getByRole("status")).toHaveText("Salvo");
    await page.getByRole("button", { name: "Avançar →" }).click();
    await expect(page).toHaveURL(/\/review$/);
  });

  async function trySend() {
    await page.getByRole("button", { name: "Enviar envelope" }).click();

    const confirmation = page.getByRole("dialog", {
      name: "Enviar este envelope?",
    });

    await confirmation.getByRole("checkbox").check();
    await confirmation.getByRole("button", { name: "Enviar agora" }).click();
  }

  await test.step("it is not sent until an administrator confirms who the signer is", async () => {
    await trySend();
    await expect(
      page.getByText(
        `An administrator has to confirm ${signerName}'s identity under Settings, People before they can sign.`,
      ),
    ).toBeVisible();

    await page.goto("/settings");
    await page
      .getByRole("button", { name: `Confirmar identidade de ${signerName}` })
      .click();
    await page
      .getByLabel("Como você verificou a identidade?")
      .fill("Badge checked in person");
    await page.getByRole("button", { exact: true, name: "Salvar" }).click();
    await expect(
      page.getByRole("button", {
        name: `Revogar confirmação de identidade de ${signerName}`,
      }),
    ).toBeVisible();

    await page.goto(`/envelopes/${envelopeId}/review`);
    await trySend();
    await expect(page).toHaveURL(new RegExp(`/envelopes/${envelopeId}$`));
  });

  await test.step("the signer gives their password to open it and again to sign", async () => {
    const invitation = await waitForEmail({
      template: "signing_invitation",
      to: signerEmail,
    });
    const signerContext = await browser.newContext({
      viewport: { height: 900, width: 1440 },
    });
    const signerPage = await signerContext.newPage();

    await signerPage.goto(extractLink(invitation.text, "/sign/"));
    await expect(
      signerPage.getByRole("heading", { name: "Confirme sua identidade" }),
    ).toBeVisible();
    await signerPage.getByLabel("Endereço de e-mail").fill(signerEmail);
    await signerPage.getByLabel("Senha").fill(PASSWORD);
    await signerPage.getByRole("button", { name: "Continuar" }).click();

    const consent = signerPage.getByRole("dialog", {
      name: "Antes de assinar",
    });

    await consent
      .getByRole("checkbox", {
        name: "Concordo com o uso de documentos e assinaturas eletrônicas",
      })
      .check();
    await consent
      .getByRole("button", { name: "Concordar e continuar" })
      .click();
    await signerPage
      .getByRole("button", { exact: true, name: "Assinatura" })
      .click();
    await signerPage
      .getByRole("dialog", { name: "Adicionar assinatura" })
      .getByRole("button", { name: "Aplicar assinatura" })
      .click();
    await signerPage.getByRole("button", { name: "Finalizar" }).click();

    const finish = signerPage.getByRole("dialog", {
      name: "Finalizar assinatura?",
    });
    const finishButton = finish.getByRole("button", {
      name: "Finalizar assinatura",
    });

    await expect(
      finish.getByText("Approval: I approve this document."),
    ).toBeVisible();
    await expect(finishButton).toBeDisabled();
    await finish
      .getByRole("checkbox", {
        name: "Confirmo o significado da minha assinatura",
      })
      .check();
    await finish.getByLabel("Endereço de e-mail").fill(signerEmail);
    await finish.getByLabel("Senha").fill("not my password");
    await finishButton.click();
    await expect(finish.getByRole("alert")).toBeVisible();

    await finish.getByLabel("Senha").fill(PASSWORD);
    await finishButton.click();
    await expect(signerPage).toHaveURL(/\/sign\/[^/]+\/done/);
    await signerContext.close();
  });

  await test.step("the audit trails record it and export as CSV", async () => {
    await waitForEmail({ template: "completion_notification", to: adminEmail });

    const envelopeCsv = await (
      await page.request.get(`/api/envelopes/${envelopeId}/audit`)
    ).text();

    expect(envelopeCsv).toContain("Part 11 envelope,yes");
    expect(envelopeCsv).toMatch(/Hash chain check,intact/);
    expect(envelopeCsv).toContain("reauthentication_failed");
    expect(envelopeCsv).toMatch(/,signed,/);
    expect(envelopeCsv).toContain("approval");

    const siteAudit = (await (
      await page.request.get("/api/admin/audit")
    ).json()) as { chain: { ok: boolean }; events: { event: string }[] };

    expect(siteAudit.chain.ok).toBe(true);

    const events = siteAudit.events.map((event) => event.event);

    expect(events).toContain("part11_mode_changed");
    expect(events).toContain("identity_verified");
    expect(events).toContain("reauthentication_failed");

    // The signed PDF still downloads, with the manifestation stamped on it.
    const signed = await page.request.get(
      `/api/envelopes/${envelopeId}/download?type=signed`,
    );

    expect(signed.status()).toBe(200);
  });

  await test.step("the mode can be turned off again", async () => {
    expect(
      (
        await page.request.put("/api/admin/part11", {
          data: { enabled: false },
        })
      ).status(),
    ).toBe(200);
    // With the mode off, ordinary signers again need no account.
    await page.goto("/settings");
    await expect(
      page.getByText(
        "Quem recebe um documento para assinar não precisa de conta",
      ),
    ).toBeVisible();
  });
});

test("a signer signs with a qualified signature in their own name, through the signing provider", async ({
  browser,
  page,
}, testInfo) => {
  const runId = String(Date.now());
  const signerEmail = `qualified+${runId}@example.com`;
  const signerName = "Quinn Qualified";
  const signatureType =
    "Assinaturas eletrônicas qualificadas via eID Easy (provedor legado)";
  const database = new pg.Client({ connectionString: e2eDatabaseUrl });
  let adminEmail = "";

  await database.connect();

  try {
    const admin = await database.query<{ email: string }>(
      `select email from public."user" where role = 'admin' limit 1`,
    );

    adminEmail = admin.rows[0]?.email ?? "";
  } finally {
    await database.end();
  }

  expect(adminEmail).not.toBe("");

  let envelopeId = "";

  await test.step("the sender asks for qualified signatures", async () => {
    const pdfPath = await writeSamplePdf(testInfo.outputPath("supply.pdf"));

    await page.goto("/login");
    await page.getByLabel("E-mail").fill(adminEmail);
    await page.getByLabel("Senha").fill(PASSWORD);
    await page.getByRole("button", { name: "Entrar" }).click();
    await expect(page).toHaveURL(/\/dashboard$/);

    await page.goto("/envelopes/new");
    await page.getByLabel("Título do envelope").fill("Supply agreement");
    await page.getByLabel("Enviar PDF").setInputFiles(pdfPath);
    await page.getByRole("button", { name: "Avançar →" }).click();
    await expect(page).toHaveURL(/\/envelopes\/[^/]+\/signers$/);
    envelopeId = /\/envelopes\/([^/]+)\/signers$/.exec(page.url())?.[1] ?? "";

    await page.getByLabel("Nome do signatário 1").fill(signerName);
    await page.getByLabel("E-mail do signatário 1").fill(signerEmail);
    await page.getByRole("button", { name: "Avançar →" }).click();
    await expect(page).toHaveURL(/\/prepare$/);

    await page.getByRole("button", { exact: true, name: "Assinatura" }).click();

    const placementTarget = page.getByLabel("Inserir Assinatura na página 1");
    const box = await placementTarget.boundingBox();

    await placementTarget.click({
      position: { x: box!.width * 0.3, y: box!.height * 0.6 },
    });
    await expect(page.getByRole("status")).toHaveText("Salvo");
    await page.getByRole("button", { name: "Avançar →" }).click();
    await expect(page).toHaveURL(/\/review$/);

    const signatureTypeSelect = page.getByLabel("Tipo de assinatura");
    // The control is deliberately disabled until hydration, rather than
    // relying on an arbitrary delay or retrying a lost selection.
    await expect(signatureTypeSelect).toBeEnabled();
    await signatureTypeSelect.selectOption("qualified");
    await expect(signatureTypeSelect).toHaveValue("qualified");
    await expect(
      page.getByText(/isto não é orientação jurídica/),
    ).toBeVisible();
    await page.getByRole("button", { name: "Enviar envelope" }).click();

    const confirmation = page.getByRole("dialog", {
      name: "Enviar este envelope?",
    });

    await expect(
      confirmation.getByText(
        "Tipo de assinatura: Assinaturas eletrônicas qualificadas via eID Easy (provedor legado).",
      ),
    ).toBeVisible();
    await confirmation.getByRole("checkbox").check();
    await confirmation.getByRole("button", { name: "Enviar agora" }).click();
    await expect(page).toHaveURL(new RegExp(`/envelopes/${envelopeId}$`));
    await expect(page.getByText(signatureType)).toBeVisible();
  });

  await test.step("the signer fills in the document, then signs at the provider", async () => {
    const invitation = await waitForEmail({
      template: "signing_invitation",
      to: signerEmail,
    });
    const signerContext = await browser.newContext({
      viewport: { height: 900, width: 1440 },
    });
    const signerPage = await signerContext.newPage();
    const providerRequests: string[] = [];

    signerPage.on("request", (request) => {
      if (request.url().includes("/eideasy/")) {
        providerRequests.push(new URL(request.url()).pathname);
      }
    });

    await signerPage.goto(extractLink(invitation.text, "/sign/"));

    const consent = signerPage.getByRole("dialog", {
      name: "Antes de assinar",
    });

    await consent
      .getByRole("checkbox", {
        name: "Concordo com o uso de documentos e assinaturas eletrônicas",
      })
      .check();
    await consent
      .getByRole("button", { name: "Concordar e continuar" })
      .click();
    await signerPage
      .getByRole("button", { exact: true, name: "Assinatura" })
      .click();
    await signerPage
      .getByRole("dialog", { name: "Adicionar assinatura" })
      .getByRole("button", { name: "Aplicar assinatura" })
      .click();
    await signerPage.getByRole("button", { name: "Finalizar" }).click();

    const finish = signerPage.getByRole("dialog", {
      name: "Finalizar assinatura?",
    });

    await expect(
      finish.getByText(/solicita uma assinatura eletrônica qualificada/),
    ).toBeVisible();
    await finish
      .getByRole("button", { name: "Continuar para eID Easy" })
      .click();
    await expect(signerPage).toHaveURL(/\/sign\/[^/]+\/done/);
    // The browser went to the provider and came back.
    expect(providerRequests).toContain("/eideasy/sign_contract_external");
    await signerContext.close();
  });

  await test.step("the signed PDF carries the signer's own signature", async () => {
    await waitForEmail({ template: "completion_notification", to: adminEmail });

    const signed = await page.request.get(
      `/api/envelopes/${envelopeId}/download?type=signed`,
    );

    await expectPdfResponse(signed);

    const text = (await signed.body()).toString("latin1");

    expect(text).toContain("/SubFilter /ETSI.CAdES.detached");
    // No install seal on top: the signer's signature covers the document.
    expect(text.match(/\/ByteRange/g)?.length).toBe(1);

    await page.goto(`/envelopes/${envelopeId}`);
    await expect(
      page.getByText(
        `Assinado por ${signerName} com assinatura eletrônica qualificada via eID Easy (provedor legado)`,
      ),
    ).toBeVisible();
  });
});

test("a signer who declines is told the decline was recorded, not that the link expired", async ({
  browser,
  page,
}, testInfo) => {
  const runId = String(Date.now());
  const signerEmail = `decliner+${runId}@example.com`;
  const database = new pg.Client({ connectionString: e2eDatabaseUrl });
  let adminEmail = "";

  await database.connect();

  try {
    const admin = await database.query<{ email: string }>(
      `select email from public."user" where role = 'admin' limit 1`,
    );

    adminEmail = admin.rows[0]?.email ?? "";
  } finally {
    await database.end();
  }

  expect(adminEmail).not.toBe("");

  let envelopeId = "";

  await test.step("the sender sends a document to one signer", async () => {
    const pdfPath = await writeSamplePdf(testInfo.outputPath("terms.pdf"));

    await page.goto("/login");
    await page.getByLabel("E-mail").fill(adminEmail);
    await page.getByLabel("Senha").fill(PASSWORD);
    await page.getByRole("button", { name: "Entrar" }).click();
    await expect(page).toHaveURL(/\/dashboard$/);

    await page.goto("/envelopes/new");
    await page.getByLabel("Título do envelope").fill("Terms to decline");
    await page.getByLabel("Enviar PDF").setInputFiles(pdfPath);
    await page.getByRole("button", { name: "Avançar →" }).click();
    await expect(page).toHaveURL(/\/envelopes\/[^/]+\/signers$/);
    envelopeId = /\/envelopes\/([^/]+)\/signers$/.exec(page.url())?.[1] ?? "";

    await page.getByLabel("Nome do signatário 1").fill("Dana Decliner");
    await page.getByLabel("E-mail do signatário 1").fill(signerEmail);
    await page.getByRole("button", { name: "Avançar →" }).click();
    await expect(page).toHaveURL(/\/prepare$/);

    await page.getByRole("button", { exact: true, name: "Assinatura" }).click();

    const placementTarget = page.getByLabel("Inserir Assinatura na página 1");
    const box = await placementTarget.boundingBox();

    await placementTarget.click({
      position: { x: box!.width * 0.3, y: box!.height * 0.6 },
    });
    await expect(page.getByRole("status")).toHaveText("Salvo");
    await page.getByRole("button", { name: "Avançar →" }).click();
    await expect(page).toHaveURL(/\/review$/);
    await page.getByRole("button", { name: "Enviar envelope" }).click();

    const confirmation = page.getByRole("dialog", {
      name: "Enviar este envelope?",
    });

    await confirmation.getByRole("checkbox").check();
    await confirmation.getByRole("button", { name: "Enviar agora" }).click();
    await expect(page).toHaveURL(new RegExp(`/envelopes/${envelopeId}$`));
  });

  await test.step("the signer declines and sees that it was recorded", async () => {
    const invitation = await waitForEmail({
      template: "signing_invitation",
      to: signerEmail,
    });
    const signerContext = await browser.newContext({
      viewport: { height: 900, width: 1440 },
    });
    const signerPage = await signerContext.newPage();

    await signerPage.goto(extractLink(invitation.text, "/sign/"));

    const consent = signerPage.getByRole("dialog", {
      name: "Antes de assinar",
    });

    await consent
      .getByRole("checkbox", {
        name: "Concordo com o uso de documentos e assinaturas eletrônicas",
      })
      .check();
    await consent
      .getByRole("button", { name: "Concordar e continuar" })
      .click();
    await signerPage
      .getByRole("button", { exact: true, name: "Recusar" })
      .click();

    const decline = signerPage.getByRole("dialog", {
      name: "Recusar assinatura?",
    });

    await decline
      .getByLabel("Motivo (opcional)")
      .fill("Terms in section 2 are not what we agreed.");
    await decline.getByRole("button", { name: "Recusar assinatura" }).click();

    const declined = signerPage.getByRole("heading", {
      name: "Você recusou a assinatura",
    });

    await expect(declined).toBeVisible();
    // Focus moves to the outcome, so a screen reader reads it out.
    await expect(declined).toBeFocused();
    await expect(signerPage.getByText("Este link expirou")).toHaveCount(0);
    await expect(
      signerPage.getByText(/Request a new signing link/),
    ).toHaveCount(0);
    await signerContext.close();
  });

  await test.step("the sender sees the decline and its reason", async () => {
    await waitForEmail({ template: "decline_notification", to: adminEmail });
    await page.goto(`/envelopes/${envelopeId}`);
    await expect(
      page.getByText(
        "Motivo da recusa: Terms in section 2 are not what we agreed.",
      ),
    ).toBeVisible();
  });

  await test.step("an administrator sees another member's envelope and schedules its deletion", async () => {
    // The envelope becomes a plain member's, as if they had sent it.
    const memberId = `member-${runId}`;
    const memberEmail = `member+${runId}@example.com`;
    const db = new pg.Client({ connectionString: e2eDatabaseUrl });

    await db.connect();

    try {
      await db.query(
        `insert into public."user" (id, name, email, role, "emailVerified") values ($1, 'Mira Member', $2, 'user', true)`,
        [memberId, memberEmail],
      );
      await db.query(`update envelopes set user_id = $1 where id = $2`, [
        memberId,
        envelopeId,
      ]);
    } finally {
      await db.end();
    }

    const senderLabel = `Mira Member (${memberEmail})`;

    // Gone from the administrator's own list, there in everyone's.
    await page.goto("/dashboard");
    await expect(
      page.getByRole("heading", { name: "Terms to decline" }),
    ).toHaveCount(0);
    await page.getByRole("link", { name: "Da organização" }).click();
    await expect(page).toHaveURL(/\/dashboard\?view=all$/);
    await expect(
      page.getByRole("heading", { level: 1, name: "Todos os envelopes" }),
    ).toBeVisible();

    const card = page.getByRole("link").filter({ hasText: "Terms to decline" });

    await expect(card).toContainText(senderLabel);

    // Enter searches every envelope, the sender's address included.
    const search = page.getByRole("searchbox", {
      name: "Buscar por título ou e-mail...",
    });

    await search.fill(memberEmail);
    await search.press("Enter");
    await expect(page).toHaveURL(/\/dashboard\?view=all&q=/);
    await expect(card).toBeVisible();

    // Switching views drops the search, in the box too.
    await page.getByRole("link", { name: "Meus" }).click();
    await expect(page).toHaveURL(/\/dashboard$/);
    await expect(search).toHaveValue("");
    await page.getByRole("link", { name: "Da organização" }).click();
    await expect(page).toHaveURL(/\/dashboard\?view=all$/);
    await expect(search).toHaveValue("");
    await card.click();
    await expect(page).toHaveURL(new RegExp(`/envelopes/${envelopeId}$`));
    await expect(page.getByText(`Enviado por ${senderLabel}`)).toBeVisible();
    // What changes the envelope stays with its sender.
    await expect(
      page.getByRole("button", { name: "Copiar para novo rascunho" }),
    ).toHaveCount(0);

    // A copy of someone else's certificate is on record.
    const download = page.waitForEvent("download");

    await page.getByRole("button", { name: "Baixar certificado" }).click();
    expect((await download).suggestedFilename()).toMatch(/\.pdf$/);

    // Nothing goes at once: the deletion is scheduled, and the sender is
    // emailed a link to download it.
    async function scheduleDeletion(reason: string) {
      await page.getByRole("button", { name: "Excluir envelope" }).click();

      const confirm = page.getByRole("dialog", {
        name: "Agendar a exclusão deste envelope?",
      });

      await confirm.getByLabel("Motivo (opcional)").fill(reason);
      await confirm.getByRole("button", { name: "Agendar exclusão" }).click();
      await expect(page.getByText(/Exclusão agendada para/)).toBeVisible();
      await expect(page.getByText(`Motivo: ${reason}`)).toBeVisible();
      await expect(
        page.getByRole("button", { name: "Excluir envelope" }),
      ).toHaveCount(0);
    }

    await scheduleDeletion("Changed my mind.");

    const notice = await waitForEmail({
      template: "deletion_notice",
      to: memberEmail,
    });

    expect(notice.subject).toMatch(/^"Terms to decline" será excluído em /);
    expect(notice.text).toContain(`/envelopes/${envelopeId}`);

    // Any administrator can cancel until then; the sender is told.
    await page.getByRole("button", { name: "Cancelar exclusão" }).click();
    await page
      .getByRole("dialog", { name: "Cancelar esta exclusão?" })
      .getByRole("button", { name: "Cancelar exclusão" })
      .click();
    await expect(page.getByText(/Exclusão agendada para/)).toHaveCount(0);
    await expect
      .poll(async () => {
        const latest = await waitForEmail({
          template: "deletion_notice",
          to: memberEmail,
        });

        return latest.subject;
      })
      .toBe('"Terms to decline" não será excluído');

    await scheduleDeletion("Never agreed.");

    // The envelope itself stays until the wait is over.
    await page.reload();
    await expect(
      page.getByRole("heading", { name: "Terms to decline" }),
    ).toBeVisible();

    // The download, the request and its cancellation stay on record in the
    // install's audit trail, with whose envelope it was.
    const audit = await page.request.get("/api/admin/audit");
    const { events } = (await audit.json()) as {
      events: { event: string; metadata: Record<string, unknown> | null }[];
    };

    expect(
      events.find((event) => event.event === "envelope_file_downloaded")
        ?.metadata,
    ).toMatchObject({
      envelopeId,
      file: "evidence",
      ownerEmail: memberEmail,
    });
    expect(
      events.find((event) => event.event === "envelope_deletion_scheduled")
        ?.metadata,
    ).toMatchObject({
      envelopeId,
      ownerEmail: memberEmail,
      reason: "Never agreed.",
      status: "declined",
    });
    expect(
      events.find((event) => event.event === "envelope_deletion_cancelled")
        ?.metadata,
    ).toMatchObject({ envelopeId, ownerEmail: memberEmail });
  });
});

test("a long Text answer keeps the signing page within the window", async ({
  browser,
  page,
}, testInfo) => {
  const runId = String(Date.now());
  const signerEmail = `long-answer+${runId}@example.com`;
  const database = new pg.Client({ connectionString: e2eDatabaseUrl });
  let adminEmail = "";

  await database.connect();

  try {
    const admin = await database.query<{ email: string }>(
      `select email from public."user" where role = 'admin' limit 1`,
    );

    adminEmail = admin.rows[0]?.email ?? "";
  } finally {
    await database.end();
  }

  expect(adminEmail).not.toBe("");

  await test.step("the sender sends a signature and a Text field", async () => {
    const pdfPath = await writeSamplePdf(testInfo.outputPath("form.pdf"));

    await page.goto("/login");
    await page.getByLabel("E-mail").fill(adminEmail);
    await page.getByLabel("Senha").fill(PASSWORD);
    await page.getByRole("button", { name: "Entrar" }).click();
    await expect(page).toHaveURL(/\/dashboard$/);

    await page.goto("/envelopes/new");
    await page.getByLabel("Título do envelope").fill("Form with a long answer");
    await page.getByLabel("Enviar PDF").setInputFiles(pdfPath);
    await page.getByRole("button", { name: "Avançar →" }).click();
    await expect(page).toHaveURL(/\/envelopes\/[^/]+\/signers$/);

    await page.getByLabel("Nome do signatário 1").fill("Lee Longanswer");
    await page.getByLabel("E-mail do signatário 1").fill(signerEmail);
    await page.getByRole("button", { name: "Avançar →" }).click();
    await expect(page).toHaveURL(/\/prepare$/);

    const placeField = async (tool: string, x: number, y: number) => {
      await page.getByRole("button", { exact: true, name: tool }).click();

      const target = page.getByLabel(`Inserir ${tool} na página 1`);
      const box = await target.boundingBox();

      expect(box).not.toBeNull();
      await target.click({
        position: { x: box!.width * x, y: box!.height * y },
      });
    };

    await placeField("Assinatura", 0.3, 0.7);
    await expect(page.getByRole("status")).toHaveText("Salvo");
    await placeField("Texto", 0.3, 0.4);
    await expect(page.getByRole("status")).toHaveText("Salvo");
    await page.getByRole("button", { name: "Avançar →" }).click();
    await expect(page).toHaveURL(/\/review$/);
    await page.getByRole("button", { name: "Enviar envelope" }).click();

    const confirmation = page.getByRole("dialog", {
      name: "Enviar este envelope?",
    });

    await confirmation.getByRole("checkbox").check();
    await confirmation.getByRole("button", { name: "Enviar agora" }).click();
    await expect(page).toHaveURL(/\/envelopes\/[^/]+$/);
  });

  await test.step("typing a long unbroken answer does not widen the page", async () => {
    const invitation = await waitForEmail({
      template: "signing_invitation",
      to: signerEmail,
    });
    // Narrower than the two-column layout, as in the report.
    const signerContext = await browser.newContext({
      viewport: { height: 900, width: 1200 },
    });
    const signerPage = await signerContext.newPage();

    await signerPage.goto(extractLink(invitation.text, "/sign/"));

    const consent = signerPage.getByRole("dialog", {
      name: "Antes de assinar",
    });

    await consent
      .getByRole("checkbox", {
        name: "Concordo com o uso de documentos e assinaturas eletrônicas",
      })
      .check();
    await consent
      .getByRole("button", { name: "Concordar e continuar" })
      .click();
    await expect(consent).toBeHidden();

    const pdfPage = signerPage.getByRole("img", {
      name: "Página PDF renderizada 1",
    });

    await expect(pdfPage).toBeVisible();

    const answer = signerPage.getByLabel("Digite o texto", { exact: true });
    const measure = () =>
      signerPage.evaluate(() => document.documentElement.scrollWidth);

    await answer.fill("Short");
    await expect(signerPage.getByText("Short", { exact: true })).toBeVisible();

    const shortWidth = (await pdfPage.boundingBox())?.width ?? 0;

    expect(await measure()).toBeLessThanOrEqual(1200);

    const longAnswer = "W".repeat(230);

    await answer.fill(longAnswer);
    await expect(
      signerPage.getByText(longAnswer, { exact: true }),
    ).toBeAttached();
    expect(await measure()).toBeLessThanOrEqual(1200);
    expect((await pdfPage.boundingBox())?.width).toBeCloseTo(shortWidth, 0);
    // The whole answer is still there to edit.
    await expect(answer).toHaveValue(longAnswer);

    await answer.fill("Short again");
    expect(await measure()).toBeLessThanOrEqual(1200);

    await signerContext.close();
  });
});

test("with local disk storage a PDF just under 20 MB uploads, and a larger request is refused", async ({
  page,
}, testInfo) => {
  const database = new pg.Client({ connectionString: e2eDatabaseUrl });
  let adminEmail = "";

  await database.connect();

  try {
    const admin = await database.query<{ email: string }>(
      `select email from public."user" where role = 'admin' limit 1`,
    );

    adminEmail = admin.rows[0]?.email ?? "";
  } finally {
    await database.end();
  }

  expect(adminEmail).not.toBe("");

  await page.goto("/login");
  await page.getByLabel("E-mail").fill(adminEmail);
  await page.getByLabel("Senha").fill(PASSWORD);
  await page.getByRole("button", { name: "Entrar" }).click();
  await expect(page).toHaveURL(/\/dashboard$/);

  await test.step("a 19 MB PDF, over Next.js's 10 MB default, makes a draft", async () => {
    const pdfPath = await writeLargePdf(
      testInfo.outputPath("large.pdf"),
      19 * 1024 * 1024,
    );

    await page.goto("/envelopes/new");
    await page.getByLabel("Título do envelope").fill("Large agreement");
    await page.getByLabel("Enviar PDF").setInputFiles(pdfPath);
    await page.getByRole("button", { name: "Avançar →" }).click();
    await expect(page).toHaveURL(/\/envelopes\/[^/]+\/signers$/);
  });

  await test.step("a request over the limit gets the size message", async () => {
    const response = await page.request.post("/api/envelopes", {
      headers: { origin: new URL(page.url()).origin },
      multipart: {
        file: {
          buffer: Buffer.alloc(22 * 1024 * 1024),
          mimeType: "application/pdf",
          name: "too-large.pdf",
        },
        title: "Too large",
      },
    });

    expect(response.status()).toBe(413);
    expect(await response.json()).toEqual({
      error: "This file exceeds the 20 MB limit.",
    });
  });
});

test("an administrator makes an API key and a webhook, an app sends and downloads an envelope and hears each step, and revoking the key stops it", async ({
  baseURL,
  browser,
  page,
  playwright,
}) => {
  const database = new pg.Client({ connectionString: e2eDatabaseUrl });
  let adminEmail = "";

  await database.connect();

  try {
    adminEmail =
      (
        await database.query<{ email: string }>(
          `select email from public."user" where role = 'admin' order by "createdAt" limit 1`,
        )
      ).rows[0]?.email ?? "";
    // This test's sign-in comes between others, so the two-step test after
    // it would be the fourth sign-in in ten seconds.
    await startSignInWindowAfresh(database);
  } finally {
    await database.end();
  }

  expect(adminEmail).not.toBe("");

  // A separate client, with no session cookie: only the key gets it in.
  const api = await playwright.request.newContext({ baseURL });
  let key = "";

  await test.step("the key is made in Settings and shown once", async () => {
    await page.goto("/login");
    await page.getByLabel("E-mail").fill(adminEmail);
    await page.getByLabel("Senha").fill(PASSWORD);
    await page.getByRole("button", { name: "Entrar" }).click();
    await expect(page).toHaveURL(/\/dashboard$/);
    await page.goto("/settings");
    await page
      .getByPlaceholder("Ex.: Aplicativo de cobrança")
      .fill("Billing app");
    await page.getByRole("button", { name: "Criar chave" }).click();

    key =
      (await page.getByTestId("new-api-key").locator("code").textContent()) ??
      "";
    expect(key).toMatch(/^sdk_[A-Za-z0-9_-]{43}$/);
    await page.getByRole("button", { name: "Concluir" }).click();
    await expect(page.getByTestId("new-api-key")).toHaveCount(0);
    await expect(
      page
        .getByRole("list", { name: "Chaves de API" })
        .getByText(key.slice(0, 12)),
    ).toBeVisible();
  });

  await test.step("the API answers to the key and to nothing else", async () => {
    const me = await api.get("/api/v1/me", {
      headers: { authorization: `Bearer ${key}` },
    });

    expect(me.status()).toBe(200);
    expect(me.headers()["ratelimit-limit"]).toBe("600");
    expect(await me.json()).toMatchObject({
      key: { name: "Billing app", scope: "write" },
      user: { email: adminEmail },
    });

    const anonymous = await api.get("/api/v1/me");

    expect(anonymous.status()).toBe(401);
    expect(await anonymous.json()).toMatchObject({
      error: { code: "unauthorized" },
    });
  });

  const receiver = await startWebhookReceiver();
  let webhookSecret = "";

  await test.step("a webhook endpoint is added in Settings, and its test event arrives signed", async () => {
    await page
      .getByPlaceholder("https://app.example.com/webhooks/signudoc")
      .fill(receiver.url);
    await page
      .getByPlaceholder("What this endpoint is for")
      .fill("Billing app");
    await page.getByRole("button", { name: "Adicionar endpoint" }).click();

    webhookSecret =
      (await page
        .getByTestId("new-webhook-secret")
        .locator("code")
        .textContent()) ?? "";
    expect(webhookSecret).toMatch(/^whsec_/);
    await page
      .getByTestId("new-webhook-secret")
      .getByRole("button", { name: "Concluir" })
      .click();

    const endpoints = page.getByRole("list", { name: "Endpoints de webhook" });

    await expect(endpoints.getByText(receiver.url)).toBeVisible();
    await endpoints.getByRole("button", { name: "Enviar teste" }).click();
    await expect(
      page.getByText("O evento de teste foi entregue"),
    ).toBeVisible();
    expect(receiver.received.map((webhook) => webhook.json.type)).toEqual([
      "webhook.test",
    ]);
    expect(hasValidSignature(receiver.received[0]!, webhookSecret)).toBe(true);
  });

  await test.step("an app creates and sends an envelope, a signer signs, and the app downloads it", async () => {
    const auth = { authorization: `Bearer ${key}` };
    const signerEmail = `api-signer+${String(Date.now())}@example.com`;
    const pdfPath = await writeSamplePdf(
      test.info().outputPath("api-agreement.pdf"),
    );
    const { readFile } = await import("node:fs/promises");
    const data = {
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
      metadata: { invoice: "INV-1042" },
      send: { expiresInDays: 7, permittedUseConfirmed: true },
      signers: [{ email: signerEmail, name: "Casey Client", ref: "client" }],
      title: "API service agreement",
    };
    const created = await api.post("/api/v1/envelopes", {
      headers: { ...auth, "idempotency-key": "order-1042" },
      multipart: {
        data: JSON.stringify(data),
        file: {
          buffer: await readFile(pdfPath),
          mimeType: "application/pdf",
          name: "agreement.pdf",
        },
      },
    });

    expect(created.status()).toBe(201);

    const envelope = (await created.json()) as {
      id: string;
      metadata: unknown;
      signers: Array<{ ref: string; status: string }>;
      status: string;
    };

    expect(envelope).toMatchObject({
      metadata: { invoice: "INV-1042" },
      signers: [{ ref: "client", status: "notified" }],
      status: "sent",
    });

    // The same request again is the same envelope, not a second one.
    const retried = await api.post("/api/v1/envelopes", {
      headers: { ...auth, "idempotency-key": "order-1042" },
      multipart: {
        data: JSON.stringify(data),
        file: {
          buffer: await readFile(pdfPath),
          mimeType: "application/pdf",
          name: "agreement.pdf",
        },
      },
    });

    expect(retried.headers()["idempotent-replayed"]).toBe("true");
    expect(((await retried.json()) as { id: string }).id).toBe(envelope.id);

    const invitation = await waitForEmail({
      template: "signing_invitation",
      to: signerEmail,
    });
    const signer = await browser.newContext();
    const signerPage = await signer.newPage();

    await signerPage.goto(extractLink(invitation.text, "/sign/"));

    const consent = signerPage.getByRole("dialog", {
      name: "Antes de assinar",
    });

    await consent
      .getByRole("checkbox", {
        name: "Concordo com o uso de documentos e assinaturas eletrônicas",
      })
      .check();
    await consent
      .getByRole("button", { name: "Concordar e continuar" })
      .click();
    await signerPage
      .getByRole("button", { exact: true, name: "Assinatura" })
      .click();
    await signerPage
      .getByRole("dialog", { name: "Adicionar assinatura" })
      .getByRole("button", { name: "Aplicar assinatura" })
      .click();
    await signerPage.getByRole("button", { name: "Finalizar" }).click();
    await signerPage
      .getByRole("dialog", { name: "Finalizar assinatura?" })
      .getByRole("button", { name: "Finalizar assinatura" })
      .click();
    await expect(signerPage).toHaveURL(/\/sign\/[^/]+\/done/);
    await signer.close();

    // A cut-off body, or JSON that is not an object, is refused, never
    // read as "no reason given". Sent as bytes: Playwright would turn a
    // string that is not JSON into a JSON string.
    for (const data of [Buffer.from('{"reason":'), Buffer.from('"stop"')]) {
      const refused = await api.post(`/api/v1/envelopes/${envelope.id}/void`, {
        data,
        headers: { ...auth, "content-type": "application/json" },
      });

      expect(refused.status(), await refused.text()).toBe(400);
    }

    const finished = await api.get(`/api/v1/envelopes/${envelope.id}`, {
      headers: auth,
    });

    expect(await finished.json()).toMatchObject({
      files: {
        certificate: `/api/v1/envelopes/${envelope.id}/files/certificate`,
        signed: `/api/v1/envelopes/${envelope.id}/files/signed`,
      },
      signers: [{ status: "signed" }],
      status: "completed",
    });

    for (const file of ["signed", "certificate"]) {
      const download = await api.get(
        `/api/v1/envelopes/${envelope.id}/files/${file}`,
        { headers: auth },
      );

      expect(download.status()).toBe(200);
      expect(download.headers()["content-type"]).toContain("application/pdf");
      expect((await download.body()).subarray(0, 5).toString()).toBe("%PDF-");
    }

    const events = (await (
      await api.get(`/api/v1/envelopes/${envelope.id}/events`, {
        headers: auth,
      })
    ).json()) as { data: Array<{ event: string }> };

    expect(events.data.map((event) => event.event)).toEqual(
      expect.arrayContaining([
        "created",
        "sent",
        "viewed",
        "signed",
        "completed",
      ]),
    );

    const list = (await (
      await api.get("/api/v1/envelopes?status=completed&limit=5", {
        headers: auth,
      })
    ).json()) as { data: Array<{ id: string }> };

    expect(list.data.map((item) => item.id)).toContain(envelope.id);

    // Each step reached the app, signed, carrying the envelope.
    await expect
      .poll(() =>
        receiver.received
          .filter((webhook) => webhook.json.type !== "webhook.test")
          .map((webhook) => webhook.json.type)
          .sort(),
      )
      .toEqual([
        "envelope.completed",
        "envelope.sent",
        "signer.signed",
        "signer.viewed",
      ]);

    for (const webhook of receiver.received) {
      expect(hasValidSignature(webhook, webhookSecret)).toBe(true);
    }

    const completedHook = receiver.received.find(
      (webhook) => webhook.json.type === "envelope.completed",
    );

    expect(completedHook?.json.data).toMatchObject({
      envelope: {
        files: { signed: `/api/v1/envelopes/${envelope.id}/files/signed` },
        id: envelope.id,
        metadata: { invoice: "INV-1042" },
        status: "completed",
      },
      owner: { email: adminEmail },
    });

    const deliveries = (await (
      await api.get("/api/v1/webhook-deliveries?type=envelope.completed", {
        headers: auth,
      })
    ).json()) as { data: Array<{ envelopeId: string; status: string }> };

    expect(deliveries.data[0]).toMatchObject({
      envelopeId: envelope.id,
      status: "delivered",
    });

    const openapi = await api.get("/api/v1/openapi.json");

    expect(openapi.status()).toBe(200);
    expect(((await openapi.json()) as { openapi: string }).openapi).toBe(
      "3.1.0",
    );
  });

  await test.step("a revoked key is refused at once", async () => {
    await page.getByRole("button", { name: "Revogar Billing app" }).click();
    await page.getByRole("button", { name: "Revogar", exact: true }).click();
    await expect(
      page.getByRole("list", { name: "Chaves de API" }).getByText("Revogada"),
    ).toBeVisible();

    const refused = await api.get("/api/v1/me", {
      headers: { authorization: `Bearer ${key}` },
    });

    expect(refused.status()).toBe(401);
  });

  await api.dispose();
  await receiver.close();
});

test("an app shows the signing page in its own site, only on a site an administrator allowed, and hears that it was signed", async ({
  baseURL,
  browser,
  page,
  playwright,
}) => {
  const database = new pg.Client({ connectionString: e2eDatabaseUrl });
  let adminEmail = "";

  await database.connect();

  try {
    adminEmail =
      (
        await database.query<{ email: string }>(
          `select email from public."user" where role = 'admin' order by "createdAt" limit 1`,
        )
      ).rows[0]?.email ?? "";
    // Like the API key test, this one signs in just before the two-step
    // test: start the sign-in window afresh.
    await startSignInWindowAfresh(database);
  } finally {
    await database.end();
  }

  expect(adminEmail).not.toBe("");

  const api = await playwright.request.newContext({ baseURL });
  const portal = await startEmbedParent();
  const stranger = await startEmbedParent();
  let key = "";

  await test.step("an administrator makes a key and allows the app's site", async () => {
    await page.goto("/login");
    await page.getByLabel("E-mail").fill(adminEmail);
    await page.getByLabel("Senha").fill(PASSWORD);
    await page.getByRole("button", { name: "Entrar" }).click();
    await expect(page).toHaveURL(/\/dashboard$/);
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
        .getByRole("list", { name: "Sites allowed to embed signing" })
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
    await frame.getByRole("button", { name: "Finalizar" }).click();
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
    await context.close();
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

  await api.dispose();
  await portal.close();
  await stranger.close();
});

test("two-step sign-in: an administrator sets it up and requires it of everyone", async ({
  browser,
  page,
}) => {
  const database = new pg.Client({ connectionString: e2eDatabaseUrl });
  let adminEmail = "";
  let memberEmail = "";

  await database.connect();

  try {
    adminEmail =
      (
        await database.query<{ email: string }>(
          `select email from public."user" where role = 'admin' order by "createdAt" limit 1`,
        )
      ).rows[0]?.email ?? "";
    memberEmail =
      (
        await database.query<{ email: string }>(
          `
            select u.email from public."user" u
            where u.role = 'user' and u."emailVerified"
              and exists (
                select 1 from public.account a
                where a."userId" = u.id and a.password is not null
              )
            order by u."createdAt" limit 1
          `,
        )
      ).rows[0]?.email ?? "";
  } finally {
    await database.end();
  }

  expect(adminEmail).not.toBe("");
  expect(memberEmail).not.toBe("");

  let key = "";
  let backupCode = "";

  await test.step("requiring it is refused until the administrator uses it", async () => {
    await page.goto("/login");
    await page.getByLabel("E-mail").fill(adminEmail);
    await page.getByLabel("Senha").fill(PASSWORD);
    await page.getByRole("button", { name: "Entrar" }).click();
    await expect(page).toHaveURL(/\/dashboard$/);
    await page.goto("/settings");
    await page
      .getByRole("button", { name: "Exigir verificação em duas etapas" })
      .click();
    await expect(
      page.getByText(/Set up two-step sign-in for your own account first/),
    ).toBeVisible();
  });

  await test.step("the administrator sets up an authenticator app", async () => {
    await page
      .getByRole("button", { name: "Configurar verificação em duas etapas" })
      .click();
    await page.getByLabel("Sua senha").fill(PASSWORD);
    await page.getByRole("button", { name: "Continuar" }).click();
    await expect(
      page.getByRole("img", {
        name: "Código QR para o aplicativo autenticador",
      }),
    ).toBeVisible();

    key = (await page.getByTestId("totp-secret").textContent()) ?? "";
    backupCode =
      (await page
        .getByRole("list", { name: "Códigos de recuperação" })
        .getByRole("listitem")
        .first()
        .textContent()) ?? "";

    expect(key.replace(/\s/g, "")).toMatch(/^[A-Z2-7]+$/);
    expect(backupCode).not.toBe("");

    await page.getByLabel("Código de 6 dígitos").fill(totpCode(key));
    await page
      .getByRole("button", { name: "Ativar verificação em duas etapas" })
      .click();
    await expect(
      page.getByRole("button", { name: "Gerar novos códigos de recuperação" }),
    ).toBeVisible();
  });

  await test.step("and requires it of everyone", async () => {
    await page
      .getByRole("button", { name: "Exigir verificação em duas etapas" })
      .click();
    await expect(page.getByText("Obrigatória para todos")).toBeVisible();
  });

  await test.step("signing in now asks for the second step; a backup code works", async () => {
    const context = await browser.newContext({
      // Better Auth allows three sign-ins per address in ten seconds. Each
      // browser here gets its own address so the steps do not race it.
      extraHTTPHeaders: { "x-forwarded-for": "198.51.100.21" },
    });
    const adminPage = await context.newPage();

    await adminPage.goto("/login");
    await adminPage.getByLabel("E-mail").fill(adminEmail);
    await adminPage.getByLabel("Senha").fill(PASSWORD);
    await adminPage.getByRole("button", { name: "Entrar" }).click();
    await expect(
      adminPage.getByRole("heading", { name: "Informe seu código" }),
    ).toBeVisible();
    await adminPage
      .getByRole("button", {
        name: "Perdeu o celular? Use um código de recuperação",
      })
      .click();
    await adminPage.getByLabel("Código de recuperação").fill(backupCode);
    await adminPage.getByRole("button", { name: "Continuar" }).click();
    await expect(adminPage).toHaveURL(/\/dashboard$/);
    await context.close();
  });

  await test.step("someone without it is asked to set it up before anything else", async () => {
    const context = await browser.newContext({
      // Better Auth allows three sign-ins per address in ten seconds. Each
      // browser here gets its own address so the steps do not race it.
      extraHTTPHeaders: { "x-forwarded-for": "198.51.100.22" },
    });
    const memberPage = await context.newPage();

    await memberPage.goto("/login");
    await memberPage.getByLabel("E-mail").fill(memberEmail);
    await memberPage.getByLabel("Senha").fill(PASSWORD);
    await memberPage.getByRole("button", { name: "Entrar" }).click();
    await expect(memberPage).toHaveURL(/\/two-step-setup$/);
    await expect(
      memberPage.getByRole("heading", {
        name: "Configure a verificação em duas etapas",
      }),
    ).toBeVisible();

    // The API refuses too, not only the pages.
    const envelopes = await memberPage.request.post("/api/envelopes", {
      data: {},
    });

    expect(envelopes.status()).toBe(403);
    await memberPage.goto("/dashboard");
    await expect(memberPage).toHaveURL(/\/two-step-setup$/);
    await context.close();
  });

  await test.step("the site audit trail has all of it", async () => {
    const siteAudit = (await (
      await page.request.get("/api/admin/audit")
    ).json()) as {
      chain: { ok: boolean };
      events: { event: string; metadata: Record<string, unknown> | null }[];
    };

    expect(siteAudit.chain.ok).toBe(true);

    const events = siteAudit.events.map((event) => event.event);

    expect(events).toContain("two_factor_enabled");
    expect(events).toContain("two_factor_requirement_changed");
    expect(
      siteAudit.events.some(
        (event) =>
          event.event === "sign_in_succeeded" &&
          event.metadata?.secondStep === "backup_code",
      ),
    ).toBe(true);
  });

  await test.step("session limits are saved and recorded", async () => {
    await page
      .getByLabel("Encerrar sessão após inatividade de")
      .selectOption({ label: "8 horas" });
    await page
      .getByRole("button", { name: "Salvar limites de sessão" })
      .click();
    await expect(page.getByText("Limites de sessão salvos.")).toBeVisible();
    // Still signed in: the page's own session is well within the limit.
    await page.reload();
    await expect(
      page.getByLabel("Encerrar sessão após inatividade de"),
    ).toHaveValue("480");
  });

  await test.step("the requirement can be lifted again", async () => {
    await page
      .getByRole("button", {
        name: "Deixar de exigir verificação em duas etapas",
      })
      .click();
    await expect(page.getByText("Opcional", { exact: true })).toBeVisible();
  });
});
