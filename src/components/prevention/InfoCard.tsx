import type { ReactNode } from "react";

export type InfoCardProps = {
  title: string;
  children: ReactNode;
};

/** Short, reusable guidance card for prevention pages. */
export function InfoCard({ title, children }: InfoCardProps) {
  return (
    <article className="info-card">
      <h3>{title}</h3>
      {children}
    </article>
  );
}
