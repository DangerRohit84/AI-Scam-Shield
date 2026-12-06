import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";

test("renders risk score, evidence, actions, and safe links", async ({
  page,
}) => {
  await page.goto("/");

  await page
    .getByRole("textbox", { name: /suspicious message/i })
    .fill(
      "URGENT: Your bank account will be suspended today. Share the OTP you received to verify your identity and unblock it. Verify at https://secure-login.example/verify. Call 9876543210 now.",
    );
  await page.getByRole("button", { name: "Analyze", exact: true }).click();

  const heading = page.getByRole("heading", {
    level: 2,
    name: "Your risk assessment",
  });
  await expect(heading).toBeVisible({ timeout: 15_000 });
  await expect(heading).toBeFocused();

  await expect(page.getByRole("progressbar")).toHaveAttribute(
    "aria-valuetext",
    /Risk score: \d+ out of 100/u,
  );

  await expect(
    page.getByRole("heading", { level: 3, name: "Do this now" }),
  ).toBeVisible();
  await expect(
    page.getByRole("heading", { level: 3, name: "Why this looks risky" }),
  ).toBeVisible();
  await expect(page.getByText("From your input").first()).toBeVisible();
  await expect(
    page.getByRole("heading", { level: 3, name: "Verify safely" }),
  ).toBeVisible();
  await expect(
    page.getByRole("heading", { level: 3, name: "Report and recover" }),
  ).toBeVisible();

  await expect(page.getByText(/secure-login\.example/u).first()).toBeVisible();
  await expect(
    page.locator('a[href*="secure-login.example"]'),
  ).toHaveCount(0);

  await page.getByRole("button", { name: "Check another item" }).click();
  await expect(
    page.getByRole("heading", { name: "Your risk assessment" }),
  ).toHaveCount(0);
  const formHeading = page.getByRole("heading", {
    level: 2,
    name: "Analyze a suspicious message",
  });
  await expect(formHeading).toBeFocused();
});

test("renders a low result without a guarantee and passes axe @a11y", async ({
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
  await expect(
    page.getByRole("heading", { name: "Report and recover" }),
  ).toHaveCount(0);

  const results = await new AxeBuilder({ page }).analyze();
  expect(results.violations).toEqual([]);
});

test("keeps form above the fold on desktop and auto-scrolls ordered results on mobile", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto("/");

  const textboxDesktop = page.getByRole("textbox", { name: /suspicious message/i });
  const analyzeDesktop = page.getByRole("button", { name: "Analyze", exact: true });
  const textboxBox = await textboxDesktop.boundingBox();
  const analyzeBox = await analyzeDesktop.boundingBox();
  expect(textboxBox).not.toBeNull();
  expect(analyzeBox).not.toBeNull();
  expect((textboxBox?.y ?? 999) + (textboxBox?.height ?? 0)).toBeLessThanOrEqual(800);
  expect((analyzeBox?.y ?? 999) + (analyzeBox?.height ?? 0)).toBeLessThanOrEqual(800);

  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/");

  const hasOverflow = await page.evaluate(
    () => document.documentElement.scrollWidth > window.innerWidth,
  );
  expect(hasOverflow).toBe(false);

  await page
    .getByRole("textbox", { name: /suspicious message/i })
    .fill(
      "URGENT: Your bank account will be suspended today. Share the OTP you received to verify your identity and unblock it. Verify at https://secure-login.example/verify. Call 9876543210 now.",
    );
  await page.getByRole("button", { name: "Analyze", exact: true }).click();

  const heading = page.getByRole("heading", {
    level: 2,
    name: "Your risk assessment",
  });
  await expect(heading).toBeVisible({ timeout: 15_000 });
  await expect(heading).toBeFocused();

  await expect
    .poll(async () => (await heading.boundingBox())?.y ?? 999)
    .toBeLessThan(200);

  const progress = page.getByRole("progressbar");
  await expect(progress).toHaveClass(/risk-progress-(high|critical)/u);

  const verifyBox = await page
    .getByRole("heading", { level: 3, name: "Verify safely" })
    .boundingBox();
  const whyBox = await page
    .getByRole("heading", { level: 3, name: "Why this looks risky" })
    .boundingBox();
  expect(verifyBox).not.toBeNull();
  expect(whyBox).not.toBeNull();
  expect(verifyBox?.y ?? 9999).toBeLessThan(whyBox?.y ?? 0);
});
