import type { Action, VerificationStep } from "../domain/schemas/result";

export type ActionTrigger =
  | "always"
  | "credential"
  | "url"
  | "financial_or_offer"
  | "social"
  | "high"
  | "report"
  | "low";

export type ActionTemplate = {
  readonly id: string;
  readonly priority: number;
  readonly kind: Action["kind"];
  readonly title: string;
  readonly detail: string;
  readonly trigger: ActionTrigger;
};

export type VerificationTrigger = "always" | "url";

export type VerificationTemplate = {
  readonly id: string;
  readonly title: string;
  readonly detail: string;
  readonly safetyNote?: string;
  readonly trigger: VerificationTrigger;
};

/**
 * Fixed v1 action library. Copy is imperative, cautious, and never claims
 * certainty. Selection and ordering live in domain/analysis/actions.ts.
 */
export const ACTION_TEMPLATES: readonly ActionTemplate[] = [
  {
    id: "action.do_not_share_credentials",
    priority: 1,
    kind: "immediate",
    title: "Do not share the OTP, password, or card code",
    detail:
      "No legitimate support agent needs these. Enter them only inside the official app or a website you opened yourself.",
    trigger: "credential",
  },
  {
    id: "action.do_not_tap_link",
    priority: 1,
    kind: "immediate",
    title: "Do not tap the link",
    detail:
      "Open the official app or type the known official address yourself. Do not use links, QR codes, or contact details from this message.",
    trigger: "url",
  },
  {
    id: "action.do_not_pay_fee",
    priority: 1,
    kind: "immediate",
    title: "Do not pay a fee to claim a reward",
    detail:
      "Legitimate prizes, jobs, loans, and refunds do not require a processing fee, tax, deposit, or advance payment before you receive anything.",
    trigger: "financial_or_offer",
  },
  {
    id: "action.do_not_isolate",
    priority: 2,
    kind: "immediate",
    title: "Do not let anyone isolate you",
    detail:
      "Secrecy and pressure are common tactics. Talk to a family member, colleague, or friend you trust before you act.",
    trigger: "social",
  },
  {
    id: "action.second_channel",
    priority: 2,
    kind: "verify",
    title: "Verify through a second channel you already trust",
    detail:
      "Use the official app, a known phone number, or a manually typed official address. Do not use any contact detail from this message.",
    trigger: "high",
  },
  {
    id: "action.report_and_protect",
    priority: 4,
    kind: "report",
    title: "If you shared money or credentials, report and protect the account",
    detail:
      "Contact your bank through official channels, change passwords from a clean device, and report to the relevant authority.",
    trigger: "report",
  },
  {
    id: "action.pause_and_check",
    priority: 5,
    kind: "verify",
    title: "Pause before acting",
    detail:
      "Urgency is a common manipulation tactic. Take a moment and check the request through a channel you already trust.",
    trigger: "always",
  },
  {
    id: "action.low_caution",
    priority: 3,
    kind: "learn",
    title: "Stay cautious: this check is not a guarantee",
    detail:
      "No strong scam signals were found, but this check cannot guarantee every message is legitimate. Verify unusual requests independently.",
    trigger: "low",
  },
];

/**
 * Fixed v1 verification library. Every step uses an out-of-band channel and
 * never contact data from the message being checked.
 */
export const VERIFICATION_TEMPLATES: readonly VerificationTemplate[] = [
  {
    id: "verify.manual_address",
    title: "Type the official address yourself",
    detail:
      "Open a new browser tab and type the official address you already know. Do not use the link from this message.",
    safetyNote: "A typed address cannot be disguised by the message.",
    trigger: "url",
  },
  {
    id: "verify.official_app",
    title: "Open the official app",
    detail:
      "Use the app already installed on your device, or open the official website you already trust. Do not use links or numbers from the message.",
    safetyNote: "The app avoids links and numbers supplied by the sender.",
    trigger: "always",
  },
  {
    id: "verify.known_contact",
    title: "Call a number you already trust",
    detail:
      "Use a number from your card, statement, or the organisation's official website, not a number from this message.",
    safetyNote: "A known number cannot be swapped by the sender.",
    trigger: "always",
  },
  {
    id: "verify.trusted_person",
    title: "Ask a trusted person to look at it",
    detail:
      "A second person can spot pressure or details you might miss. You do not have to decide alone.",
    trigger: "always",
  },
];

export const DISCLAIMER =
  "This is an educational tool. It uses heuristics, not proof, and cannot guarantee that a message or page is legitimate or fraudulent. It is not legal or financial advice. If money was lost or credentials were shared, contact your bank and the relevant authority through official channels.";

export type { Action, VerificationStep };
