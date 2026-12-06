import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";

import { quizQuestions } from "../../src/content/quiz/questions";

test.describe("routes and states", () => {
  const routes = [
    { path: "/", name: "home" },
    { path: "/about", name: "about" },
    { path: "/prevention", name: "prevention" },
    { path: "/library", name: "library" },
    { path: "/library/kyc-expiry-link", name: "library detail" },
    { path: "/quiz", name: "quiz" },
    { path: "/does-not-exist", name: "404" },
  ] as const;

  for (const route of routes) {
    test(`${route.name} has no axe violations @a11y`, async ({ page }) => {
      await page.goto(route.path);
      await expect(page.getByRole("main")).toBeVisible();

      const results = await new AxeBuilder({ page }).analyze();
      expect(results.violations).toEqual([]);
    });
  }

  test("validation and result states have no axe violations @a11y", async ({
    page,
  }) => {
    await page.goto("/");

    await page.getByRole("button", { name: "Analyze", exact: true }).click();
    await expect(
      page.getByRole("alert", { name: /please check the form/i }),
    ).toBeFocused();
    const validation = await new AxeBuilder({ page }).analyze();
    expect(validation.violations).toEqual([]);

    await page
      .getByRole("textbox", { name: /suspicious message/i })
      .fill(
        "URGENT: Your bank account will be suspended today. Share the OTP you received to verify your identity and unblock it. Verify at https://secure-login.example/verify.",
      );
    await page.getByRole("button", { name: "Analyze", exact: true }).click();
    await expect(
      page.getByRole("heading", { level: 2, name: "Your risk assessment" }),
    ).toBeVisible({ timeout: 15_000 });

    const result = await new AxeBuilder({ page }).analyze();
    expect(result.violations).toEqual([]);
  });
});

test("analyze can be completed with the keyboard only @a11y", async ({ page }) => {
  await page.goto("/");

  let activeId = "";
  for (let index = 0; index < 20 && activeId !== "analyze-text"; index += 1) {
    await page.keyboard.press("Tab");
    activeId = await page.evaluate(() => document.activeElement?.id ?? "");
  }
  expect(activeId).toBe("analyze-text");

  await page.keyboard.type(
    "URGENT: Your bank account will be suspended today. Share the OTP you received to verify your identity and unblock it.",
  );
  await page.keyboard.press("Tab");
  await expect(
    page.getByRole("button", { name: /use example message/i }),
  ).toBeFocused();
  await page.keyboard.press("Tab");
  await expect(
    page.getByRole("button", { name: "Analyze", exact: true }),
  ).toBeFocused();
  await page.keyboard.press("Enter");

  await expect(
    page.getByRole("heading", { level: 2, name: "Your risk assessment" }),
  ).toBeVisible({ timeout: 15_000 });
  await expect(
    page.getByRole("heading", { level: 2, name: "Your risk assessment" }),
  ).toBeFocused();
});

test("quiz can be completed with the keyboard only @a11y", async ({ page }) => {
  await page.goto("/quiz");

  await expect(page.getByText("Question 1 of 8")).toBeVisible();

  for (let index = 0; index < quizQuestions.length; index += 1) {
    const question = quizQuestions[index];
    if (question === undefined) {
      throw new Error(`missing quiz question ${index}`);
    }
    const option = question.options.find(
      (candidate) => candidate.id === question.correctOptionId,
    );
    if (option === undefined) {
      throw new Error(`question ${question.id} has no correct option`);
    }

    const radio = page.getByRole("radio", { name: option.label });
    await radio.focus();
    await page.keyboard.press("Space");
    const submit = page.getByRole("button", { name: "Submit answer" });
    await submit.focus();
    await page.keyboard.press("Enter");
    await expect(page.getByRole("status")).toContainText(question.explanation);

    const next = page.getByRole("button", {
      name: index === quizQuestions.length - 1 ? "See score" : "Next question",
    });
    await next.focus();
    await page.keyboard.press("Enter");
  }

  await expect(
    page.getByRole("heading", { level: 2, name: "Your score" }),
  ).toBeVisible();
  await expect(page.getByText("8 out of 8")).toBeVisible();
});
