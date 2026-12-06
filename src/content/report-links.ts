import type { ReportLink, ReportLinkKey } from "../domain/schemas/result";

/**
 * Static reporting allowlist. Only these reviewed entries may appear in a
 * result; nothing here is derived from user input. US entries are kept
 * schema-valid for a future jurisdiction selector but are not selected in v1.
 */
export const REPORT_LINKS: Readonly<Record<ReportLinkKey, ReportLink>> = {
  in_cybercrime: {
    key: "in_cybercrime",
    label: "National Cyber Crime Reporting Portal (India)",
    url: "https://cybercrime.gov.in/",
    jurisdiction: "IN",
    description:
      "Report cyber fraud and financial scams to India's national cyber crime portal.",
  },
  in_sancharsaathi: {
    key: "in_sancharsaathi",
    label: "Sanchar Saathi (India)",
    url: "https://sancharsaathi.gov.in/",
    jurisdiction: "IN",
    description:
      "Check and report suspicious mobile connections and messages in India.",
  },
  us_ftc: {
    key: "us_ftc",
    label: "FTC Fraud Reporting (United States)",
    url: "https://reportfraud.ftc.gov/",
    jurisdiction: "US",
    description:
      "Report fraud to the United States Federal Trade Commission.",
  },
  us_ic3: {
    key: "us_ic3",
    label: "IC3 Internet Crime Complaint Center (United States)",
    url: "https://www.ic3.gov/",
    jurisdiction: "US",
    description:
      "Report internet crime to the United States Internet Crime Complaint Center.",
  },
  global_safebrowsing: {
    key: "global_safebrowsing",
    label: "Google Safe Browsing report",
    url: "https://safebrowsing.google.com/safebrowsing/report_phish/",
    jurisdiction: "GLOBAL",
    description: "Report a suspected phishing page to Google Safe Browsing.",
  },
};

export const REPORT_LINK_KEYS = Object.freeze(
  Object.keys(REPORT_LINKS).sort() as ReportLinkKey[],
);
