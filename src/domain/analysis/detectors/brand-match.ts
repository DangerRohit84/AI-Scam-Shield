import { getDomain } from "tldts";

import type { BrandDefinition } from "../../../content/brands";
import type { TextSpan } from "../../parsing/text";
import { findBoundedTextSpans } from "./shared";

const NON_ALPHANUMERIC_PATTERN = /[^a-z0-9]+/;
const ALPHA_ONLY_PATTERN = /^[a-z]+$/;
const LEET_PATTERN = /[01345789@$]/g;

const LEET_MAP: Readonly<Record<string, string>> = {
  "0": "o",
  "1": "l",
  "3": "e",
  "4": "a",
  "5": "s",
  "7": "t",
  "8": "b",
  "9": "g",
  "@": "a",
  $: "s",
};

/**
 * Normalize one host label or token into reviewed leet variants. The second
 * variant treats `1` as `i` so both `paypa1` and `1nstagram` can be compared
 * without changing evidence offsets.
 */
function normalizedVariants(value: string): string[] {
  const lower = value.toLowerCase();
  const base = lower.replace(
    LEET_PATTERN,
    (character) => LEET_MAP[character] ?? character,
  );
  const alternate = lower.replace(LEET_PATTERN, (character) =>
    character === "1" ? "i" : (LEET_MAP[character] ?? character),
  );

  return base === alternate ? [base] : [base, alternate];
}

/**
 * Split a hostname into label parts, excluding the final TLD label. Excluding
 * the TLD prevents a brand token such as `sbi` from matching the `.sbi` TLD of
 * an official `onlinesbi.sbi` host.
 */
function hostTokenParts(hostname: string): string[] {
  const normalized = hostname.toLowerCase().replace(/\.$/, "");
  const labels = normalized.split(".");
  const parts: string[] = [];

  for (const label of labels.slice(0, -1)) {
    const wholeLabel = label.split(NON_ALPHANUMERIC_PATTERN).join("");
    if (wholeLabel.length > 0) {
      parts.push(wholeLabel);
    }

    for (const part of label.split(NON_ALPHANUMERIC_PATTERN)) {
      if (part.length > 0) {
        parts.push(part);
      }
    }
  }

  return parts;
}

/**
 * True when a host label contains a reviewed brand host token, either exactly
 * or as a leading token (for example `amaz0n-offer`, `sbi-kyc`, `amazon.in`).
 * Short tokens must match exactly to avoid matching unrelated words.
 */
export function hostContainsBrandToken(
  hostname: string,
  brand: BrandDefinition,
): boolean {
  const parts = hostTokenParts(hostname);

  for (const token of brand.hostTokens) {
    const tokenVariants = normalizedVariants(token);

    for (const part of parts) {
      const partVariants = normalizedVariants(part);

      for (const normalizedPart of partVariants) {
        for (const normalizedToken of tokenVariants) {
          if (normalizedPart === normalizedToken) {
            return true;
          }

          if (
            normalizedToken.length >= 4 &&
            normalizedPart.startsWith(normalizedToken) &&
            normalizedPart.length > normalizedToken.length &&
            ALPHA_ONLY_PATTERN.test(
              normalizedPart.slice(normalizedToken.length),
            )
          ) {
            return true;
          }
        }
      }
    }
  }

  return false;
}

/** Exact host, subdomain, or registrable-domain match against reviewed data. */
export function isOfficialHost(
  hostname: string,
  brand: BrandDefinition,
): boolean {
  const normalizedHost = hostname.toLowerCase().replace(/\.$/, "");
  const registrableDomain = getDomain(normalizedHost);

  for (const officialDomain of brand.officialDomains) {
    if (
      normalizedHost === officialDomain ||
      normalizedHost.endsWith(`.${officialDomain}`)
    ) {
      return true;
    }

    if (
      registrableDomain !== null &&
      registrableDomain === officialDomain
    ) {
      return true;
    }
  }

  return false;
}

/** Reviewed brand text mentions with exact original-string offsets. */
export function brandTextSpans(
  text: string,
  brand: BrandDefinition,
): TextSpan[] {
  return findBoundedTextSpans(text, brand.textTokens);
}

export function displayNameClaimsBrand(
  displayName: string,
  brand: BrandDefinition,
): boolean {
  return brandTextSpans(displayName, brand).length > 0;
}
