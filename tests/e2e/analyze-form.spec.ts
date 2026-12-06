import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";

test("validates, fills an example, and renders a deterministic result", async ({
  page,
}) => {
  await page.goto("/");

  const group = page.getByRole("group", {
    name: /what are you checking/i,
  });
  await expect(group).toBeVisible();
  await expect(group.getByRole("radio")).toHaveCount(4);
  await expect(page.getByLabel(/simplify wording with ai/i)).toHaveCount(0);

  await page.getByRole("button", { name: "Analyze", exact: true }).click();

  const summary = page.getByRole("alert", {
    name: /please check the form/i,
  });
  await expect(summary).toBeFocused();
  await expect(summary).toContainText(/enter a message/i);

  await page.getByRole("button", { name: /use example message/i }).click();

  const textarea = page.getByRole("textbox", {
    name: /suspicious message/i,
  });
  await expect(textarea).not.toHaveValue("");
  await expect(summary).toHaveCount(0);

  await page.getByRole("button", { name: "Analyze", exact: true }).click();

  await expect(
    page.getByRole("heading", { name: "Your risk assessment" }),
  ).toBeVisible({ timeout: 15_000 });
  await expect(page.getByRole("progressbar")).toHaveAttribute(
    "aria-valuetext",
    /risk score/i,
  );
  await expect(
    page.locator(".result-view").getByText(/educational tool/i),
  ).toBeVisible();
});

test("keeps the validation state accessible @a11y", async ({ page }) => {
  await page.goto("/");

  await page.getByRole("button", { name: "Analyze", exact: true }).click();
  await expect(
    page.getByRole("alert", { name: /please check the form/i }),
  ).toBeFocused();

  const results = await new AxeBuilder({ page }).analyze();

  expect(results.violations).toEqual([]);
});
