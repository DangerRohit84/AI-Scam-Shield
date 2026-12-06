import type { Signal } from "../../schemas/result";
import type { DetectionContext, Detector } from "../types";
import { detectCredential } from "./credential";
import { detectFinancial } from "./financial";
import { detectImpersonation } from "./impersonation";
import { detectLanguage } from "./language";
import { detectManipulation } from "./manipulation";
import { detectOffer } from "./offer";
import { detectUrgency } from "./urgency";
import { detectUrlDomain } from "./url-domain";

/**
 * Fixed detector order. Raw candidates are returned in this order; Task 5 owns
 * deduplication, family caps, and selection. No detector is conditional on the
 * input kind, so page and message contexts share the same lexical checks.
 */
export const DETECTORS: readonly Detector[] = [
  detectUrlDomain,
  detectCredential,
  detectUrgency,
  detectFinancial,
  detectImpersonation,
  detectManipulation,
  detectLanguage,
  detectOffer,
];

export function detectAll(context: DetectionContext): Signal[] {
  const signals: Signal[] = [];

  for (const detector of DETECTORS) {
    signals.push(...detector(context));
  }

  return signals;
}
