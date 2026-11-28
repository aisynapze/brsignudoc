import { expect, test } from "@playwright/test";
import { createHash, createHmac, randomUUID } from "node:crypto";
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
import { RELEASE_MIGRATIONS } from "../src/lib/release-migrations";
import { buildEnvelopeOriginalPdfKey } from "../src/lib/services/storage-keys";

// Keep Playwright\u2019s CommonJS transform away from native server ESM imports.
function fixture<T>(input: object): T {
  return JSON.parse(
    execFileSync(
      process.execPath,
      [
        "--disable-warning=MODULE_TYPELESS_PACKAGE_JSON",
        "e2e/support/whatsapp-native-fixture.mjs",
      ],
      {
        input: JSON.stringify(input),
        encoding: "utf8",
        env: {
          ...process.env,
          E2E_DATABASE_URL: e2eDatabaseUrl,
          E2E_FIXTURE_STORAGE_DIR: path.join(e2eDataDir, "storage"),
        },
        timeout: 30000,
      },
    ),
  );
}

test("owner observes authenticated WhatsApp receipts independently of signing, nonowner never receives history", async ({
  page,
  browser,
  baseURL,
}) => {
  const email = fixtureAdminEmail;
  const db = new pg.Pool({ connectionString: e2eDatabaseUrl });
  const account = { wabaId: "123456789", phoneNumberId: "987654321" };
  const secret = "synthetic-whatsapp-browser-secret";
  const token = issueOpaqueToken({ expiresInSeconds: 3600 });
  const now = Math.floor(Date.now() / 1000);
  const envelopeId = randomUUID(),
    signerId = randomUUID(),
    otherOwnerId = randomUUID();
  const title = "Documento WhatsApp fixture";
  try {
    await signInAsFixtureAdmin(page, baseURL!);
    await page.goto("/settings#installation-readiness");
    const readiness = page.getByRole("region", {
      name: "Prontidão da instalação",
    });
    await expect(readiness).toBeVisible();
    await expect(
      readiness.getByText("Lançamento brasileiro completo bloqueado"),
    ).toBeVisible();
    await expect(
      readiness.getByText(
        new RegExp(
          RELEASE_MIGRATIONS.length +
            "/" +
            RELEASE_MIGRATIONS.length +
            " aplicadas",
        ),
      ),
    ).toBeVisible();
    await readiness
      .getByRole("button", { name: "Atualizar diagnóstico" })
      .click();
    await expect(
      readiness.getByText("Lançamento brasileiro completo bloqueado"),
    ).toBeVisible();
    const owner = await db.query<{ id: string }>(
      'select id from public."user" where email=$1',
      [email],
    );
    const userId = owner.rows[0]!.id;
    const source = await PDFDocument.create();
    source.addPage([612, 792]);
    const bytes = await source.save();
    const key = buildEnvelopeOriginalPdfKey({ userId, envelopeId });
    fixture({
      operation: "store",
      key,
      bytes: Buffer.from(bytes).toString("base64"),
    });
    await db.query(
      `insert into envelopes(id,user_id,title,status,source_pdf_key,source_pdf_filename,source_pdf_size_bytes,page_count,source_pdf_hash,sent_at,expires_at)
      values($1,$2,$3,'sent',$4,'fixture.pdf',$5,1,$6,$7,$8)`,
      [
        envelopeId,
        userId,
        title,
        key,
        bytes.length,
        createHash("sha256").update(bytes).digest("hex"),
        now,
        now + 3600,
      ],
    );
    await db.query(
      "insert into envelope_pages(id,envelope_id,page_number,width_pt,height_pt) values($1,$2,1,612,792)",
      [randomUUID(), envelopeId],
    );
    await db.query(
      `insert into signers(id,envelope_id,name,email,sign_order,status,signing_token_hash,signing_token_expires_at,turn_started_at,last_notified_at,whatsapp_phone,whatsapp_opt_in_at,whatsapp_opt_in_source)
      values($1,$2,'Recipient Fixture','recipient@example.test',1,'notified',$3,$4,$5,$5,'+5516912345678',$5,'sender_attestation')`,
      [signerId, envelopeId, token.tokenHash, token.exp, now],
    );
    await db.query(
      "insert into fields(id,envelope_id,signer_id,type,page,x,y,width,height) values($1,$2,$3,'signature',1,0.1,0.1,0.2,0.05)",
      [randomUUID(), envelopeId, signerId],
    );
    const begin = (purpose: "initial" | "manual_reminder") =>
      fixture<string>({
        operation: "begin",
        data: { signerId, purpose, account },
        now,
      });
    const finish = (attempt: string, result: object) =>
      fixture({ operation: "finish", account, attempt, result, now });
    const messageId = "wamid.browser_private_fixture";
    const attempt = await begin("initial");
    finish(attempt, { outcome: "accepted", messageId });
    const config = {
      ...account,
      appSecret: secret,
      verifyToken: "fixture-only",
      earlyReceiptPolicy: { ttlSeconds: 60, maxUnmatched: 5 },
    };
    async function callback(status: string, id = messageId) {
      const raw = JSON.stringify({
        object: "whatsapp_business_account",
        entry: [
          {
            id: account.wabaId,
            changes: [
              {
                field: "messages",
                value: {
                  metadata: { phone_number_id: account.phoneNumberId },
                  statuses: [
                    {
                      id,
                      status,
                      timestamp: String(now),
                      recipient_id: "5516912345678",
                    },
                  ],
                },
              },
            ],
          },
        ],
      });
      expect(
        fixture<number>({
          operation: "callback",
          config,
          raw,
          signature:
            "sha256=" + createHmac("sha256", secret).update(raw).digest("hex"),
        }),
      ).toBe(200);
    }
    await page.goto("/envelopes/" + envelopeId);
    await expect(
      page.getByRole("heading", { name: title, exact: true }),
    ).toBeVisible();
    const delivery = page.getByRole("region", { name: "Entrega por WhatsApp" });
    await expect(
      delivery.getByText("Aceito pelo WhatsApp", { exact: true }),
    ).toBeVisible();
    const refresh = async () => {
      const button = delivery.getByRole("button", {
        name: "Atualizar status do WhatsApp",
      });
      await expect(button).toBeEnabled();
      await Promise.all([page.waitForEvent("load"), button.click()]);
    };
    for (const [status, label] of [
      ["sent", "Enviado"],
      ["delivered", "Entregue"],
      ["read", "Lido"],
    ] as const) {
      await callback(status);
      const stored = await db.query<{ present: boolean }>(
        `select ${status === "sent" ? "sent_at" : status === "delivered" ? "delivered_at" : "read_at"} is not null as present from whatsapp_receipt_correlations where attempt_id=$1`,
        [attempt],
      );
      expect(
        stored.rows[0]?.present,
        "verified receipt persisted before refresh",
      ).toBe(true);
      await refresh();
      await expect(
        delivery.getByText(label, { exact: true }).first(),
      ).toBeVisible();
    }
    const failed = await begin("manual_reminder");
    finish(failed, { outcome: "failed", reasonCode: "http_400" });
    await refresh();
    await expect(
      delivery.getByText("Falha no envio", { exact: true }),
    ).toBeVisible();
    const unknown = await begin("manual_reminder");
    finish(unknown, { outcome: "unknown", reasonCode: "transport_ambiguous" });
    await refresh();
    await expect(
      delivery.getByText("Status desconhecido", { exact: true }),
    ).toBeVisible();
    await delivery
      .getByText("Histórico de tentativas", { exact: true })
      .click();
    await expect(
      delivery.getByText("Convite inicial · Lido", { exact: true }),
    ).toBeVisible();
    await expect(
      delivery.getByText("Lembrete manual · Falha no envio", { exact: true }),
    ).toBeVisible();
    await expect(delivery.getByText(/não comprovam identidade/)).toBeVisible();
    for (const privateValue of [
      messageId,
      "5516912345678",
      secret,
      token.token,
    ])
      expect((await page.content()).includes(privateValue)).toBe(false);
    const recipient = await browser.newContext();
    try {
      const signerPage = await recipient.newPage();
      await signerPage.goto(baseURL + "/sign/" + token.token);
      await expect(
        signerPage.getByText("Entrega por WhatsApp", { exact: true }),
      ).toHaveCount(0);
      for (const privateValue of [messageId, "5516912345678", secret])
        expect((await signerPage.content()).includes(privateValue)).toBe(false);
    } finally {
      await recipient.close();
    }
    expect(
      (await db.query("select status from signers where id=$1", [signerId]))
        .rows[0]?.status,
    ).toBe("notified");
    await db.query(
      "update signers set whatsapp_recipient_revision=whatsapp_recipient_revision+1,whatsapp_phone=null,whatsapp_opt_in_at=null,whatsapp_opt_in_source=null where id=$1",
      [signerId],
    );
    await refresh();
    await expect(delivery).toHaveCount(0);
    // A new attempt belongs to the corrected revision. The signed-in admin
    // may view another owner's envelope, but must not get delivery history.
    await begin("manual_reminder");
    await page.reload();
    await expect(delivery).toBeVisible();
    await db.query(
      'insert into public."user"(id,name,email,role) values($1,$2,$3,$4)',
      [otherOwnerId, "Other Owner", "other-owner@example.test", "user"],
    );
    await db.query("update envelopes set user_id=$2 where id=$1", [
      envelopeId,
      otherOwnerId,
    ]);
    await page.reload();
    await expect(
      page.getByRole("heading", { name: title, exact: true }),
    ).toBeVisible();
    await expect(delivery).toHaveCount(0);
    expect((await page.content()).includes(messageId)).toBe(false);
    await db.query("update public.\"user\" set role='admin' where id=$1", [
      otherOwnerId,
    ]);
    await db.query("update public.\"user\" set role='user' where id=$1", [
      userId,
    ]);
    await page.goto("/settings");
    await expect(
      page.getByRole("region", { name: "Prontidão da instalação" }),
    ).toHaveCount(0);
  } finally {
    await db.query("update public.\"user\" set role='admin' where email=$1", [
      email,
    ]);
    await db.end();
  }
});
