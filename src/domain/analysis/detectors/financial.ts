import type { Signal } from "../../schemas/result";
import type { DetectionContext } from "../types";
import { detectPhraseFamily } from "./shared";

/** Financial lure family from reviewed phrases. */
export function detectFinancial(context: DetectionContext): Signal[] {
  return detectPhraseFamily(context, "financial_lure");
}
