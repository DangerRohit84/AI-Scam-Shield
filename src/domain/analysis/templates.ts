import type {
  InputKind,
  RiskLevel,
  Signal,
} from "../schemas/result";
import { DISCLAIMER } from "../../content/copy";

const CONTROL_CHARACTERS =
  /[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f-\u009f]/g;

function clean(value: string): string {
  return value.replace(CONTROL_CHARACTERS, " ").replace(/\s+/g, " ").trim();
}

function cap(value: string, maximum: number): string {
  if (value.length <= maximum) {
    return value;
  }
  let end = maximum;
  const last = value.charCodeAt(end - 1);
  if (last >= 0xd800 && last <= 0xdbff) {
    end -= 1;
  }
  return value.slice(0, end).trimEnd();
}

function subjectFor(kind: InputKind): string {
  switch (kind) {
    case "email":
      return "This email";
    case "offer":
      return "This offer";
    case "url":
      return "This link";
    case "message":
      return "This message";
  }
}

function topTitles(signals: readonly Signal[], limit = 3): string {
  const seen = new Set<string>();
  const titles: string[] = [];
  for (const signal of signals) {
    const title = clean(signal.title);
    if (title.length === 0 || seen.has(title)) {
      continue;
    }
    seen.add(title);
    titles.push(title);
    if (titles.length >= limit) {
      break;
    }
  }
  return titles.join("; ");
}

export function renderHeadline(
  level: RiskLevel,
  _signals: readonly Signal[],
  inputKind: InputKind,
): string {
  const subject = subjectFor(inputKind);
  switch (level) {
    case "low":
      return cap(
        `${subject} shows no strong scam signals in this check. This is not a guarantee.`,
        160,
      );
    case "caution":
      return cap(
        `${subject} shows some patterns common in scams. Verify before acting.`,
        160,
      );
    case "high":
      return cap(
        `${subject} shows several strong scam signals. Do not follow its instructions.`,
        160,
      );
    case "critical":
      return cap(
        `${subject} shows multiple critical scam signals. Stop and verify through a trusted channel.`,
        160,
      );
  }
}

export function renderSummary(
  level: RiskLevel,
  _score: number,
  signals: readonly Signal[],
  _inputKind: InputKind,
): string {
  void _score;
  void _inputKind;
  const titles = topTitles(signals);
  const patterns = titles.length > 0 ? ` Reviewed patterns: ${titles}.` : "";

  switch (level) {
    case "low":
      return cap(
        `A low score is not a guarantee that every request is legitimate.${patterns}`,
        600,
      );
    case "caution":
      return cap(
        `Check this request through a channel you already trust before you reply, click, or pay.${patterns}`,
        600,
      );
    case "high":
      return cap(
        `Do not follow its instructions or share codes or passwords. Verify through a channel you already trust.${patterns}`,
        600,
      );
    case "critical":
      return cap(
        `Stop interacting, do not send money or credentials, and verify through a channel you already trust.${patterns}`,
        600,
      );
  }
}

export function renderSignalExplanation(signal: Signal): string {
  return cap(clean(signal.explanation), 500);
}

export function renderDisclaimer(): string {
  return cap(clean(DISCLAIMER), 400);
}
