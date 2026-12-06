import type { PhraseGroup } from "../../domain/analysis/types";

/**
 * Reviewed Hinglish/transliterated v1 lexicon.
 *
 * These phrases are low-weight, evidence-bearing scam context. They are never
 * a language or grammar penalty, and the engine makes no Hindi/Telugu NLP or
 * translation claim. Each phrase is intentionally specific enough to review.
 */
export const HINGLISH_LEXICON_VERSION = "1.0.0";

export const HINGLISH_PHRASE_GROUPS: readonly PhraseGroup[] = [
  {
    signalId: "credential.otp_request",
    phrases: [
      "otp bhej do",
      "otp bhejo",
      "otp share karo",
      "otp batao",
      "otp bata do",
      "otp dena",
      "otp de do",
      "code bhej do",
      "code bhejo",
      "code share karo",
    ],
  },
  {
    signalId: "credential.identity_documents",
    phrases: [
      "kyc update karo",
      "kyc update kar do",
      "kyc karo",
      "aadhaar number bhejo",
      "aadhaar bhej do",
      "pan card bhejo",
      "pan number bhejo",
      "document bhej do",
      "id proof bhejo",
    ],
  },
  {
    signalId: "credential.verify_account",
    phrases: [
      "account verify karo",
      "account verify kar lo",
      "account confirm karo",
    ],
  },
  {
    signalId: "urgency.suspension_threat",
    phrases: [
      "account block ho jayega",
      "account band ho jayega",
      "sim block ho jayega",
      "number band ho jayega",
      "account suspend ho jayega",
    ],
  },
  {
    signalId: "urgency.act_now",
    phrases: [
      "turant link kholo",
      "turant kholo",
      "abhi link kholo",
      "jaldi karo",
      "turant action karo",
      "turant verify karo",
    ],
  },
  {
    signalId: "urgency.deadline_threat",
    phrases: [
      "24 ghante mein",
      "24 ghante me",
      "aaj hi",
      "last date aaj",
    ],
  },
  {
    signalId: "financial.guaranteed_returns",
    phrases: [
      "paisa double",
      "paisa double karo",
      "double paisa",
      "paisa dugna",
      "guaranteed paisa",
    ],
  },
  {
    signalId: "financial.prize_claim",
    phrases: [
      "inaam jeeta",
      "aapne jeeta",
      "prize jeeta",
      "lottery jeeti",
    ],
  },
  {
    signalId: "financial.upfront_fee",
    phrases: [
      "fees jama karo",
      "paisa jama karo",
      "advance paisa bhejo",
      "processing fee bhejo",
    ],
  },
  {
    signalId: "impersonation.authority_claim",
    phrases: ["government se", "sarkari", "police se"],
  },
  {
    signalId: "tactic.secrecy",
    phrases: ["kisi ko mat batao", "kisi ko na batao", "yeh baat apne tak rakho"],
  },
  {
    signalId: "tactic.legal_threat",
    phrases: [
      "legal action lenge",
      "police complaint kar denge",
      "court mein le jayenge",
    ],
  },
  {
    signalId: "tactic.fear",
    phrases: ["account band ho jayega", "sim band ho jayega"],
  },
  {
    signalId: "offer.pay_to_claim",
    phrases: ["paise do prize lo", "fee do prize lo", "paisa bhejo inaam lo"],
  },
  {
    signalId: "offer.guaranteed_job_high_pay",
    phrases: ["guaranteed naukri", "naukri pakki", "job pakki"],
  },
  {
    signalId: "offer.unrealistic_reward",
    phrases: ["lakhs kamao", "crore kamao", "free iphone jeeto"],
  },
];
