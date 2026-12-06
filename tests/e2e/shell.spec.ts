import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";

test("renders the accessible placeholder shell", async ({ page }) => {
  await page.goto("/");

  await expect(
    page.getByRole("link", { name: "Skip to main content" }),
  ).toHaveAttribute("href", "#main-content");
  await expect(
    page.getByRole("heading", {
      level: 1,
      name: /check a message, offer, email, or link/i,
    }),
  ).toBeVisible();
  await expect(page.getByRole("main")).toHaveAttribute("id", "main-content");
  await expect(page.getByText("No account. No stored scans.")).toBeVisible();
});

test("has no automatically detectable accessibility violations @a11y", async ({
  page,
}) => {
  await page.goto("/");

  const results = await new AxeBuilder({ page }).analyze();

  expect(results.violations).toEqual([]);
});
