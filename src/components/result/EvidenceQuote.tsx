import type { Evidence } from "@/domain/schemas/result";

const CONTROL_CHARACTERS = /[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f-\u009f]/gu;
const BIDI_CONTROLS = /[\u202a-\u202e\u2066-\u2069]/gu;

/** Display defense-in-depth: control and bidi characters never reach the UI. */
export function sanitizeDisplayText(value: string): string {
  return value
    .replace(CONTROL_CHARACTERS, " ")
    .replace(BIDI_CONTROLS, "");
}

function evidenceText(evidence: Evidence): string {
  return evidence.kind === "url_part" ? evidence.value : evidence.quote;
}

function evidenceLabel(evidence: Evidence): string {
  switch (evidence.kind) {
    case "text_span":
      return evidence.source === "page" ? "From the fetched page" : "From your input";
    case "email_header":
      return `From the email header (${evidence.field.replace("_", " ")})`;
    case "url_part":
      return `From the URL (${evidence.field.replace("_", " ")})`;
    case "page_excerpt":
      return evidence.field === "title"
        ? "From the fetched page title"
        : "From the fetched page";
  }
}

function hasOffset(
  evidence: Evidence,
): evidence is Extract<Evidence, { start: number; end: number }> {
  return "start" in evidence && "end" in evidence;
}

type QuoteParts = {
  before: string;
  match: string;
  after: string;
};

/**
 * Split the original string on the evidence offsets and mark only the matched
 * substring. Returns null when the source does not reproduce the quote, so a
 * stale or hostile offset can never fabricate a highlight.
 */
function splitOnKnownOffsets(
  evidence: Evidence,
  sourceText: string | undefined,
): QuoteParts | null {
  if (sourceText === undefined || !hasOffset(evidence)) {
    return null;
  }

  const start = Math.max(0, Math.min(evidence.start, sourceText.length));
  const end = Math.max(start, Math.min(evidence.end, sourceText.length));
  const match = sourceText.slice(start, end);

  if (match.length === 0 || match !== evidenceText(evidence)) {
    return null;
  }

  return {
    before: sourceText.slice(0, start),
    match,
    after: sourceText.slice(end),
  };
}

export type EvidenceQuoteProps = {
  evidence: Evidence;
  /** Original text the offsets refer to, when the caller has it. */
  sourceText?: string;
};

/**
 * Plain-text evidence quote. The highlight is produced from React text nodes,
 * never from injected HTML.
 */
export function EvidenceQuote({ evidence, sourceText }: EvidenceQuoteProps) {
  const parts = splitOnKnownOffsets(evidence, sourceText);
  const label = evidenceLabel(evidence);

  return (
    <figure className="evidence-quote">
      <figcaption className="evidence-label">{label}</figcaption>
      <blockquote>
        {parts === null ? (
          <p>
            <mark>{sanitizeDisplayText(evidenceText(evidence))}</mark>
          </p>
        ) : (
          <p>
            {sanitizeDisplayText(parts.before)}
            <mark>{sanitizeDisplayText(parts.match)}</mark>
            {sanitizeDisplayText(parts.after)}
          </p>
        )}
      </blockquote>
    </figure>
  );
}

function evidenceKey(evidence: Evidence): string {
  const range = hasOffset(evidence)
    ? `${evidence.start}:${evidence.end}`
    : "excerpt";
  const field = "field" in evidence ? evidence.field : "";
  const source = "source" in evidence ? evidence.source : "";
  return [
    evidence.kind,
    field,
    source,
    range,
    evidenceText(evidence),
  ].join("|");
}

function containsRange(
  outer: Evidence,
  inner: Evidence,
): boolean {
  if (!hasOffset(outer) || !hasOffset(inner)) {
    return false;
  }
  if (outer.kind !== inner.kind) {
    return false;
  }
  if (
    "source" in outer &&
    "source" in inner &&
    outer.source !== inner.source
  ) {
    return false;
  }
  if ("field" in outer && "field" in inner && outer.field !== inner.field) {
    return false;
  }

  const outerLength = outer.end - outer.start;
  const innerLength = inner.end - inner.start;

  return (
    outerLength > innerLength &&
    outer.start <= inner.start &&
    outer.end >= inner.end
  );
}

/**
 * Remove exact duplicates and evidence fully contained in a wider span of the
 * same kind/source. Partially overlapping but distinct spans stay visible so
 * no evidence is silently hidden.
 */
export function normalizeEvidence(
  evidence: readonly Evidence[],
): Evidence[] {
  const unique: Evidence[] = [];
  const seen = new Set<string>();

  for (const item of evidence) {
    const key = evidenceKey(item);
    if (seen.has(key)) {
      continue;
    }
    seen.add(key);
    unique.push(item);
  }

  return unique.filter(
    (item) =>
      !unique.some(
        (other) => other !== item && containsRange(other, item),
      ),
  );
}
