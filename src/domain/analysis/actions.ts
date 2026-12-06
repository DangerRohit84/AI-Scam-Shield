import {
  ACTION_TEMPLATES,
  VERIFICATION_TEMPLATES,
  type ActionTemplate,
  type VerificationTemplate,
} from "../../content/copy";
import { REPORT_LINKS } from "../../content/report-links";
import { MAX_ACTIONS, MAX_REPORT_LINKS } from "../constants";
import type {
  Action,
  InputKind,
  ReportLink,
  RiskLevel,
  Signal,
  SignalFamily,
  VerificationStep,
} from "../schemas/result";

function familiesOf(signals: readonly Signal[]): ReadonlySet<SignalFamily> {
  return new Set(signals.map((signal) => signal.family));
}

function toAction(template: ActionTemplate): Action {
  return {
    id: template.id,
    priority: template.priority,
    kind: template.kind,
    title: template.title,
    detail: template.detail,
  };
}

function toVerificationStep(template: VerificationTemplate): VerificationStep {
  const step: VerificationStep = {
    id: template.id,
    title: template.title,
    detail: template.detail,
  };
  return template.safetyNote === undefined
    ? step
    : { ...step, safetyNote: template.safetyNote };
}

function addTemplatesForTrigger(
  selected: ActionTemplate[],
  trigger: ActionTemplate["trigger"],
): void {
  for (const template of ACTION_TEMPLATES) {
    if (template.trigger === trigger) {
      selected.push(template);
    }
  }
}

/**
 * Build the ordered action list for a result. Selection is a pure function of
 * the level, detected families, and input kind; message contact details are
 * never interpolated into actions.
 */
export function selectActions(
  level: RiskLevel,
  signals: readonly Signal[],
  inputKind: InputKind,
): Action[] {
  const families = familiesOf(signals);
  const selected: ActionTemplate[] = [];

  if (families.has("credential_request")) {
    addTemplatesForTrigger(selected, "credential");
  }
  if (inputKind === "url" || families.has("url_domain")) {
    addTemplatesForTrigger(selected, "url");
  }
  if (
    inputKind === "offer" ||
    families.has("financial_lure") ||
    families.has("offer_anomaly")
  ) {
    addTemplatesForTrigger(selected, "financial_or_offer");
  }
  if (
    families.has("manipulation_tactic") ||
    families.has("impersonation")
  ) {
    addTemplatesForTrigger(selected, "social");
  }
  if (level === "high" || level === "critical") {
    addTemplatesForTrigger(selected, "high");
    addTemplatesForTrigger(selected, "report");
  }
  if (level === "low") {
    addTemplatesForTrigger(selected, "low");
  }
  addTemplatesForTrigger(selected, "always");

  const unique = new Map<string, ActionTemplate>();
  for (const template of selected) {
    if (!unique.has(template.id)) {
      unique.set(template.id, template);
    }
  }

  return [...unique.values()]
    .sort((left, right) => {
      if (left.priority !== right.priority) {
        return left.priority - right.priority;
      }
      return left.id < right.id ? -1 : left.id > right.id ? 1 : 0;
    })
    .slice(0, MAX_ACTIONS)
    .map(toAction);
}

/**
 * Build static out-of-band verification steps. Steps never reference a link,
 * email address, or phone number taken from the analyzed content.
 */
export function selectVerificationSteps(
  _level: RiskLevel,
  _signals: readonly Signal[],
  inputKind: InputKind,
): VerificationStep[] {
  const selected: VerificationTemplate[] = [];
  if (inputKind === "url") {
    for (const template of VERIFICATION_TEMPLATES) {
      if (template.trigger === "url") {
        selected.push(template);
      }
    }
  }
  for (const template of VERIFICATION_TEMPLATES) {
    if (template.trigger === "always") {
      selected.push(template);
    }
  }

  const seen = new Set<string>();
  const steps: VerificationStep[] = [];
  for (const template of selected) {
    if (seen.has(template.id)) {
      continue;
    }
    seen.add(template.id);
    steps.push(toVerificationStep(template));
  }
  return steps;
}

/**
 * Select reviewed, static reporting destinations. Low-risk results do not
 * include reporting links; US entries are schema-valid but not selected in v1.
 */
export function selectReportLinks(level: RiskLevel): ReportLink[] {
  if (level === "low") {
    return [];
  }

  const keys =
    level === "caution"
      ? (["in_cybercrime", "global_safebrowsing"] as const)
      : ([
          "in_cybercrime",
          "in_sancharsaathi",
          "global_safebrowsing",
        ] as const);

  return keys
    .slice(0, Math.min(keys.length, MAX_REPORT_LINKS))
    .map((key) => REPORT_LINKS[key]);
}
