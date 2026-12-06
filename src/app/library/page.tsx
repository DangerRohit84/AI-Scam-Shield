import type { Metadata } from "next";

import { LibrarySearch } from "@/components/library/LibrarySearch";
import { libraryEntries } from "@/content/library/entries";

export const metadata: Metadata = {
  title: "Scam library",
  description:
    "Twelve fictional scam case files with red flags, safe actions, and verification steps.",
};

export default function LibraryPage() {
  return (
    <main id="main-content" tabIndex={-1} className="page">
      <h1>Scam library</h1>
      <p className="lede">
        Each case file is fictional and uses reserved example domains. Read the
        red flags, then check what a safer response looks like.
      </p>
      <LibrarySearch entries={libraryEntries} />
    </main>
  );
}
