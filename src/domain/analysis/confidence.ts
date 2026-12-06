import type {
  ConfidenceLevel,
  UrlFetchStatus,
} from "../schemas/result";

export type ConfidenceOutput = {
  readonly level: ConfidenceLevel;
  readonly rationale: string;
};

export type ConfidenceInput = {
  readonly distinctFamilies: number;
  readonly strongSignals: number;
  readonly inputLength: number;
  readonly urlPresent: boolean;
  readonly urlFetchStatus: UrlFetchStatus;
  readonly emailHeadersParsed: boolean;
  readonly conflictingCues: boolean;
};

const RATIONALE_LIMIT = 240;

function clamp(value: number, minimum: number, maximum: number): number {
  return Math.min(maximum, Math.max(minimum, value));
}

function confidenceLabel(hundredths: number): ConfidenceLevel {
  if (hundredths < 50) {
    return "low";
  }
  if (hundredths < 75) {
    return "medium";
  }
  return "high";
}

function buildRationale(
  families: number,
  strong: number,
  inputLength: number,
  urlPresent: boolean,
  urlFetchStatus: UrlFetchStatus,
  emailHeadersParsed: boolean,
  conflictingCues: boolean,
): string {
  const parts: string[] = [];
  if (families > 0) {
    const shown = Math.min(families, 5);
    parts.push(
      `${shown} ${shown === 1 ? "warning category" : "warning categories"}`,
    );
  }
  if (strong > 0) {
    const shown = Math.min(strong, 5);
    parts.push(`${shown} strong ${shown === 1 ? "signal" : "signals"}`);
  }
  if (inputLength >= 80) {
    parts.push("enough text for a meaningful review");
  } else if (inputLength < 40) {
    parts.push("short input limits how much can be checked");
  }
  if (urlFetchStatus === "success") {
    parts.push("the linked page was retrieved");
  } else if (
    urlPresent &&
    (urlFetchStatus === "failed" || urlFetchStatus === "blocked")
  ) {
    parts.push("the linked page could not be checked");
  }
  if (emailHeadersParsed) {
    parts.push("email headers were available");
  }
  if (conflictingCues) {
    parts.push("some cues conflict");
  }
  if (parts.length === 0) {
    parts.push("limited evidence was available");
  }

  const text = `${parts.join("; ")}.`;
  if (text.length <= RATIONALE_LIMIT) {
    return text;
  }
  return text.slice(0, RATIONALE_LIMIT - 3).trimEnd() + "...";
}

/**
 * Calibrated confidence that the analysis is well supported (0..100). This
 * is evidence confidence, not a probability that the content is fraudulent.
 */
export function computeConfidence(input: ConfidenceInput): ConfidenceOutput {
  const families = Math.max(0, Math.trunc(input.distinctFamilies));
  const strong = Math.max(0, Math.trunc(input.strongSignals));
  const urlFailed =
    input.urlPresent &&
    (input.urlFetchStatus === "failed" || input.urlFetchStatus === "blocked");

  let hundredths = 35;
  hundredths += 8 * Math.min(families, 5);
  hundredths += 4 * Math.min(strong, 5);
  if (input.inputLength >= 80) {
    hundredths += 5;
  }
  if (input.urlFetchStatus === "success") {
    hundredths += 5;
  }
  if (input.emailHeadersParsed) {
    hundredths += 3;
  }
  if (input.inputLength < 40) {
    hundredths -= 12;
  }
  if (urlFailed) {
    hundredths -= 10;
  }
  if (input.conflictingCues) {
    hundredths -= 5;
  }
  hundredths = clamp(hundredths, 10, 98);

  return {
    level: confidenceLabel(hundredths),
    rationale: buildRationale(
      families,
      strong,
      input.inputLength,
      input.urlPresent,
      input.urlFetchStatus,
      input.emailHeadersParsed,
      input.conflictingCues,
    ),
  };
}
