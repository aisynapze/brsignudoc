import { expect, type Page } from "@playwright/test";
import pg from "pg";
import { e2eDatabaseUrl, e2eSetupToken } from "../../playwright.config";
import { E2E_PASSWORD } from "./admin-session";
import { startSignInWindowAfresh } from "./sign-in-limit";

export const fixtureAdminEmail = "whatsapp-owner@example.test";

/** Actual setup/auth; idempotent for the independent settings and owner specs. */
export async function signInAsFixtureAdmin(page: Page, baseURL: string) {
  const db = new pg.Client({ connectionString: e2eDatabaseUrl });
  await db.connect();
  try {
    const existing = await db.query<{ email: string }>(
      'select email from public."user" where role=\'admin\' order by "createdAt" limit 1',
    );
    if (!existing.rows.length) {
      const response = await page.request.post("/api/setup", {
        headers: { origin: baseURL },
        data: {
          organizationName: "Settings fixture",
          supportAddress: "support@example.test",
          fullName: "Fixture Owner",
          email: fixtureAdminEmail,
          password: E2E_PASSWORD,
          setupToken: e2eSetupToken,
        },
      });
      expect(response.status()).toBe(201);
    } else expect(existing.rows[0]?.email).toBe(fixtureAdminEmail);
    await startSignInWindowAfresh(db);
  } finally {
    await db.end();
  }
  // Setup can leave an authenticated session. Check the actual session
  // endpoint, then use the normal email sign-in endpoint if necessary.
  const current = await page.request.get("/api/auth/get-session");
  const payload = await current.json().catch(() => null);
  if (!payload?.user) {
    const signIn = await page.request.post("/api/auth/sign-in/email", {
      headers: { origin: baseURL },
      data: { email: fixtureAdminEmail, password: E2E_PASSWORD },
    });
    expect(signIn.ok()).toBe(true);
  }
  await page.goto("/dashboard");
  await expect(page).toHaveURL(/\/dashboard$/);
}
