import type { Signal } from "../../schemas/result";
import type { DetectionContext } from "../types";
import { detectPhraseFamily } from "./shared";

/** Credential requests; "verify account" additionally requires a link. */
export function detectCredential(context: DetectionContext): Signal[] {
  return detectPhraseFamily(
    context,
    "credential_request",
    (definition) =>
      definition.id !== "credential.verify_account" ||
      context.urls.length > 0,
  );
}
