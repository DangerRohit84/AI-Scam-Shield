import "server-only";

import { canonicalJson } from "../../domain/analysis/canonical";
import type { AnalysisResult } from "../../domain/schemas/result";
import type { Result } from "../../domain/result";
import type { LlmConfig } from "../env";
import { buildWordingPrompt } from "./prompt";
import { requestGemini } from "./providers/gemini";
import { requestOpenAiCompatible } from "./providers/openai-compatible";
import type {
  AiWording,
  DeterministicSnapshot,
  LlmFailure,
  LlmPort,
} from "./types";
import { validateAiWording } from "./validate";

type Prompt = { system: string; user: string };
type Provider = (
  config: LlmConfig,
  prompt: Prompt,
  signal: AbortSignal,
) => Promise<string>;

const PROVIDERS: Record<LlmConfig["provider"], Provider> = {
  gemini: requestGemini,
  "openai-compatible": requestOpenAiCompatible,
};

const FALLBACK_NOTES: Record<LlmFailure, string> = {
  not_configured:
    "AI wording was not requested because no provider is configured. The deterministic assessment is unchanged.",
  over_cap:
    "AI wording was skipped to keep this scan within its safety limits. The deterministic assessment is unchanged.",
  timeout:
    "AI wording was unavailable in time. The deterministic assessment is unchanged.",
  provider_error:
    "AI wording was temporarily unavailable. The deterministic assessment is unchanged.",
  invalid_output:
    "AI wording was rejected because it did not match the deterministic assessment. The deterministic assessment is unchanged.",
  hash_mismatch:
    "AI wording was rejected because it was not bound to the deterministic result. The deterministic assessment is unchanged.",
};

/**
 * Build the optional AI port. A null config means AI is off; the caller never
 * makes an outbound request in that case. The daily cap and timeout live here
 * so every caller gets the same one-attempt, fail-closed behavior.
 */
export function createLlmPort(config: LlmConfig | null): LlmPort | null {
  if (config === null) {
    return null;
  }

  let usedToday = 0;
  let usageDay = new Date().toISOString().slice(0, 10);
  const provider = PROVIDERS[config.provider];

  return {
    async enhance(
      snapshot: DeterministicSnapshot,
      signal: AbortSignal,
    ): Promise<Result<AiWording, LlmFailure>> {
      if (signal.aborted) {
        return { ok: false, error: "timeout" };
      }

      const today = new Date().toISOString().slice(0, 10);
      if (today !== usageDay) {
        usageDay = today;
        usedToday = 0;
      }

      if (canonicalJson(snapshot).length > config.maxSnapshotChars) {
        return { ok: false, error: "over_cap" };
      }

      if (usedToday >= config.dailyLimit) {
        return { ok: false, error: "over_cap" };
      }

      usedToday += 1;

      const prompt = buildWordingPrompt(snapshot);
      const controller = new AbortController();
      let timedOut = false;

      const forwardAbort = () => {
        controller.abort();
      };

      signal.addEventListener("abort", forwardAbort, { once: true });

      const timer = setTimeout(() => {
        timedOut = true;
        controller.abort();
      }, config.timeoutMs);

      try {
        const content = await provider(config, prompt, controller.signal);

        if (timedOut) {
          return { ok: false, error: "timeout" };
        }

        return validateAiWording(content, snapshot);
      } catch {
        return {
          ok: false,
          error: timedOut ? "timeout" : "provider_error",
        };
      } finally {
        clearTimeout(timer);
        signal.removeEventListener("abort", forwardAbort);
      }
    },
  };
}

/**
 * Reconcile validated wording with the deterministic result. The only mutable
 * field is `aiExplanation`; verdict, score, signals, actions, and hashes are
 * copied from the deterministic result untouched.
 */
export function applyAiWording(
  result: AnalysisResult,
  outcome: Result<AiWording, LlmFailure>,
): AnalysisResult {
  if (!result.meta.llmRequested) {
    return result;
  }

  const hash = result.meta.deterministicResultHash;

  if (outcome.ok && outcome.value.basedOnResultHash === hash) {
    return {
      ...result,
      aiExplanation: {
        status: "used",
        text: outcome.value.text,
        basedOnResultHash: hash,
      },
    };
  }

  const failure: LlmFailure = outcome.ok ? "hash_mismatch" : outcome.error;

  return {
    ...result,
    aiExplanation: {
      status: "fallback",
      note: FALLBACK_NOTES[failure],
      basedOnResultHash: hash,
    },
  };
}
