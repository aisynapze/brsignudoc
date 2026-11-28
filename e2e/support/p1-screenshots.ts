import { expect, type Page } from "@playwright/test";
import { mkdir } from "node:fs/promises";
import path from "node:path";

/** Only call at a known synthetic screen, never while credentials or API keys are visible. */
export async function captureP1(page: Page, name: string) {
  if (process.env.E2E_P1_SCREENSHOTS !== "1") return;
  const dir = path.resolve("p1-screenshots");
  await mkdir(dir, { recursive: true });
  try {
    await expect
      .poll(() =>
        page.evaluate(
          () => document.documentElement.scrollWidth - window.innerWidth,
        ),
      )
      .toBeLessThanOrEqual(1);
  } catch (error) {
    // Report only geometry and structural tag/slot identifiers, never text,
    // field values, document names, credentials, or URLs.
    const geometry = await page.evaluate(() => ({
      viewport: window.innerWidth,
      document: document.documentElement.scrollWidth,
      offenders: Array.from(document.querySelectorAll("body *"))
        .map((element) => {
          const rect = element.getBoundingClientRect();
          return {
            tag: element.tagName,
            slot: element.getAttribute("data-slot"),
            left: Math.round(rect.left),
            right: Math.round(rect.right),
            width: Math.round(rect.width),
          };
        })
        .filter(
          (rect) =>
            rect.right > window.innerWidth + 1 &&
            rect.width > window.innerWidth,
        )
        .sort((a, b) => b.right - a.right)
        .slice(0, 12),
    }));
    console.error("P1_VIEWPORT_OVERFLOW", name, JSON.stringify(geometry));
    throw error;
  }
  await page.screenshot({
    path: path.join(dir, name + ".png"),
    animations: "disabled",
  });
}
