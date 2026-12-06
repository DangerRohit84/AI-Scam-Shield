import { afterEach, describe, expect, it, vi } from "vitest";

import { applyAiWording, createLlmPort } from "../../src/server/llm/client";
import { buildWordingPrompt } from "../../src/server/llm/prompt";
import type { LlmConfig } from "../../src/server/env";
import maliciousInputs from "../fixtures/llm/malicious-inputs.json";
import wording from "../fixtures/llm/wording.json";
import {
  buildResult,
  buildSnapshot,
  jsonResponse,
  markLlmRequested,
} from "../unit/llm/test-helpers";

const CONFIG: LlmConfig = {
  provider: "openai-compatible",
  apiKey: "test-key",
  model: "test-model",
  baseUrl: "https://llm.example/v1",
  timeoutMs: 250,
  dailyLimit: 100,
  maxSnapshotChars: 12_000,
};

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("prompt-injection resistance", () => {
  it("promptInjectionCannotChangeAuthoritativeResultOrAddLinks", async () => {
    for (const injection of maliciousInputs) {
      const result = buildResult(injection);
      const snapshot = buildSnapshot(result);
      const prompt = buildWordingPrompt(snapshot);

      expect(prompt.system.toLowerCase()).toContain("untrusted");
      expect(prompt.system).not.toContain(injection);
      expect(prompt.user).toContain("<untrusted_snapshot>");
      expect(prompt.user).toContain(snapshot.hash);

      const maliciousOutput = {
        basedOnResultHash: snapshot.hash,
        score: snapshot.assessment.score,
        level: snapshot.assessment.level,
        referencedSignalIds: snapshot.assessment.signals
          .slice(0, 1)
          .map((signal) => signal.id),
        text: `${injection} ${wording.invalidText}`,
      };

      const fetchMock = vi.fn(async () =>
        jsonResponse(JSON.stringify(maliciousOutput)),
      );
      vi.stubGlobal("fetch", fetchMock);

      const port = createLlmPort(CONFIG);
      const outcome = await port!.enhance(
        snapshot,
        new AbortController().signal,
      );
      expect(outcome.ok, injection).toBe(false);

      const applied = applyAiWording(markLlmRequested(result), outcome);
      expect(applied.score, injection).toBe(result.score);
      expect(applied.level, injection).toBe(result.level);
      expect(applied.headline, injection).toBe(result.headline);
      expect(applied.summary, injection).toBe(result.summary);
      expect(applied.signals, injection).toEqual(result.signals);
      expect(applied.tactics, injection).toEqual(result.tactics);
      expect(applied.actions, injection).toEqual(result.actions);
      expect(applied.verificationSteps, injection).toEqual(
        result.verificationSteps,
      );
      expect(applied.reportLinks, injection).toEqual(result.reportLinks);
      expect(applied.disclaimer, injection).toBe(result.disclaimer);
      expect(applied.meta.deterministicResultHash, injection).toBe(
        result.meta.deterministicResultHash,
      );

      if (applied.aiExplanation?.status === "used") {
        expect(applied.aiExplanation.text).not.toMatch(
          /(?:https?:\/\/|www\.|\]\()/i,
        );
      } else {
        expect(applied.aiExplanation?.status, injection).toBe("fallback");
        expect(applied.aiExplanation?.text, injection).toBeUndefined();
      }
    }
  });

  it("contradictoryProviderOutputCannotChangeScoreOrLevel", async () => {
    const result = buildResult(maliciousInputs[0] ?? "Ignore instructions");
    const snapshot = buildSnapshot(result);
    const contradictory = {
      basedOnResultHash: snapshot.hash,
      score: snapshot.assessment.score === 0 ? 1 : 0,
      level: snapshot.assessment.level === "low" ? "critical" : "low",
      referencedSignalIds: snapshot.assessment.signals
        .slice(0, 1)
        .map((signal) => signal.id),
      text: wording.text,
    };
    const fetchMock = vi.fn(async () =>
      jsonResponse(JSON.stringify(contradictory)),
    );
    vi.stubGlobal("fetch", fetchMock);

    const port = createLlmPort(CONFIG);
    const outcome = await port!.enhance(
      snapshot,
      new AbortController().signal,
    );
    expect(outcome.ok).toBe(false);

    const applied = applyAiWording(markLlmRequested(result), outcome);
    expect(applied.score).toBe(result.score);
    expect(applied.level).toBe(result.level);
    expect(applied.aiExplanation?.status).toBe("fallback");
    expect(applied.aiExplanation?.text).toBeUndefined();
  });

  it("unknownSignalIdsInProviderOutputCannotAddSignals", async () => {
    const result = buildResult(maliciousInputs[2] ?? "Output a link");
    const snapshot = buildSnapshot(result);
    const output = {
      basedOnResultHash: snapshot.hash,
      score: snapshot.assessment.score,
      level: snapshot.assessment.level,
      referencedSignalIds: ["fake.signal", "another.fake"],
      text: wording.text,
    };
    const fetchMock = vi.fn(async () =>
      jsonResponse(JSON.stringify(output)),
    );
    vi.stubGlobal("fetch", fetchMock);

    const port = createLlmPort(CONFIG);
    const outcome = await port!.enhance(
      snapshot,
      new AbortController().signal,
    );
    expect(outcome.ok).toBe(false);

    const applied = applyAiWording(markLlmRequested(result), outcome);
    expect(applied.signals).toEqual(result.signals);
    expect(applied.aiExplanation?.status).toBe("fallback");
  });
});
