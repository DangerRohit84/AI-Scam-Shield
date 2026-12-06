import { REPORT_LINKS } from "../../content/report-links";
import type { ReportLink, ReportLinkKey } from "../schemas/result";

/**
 * Resolve a reviewed report-link key to its static project copy. The URL is
 * never user-controlled; unknown keys fail fast instead of producing a link.
 */
export function getReportLink(key: ReportLinkKey): ReportLink {
  return REPORT_LINKS[key];
}

/** Every schema-valid reporting key, for tests and future selectors. */
export const REPORT_LINK_KEYS: readonly ReportLinkKey[] = Object.freeze(
  Object.keys(REPORT_LINKS).sort() as ReportLinkKey[],
);
