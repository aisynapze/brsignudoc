import { defineConfig } from "@playwright/test";
import base from "./playwright.config";

// Reuse the actual app, auth, disposable database and storage fixtures.
// This independent suite bootstraps its own admin and never sends live mail.
export default defineConfig({
  ...base,
  testMatch: [
    "**/br-localization.spec.ts",
    "**/br-legal.spec.ts",
    "**/mvp-signing.browser.ts",
    "**/a-setup-invitations.browser.ts",
    "**/signer-navigation.browser.ts",
    "**/embedded-signing.browser.ts",
    "**/settings-interactions.browser.ts",
    "**/template-workflow.browser.ts",
    "**/whatsapp-owner.browser.ts",
    "**/composer-links.browser.ts",
    "**/dashboard-bulk.browser.ts",
  ],
  retries: 0,
  use: { ...base.use, trace: "off", screenshot: "off", video: "off" },
});
