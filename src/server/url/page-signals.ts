import "server-only";

import { getDomain } from "tldts";

import { BRAND_DEFINITIONS } from "../../content/brands";
import type { BrandDefinition } from "../../content/brands";
import { MAX_QUOTE_CHARS } from "../../domain/constants";
import { detectAll } from "../../domain/analysis/detectors";
import { getSignalDefinition } from "../../domain/analysis/signal-defs";
import type {
  PageContext,
} from "../../domain/analysis/types";
import { extractUrls } from "../../domain/parsing/url";
import type {
  Evidence,
  Signal,
} from "../../domain/schemas/result";
import {
  brandTextSpans,
  isOfficialHost,
} from "../../domain/analysis/detectors/brand-match";
import {
  buildSignal,
  sanitizeEvidenceQuote,
} from "../../domain/analysis/detectors/shared";

const EXCESSIVE_HIDDEN_FIELD_THRESHOLD = 5;

type BrandClaim = {
  readonly brand: BrandDefinition;
  readonly quote: string;
};

function truncateQuote(value: string): string {
  if (value.length <= MAX_QUOTE_CHARS) {
    return value;
  }

  let end = MAX_QUOTE_CHARS;
  const lastCodeUnit = value.charCodeAt(end - 1);
  if (lastCodeUnit >= 0xd800 && lastCodeUnit <= 0xdbff) {
    end -= 1;
  }

  return value.slice(0, end);
}

function pageExcerpt(
  field: "title" | "form" | "body",
  value: string,
): Evidence | null {
  const quote = truncateQuote(sanitizeEvidenceQuote(value));
  if (quote.length === 0) {
    return null;
  }

  return {
    kind: "page_excerpt",
    field,
    quote,
  };
}

function findBrandClaim(text: string): BrandClaim | null {
  for (const brand of BRAND_DEFINITIONS) {
    const span = brandTextSpans(text, brand)[0];
    if (span === undefined) {
      continue;
    }

    const quote = truncateQuote(sanitizeEvidenceQuote(span.quote));
    if (quote.length > 0) {
      return { brand, quote };
    }
  }

  return null;
}

function pageHostname(finalUrl: string): string | null {
  try {
    const parsed = new URL(finalUrl);
    if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
      return null;
    }
    return parsed.hostname.toLowerCase().replace(/\.$/, "");
  } catch {
    return null;
  }
}

function registrableDomain(hostname: string): string {
  return getDomain(hostname) ?? hostname;
}

function detectTextSignals(
  text: string | null,
  context: PageContext,
): Signal[] {
  if (text === null || text.length === 0) {
    return [];
  }

  return detectAll({
    inputKind: "url",
    source: "page",
    text,
    urls: extractUrls(text),
    email: null,
    page: context,
  });
}

/**
 * Title text is not part of `PageContext.text`, so its evidence is converted
 * to bounded title excerpts instead of carrying offsets that would point at a
 * different string.
 */
function detectTitleSignals(
  title: string | null,
  context: PageContext,
): Signal[] {
  const signals = detectTextSignals(title, context);
  const converted: Signal[] = [];

  for (const signal of signals) {
    const evidence: Evidence[] = [];

    for (const item of signal.evidence) {
      if (item.kind === "text_span") {
        const excerpt = pageExcerpt("title", item.quote);
        if (excerpt !== null) {
          evidence.push(excerpt);
        }
      }
    }

    if (evidence.length > 0) {
      converted.push({ ...signal, evidence });
    }
  }

  return converted;
}

function detectBrandTitleMismatch(
  context: PageContext,
  hostname: string | null,
): Signal[] {
  if (context.title === null || hostname === null) {
    return [];
  }

  const claim = findBrandClaim(context.title);
  if (claim === null || isOfficialHost(hostname, claim.brand)) {
    return [];
  }

  const evidence = pageExcerpt("title", context.title);
  return evidence === null
    ? []
    : [
        buildSignal(
          getSignalDefinition("page.brand_title_mismatch"),
          [evidence],
        ),
      ];
}

function detectCredentialFormMismatch(
  context: PageContext,
  hostname: string | null,
): Signal[] {
  if (context.formCounts.password <= 0 || hostname === null) {
    return [];
  }

  const titleClaim =
    context.title === null ? null : findBrandClaim(context.title);
  const textClaim = findBrandClaim(context.text);
  const claims = [titleClaim, textClaim].filter(
    (claim): claim is BrandClaim => claim !== null,
  );
  const mismatched = claims.find(
    (claim) => !isOfficialHost(hostname, claim.brand),
  );
  if (mismatched === undefined) {
    return [];
  }

  const evidence =
    titleClaim !== null &&
    titleClaim.brand.id === mismatched.brand.id &&
    context.title !== null
      ? pageExcerpt("title", context.title)
      : pageExcerpt("body", mismatched.quote);
  return evidence === null
    ? []
    : [
        buildSignal(
          getSignalDefinition("page.credential_form_mismatch"),
          [evidence],
        ),
      ];
}

function detectCrossDomainFormAction(
  context: PageContext,
  hostname: string | null,
): Signal[] {
  if (hostname === null || context.formActions === undefined) {
    return [];
  }

  const pageDomain = registrableDomain(hostname);

  for (const action of context.formActions) {
    let parsed: URL;
    try {
      parsed = new URL(action, context.finalUrl);
    } catch {
      continue;
    }

    if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
      continue;
    }

    const actionDomain = registrableDomain(
      parsed.hostname.toLowerCase().replace(/\.$/, ""),
    );
    if (actionDomain === pageDomain) {
      continue;
    }

    const evidence = pageExcerpt(
      "form",
      `Form action targets ${actionDomain} instead of ${pageDomain}`,
    );
    if (evidence === null) {
      continue;
    }

    return [
      buildSignal(
        getSignalDefinition("page.form_action_cross_domain"),
        [evidence],
      ),
    ];
  }

  return [];
}

function detectExcessiveHiddenFields(context: PageContext): Signal[] {
  if (context.formCounts.hidden < EXCESSIVE_HIDDEN_FIELD_THRESHOLD) {
    return [];
  }

  const evidence = pageExcerpt(
    "form",
    `${context.formCounts.hidden} hidden form fields`,
  );
  return evidence === null
    ? []
    : [
        buildSignal(
          getSignalDefinition("page.excessive_hidden_fields"),
          [evidence],
        ),
      ];
}

/**
 * Reuse the deterministic text detectors on page text, then add the bounded
 * title/form checks that only make sense for a fetched page. A page signal is
 * evidence of a mismatch or pattern, never proof of intent.
 */
export function detectPageSignals(context: PageContext): Signal[] {
  const hostname = pageHostname(context.finalUrl);

  return [
    ...detectTitleSignals(context.title, context),
    ...detectTextSignals(context.text, context),
    ...detectBrandTitleMismatch(context, hostname),
    ...detectCredentialFormMismatch(context, hostname),
    ...detectCrossDomainFormAction(context, hostname),
    ...detectExcessiveHiddenFields(context),
  ];
}
