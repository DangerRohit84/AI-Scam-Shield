import { MAX_SCAM_TYPE_HINTS, MAX_TACTICS } from "../constants";
import type {
  AnalysisResult,
  InputKind,
  ScamType,
  Signal,
} from "../schemas/result";

type Tactic = AnalysisResult["tactics"][number];
type ScamTypeHint = AnalysisResult["scamTypeHints"][number];

type TacticCatalogEntry = {
  readonly id: string;
  readonly label: string;
  readonly description: string;
};

export const TACTIC_CATALOG: readonly TacticCatalogEntry[] = [
  {
    id: "tactic.urgency",
    label: "Urgency",
    description: "The message pushes for a fast decision before you can check.",
  },
  {
    id: "tactic.fear",
    label: "Fear",
    description:
      "The message uses threats or loss to pressure you into acting.",
  },
  {
    id: "tactic.authority",
    label: "Authority",
    description:
      "The message claims an official role to discourage questions.",
  },
  {
    id: "tactic.legal_threat",
    label: "Legal threat",
    description:
      "The message threatens police, court, or legal action to create fear.",
  },
  {
    id: "tactic.scarcity",
    label: "Scarcity",
    description:
      "The message claims limited time, stock, or eligibility to push a decision.",
  },
  {
    id: "tactic.flattery",
    label: "Flattery",
    description:
      "The message uses praise or special attention to lower your guard.",
  },
];

/**
 * Build a bounded tactic list from the selected signals. Each tactic keeps
 * the IDs of signals that support it so the UI can link explanation to
 * evidence without inventing claims.
 */
export function buildTactics(signals: readonly Signal[]): Tactic[] {
  const signalIdsByTactic = new Map<string, string[]>();

  for (const signal of signals) {
    for (const tacticId of signal.tacticIds) {
      const ids = signalIdsByTactic.get(tacticId) ?? [];
      if (!ids.includes(signal.id)) {
        ids.push(signal.id);
      }
      signalIdsByTactic.set(tacticId, ids);
    }
  }

  const tactics: Tactic[] = [];
  for (const entry of TACTIC_CATALOG) {
    const ids = signalIdsByTactic.get(entry.id);
    if (ids === undefined || ids.length === 0) {
      continue;
    }
    tactics.push({
      id: entry.id,
      label: entry.label,
      description: entry.description,
      signalIds: ids.slice(0, 6),
    });
    if (tactics.length >= MAX_TACTICS) {
      break;
    }
  }

  return tactics;
}

function uniqueIds(signals: readonly Signal[], maximum = 4): string[] {
  const ids: string[] = [];
  for (const signal of signals) {
    if (!ids.includes(signal.id)) {
      ids.push(signal.id);
    }
    if (ids.length >= maximum) {
      break;
    }
  }
  return ids;
}

function signalsInFamilies(
  signals: readonly Signal[],
  families: readonly string[],
): Signal[] {
  return signals.filter((signal) => families.includes(signal.family));
}

/**
 * Derive 0..3 cautious scam-type hints. Hints are labels for orientation,
 * never allegations, and each is backed by at least one selected signal.
 */
export function deriveScamTypeHints(
  signals: readonly Signal[],
  inputKind: InputKind,
): ScamTypeHint[] {
  const fraudulentWebsite = signalsInFamilies(signals, ["url_domain"]);
  const credential = signalsInFamilies(signals, ["credential_request"]);
  const urgency = signalsInFamilies(signals, ["urgency_pressure"]);
  const impersonation = signalsInFamilies(signals, ["impersonation"]);
  const manipulation = signalsInFamilies(signals, ["manipulation_tactic"]);
  const offer = signalsInFamilies(signals, ["offer_anomaly"]);
  const financial = signalsInFamilies(signals, ["financial_lure"]);

  const candidates = new Map<ScamType, string[]>();

  if (inputKind === "url" && fraudulentWebsite.length > 0) {
    candidates.set(
      "fraudulent_website",
      uniqueIds([...fraudulentWebsite, ...credential]),
    );
  }

  const phishingEvidence = [
    ...credential,
    ...(fraudulentWebsite.length > 0 && urgency.length > 0
      ? [...fraudulentWebsite, ...urgency]
      : []),
  ];
  if (phishingEvidence.length > 0) {
    candidates.set(
      "phishing_message",
      uniqueIds(phishingEvidence.filter((signal) => signal.family !== "url_domain" || inputKind !== "email")),
    );
  }

  if (
    inputKind === "email" &&
    (impersonation.length > 0 ||
      credential.length > 0 ||
      fraudulentWebsite.length > 0)
  ) {
    candidates.set(
      "suspicious_email",
      uniqueIds([...impersonation, ...credential, ...fraudulentWebsite]),
    );
  }

  if (offer.length > 0 || financial.length > 0 || inputKind === "offer") {
    candidates.set(
      "fake_offer",
      uniqueIds([...offer, ...financial]),
    );
  }

  if (manipulation.length > 0 || impersonation.length > 0) {
    candidates.set(
      "social_engineering",
      uniqueIds([...manipulation, ...impersonation]),
    );
  }

  const orderByKind: Readonly<Record<InputKind, readonly ScamType[]>> = {
    message: [
      "phishing_message",
      "social_engineering",
      "fake_offer",
      "suspicious_email",
      "fraudulent_website",
    ],
    email: [
      "suspicious_email",
      "phishing_message",
      "fake_offer",
      "social_engineering",
      "fraudulent_website",
    ],
    offer: [
      "fake_offer",
      "phishing_message",
      "social_engineering",
      "suspicious_email",
      "fraudulent_website",
    ],
    url: [
      "fraudulent_website",
      "phishing_message",
      "social_engineering",
      "fake_offer",
      "suspicious_email",
    ],
  };

  const hints: ScamTypeHint[] = [];
  for (const type of orderByKind[inputKind]) {
    const rationaleSignalIds = candidates.get(type);
    if (rationaleSignalIds === undefined || rationaleSignalIds.length === 0) {
      continue;
    }
    hints.push({ type, rationaleSignalIds });
    if (hints.length >= MAX_SCAM_TYPE_HINTS) {
      break;
    }
  }

  return hints;
}
