import type { Action } from "@/domain/schemas/result";

export type ActionListProps = {
  actions: readonly Action[];
};

/** Action-first guidance: ordered by urgency by the engine. */
export function ActionList({ actions }: ActionListProps) {
  return (
    <section className="result-section" aria-labelledby="actions-heading">
      <h3 id="actions-heading">Do this now</h3>
      <ol className="action-list">
        {actions.map((action) => (
          <li key={action.id}>
            <p className="action-title">{action.title}</p>
            <p>{action.detail}</p>
          </li>
        ))}
      </ol>
    </section>
  );
}
