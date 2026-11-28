import { expect, type Page } from "@playwright/test";
import { mkdir } from "node:fs/promises";
import path from "node:path";

/** Only call at a known synthetic screen, never while credentials or API keys are visible. */
export async function captureP1(page: Page, name: string) {
  if (process.env.E2E_P1_SCREENSHOTS !== "1") return;
  const dir = path.resolve("p1-screenshots");
  await mkdir(dir, { recursive: true });
  await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(1);
  await page.screenshot({ path: path.join(dir, name + ".png"), animations: "disabled" });
}
