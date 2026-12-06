import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";

import { quizQuestions } from "../../src/content/quiz/questions";

test("prevention checklist is keyboard operable and passes axe @a11y", async ({
  page,
}) => {
  await page.goto("/prevention");

  await expect(
    page.getByRole("heading", { level: 1, name: "Prevention center" }),
  ).toBeVisible();

  const status = page.getByRole("status");
  const boxes = page.getByRole("checkbox");
  await expect(boxes).toHaveCount(5);
  await expect(status).toHaveText("0 of 5 steps marked done.");

  await boxes.first().focus();
  await page.keyboard.press("Space");
  await expect(boxes.first()).toBeChecked();
  await expect(status).toHaveText("1 of 5 steps marked done.");

  await page.getByRole("button", { name: "Reset checklist" }).click();
  await expect(status).toHaveText("0 of 5 steps marked done.");

  const results = await new AxeBuilder({ page }).analyze();
  expect(results.violations).toEqual([]);
});

test("library search opens a case file and unknown slugs show 404", async ({
  page,
}) => {
  await page.goto("/library");

  await expect(
    page.getByRole("heading", { level: 1, name: "Scam library" }),
  ).toBeVisible();
  await expect(page.getByRole("status")).toHaveText("Showing 12 of 12 entries.");

  await page.getByRole("searchbox", { name: "Search the library" }).fill("otp");
  await expect(page.getByRole("status")).not.toHaveText(
    "Showing 12 of 12 entries.",
  );

  await page
    .getByRole("link", { name: "Fake customer care call asking for an OTP" })
    .click();
  await expect(
    page.getByRole("heading", {
      level: 1,
      name: "Fake customer care call asking for an OTP",
    }),
  ).toBeVisible();
  await expect(
    page.getByRole("heading", { level: 2, name: "Red flags" }),
  ).toBeVisible();
  await expect(
    page.locator('a[href*="example"]'),
  ).toHaveCount(0);

  await page.goto("/library/does-not-exist");
  await expect(
    page.getByRole("heading", { level: 1, name: "Page not found" }),
  ).toBeVisible();
  await expect(
    page.getByRole("link", { name: "Browse the library" }),
  ).toBeVisible();
});

test("quiz submits explicitly and scores locally", async ({ page }) => {
  await page.goto("/quiz");

  await expect(page.getByText("Question 1 of 8")).toBeVisible();
  const submit = page.getByRole("button", { name: "Submit answer" });
  await expect(submit).toBeDisabled();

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

    await page.getByRole("radio", { name: option.label }).check();
    await page.getByRole("button", { name: "Submit answer" }).click();
    await expect(page.getByRole("status")).toContainText(question.explanation);
    await page
      .getByRole("button", {
        name:
          index === quizQuestions.length - 1
            ? "See score"
            : "Next question",
      })
      .click();
  }

  await expect(
    page.getByRole("heading", { level: 2, name: "Your score" }),
  ).toBeVisible();
  await expect(page.getByText("8 out of 8")).toBeVisible();

  await page.getByRole("button", { name: "Start over" }).click();
  await expect(page.getByText("Question 1 of 8")).toBeVisible();
});
