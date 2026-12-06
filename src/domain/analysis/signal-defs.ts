import type { SignalFamily } from "../schemas/result";

export type SignalSeverity = 1 | 2 | 3 | 4 | 5;

/**
 * Reviewed signal catalogue. IDs, families, severity, and maximum points come
 * from spec section 7.2 and are part of the engine's versioned behavior.
 *
 * Detectors emit raw candidates with these definitions; deduplication, family
 * caps, and selection live in Task 5. Changing any value here requires an
 * ENGINE_VERSION review.
 */
export type SignalDefinition = {
  readonly id: string;
  readonly family: SignalFamily;
  readonly severity: SignalSeverity;
  readonly points: number;
  readonly title: string;
  readonly explanation: string;
  readonly tacticIds: readonly string[];
};

export const SIGNAL_DEFINITIONS: readonly SignalDefinition[] = [
  {
    id: "url.lookalike_domain",
    family: "url_domain",
    severity: 5,
    points: 18,
    title: "Domain resembles a known brand",
    explanation:
      "The link uses a domain that resembles a known brand but is not that brand's official domain. Treat it as suspicious until you verify it independently.",
    tacticIds: [],
  },
  {
    id: "url.punycode_host",
    family: "url_domain",
    severity: 4,
    points: 12,
    title: "Punycode hostname",
    explanation:
      "The link hostname uses punycode encoding. Punycode can render lookalike characters; inspect the decoded domain before trusting it.",
    tacticIds: [],
  },
  {
    id: "url.ip_literal",
    family: "url_domain",
    severity: 4,
    points: 12,
    title: "IP address instead of a domain",
    explanation:
      "The link points to a raw IP address instead of a named domain. Legitimate services usually use a recognizable domain name.",
    tacticIds: [],
  },
  {
    id: "url.userinfo",
    family: "url_domain",
    severity: 4,
    points: 12,
    title: "Link hides its destination with user info",
    explanation:
      "The link contains user information before the host. This can make a different destination look like a trusted name.",
    tacticIds: [],
  },
  {
    id: "url.shortener",
    family: "url_domain",
    severity: 3,
    points: 8,
    title: "Shortened link",
    explanation:
      "The link uses a URL shortener, so its final destination is hidden. Expand it through a trusted tool before opening it.",
    tacticIds: [],
  },
  {
    id: "url.nonstandard_port",
    family: "url_domain",
    severity: 3,
    points: 8,
    title: "Non-standard network port",
    explanation:
      "The link uses a non-standard network port. This is unusual for normal browsing and may indicate an unofficial service.",
    tacticIds: [],
  },
  {
    id: "url.reserved_tld",
    family: "url_domain",
    severity: 3,
    points: 8,
    title: "Unusual or non-routable top-level domain",
    explanation:
      "The link uses a top-level domain that is uncommon for legitimate services or is reserved for private use.",
    tacticIds: [],
  },
  {
    id: "url.http_not_https",
    family: "url_domain",
    severity: 3,
    points: 6,
    title: "Unencrypted link",
    explanation:
      "The link uses http:// instead of https://, so page content is not protected in transit. Do not enter personal details on an unencrypted page.",
    tacticIds: [],
  },
  {
    id: "url.excess_subdomains",
    family: "url_domain",
    severity: 2,
    points: 5,
    title: "Excessive subdomains",
    explanation:
      "The link hostname has an unusual number of subdomains. Long subdomain chains can disguise the real registrable domain.",
    tacticIds: [],
  },
  {
    id: "credential.otp_request",
    family: "credential_request",
    severity: 5,
    points: 18,
    title: "One-time code requested",
    explanation:
      "The message asks you to share or send a one-time code. Legitimate services do not ask for codes to be shared with a person.",
    tacticIds: [],
  },
  {
    id: "credential.password_request",
    family: "credential_request",
    severity: 5,
    points: 18,
    title: "Password requested",
    explanation:
      "The message asks for a password. No legitimate support agent needs your password; enter it only in the official app or website.",
    tacticIds: [],
  },
  {
    id: "credential.card_details",
    family: "credential_request",
    severity: 5,
    points: 18,
    title: "Card details requested",
    explanation:
      "The message asks for card details such as a number, CVV, or expiry date. Share these only inside the official app or website.",
    tacticIds: [],
  },
  {
    id: "credential.identity_documents",
    family: "credential_request",
    severity: 4,
    points: 12,
    title: "Identity documents requested",
    explanation:
      "The message asks for identity documents or numbers. Share these only through an official channel you have verified independently.",
    tacticIds: [],
  },
  {
    id: "credential.verify_account",
    family: "credential_request",
    severity: 3,
    points: 9,
    title: "Account verification request with a link",
    explanation:
      "The message asks you to verify or unlock your account through a link. Open the official app or type the known address yourself instead.",
    tacticIds: [],
  },
  {
    id: "urgency.deadline_threat",
    family: "urgency_pressure",
    severity: 4,
    points: 10,
    title: "Deadline pressure",
    explanation:
      "The message sets a deadline alongside a threat or loss. Deadlines are a common pressure tactic; verify before acting.",
    tacticIds: ["tactic.fear"],
  },
  {
    id: "urgency.suspension_threat",
    family: "urgency_pressure",
    severity: 4,
    points: 10,
    title: "Account suspension threat",
    explanation:
      "The message threatens that your account or service will be suspended or blocked. Check the account through the official app, not the message.",
    tacticIds: ["tactic.fear", "tactic.authority"],
  },
  {
    id: "urgency.final_warning",
    family: "urgency_pressure",
    severity: 3,
    points: 7,
    title: "Final warning",
    explanation:
      "The message presents itself as a final warning. This wording is used to create panic; verify independently.",
    tacticIds: ["tactic.fear"],
  },
  {
    id: "urgency.act_now",
    family: "urgency_pressure",
    severity: 2,
    points: 3,
    title: "Immediate action demand",
    explanation:
      "The message pushes for immediate action. Pause and verify through a channel you already trust.",
    tacticIds: ["tactic.fear"],
  },
  {
    id: "financial.upfront_fee",
    family: "financial_lure",
    severity: 5,
    points: 16,
    title: "Upfront fee requested",
    explanation:
      "The message asks for an upfront fee. Legitimate prizes, jobs, loans, and refunds do not require a fee paid in advance.",
    tacticIds: ["tactic.scarcity"],
  },
  {
    id: "financial.guaranteed_returns",
    family: "financial_lure",
    severity: 5,
    points: 16,
    title: "Guaranteed returns promised",
    explanation:
      "The message promises guaranteed or doubled returns. Investments cannot guarantee returns; treat this as a strong warning sign.",
    tacticIds: ["tactic.scarcity"],
  },
  {
    id: "financial.prize_claim",
    family: "financial_lure",
    severity: 4,
    points: 12,
    title: "Prize or lottery claim",
    explanation:
      "The message says you won a prize or lottery. Unexpected wins that require action are a common scam pattern.",
    tacticIds: ["tactic.flattery"],
  },
  {
    id: "financial.refund_lure",
    family: "financial_lure",
    severity: 3,
    points: 8,
    title: "Refund lure",
    explanation:
      "The message mentions a pending refund. Refund scams often ask for details or fees; check the official tax or bank portal.",
    tacticIds: ["tactic.scarcity"],
  },
  {
    id: "financial.toll_or_courier_fee",
    family: "financial_lure",
    severity: 3,
    points: 8,
    title: "Toll or courier fee request",
    explanation:
      "The message asks for a toll or courier payment. Verify the charge in the official operator or delivery app.",
    tacticIds: ["tactic.scarcity"],
  },
  {
    id: "impersonation.brand_link_mismatch",
    family: "impersonation",
    severity: 5,
    points: 16,
    title: "Brand name linked to a mismatched domain",
    explanation:
      "The message names a known brand but links to or sends from a domain that is not that brand's official domain. This is a mismatch, not proof by itself.",
    tacticIds: ["tactic.authority"],
  },
  {
    id: "impersonation.digital_arrest",
    family: "impersonation",
    severity: 5,
    points: 16,
    title: "Digital arrest threat",
    explanation:
      "The message threatens arrest or police action. Real agencies do not demand payment or secrecy over a call or message.",
    tacticIds: ["tactic.authority", "tactic.fear", "tactic.legal_threat"],
  },
  {
    id: "impersonation.freemail_corporate_claim",
    family: "impersonation",
    severity: 4,
    points: 12,
    title: "Corporate claim from a free email address",
    explanation:
      "The sender claims a corporate or official identity from a free email domain. Verify through the organisation's official channel.",
    tacticIds: ["tactic.authority"],
  },
  {
    id: "impersonation.reply_to_mismatch",
    family: "impersonation",
    severity: 4,
    points: 10,
    title: "Reply-To differs from sender",
    explanation:
      "Replies would go to a different domain than the sender. Confirm the sender through an official address you already trust.",
    tacticIds: ["tactic.authority"],
  },
  {
    id: "impersonation.authority_claim",
    family: "impersonation",
    severity: 3,
    points: 8,
    title: "Government or authority claim",
    explanation:
      "The message claims government or official authority. Verify the claim through the official website or office.",
    tacticIds: ["tactic.authority"],
  },
  {
    id: "tactic.secrecy",
    family: "manipulation_tactic",
    severity: 4,
    points: 10,
    title: "Secrecy request",
    explanation:
      "The message asks you to keep it secret. Secrecy prevents you from checking with people who could help.",
    tacticIds: [],
  },
  {
    id: "tactic.legal_threat",
    family: "manipulation_tactic",
    severity: 3,
    points: 8,
    title: "Legal threat",
    explanation:
      "The message threatens legal action. Threats are used to pressure quick payment; verify through official channels.",
    tacticIds: ["tactic.fear"],
  },
  {
    id: "tactic.fear",
    family: "manipulation_tactic",
    severity: 2,
    points: 5,
    title: "Fear pressure",
    explanation:
      "The message uses fear of loss or consequences to pressure you. Slow down and verify.",
    tacticIds: [],
  },
  {
    id: "tactic.scarcity",
    family: "manipulation_tactic",
    severity: 2,
    points: 4,
    title: "Scarcity pressure",
    explanation:
      "The message creates scarcity or time pressure. Scarcity is a common sales and scam tactic.",
    tacticIds: [],
  },
  {
    id: "tactic.authority",
    family: "manipulation_tactic",
    severity: 2,
    points: 4,
    title: "Authority pressure",
    explanation:
      "The message leans on authority to discourage questions. Verify the claim independently.",
    tacticIds: [],
  },
  {
    id: "tactic.flattery",
    family: "manipulation_tactic",
    severity: 1,
    points: 2,
    title: "Flattery",
    explanation:
      "The message uses flattery or a special-customer claim. Flattery can lower your guard; verify any request.",
    tacticIds: [],
  },
  {
    id: "lang.zero_width_or_homoglyph",
    family: "language_obfuscation",
    severity: 3,
    points: 6,
    title: "Hidden or lookalike characters",
    explanation:
      "The text contains hidden or lookalike characters. These can disguise a link or brand name; inspect the original source.",
    tacticIds: [],
  },
  {
    id: "lang.obfuscated_spelling",
    family: "language_obfuscation",
    severity: 3,
    points: 6,
    title: "Obfuscated spelling",
    explanation:
      "The text uses deliberately obfuscated spelling. This can evade simple filters; treat it as a weak warning sign.",
    tacticIds: [],
  },
  {
    id: "lang.excessive_caps_punctuation",
    family: "language_obfuscation",
    severity: 2,
    points: 3,
    title: "Excessive capitals or punctuation",
    explanation:
      "The text uses excessive capitals or punctuation. This is a weak style cue, not proof of fraud.",
    tacticIds: [],
  },
  {
    id: "lang.grammar_cues",
    family: "language_obfuscation",
    severity: 1,
    points: 2,
    title: "Weak grammar cue",
    explanation:
      "The text has an unusual phrasing cue. This is a weak contextual signal and is never proof of fraud.",
    tacticIds: [],
  },
  {
    id: "offer.pay_to_claim",
    family: "offer_anomaly",
    severity: 4,
    points: 15,
    title: "Pay-to-claim offer",
    explanation:
      "The offer requires a payment to claim a reward. Paying to receive a prize or benefit is a common scam pattern.",
    tacticIds: ["tactic.scarcity"],
  },
  {
    id: "offer.unrealistic_reward",
    family: "offer_anomaly",
    severity: 4,
    points: 10,
    title: "Unrealistic reward",
    explanation:
      "The offer promises an unrealistic reward. Verify the offer through an official source before sharing details or money.",
    tacticIds: ["tactic.flattery"],
  },
  {
    id: "offer.guaranteed_job_high_pay",
    family: "offer_anomaly",
    severity: 3,
    points: 8,
    title: "Guaranteed job with high pay",
    explanation:
      "The offer guarantees a job with high pay. Legitimate employers do not guarantee jobs or ask for fees.",
    tacticIds: ["tactic.scarcity"],
  },
  {
    id: "offer.unsolicited_investment",
    family: "offer_anomaly",
    severity: 3,
    points: 8,
    title: "Unsolicited investment pressure",
    explanation:
      "The message pushes an unsolicited investment. Verify the provider and never send money under pressure.",
    tacticIds: ["tactic.scarcity"],
  },
  {
    id: "offer.implausible_discount",
    family: "offer_anomaly",
    severity: 2,
    points: 5,
    title: "Implausible discount",
    explanation:
      "The offer advertises an implausibly large discount. Confirm the seller and terms through official channels.",
    tacticIds: ["tactic.scarcity"],
  },
  {
    id: "page.brand_title_mismatch",
    family: "impersonation",
    severity: 4,
    points: 12,
    title: "Page title names a brand on a different domain",
    explanation:
      "The page title names a known brand, but the page is not hosted on that brand's official domain. This is a mismatch, not proof of fraud; verify the address independently.",
    tacticIds: ["tactic.authority"],
  },
  {
    id: "page.credential_form_mismatch",
    family: "credential_request",
    severity: 5,
    points: 16,
    title: "Password form on a mismatched brand page",
    explanation:
      "The page asks for a password while naming a brand it is not officially hosted for. Do not enter credentials; open the official app or website instead.",
    tacticIds: ["tactic.authority"],
  },
  {
    id: "page.form_action_cross_domain",
    family: "url_domain",
    severity: 3,
    points: 10,
    title: "Form sends data to another domain",
    explanation:
      "A form on the page submits to a different registrable domain. This can be legitimate for payment processors, but it is a weak warning sign; verify before entering details.",
    tacticIds: [],
  },
  {
    id: "page.excessive_hidden_fields",
    family: "credential_request",
    severity: 2,
    points: 4,
    title: "Unusual number of hidden form fields",
    explanation:
      "The page has many hidden form fields. Hidden fields can carry tracking or configuration, but an unusual count is only a weak warning sign.",
    tacticIds: [],
  },
];

const SIGNAL_DEFINITION_BY_ID: ReadonlyMap<string, SignalDefinition> = new Map(
  SIGNAL_DEFINITIONS.map((definition) => [definition.id, definition] as const),
);

export function getSignalDefinition(id: string): SignalDefinition {
  const definition = SIGNAL_DEFINITION_BY_ID.get(id);
  if (definition === undefined) {
    throw new Error(`Unknown signal definition: ${id}`);
  }
  return definition;
}
