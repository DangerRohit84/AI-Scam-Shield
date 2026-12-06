import { ExternalLink } from "@/components/ui/ExternalLink";
import { REPORT_LINKS } from "@/content/report-links";
import type { ReportLink } from "@/domain/schemas/result";

const JURISDICTION_LABELS: Record<ReportLink["jurisdiction"], string> = {
  IN: "India",
  US: "United States",
  GLOBAL: "Global",
};

export type ReportLinksProps = {
  links: readonly ReportLink[];
};

/**
 * Only reviewed static allowlist entries render as anchors. A tampered result
 * payload cannot turn user content into a clickable destination.
 */
export function ReportLinks({ links }: ReportLinksProps) {
  const approved = links.filter((link) => {
    const allowed = REPORT_LINKS[link.key];
    return allowed !== undefined && allowed.url === link.url;
  });

  if (approved.length === 0) {
    return null;
  }

  return (
    <section className="result-section" aria-labelledby="report-heading">
      <h3 id="report-heading">Report and recover</h3>
      <p>
        Reporting is separate from verification. Use these official
        destinations; no contact detail from the analyzed content is used.
      </p>
      <ul className="report-list">
        {approved.map((link) => (
          <li key={link.key}>
            <ExternalLink href={link.url}>{link.label}</ExternalLink>
            <p>{link.description}</p>
            <p className="field-hint">
              Jurisdiction: {JURISDICTION_LABELS[link.jurisdiction]}
            </p>
          </li>
        ))}
      </ul>
    </section>
  );
}
