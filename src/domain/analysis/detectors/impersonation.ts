import { getDomain } from "tldts";

import { BRAND_DEFINITIONS } from "../../../content/brands";
import type { EmailAddress } from "../../parsing/email";
import type { TextSpan } from "../../parsing/text";
import type { Signal } from "../../schemas/result";
import { getSignalDefinition } from "../signal-defs";
import type { DetectionContext } from "../types";
import {
  brandTextSpans,
  displayNameClaimsBrand,
  hostContainsBrandToken,
  isOfficialHost,
} from "./brand-match";
import {
  buildEvidence,
  buildSignal,
  buildUrlPartEvidence,
  detectPhraseFamily,
  findBoundedTextSpans,
} from "./shared";

const FREEMAIL_DOMAINS = new Set([
  "gmail.com",
  "googlemail.com",
  "yahoo.com",
  "yahoo.co.in",
  "yahoo.co.uk",
  "outlook.com",
  "hotmail.com",
  "live.com",
  "rediffmail.com",
  "protonmail.com",
  "proton.me",
  "icloud.com",
  "aol.com",
  "mail.com",
  "gmx.com",
  "yandex.com",
]);

const CORPORATE_CLAIM_TOKENS = [
  "support",
  "official",
  "bank",
  "department",
  "customer care",
  "helpdesk",
  "security",
  "verification",
  "service",
  "team",
  "notice",
  "administration",
  "authority",
];

function headerSpan(
  context: DetectionContext,
  address: EmailAddress,
): TextSpan {
  return {
    start: address.start,
    end: address.end,
    quote: context.text.slice(address.start, address.end),
  };
}

function addressDomain(address: string): string | null {
  const atIndex = address.lastIndexOf("@");
  if (atIndex === -1 || atIndex === address.length - 1) {
    return null;
  }

  const domain = address
    .slice(atIndex + 1)
    .toLowerCase()
    .replace(/\.$/, "");
  if (domain.length === 0) {
    return null;
  }

  return getDomain(domain) ?? domain;
}

function displayNameClaimsCorporateIdentity(displayName: string): boolean {
  return findBoundedTextSpans(displayName, CORPORATE_CLAIM_TOKENS).length > 0;
}

function detectFreemailCorporateClaim(
  context: DetectionContext,
): Signal[] {
  const email = context.email;
  if (email === null || email.from === null) {
    return [];
  }

  const from = email.from;
  const domain = addressDomain(from.address);
  if (domain === null || !FREEMAIL_DOMAINS.has(domain)) {
    return [];
  }

  const displayName = from.displayName;
  if (displayName === null) {
    return [];
  }

  const claimsBrand = BRAND_DEFINITIONS.some((brand) =>
    displayNameClaimsBrand(displayName, brand),
  );
  if (
    !claimsBrand &&
    !displayNameClaimsCorporateIdentity(displayName)
  ) {
    return [];
  }

  const evidence = buildEvidence(context, headerSpan(context, from));
  if (evidence === null) {
    return [];
  }

  return [
    buildSignal(
      getSignalDefinition("impersonation.freemail_corporate_claim"),
      [evidence],
    ),
  ];
}

function detectReplyToMismatch(context: DetectionContext): Signal[] {
  const email = context.email;
  if (
    email === null ||
    email.from === null ||
    email.replyTo === null
  ) {
    return [];
  }

  const fromDomain = addressDomain(email.from.address);
  const replyDomain = addressDomain(email.replyTo.address);
  if (
    fromDomain === null ||
    replyDomain === null ||
    fromDomain === replyDomain
  ) {
    return [];
  }

  const fromEvidence = buildEvidence(
    context,
    headerSpan(context, email.from),
  );
  const replyEvidence = buildEvidence(
    context,
    headerSpan(context, email.replyTo),
  );
  if (fromEvidence === null || replyEvidence === null) {
    return [];
  }

  return [
    buildSignal(
      getSignalDefinition("impersonation.reply_to_mismatch"),
      [fromEvidence, replyEvidence],
    ),
  ];
}

function detectBrandLinkMismatch(context: DetectionContext): Signal[] {
  const signals: Signal[] = [];
  const definition = getSignalDefinition(
    "impersonation.brand_link_mismatch",
  );

  const email = context.email;
  if (
    email !== null &&
    email.from !== null &&
    email.from.displayName !== null
  ) {
    for (const brand of BRAND_DEFINITIONS) {
      if (!displayNameClaimsBrand(email.from.displayName, brand)) {
        continue;
      }

      const domain = addressDomain(email.from.address);
      if (domain === null || isOfficialHost(domain, brand)) {
        continue;
      }

      const evidence = buildEvidence(
        context,
        headerSpan(context, email.from),
      );
      if (evidence !== null) {
        signals.push(buildSignal(definition, [evidence]));
      }
      break;
    }
  }

  for (const brand of BRAND_DEFINITIONS) {
    const textSpan = brandTextSpans(context.text, brand)[0];
    if (textSpan === undefined) {
      continue;
    }

    for (const url of context.urls) {
      if (!hostContainsBrandToken(url.parsed.hostname, brand)) {
        continue;
      }
      if (isOfficialHost(url.parsed.hostname, brand)) {
        continue;
      }

      const textEvidence = buildEvidence(context, textSpan);
      const urlEvidence = buildUrlPartEvidence(context, url, "host");
      if (textEvidence === null || urlEvidence === null) {
        continue;
      }

      signals.push(buildSignal(definition, [textEvidence, urlEvidence]));
    }
  }

  return signals;
}

/**
 * Impersonation family: reviewed authority/digital-arrest phrases plus
 * sender/domain and brand/link mismatches. A mismatch is evidence, not proof.
 */
export function detectImpersonation(context: DetectionContext): Signal[] {
  const signals = detectPhraseFamily(
    context,
    "impersonation",
    (definition) =>
      definition.id === "impersonation.digital_arrest" ||
      definition.id === "impersonation.authority_claim",
  );

  signals.push(...detectFreemailCorporateClaim(context));
  signals.push(...detectReplyToMismatch(context));
  signals.push(...detectBrandLinkMismatch(context));
  return signals;
}
