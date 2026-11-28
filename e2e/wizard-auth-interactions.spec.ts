import { expect, test } from "@playwright/test";
import { signInAsAdministrator } from "./support/admin-session";

test("login password visibility and network failure recovery", async ({
  page,
}) => {
  await signInAsAdministrator(page);
  await page.request.post("/api/auth/sign-out", { data: {} });
  await page.goto("/login");
  const password = page.getByLabel("Senha", { exact: true });
  await password.fill("fixture-only-password");
  await expect(password).toHaveAttribute("type", "password");
  await page.getByRole("button", { name: "Mostrar senha" }).click();
  await expect(password).toHaveAttribute("type", "text");
  await page.getByRole("button", { name: "Ocultar senha" }).click();
  await expect(password).toHaveAttribute("type", "password");
  await page.getByLabel("E-mail", { exact: true }).fill("fixture@example.test");
  await page.route("**/api/auth/sign-in/email", (route) => route.abort());
  await page.getByRole("button", { name: "Entrar", exact: true }).click();
  await expect(page.getByRole("alert")).toBeVisible();
  await expect(
    page.getByRole("button", { name: "Entrar", exact: true }),
  ).toBeEnabled();
});
