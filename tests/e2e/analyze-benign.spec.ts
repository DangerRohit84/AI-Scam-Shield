import { expect, test } from "@playwright/test";

test("benign reminder remains low risk and uses cautious wording", async ({
  page,
}) => {
  await page.goto("/");

  await page
    .getByRole("textbox", { name: /suspicious message/i })
    .fill(
      "Hi Rohit, your appointment with Dr. Mehta is on Tuesday at 10:30 AM. Please arrive ten minutes early.",
    );
  await page.getByRole("button", { name: "Analyze", exact: true }).click();

  await expect(page.getByText("Low risk")).toBeVisible({ timeout: 15_000 });
  await expect(page.getByText(/not a guarantee/iu).first()).toBeVisible();
  await expect(page.getByText(/no individual scam signals/iu)).toBeVisible();
  await expect(
    page.getByRole("heading", { level: 3, name: "Report and recover" }),
  ).toHaveCount(0);
  await expect(
    page.getByRole("heading", { level: 2, name: "Your risk assessment" }),
  ).toBeFocused();
});
