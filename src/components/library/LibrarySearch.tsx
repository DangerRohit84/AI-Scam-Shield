"use client";

import { useMemo, useState } from "react";

import { Field } from "@/components/ui/Field";
import { StatusMessage } from "@/components/ui/StatusMessage";
import { LIBRARY_CATEGORY_LABELS } from "@/content/library/entries";
import type { LibraryEntry } from "@/domain/schemas/content";
import type { ScamType } from "@/domain/schemas/result";

import { LibraryCard } from "./LibraryCard";

const ALL_CATEGORIES = "all";

type CategoryFilter = ScamType | typeof ALL_CATEGORIES;

export type LibrarySearchProps = {
  entries: readonly LibraryEntry[];
};

function matchesQuery(entry: LibraryEntry, query: string): boolean {
  if (query.length === 0) {
    return true;
  }

  const haystack = [
    entry.title,
    entry.summary,
    entry.example.text,
    ...entry.redFlags,
    entry.whyItWorks,
    ...entry.actions,
    ...entry.verificationSteps,
  ]
    .join(" ")
    .toLowerCase();

  return haystack.includes(query);
}

/** Local-only search and category filter; results are never persisted. */
export function LibrarySearch({ entries }: LibrarySearchProps) {
  const [query, setQuery] = useState("");
  const [category, setCategory] = useState<CategoryFilter>(ALL_CATEGORIES);

  const visible = useMemo(() => {
    const normalized = query.trim().toLowerCase();
    return entries.filter(
      (entry) =>
        (category === ALL_CATEGORIES || entry.category === category) &&
        matchesQuery(entry, normalized),
    );
  }, [category, entries, query]);

  return (
    <section className="library-search" aria-labelledby="library-search-heading">
      <h2 id="library-search-heading">Find a case file</h2>
      <div className="library-filters">
        <Field id="library-query" label="Search the library">
          <input
            type="search"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            autoComplete="off"
          />
        </Field>
        <Field id="library-category" label="Category">
          <select
            value={category}
            onChange={(event) =>
              setCategory(event.target.value as CategoryFilter)
            }
          >
            <option value={ALL_CATEGORIES}>All categories</option>
            {Object.entries(LIBRARY_CATEGORY_LABELS).map(([value, label]) => (
              <option key={value} value={value}>
                {label}
              </option>
            ))}
          </select>
        </Field>
      </div>

      <StatusMessage>
        Showing {visible.length} of {entries.length} entries.
      </StatusMessage>

      {visible.length === 0 ? (
        <p className="empty-state">
          No entries match that search. Try a different word or category.
        </p>
      ) : (
        <div className="library-grid">
          {visible.map((entry) => (
            <LibraryCard key={entry.slug} entry={entry} />
          ))}
        </div>
      )}
    </section>
  );
}
