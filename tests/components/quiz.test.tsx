// @vitest-environment jsdom

import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { QuizFlow } from "../../src/components/quiz/QuizFlow";
import { quizQuestions } from "../../src/content/quiz/questions";
import { quizQuestionsSchema } from "../../src/domain/schemas/content";

beforeEach(() => {
  vi.spyOn(Storage.prototype, "setItem");
  vi.spyOn(Storage.prototype, "getItem");
  vi.spyOn(Storage.prototype, "removeItem");
});

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

function correctLabel(questionIndex: number): string {
  const question = quizQuestions[questionIndex];
  if (question === undefined) {
    throw new Error(`missing quiz question ${questionIndex}`);
  }
  const option = question.options.find(
    (candidate) => candidate.id === question.correctOptionId,
  );
  if (option === undefined) {
    throw new Error(`question ${question.id} has no correct option`);
  }
  return option.label;
}

describe("quiz", () => {
  it("quizHasEightQuestionsAndLocalOnlyFeedback", async () => {
    const parsed = quizQuestionsSchema.safeParse(quizQuestions);
    expect(parsed.success).toBe(true);
    expect(quizQuestions).toHaveLength(8);
    expect(quizQuestions.some((question) => question.category === "benign")).toBe(
      true,
    );
    expect(new Set(quizQuestions.map((question) => question.id)).size).toBe(8);

    for (const question of quizQuestions) {
      expect(question.options.length).toBeGreaterThanOrEqual(3);
      expect(question.options.length).toBeLessThanOrEqual(4);
      expect(
        question.options.some(
          (option) => option.id === question.correctOptionId,
        ),
      ).toBe(true);
    }

    const user = userEvent.setup();
    render(<QuizFlow />);

    expect(screen.getByText("Question 1 of 8")).toBeInTheDocument();
    expect(screen.queryByRole("timer")).not.toBeInTheDocument();
    expect(
      screen.queryByText(/time remaining|seconds left|timer/iu),
    ).not.toBeInTheDocument();

    const submit = screen.getByRole("button", { name: "Submit answer" });
    expect(submit).toBeDisabled();

    const firstCorrect = screen.getByRole("radio", {
      name: correctLabel(0),
    });
    firstCorrect.focus();
    await user.keyboard(" ");
    expect(firstCorrect).toBeChecked();
    expect(submit).toBeEnabled();
    await user.click(submit);

    expect(screen.getByRole("status")).toHaveTextContent(
      quizQuestions[0]?.explanation ?? "",
    );
    expect(
      screen.getByRole("button", { name: "Next question" }),
    ).toBeInTheDocument();

    for (let index = 1; index < quizQuestions.length; index += 1) {
      await user.click(
        screen.getByRole("button", {
          name: index === quizQuestions.length - 1 ? "Next question" : /Next question/i,
        }),
      );
      expect(
        screen.getByText(`Question ${index + 1} of 8`),
      ).toBeInTheDocument();
      await user.click(
        screen.getByRole("radio", { name: correctLabel(index) }),
      );
      await user.click(screen.getByRole("button", { name: "Submit answer" }));
      if (index < quizQuestions.length - 1) {
        expect(screen.getByRole("status")).toHaveTextContent(
          quizQuestions[index]?.explanation ?? "",
        );
      }
    }

    await user.click(screen.getByRole("button", { name: "See score" }));
    expect(
      screen.getByRole("heading", { level: 2, name: "Your score" }),
    ).toBeInTheDocument();
    expect(
      screen.getByText(`8 out of ${quizQuestions.length}`),
    ).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Start over" }));
    expect(screen.getByText("Question 1 of 8")).toBeInTheDocument();
    expect(screen.queryByText("Your score")).not.toBeInTheDocument();
    expect(
      screen.queryByRole("radio", { name: correctLabel(0) }),
    ).not.toBeChecked();

    expect(Storage.prototype.setItem).not.toHaveBeenCalled();
    expect(Storage.prototype.getItem).not.toHaveBeenCalled();
    expect(Storage.prototype.removeItem).not.toHaveBeenCalled();
    expect(document.cookie).toBe("");
  });
});
