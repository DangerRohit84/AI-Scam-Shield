import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";

test("renders the accessible shell with skip link, nav, main, and footer", async ({
  page,
}) => {
  await page.goto("/");

  const skip = page.getByRole("link", { name: "Skip to main content" });
  await expect(skip).toHaveAttribute("href", "#main-content");
  await page.keyboard.press("Tab");
  await expect(skip).toBeFocused();

  const box = await skip.boundingBox();
  expect(box?.y ?? -1).toBeGreaterThanOrEqual(0);
  await expect(page.locator("body > *:visible").first()).toHaveClass(
    /skip-link/,
  );

  const nav = page.getByRole("navigation", { name: "Primary" });
  await expect(nav.getByRole("link")).toHaveCount(5);
  await expect(nav.getByRole("link", { name: "Home" })).toHaveAttribute(
    "href",
    "/",
  );
  await expect(nav.getByRole("link", { name: "About" })).toHaveAttribute(
    "href",
    "/about",
  );

  await expect(page.getByRole("main")).toHaveAttribute("id", "main-content");
  await expect(
    page.getByRole("heading", {
      level: 1,
      name: /check a message, offer, email, or link/i,
    }),
  ).toBeVisible();
  await expect(
    page.getByText("No account. No stored scans."),
  ).toBeVisible();
  await expect(
    page.getByText("Educational tool, not legal or financial advice."),
  ).toBeVisible();
});

test("has no automatically detectable accessibility violations @a11y", async ({
  page,
}) => {
  await page.goto("/");

  const results = await new AxeBuilder({ page }).analyze();

  expect(results.violations).toEqual([]);
});
