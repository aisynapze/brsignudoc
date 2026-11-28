import { captureP1 } from "./support/p1-screenshots";
import { expect, test } from "@playwright/test";
import { createHash, randomUUID } from "node:crypto";
import { execFileSync } from "node:child_process";
import path from "node:path";
import { PDFDocument } from "pdf-lib";
import pg from "pg";
import { e2eDatabaseUrl, e2eDataDir } from "../playwright.config";
import {
  fixtureAdminEmail,
  signInAsFixtureAdmin,
} from "./support/fixture-admin";
import { issueOpaqueToken } from "../src/lib/services/opaque-tokens";
import { buildEnvelopeOriginalPdfKey } from "../src/lib/services/storage-keys";

test("current signer field index and mobile next-field navigate across pages without submitting", async ({
  page,
  browser,
  baseURL,
}) => {
  // Same disposable fixture boundary used for WhatsApp; no production key,
  // delivery or provider traffic. Only setup, token lookup, consent and UI
  // navigation are under test, not full signing completion.
  expect(new URL(e2eDatabaseUrl).pathname.toLowerCase()).toContain("e2e");
  const db = new pg.Pool({ connectionString: e2eDatabaseUrl });
  const envelopeId = randomUUID(),
    signerId = randomUUID(),
    signatureId = randomUUID(),
    numberId = randomUUID();
  const token = issueOpaqueToken({ expiresInSeconds: 3600 });
  const now = Math.floor(Date.now() / 1000);
  try {
    await signInAsFixtureAdmin(page, baseURL!);
    const owner = await db.query<{ id: string }>(
      'select id from public."user" where email=$1',
      [fixtureAdminEmail],
    );
    const userId = owner.rows[0]!.id;
    const pdf = await PDFDocument.create();
    pdf.addPage([612, 792]);
    pdf.addPage([792, 612]);
    const bytes = await pdf.save();
    const key = buildEnvelopeOriginalPdfKey({ userId, envelopeId });
    execFileSync(
      process.execPath,
      [
        "--disable-warning=MODULE_TYPELESS_PACKAGE_JSON",
        "e2e/support/whatsapp-native-fixture.mjs",
      ],
      {
        input: JSON.stringify({
          operation: "store",
          key,
          bytes: Buffer.from(bytes).toString("base64"),
        }),
        env: {
          ...process.env,
          E2E_DATABASE_URL: e2eDatabaseUrl,
          E2E_FIXTURE_STORAGE_DIR: path.join(e2eDataDir, "storage"),
        },
        timeout: 30000,
      },
    );
    await db.query(
      "insert into envelopes(id,user_id,title,status,source_pdf_key,source_pdf_filename,source_pdf_size_bytes,page_count,source_pdf_hash,sent_at,expires_at) values($1,$2,'Signer navigation fixture','sent',$3,'fixture.pdf',$4,2,$5,$6,$7)",
      [
        envelopeId,
        userId,
        key,
        bytes.length,
        createHash("sha256").update(bytes).digest("hex"),
        now,
        now + 3600,
      ],
    );
    for (const [number, width, height] of [
      [1, 612, 792],
      [2, 792, 612],
    ])
      await db.query(
        "insert into envelope_pages(id,envelope_id,page_number,width_pt,height_pt) values($1,$2,$3,$4,$5)",
        [randomUUID(), envelopeId, number, width, height],
      );
    await db.query(
      "insert into signers(id,envelope_id,name,email,sign_order,status,signing_token_hash,signing_token_expires_at,turn_started_at,last_notified_at) values($1,$2,'Signer Fixture','navigation@example.test',1,'notified',$3,$4,$5,$5)",
      [signerId, envelopeId, token.tokenHash, token.exp, now],
    );
    await db.query(
      "insert into fields(id,envelope_id,signer_id,type,page,x,y,width,height,required) values($1,$2,$3,'signature',1,0.1,0.1,0.3,0.1,true),($4,$2,$3,'number',2,0.1,0.2,0.3,0.1,false)",
      [signatureId, envelopeId, signerId, numberId],
    );
    const context = await browser.newContext({
      viewport: { width: 1440, height: 900 },
    });
    try {
      const signer = await context.newPage();
      await signer.goto(baseURL + "/sign/" + token.token);
      const consent = signer.getByRole("dialog", { name: "Antes de assinar" });
      await consent.getByRole("checkbox").check();
      await consent
        .getByRole("button", { name: "Concordar e continuar" })
        .click();
      await expect(consent).toBeHidden();
      await signer
        .getByRole("button", { name: "Ir para Número · Página 2" })
        .click();
      const optional = signer.locator(
        '[data-current-signing-field="' + numberId + '"] input',
      );
      await expect(optional).toBeFocused();
      await captureP1(signer, "07-signer-desktop");
      await expect(
        signer.getByRole("button", { name: "Ir para Número · Página 2" }),
      ).toContainText("Opcional");
      await optional.fill("invalid");
      await expect(
        signer.getByRole("button", { name: "Ir para Número · Página 2" }),
      ).toContainText("Corrigir");
      await signer.getByLabel("Somente pendentes").check();
      await expect(
        signer.getByRole("button", { name: "Ir para Número · Página 2" }),
      ).toBeVisible();
      await optional.fill("");
      await expect(
        signer.getByRole("button", { name: "Ir para Número · Página 2" }),
      ).toHaveCount(0);
      await signer.setViewportSize({ width: 390, height: 844 });
      await signer
        .getByRole("navigation", { name: "Navegação dos campos" })
        .getByRole("button", { name: "Próximo campo" })
        .click();
      await expect(
        signer.locator('[data-current-signing-field="' + signatureId + '"]'),
      ).toBeFocused();
      await expect(
        signer.getByRole("dialog", { name: "Adicionar assinatura" }),
      ).toBeHidden();
      await expect(
        signer.getByRole("progressbar", {
          name: "Progresso dos campos obrigatórios",
        }),
      ).toHaveAttribute("aria-valuenow", "0");
      await captureP1(signer, "08-signer-mobile");
      const persisted = await db.query(
        "select status,signed_at from signers where id=$1",
        [signerId],
      );
      expect(persisted.rows[0]?.status).toBe("notified");
      expect(persisted.rows[0]?.signed_at).toBeNull();
    } finally {
      await context.close();
    }
  } finally {
    await db.end();
  }
});
