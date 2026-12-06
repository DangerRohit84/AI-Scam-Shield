/**
 * Reviewed v1 brand list for impersonation checks.
 *
 * This is deliberately small and static. It is not a brand-reputation feed and
 * never leaves the process. `officialDomains` are registrable domains; host
 * matching uses the public suffix list via `tldts`.
 */
export type BrandDefinition = {
  readonly id: string;
  readonly displayName: string;
  readonly textTokens: readonly string[];
  readonly hostTokens: readonly string[];
  readonly officialDomains: readonly string[];
};

export const BRAND_DEFINITIONS: readonly BrandDefinition[] = [
  {
    id: "state_bank_of_india",
    displayName: "State Bank of India",
    textTokens: ["sbi", "state bank of india", "state bank"],
    hostTokens: ["sbi", "statebankofindia"],
    officialDomains: ["sbi.co.in", "onlinesbi.sbi", "sbiyono.sbi"],
  },
  {
    id: "hdfc_bank",
    displayName: "HDFC Bank",
    textTokens: ["hdfc", "hdfc bank"],
    hostTokens: ["hdfc", "hdfcbank"],
    officialDomains: ["hdfcbank.com", "hdfc.com"],
  },
  {
    id: "icici_bank",
    displayName: "ICICI Bank",
    textTokens: ["icici", "icici bank"],
    hostTokens: ["icici", "icicibank"],
    officialDomains: ["icicibank.com"],
  },
  {
    id: "axis_bank",
    displayName: "Axis Bank",
    textTokens: ["axis bank"],
    hostTokens: ["axisbank"],
    officialDomains: ["axisbank.com"],
  },
  {
    id: "paytm",
    displayName: "Paytm",
    textTokens: ["paytm"],
    hostTokens: ["paytm"],
    officialDomains: ["paytm.com"],
  },
  {
    id: "phonepe",
    displayName: "PhonePe",
    textTokens: ["phonepe", "phone pe"],
    hostTokens: ["phonepe"],
    officialDomains: ["phonepe.com"],
  },
  {
    id: "google_pay",
    displayName: "Google Pay",
    textTokens: ["gpay", "google pay"],
    hostTokens: ["gpay", "googlepay"],
    officialDomains: ["google.com"],
  },
  {
    id: "amazon",
    displayName: "Amazon",
    textTokens: ["amazon"],
    hostTokens: ["amazon"],
    officialDomains: [
      "amazon.in",
      "amazon.com",
      "amazon.co.uk",
      "amazon.de",
    ],
  },
  {
    id: "flipkart",
    displayName: "Flipkart",
    textTokens: ["flipkart"],
    hostTokens: ["flipkart"],
    officialDomains: ["flipkart.com"],
  },
  {
    id: "microsoft",
    displayName: "Microsoft",
    textTokens: ["microsoft"],
    hostTokens: ["microsoft"],
    officialDomains: ["microsoft.com", "live.com", "office.com"],
  },
  {
    id: "netflix",
    displayName: "Netflix",
    textTokens: ["netflix"],
    hostTokens: ["netflix"],
    officialDomains: ["netflix.com"],
  },
  {
    id: "whatsapp",
    displayName: "WhatsApp",
    textTokens: ["whatsapp"],
    hostTokens: ["whatsapp", "whatsappbusiness"],
    officialDomains: ["whatsapp.com", "wa.me"],
  },
  {
    id: "instagram",
    displayName: "Instagram",
    textTokens: ["instagram"],
    hostTokens: ["instagram"],
    officialDomains: ["instagram.com"],
  },
  {
    id: "facebook",
    displayName: "Facebook",
    textTokens: ["facebook"],
    hostTokens: ["facebook"],
    officialDomains: ["facebook.com"],
  },
  {
    id: "irctc",
    displayName: "IRCTC",
    textTokens: ["irctc"],
    hostTokens: ["irctc"],
    officialDomains: ["irctc.co.in"],
  },
  {
    id: "india_post",
    displayName: "India Post",
    textTokens: ["india post", "indiapost"],
    hostTokens: ["indiapost"],
    officialDomains: ["indiapost.gov.in"],
  },
  {
    id: "reserve_bank_of_india",
    displayName: "Reserve Bank of India",
    textTokens: ["rbi", "reserve bank of india"],
    hostTokens: ["rbi", "reservebankofindia"],
    officialDomains: ["rbi.org.in"],
  },
  {
    id: "uidai",
    displayName: "UIDAI",
    textTokens: ["uidai", "aadhaar", "aadhar"],
    hostTokens: ["uidai", "aadhaar", "aadhar"],
    officialDomains: ["uidai.gov.in"],
  },
  {
    id: "income_tax_department",
    displayName: "Income Tax Department",
    textTokens: ["income tax department", "income tax"],
    hostTokens: ["incometax"],
    officialDomains: ["incometax.gov.in"],
  },
];
