import { expect, test } from "@playwright/test";

const PHISHING_TEXT =
  "URGENT: Your bank account will be suspended today. Share the OTP you " +
  "received to verify your identity and unblock it. Verify at " +
  "https://secure-login.example/verify. Call 9876543210 now.";

test("phishing message returns a high/critical result with evidence and actions", async ({
  page,
}) => {
  await page.goto("/");

  await page.getByRole("textbox", { name: /suspicious message/i }).fill(PHISHING_TEXT);
  await page.getByRole("button", { name: "Analyze", exact: true }).click();

  await expect(
    page.getByRole("heading", { level: 2, name: "Your risk assessment" }),
  ).toBeVisible({ timeout: 15_000 });
  await expect(page.getByText(/High risk|Critical risk/u)).toBeVisible();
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
    page.getByText(/cannot guarantee|not a guarantee/iu).first(),
  ).toBeVisible();
});

test("benign reminder is low risk and does not promise safety", async ({ page }) => {
  await page.goto("/");

  await page
    .getByRole("textbox", { name: /suspicious message/i })
    .fill(
      "Hi, this is a reminder that our team meeting is tomorrow at 10:00 in the usual room. No action is needed if you already added it to your calendar.",
    );
  await page.getByRole("button", { name: "Analyze", exact: true }).click();

  await expect(page.getByText("Low risk")).toBeVisible({ timeout: 15_000 });
  await expect(page.getByText(/not a guarantee/iu).first()).toBeVisible();
  await expect(page.getByText(/no individual scam signals/iu)).toBeVisible();
});

test("offer, email, and social-engineering modes return complete results", async ({
  page,
}) => {
  await page.goto("/");

  const cases = [
    {
      mode: "Offer",
      field: /offer or deal/i,
      text:
        "Congratulations! You won a shopping voucher. Pay a small processing fee at https://prize-claim.example/winner",
    },
    {
      mode: "Email",
      field: /email content/i,
      text:
        "From: support@bank-alerts.example\nSubject: Urgent account review\n\n" +
        "Your account is locked. Confirm your password at https://bank-verify.example/login within 24 hours or it will be closed.",
    },
    {
      mode: "Message",
      field: /suspicious message/i,
      text:
        "This is Inspector Sharma from cyber police. A parcel with illegal items is in your name. Stay on the call and transfer 50,000 rupees to this UPI ID to avoid arrest.",
    },
  ] as const;

  for (const item of cases) {
    await page.getByRole("radio", { name: item.mode, exact: true }).check();
    await page.getByRole("textbox", { name: item.field }).fill(item.text);
    await page.getByRole("button", { name: "Analyze", exact: true }).click();

    await expect(
      page.getByRole("heading", { level: 2, name: "Your risk assessment" }),
    ).toBeVisible({ timeout: 15_000 });
    await expect(page.getByRole("progressbar")).toHaveAttribute(
      "aria-valuetext",
      /Risk score: \d+ out of 100/u,
    );

    await page.getByRole("button", { name: "Check another item" }).click();
    await expect(
      page.getByRole("heading", { level: 2, name: "Analyze a suspicious message" }),
    ).toBeFocused();
  }
});

test("validation focuses the error summary and preserves an actionable message", async ({
  page,
}) => {
  await page.goto("/");

  await page.getByRole("button", { name: "Analyze", exact: true }).click();

  const summary = page.getByRole("alert", { name: /please check the form/i });
  await expect(summary).toBeFocused();
  await expect(summary).toContainText(/enter a message/i);
  const textbox = page.getByRole("textbox", { name: /suspicious message/i });
  await expect(textbox).toHaveAttribute("aria-invalid", "true");
  await expect(textbox).toHaveAttribute("aria-describedby", /analyze-text-error/u);
});

test("rate-limit response becomes an accessible alert without losing input", async ({
  page,
}) => {
  await page.route("**/api/analyze", async (route) => {
    await route.fulfill({
      status: 429,
      contentType: "application/json",
      headers: { "Retry-After": "60" },
      body: JSON.stringify({
        error: {
          code: "rate_limited",
          message: "Too many requests. Try again shortly.",
        },
        requestId: "smoke-rate-limit",
      }),
    });
  });

  await page.goto("/");
  const textbox = page.getByRole("textbox", { name: /suspicious message/i });
  await textbox.fill(PHISHING_TEXT);
  await page.getByRole("button", { name: "Analyze", exact: true }).click();

  const alert = page.getByRole("alert").filter({ hasText: /too many requests/iu });
  await expect(alert).toBeVisible();
  await expect(textbox).toHaveValue(PHISHING_TEXT);
  await expect(page.getByRole("button", { name: "Try again" })).toBeVisible();
});

test("blocked URL destinations are explained without auto-linking", async ({ page }) => {
  await page.goto("/");

  await page.getByRole("radio", { name: "Website", exact: true }).check();
  await page.getByRole("textbox", { name: /website url/i }).fill("http://127.0.0.1/");
  await page.getByRole("button", { name: "Analyze", exact: true }).click();

  await expect(
    page.getByRole("heading", { level: 2, name: "Your risk assessment" }),
  ).toBeVisible({ timeout: 15_000 });
  await expect(
    page.getByRole("heading", { level: 3, name: "We did not open this link" }),
  ).toBeVisible();
  await expect(page.locator('a[href*="127.0.0.1"]')).toHaveCount(0);

  await page.getByRole("button", { name: "Check another item" }).click();
  await page.getByRole("radio", { name: "Website", exact: true }).check();
  await page
    .getByRole("textbox", { name: /website url/i })
    .fill("https://secure-login.example/verify");
  await page.getByRole("button", { name: "Analyze", exact: true }).click();

  await expect(
    page.getByRole("heading", { level: 2, name: "Your risk assessment" }),
  ).toBeVisible({ timeout: 15_000 });
  await expect(
    page.getByRole("heading", { level: 3, name: "We did not open this link" }),
  ).toBeVisible();
  await expect(page.locator('a[href*="secure-login.example"]')).toHaveCount(0);
});
