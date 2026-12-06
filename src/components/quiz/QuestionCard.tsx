import type { QuizQuestion } from "@/domain/schemas/content";

export type QuestionCardProps = {
  question: QuizQuestion;
  selectedOptionId: string | null;
  disabled: boolean;
  onSelect: (optionId: string) => void;
};

/** One scenario as a native radio group, locked after the answer is submitted. */
export function QuestionCard({
  question,
  selectedOptionId,
  disabled,
  onSelect,
}: QuestionCardProps) {
  return (
    <fieldset className="question-card" disabled={disabled}>
      <legend className="question-scenario">{question.scenario}</legend>
      <div className="quiz-options">
        {question.options.map((option) => (
          <label key={option.id} className="quiz-option">
            <input
              type="radio"
              name={`question-${question.id}`}
              value={option.id}
              checked={selectedOptionId === option.id}
              onChange={() => onSelect(option.id)}
            />
            <span>{option.label}</span>
          </label>
        ))}
      </div>
    </fieldset>
  );
}
