import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";

import { ExternalLink } from "@/components/ui/ExternalLink";
import {
  LIBRARY_CATEGORY_LABELS,
  getLibraryEntry,
  libraryEntries,
} from "@/content/library/entries";
import { REPORT_LINKS } from "@/content/report-links";

type LibraryEntryPageProps = {
  params: Promise<{ slug: string }>;
};

export function generateStaticParams(): Array<{ slug: string }> {
  return libraryEntries.map((entry) => ({ slug: entry.slug }));
}

export async function generateMetadata({
  params,
}: LibraryEntryPageProps): Promise<Metadata> {
  const { slug } = await params;
  const entry = getLibraryEntry(slug);
  if (entry === undefined) {
    return { title: "Case file not found" };
  }

  return { title: entry.title, description: entry.summary };
}

export default async function LibraryEntryPage({
  params,
}: LibraryEntryPageProps) {
  const { slug } = await params;
  const entry = getLibraryEntry(slug);

  if (entry === undefined) {
    notFound();
  }

  return (
    <main id="main-content" tabIndex={-1} className="page">
      <p>
        <Link href="/library">Back to the library</Link>
      </p>
      <p className="card-category">{LIBRARY_CATEGORY_LABELS[entry.category]}</p>
      <h1>{entry.title}</h1>
      <p className="lede">{entry.summary}</p>

      <section aria-labelledby="example-heading">
        <h2 id="example-heading">Example</h2>
        <blockquote className="case-example">
          <p>{entry.example.text}</p>
          {entry.example.url === undefined ? null : (
            <p className="case-example-url">{entry.example.url}</p>
          )}
        </blockquote>
        <p className="field-hint">
          Fictional example. The address is shown as text and is not a link.
        </p>
      </section>

      <section aria-labelledby="red-flags-heading">
        <h2 id="red-flags-heading">Red flags</h2>
        <ul>
          {entry.redFlags.map((flag) => (
            <li key={flag}>{flag}</li>
          ))}
        </ul>
      </section>

      <section aria-labelledby="why-heading">
        <h2 id="why-heading">Why it works</h2>
        <p>{entry.whyItWorks}</p>
      </section>

      <section aria-labelledby="actions-heading">
        <h2 id="actions-heading">What to do</h2>
        <ol>
          {entry.actions.map((action) => (
            <li key={action}>{action}</li>
          ))}
        </ol>
      </section>

      <section aria-labelledby="verify-heading">
        <h2 id="verify-heading">Verify safely</h2>
        <ul>
          {entry.verificationSteps.map((step) => (
            <li key={step}>{step}</li>
          ))}
        </ul>
      </section>

      {entry.reportKeys.length === 0 ? null : (
        <section aria-labelledby="report-heading">
          <h2 id="report-heading">Report and recover</h2>
          <ul>
            {entry.reportKeys.map((key) => {
              const link = REPORT_LINKS[key];
              return (
                <li key={key}>
                  <ExternalLink href={link.url}>{link.label}</ExternalLink>
                  <p>{link.description}</p>
                </li>
              );
            })}
          </ul>
        </section>
      )}

      <p>
        <Link href="/quiz">Try the quiz on this pattern</Link>
      </p>
    </main>
  );
}
