"use client";

import { useState } from "react";

import { Button } from "@/components/ui/Button";
import { quizQuestions } from "@/content/quiz/questions";
import type { QuizQuestion } from "@/domain/schemas/content";

import { Feedback } from "./Feedback";
import { QuestionCard } from "./QuestionCard";

export type QuizFlowProps = {
  questions?: readonly QuizQuestion[];
};

/**
 * Local-only quiz: explicit submit, immediate explanation, final score, and a
 * reset. No timer, storage, account, or network request.
 */
export function QuizFlow({ questions = quizQuestions }: QuizFlowProps = {}) {
  const [index, setIndex] = useState(0);
  const [selected, setSelected] = useState<string | null>(null);
  const [submittedAnswer, setSubmittedAnswer] = useState<string | null>(null);
  const [answers, setAnswers] = useState<readonly string[]>([]);
  const [finished, setFinished] = useState(false);

  const question = questions[index];

  const submit = (): void => {
    if (selected === null) {
      return;
    }
    setAnswers((previous) => [...previous, selected]);
    setSubmittedAnswer(selected);
  };

  const next = (): void => {
    if (index === questions.length - 1) {
      setFinished(true);
      return;
    }
    setIndex(index + 1);
    setSelected(null);
    setSubmittedAnswer(null);
  };

  const reset = (): void => {
    setIndex(0);
    setSelected(null);
    setSubmittedAnswer(null);
    setAnswers([]);
    setFinished(false);
  };

  if (finished) {
    const score = questions.reduce(
      (total, candidate, candidateIndex) =>
        answers[candidateIndex] === candidate.correctOptionId
          ? total + 1
          : total,
      0,
    );

    return (
      <section className="quiz-score" aria-labelledby="quiz-score-heading">
        <h2 id="quiz-score-heading">Your score</h2>
        <p className="quiz-score-value">
          {score} out of {questions.length}
        </p>
        <p>
          A score is a learning aid, not a guarantee. Revisit the library for
          the signals you missed, then try again with a fresh set of answers.
        </p>
        <Button onClick={reset}>Start over</Button>
      </section>
    );
  }

  if (question === undefined) {
    return <p>No quiz questions are available right now.</p>;
  }

  const correct = submittedAnswer === question.correctOptionId;

  return (
    <section className="quiz-flow" aria-labelledby="quiz-question-heading">
      <h2 id="quiz-question-heading">Spot the scam</h2>
      <p className="quiz-progress">
        Question {index + 1} of {questions.length}
      </p>

      <QuestionCard
        question={question}
        selectedOptionId={selected}
        disabled={submittedAnswer !== null}
        onSelect={setSelected}
      />

      {submittedAnswer === null ? (
        <Button onClick={submit} disabled={selected === null}>
          Submit answer
        </Button>
      ) : (
        <>
          <Feedback correct={correct} explanation={question.explanation} />
          <Button onClick={next}>
            {index === questions.length - 1 ? "See score" : "Next question"}
          </Button>
        </>
      )}
    </section>
  );
}
