import type { VerificationStep } from "@/domain/schemas/result";

export type VerificationListProps = {
  steps: readonly VerificationStep[];
};

/** Out-of-band verification steps; never message-supplied contact details. */
export function VerificationList({ steps }: VerificationListProps) {
  return (
    <section className="result-section" aria-labelledby="verification-heading">
      <h3 id="verification-heading">Verify safely</h3>
      <ol className="verification-list">
        {steps.map((step) => (
          <li key={step.id}>
            <p className="verification-title">{step.title}</p>
            <p>{step.detail}</p>
            {step.safetyNote === undefined ? null : (
              <p className="field-hint">{step.safetyNote}</p>
            )}
          </li>
        ))}
      </ol>
    </section>
  );
}
