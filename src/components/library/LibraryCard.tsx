import Link from "next/link";

import { LIBRARY_CATEGORY_LABELS } from "@/content/library/entries";
import type { LibraryEntry } from "@/domain/schemas/content";

export type LibraryCardProps = {
  entry: LibraryEntry;
};

/** Compact case-file summary that links to the full library entry. */
export function LibraryCard({ entry }: LibraryCardProps) {
  return (
    <article className="library-card">
      <p className="card-category">{LIBRARY_CATEGORY_LABELS[entry.category]}</p>
      <h2>
        <Link href={`/library/${entry.slug}`}>{entry.title}</Link>
      </h2>
      <p>{entry.summary}</p>
    </article>
  );
}
