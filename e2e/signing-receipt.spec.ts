import { expect, test } from "@playwright/test";

test("an invented completion URL cannot claim a signature or expose a title", async ({
  page,
}) => {
  await page.goto(
    "/sign/" + "a".repeat(43) + "/done?approved=1&title=Documento%20forjado",
  );
  await expect(
    page.getByRole("heading", {
      name: "Não foi possível confirmar esta etapa.",
    }),
  ).toBeVisible();
  await expect(page.getByText("Sua aprovação foi registrada.")).toHaveCount(0);
  await expect(
    page.getByText("Documento forjado", { exact: true }),
  ).toHaveCount(0);
});
