import { StatusMessage } from "@/components/ui/StatusMessage";

export type FeedbackProps = {
  correct: boolean;
  explanation: string;
};

/** Explanation after an answer. Announced politely, never a timed response. */
export function Feedback({ correct, explanation }: FeedbackProps) {
  return (
    <StatusMessage tone={correct ? "success" : "info"} className="quiz-feedback">
      <strong>{correct ? "Correct." : "Not quite."}</strong> {explanation}
    </StatusMessage>
  );
}
