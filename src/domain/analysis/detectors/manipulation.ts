import type { Signal } from "../../schemas/result";
import type { DetectionContext } from "../types";
import { detectPhraseFamily } from "./shared";

/** Manipulation tactic family from reviewed phrases. */
export function detectManipulation(context: DetectionContext): Signal[] {
  return detectPhraseFamily(context, "manipulation_tactic");
}
