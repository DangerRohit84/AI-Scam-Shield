import { trimToQuoteSpan } from "../../parsing/text";
import type { Signal } from "../../schemas/result";
import { getSignalDefinition } from "../signal-defs";
import type { DetectionContext } from "../types";
import { buildEvidence, detectPhraseFamily, pushSignal } from "./shared";

const IMPLAUSIBLE_DISCOUNT_PATTERN =
  /\b(?:8[0-9]|9[0-9])%\s*(?:off|discount)\b/gi;

/** Offer anomaly family from reviewed phrases plus bounded discount numbers. */
export function detectOffer(context: DetectionContext): Signal[] {
  const signals = detectPhraseFamily(context, "offer_anomaly");
  const definition = getSignalDefinition("offer.implausible_discount");

  for (const match of context.text.matchAll(IMPLAUSIBLE_DISCOUNT_PATTERN)) {
    const index = match.index;
    if (index === undefined) {
      continue;
    }

    const span = trimToQuoteSpan(
      context.text,
      index,
      index + match[0].length,
    );
    if (span !== null) {
      pushSignal(signals, definition, buildEvidence(context, span));
    }
  }

  return signals;
}
