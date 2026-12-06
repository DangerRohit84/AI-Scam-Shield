import { afterEach, describe, expect, it, vi } from "vitest";

import { canonicalJson } from "../../../src/domain/analysis/canonical";
import { parseAnalysisResult } from "../../../src/domain/schemas/result";
import type { LlmConfig } from "../../../src/server/env";
import {
  applyAiWording,
  createLlmPort,
} from "../../../src/server/llm/client";
import type { DeterministicSnapshot } from "../../../src/server/llm/types";
import wording from "../../fixtures/llm/wording.json";
import {
  buildResult,
  buildSnapshot,
  jsonResponse,
  markLlmRequested,
} from "./test-helpers";

const CONFIG: LlmConfig = {
  provider: "openai-compatible",
  apiKey: "test-key",
  model: "test-model",
  baseUrl: "https://llm.example/v1",
  timeoutMs: 250,
  dailyLimit: 100,
  maxSnapshotChars: 12_000,
};

function validOutput(snapshot: DeterministicSnapshot): string {
  return JSON.stringify({
    basedOnResultHash: snapshot.hash,
    score: snapshot.assessment.score,
    level: snapshot.assessment.level,
    referencedSignalIds: snapshot.assessment.signals
      .slice(0, 2)
      .map((signal) => signal.id),
    text: wording.text,
  });
}

function oversizedSnapshot(
  base: DeterministicSnapshot,
): DeterministicSnapshot {
  const assessment = structuredClone(base.assessment);
  assessment.summary = "s".repeat(600);
  assessment.signals = Array.from({ length: 12 }, (_, index) => ({
    id: `test.oversized_${index}`,
    family: "manipulation_tactic" as const,
    severity: 3,
    title: "Oversized test signal",
    explanation: "e".repeat(500),
    evidence: [0, 1, 2].map(() => ({
      kind: "text_span" as const,
      source: "input" as const,
      start: 0,
      end: 160,
      quote: "q".repeat(160),
    })),
    tacticIds: [],
  }));

  return { hash: base.hash, assessment };
}

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  vi.useRealTimers();
});

describe("LLM port and reconciliation", () => {
  it("validWordingIsAttachedWithMatchingHash", async () => {
    const result = buildResult();
    const snapshot = buildSnapshot(result);
    const fetchMock = vi.fn(
      async (input: RequestInfo | URL, init?: RequestInit) => {
        expect(String(input)).toContain("/chat/completions");
        expect(init?.method).toBe("POST");
        return jsonResponse(validOutput(snapshot));
      },
    );
    vi.stubGlobal("fetch", fetchMock);

    const port = createLlmPort(CONFIG);
    expect(port).not.toBeNull();
    const outcome = await port!.enhance(
      snapshot,
      new AbortController().signal,
    );

    expect(outcome.ok).toBe(true);
    if (!outcome.ok) {
      throw new Error("expected a validated AI wording");
    }
    expect(outcome.value.text.length).toBeLessThanOrEqual(600);
    expect(outcome.value.basedOnResultHash).toBe(
      result.meta.deterministicResultHash,
    );

    const applied = applyAiWording(markLlmRequested(result), outcome);
    expect(applied.aiExplanation?.status).toBe("used");
    expect(applied.aiExplanation?.text?.length).toBeLessThanOrEqual(600);
    expect(applied.aiExplanation?.basedOnResultHash).toBe(
      applied.meta.deterministicResultHash,
    );
    expect(parseAnalysisResult(applied).ok).toBe(true);
    expect(applied.score).toBe(result.score);
    expect(applied.signals).toEqual(result.signals);
    expect(fetchMock).toHaveBeenCalledTimes(1);

    const init = fetchMock.mock.calls[0]?.[1];
    if (init === undefined || typeof init.body !== "string") {
      throw new Error("expected a JSON request body");
    }
    const body: unknown = JSON.parse(init.body);
    expect(body).toMatchObject({
      temperature: 0.1,
      max_tokens: 300,
    });
  });

  it("invalidJsonUnknownIdsUrlsAndContradictionsFallBack", async () => {
    const result = buildResult();
    const snapshot = buildSnapshot(result);
    const base = JSON.parse(validOutput(snapshot)) as Record<string, unknown>;

    const cases: ReadonlyArray<{ name: string; raw: unknown }> = [
      { name: "invalid-json", raw: "{not-json" },
      {
        name: "unknown-id",
        raw: { ...base, referencedSignalIds: ["made.up.claim"] },
      },
      { name: "url", raw: { ...base, text: wording.invalidText } },
      { name: "www", raw: { ...base, text: "Read www.evil.example first." } },
      { name: "html", raw: { ...base, text: "<b>This is safe</b>" } },
      { name: "control", raw: { ...base, text: "This\u0000 is safe" } },
      { name: "score", raw: { ...base, score: base.score === 0 ? 1 : 0 } },
      {
        name: "level",
        raw: {
          ...base,
          level: snapshot.assessment.level === "low" ? "critical" : "low",
        },
      },
      { name: "missing-text", raw: { ...base, text: undefined } },
      { name: "safe-claim", raw: { ...base, text: "This is safe." } },
    ];

    for (const testCase of cases) {
      const fetchMock = vi.fn(async () =>
        jsonResponse(JSON.stringify(testCase.raw)),
      );
      vi.stubGlobal("fetch", fetchMock);

      const port = createLlmPort(CONFIG);
      const outcome = await port!.enhance(
        snapshot,
        new AbortController().signal,
      );
      expect(outcome.ok, testCase.name).toBe(false);
      if (outcome.ok) {
        continue;
      }
      expect(outcome.error, testCase.name).toBe("invalid_output");

      const applied = applyAiWording(markLlmRequested(result), outcome);
      expect(applied.aiExplanation?.status).toBe("fallback");
      expect(applied.aiExplanation?.text).toBeUndefined();
      expect(applied.score).toBe(result.score);
      expect(applied.level).toBe(result.level);
      expect(applied.signals).toEqual(result.signals);
      expect(applied.actions).toEqual(result.actions);
      expect(parseAnalysisResult(applied).ok).toBe(true);
    }
  });

  it("timeoutProviderErrorAndOverCapUseFallbackWithoutTruncation", async () => {
    const result = buildResult();
    const snapshot = buildSnapshot(result);

    const hangingFetch = vi.fn(
      (input: RequestInfo | URL, init?: RequestInit) =>
        new Promise<Response>((_resolve, reject) => {
          expect(String(input)).toContain("/chat/completions");
          const signal = init?.signal;
          if (signal === null || signal === undefined) {
            reject(new Error("missing abort signal"));
            return;
          }
          if (signal.aborted) {
            reject(new DOMException("Aborted", "AbortError"));
            return;
          }
          signal.addEventListener(
            "abort",
            () => reject(new DOMException("Aborted", "AbortError")),
            { once: true },
          );
        }),
    );
    vi.stubGlobal("fetch", hangingFetch);

    const timeoutPort = createLlmPort({ ...CONFIG, timeoutMs: 25 });
    const timeoutOutcome = await timeoutPort!.enhance(
      snapshot,
      new AbortController().signal,
    );
    expect(timeoutOutcome).toEqual({ ok: false, error: "timeout" });
    expect(hangingFetch).toHaveBeenCalledTimes(1);

    const timeoutApplied = applyAiWording(
      markLlmRequested(result),
      timeoutOutcome,
    );
    expect(timeoutApplied.aiExplanation?.status).toBe("fallback");
    expect(timeoutApplied.aiExplanation?.note?.length).toBeLessThanOrEqual(240);
    expect(timeoutApplied.aiExplanation?.note).not.toMatch(
      /https?:\/\/|www\.|<|>/i,
    );

    const errorFetch = vi.fn(async () =>
      new Response("upstream failed", { status: 500 }),
    );
    vi.stubGlobal("fetch", errorFetch);
    const errorPort = createLlmPort(CONFIG);
    const errorOutcome = await errorPort!.enhance(
      snapshot,
      new AbortController().signal,
    );
    expect(errorOutcome).toEqual({ ok: false, error: "provider_error" });

    const overCapSnapshot = oversizedSnapshot(snapshot);
    expect(canonicalJson(overCapSnapshot).length).toBeGreaterThan(12_000);
    const overCapFetch = vi.fn(async () =>
      jsonResponse(validOutput(snapshot)),
    );
    vi.stubGlobal("fetch", overCapFetch);
    const overCapPort = createLlmPort({
      ...CONFIG,
      maxSnapshotChars: 12_000,
    });
    const overCapOutcome = await overCapPort!.enhance(
      overCapSnapshot,
      new AbortController().signal,
    );
    expect(overCapOutcome).toEqual({ ok: false, error: "over_cap" });
    expect(overCapFetch).not.toHaveBeenCalled();

    const overCapApplied = applyAiWording(
      markLlmRequested(result),
      overCapOutcome,
    );
    expect(overCapApplied.aiExplanation?.status).toBe("fallback");
    expect(overCapApplied.score).toBe(result.score);
    expect(overCapApplied.signals).toEqual(result.signals);
    expect(overCapApplied.meta.deterministicResultHash).toBe(
      result.meta.deterministicResultHash,
    );
  });

  it("dailyCapFallsBackWithoutCallingProviderAgain", async () => {
    const result = buildResult();
    const snapshot = buildSnapshot(result);
    const fetchMock = vi.fn(async () =>
      jsonResponse(validOutput(snapshot)),
    );
    vi.stubGlobal("fetch", fetchMock);

    const port = createLlmPort({ ...CONFIG, dailyLimit: 1 });
    const first = await port!.enhance(
      snapshot,
      new AbortController().signal,
    );
    expect(first.ok).toBe(true);

    const second = await port!.enhance(
      snapshot,
      new AbortController().signal,
    );
    expect(second).toEqual({ ok: false, error: "over_cap" });
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("dailyCapResetsOnTheNextUtcDay", async () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-12-06T23:59:00.000Z"));

    const result = buildResult();
    const snapshot = buildSnapshot(result);
    const fetchMock = vi.fn(async () =>
      jsonResponse(validOutput(snapshot)),
    );
    vi.stubGlobal("fetch", fetchMock);

    const port = createLlmPort({ ...CONFIG, dailyLimit: 1 });
    const first = await port!.enhance(
      snapshot,
      new AbortController().signal,
    );
    expect(first.ok).toBe(true);

    const blocked = await port!.enhance(
      snapshot,
      new AbortController().signal,
    );
    expect(blocked).toEqual({ ok: false, error: "over_cap" });

    vi.setSystemTime(new Date("2026-12-07T00:01:00.000Z"));
    const nextDay = await port!.enhance(
      snapshot,
      new AbortController().signal,
    );
    expect(nextDay.ok).toBe(true);
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it("noProviderConfiguredNeverCallsOutbound", async () => {
    const result = buildResult();
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);

    expect(createLlmPort(null)).toBeNull();

    const applied = applyAiWording(markLlmRequested(result), {
      ok: false,
      error: "not_configured",
    });

    expect(applied.meta.llmRequested).toBe(true);
    expect(applied.aiExplanation?.status).toBe("fallback");
    expect(applied.aiExplanation?.basedOnResultHash).toBe(
      result.meta.deterministicResultHash,
    );
    expect(applied.score).toBe(result.score);
    expect(applied.level).toBe(result.level);
    expect(applied.signals).toEqual(result.signals);
    expect(parseAnalysisResult(applied).ok).toBe(true);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("anAlreadyAbortedSignalNeverCallsTheProvider", async () => {
    const result = buildResult();
    const snapshot = buildSnapshot(result);
    const fetchMock = vi.fn(async () =>
      jsonResponse(validOutput(snapshot)),
    );
    vi.stubGlobal("fetch", fetchMock);

    const controller = new AbortController();
    controller.abort();
    const port = createLlmPort(CONFIG);
    const outcome = await port!.enhance(snapshot, controller.signal);

    expect(outcome).toEqual({ ok: false, error: "timeout" });
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("aProviderThatIgnoresAbortStillCannotBeatTheTimeout", async () => {
    const result = buildResult();
    const snapshot = buildSnapshot(result);
    const slowFetch = vi.fn(async () => {
      await new Promise((resolve) => setTimeout(resolve, 40));
      return jsonResponse(validOutput(snapshot));
    });
    vi.stubGlobal("fetch", slowFetch);

    const port = createLlmPort({ ...CONFIG, timeoutMs: 5 });
    const outcome = await port!.enhance(
      snapshot,
      new AbortController().signal,
    );

    expect(outcome).toEqual({ ok: false, error: "timeout" });
    expect(slowFetch).toHaveBeenCalledTimes(1);
  });

  it("applyDoesNotTouchAResultThatDidNotRequestAi", () => {
    const result = buildResult();
    const applied = applyAiWording(result, {
      ok: true,
      value: { text: wording.text, basedOnResultHash: result.meta.deterministicResultHash },
    });

    expect(applied).toBe(result);
    expect(applied.aiExplanation).toBeUndefined();
  });

  it("oneAttemptAndNoRawSubmissionInPrompt", async () => {
    const secretText =
      "Full message marker: pay now. Visit https://very-secret-host.example/path?token=abc and reply to victim.person@example.com. IP 203.0.113.77 request id req-1234567890.";
    const result = buildResult(secretText);
    const snapshot = buildSnapshot(result);
    let capturedBody: unknown = null;
    const fetchMock = vi.fn(
      async (input: RequestInfo | URL, init?: RequestInit) => {
        expect(String(input)).toContain("/chat/completions");
        if (typeof init?.body === "string") {
          capturedBody = JSON.parse(init.body);
        }
        return jsonResponse(validOutput(snapshot));
      },
    );
    vi.stubGlobal("fetch", fetchMock);

    const port = createLlmPort(CONFIG);
    const outcome = await port!.enhance(
      snapshot,
      new AbortController().signal,
    );
    expect(outcome.ok).toBe(true);
    expect(fetchMock).toHaveBeenCalledTimes(1);

    if (
      capturedBody === null ||
      typeof capturedBody !== "object" ||
      !("messages" in capturedBody) ||
      !Array.isArray((capturedBody as { messages?: unknown }).messages)
    ) {
      throw new Error("expected chat messages in the provider request");
    }

    const messages = (capturedBody as {
      messages: ReadonlyArray<{ role?: unknown; content?: unknown }>;
    }).messages;
    const promptText = messages
      .map((message) =>
        typeof message.content === "string" ? message.content : "",
      )
      .join("\n");

    expect(promptText).toContain(snapshot.hash);
    expect(promptText).toContain("<untrusted_snapshot>");
    expect(promptText).toContain("</untrusted_snapshot>");
    expect(promptText).not.toContain(secretText);
    expect(promptText).not.toContain("very-secret-host.example");
    expect(promptText).not.toContain("victim.person@example.com");
    expect(promptText).not.toContain("203.0.113.77");
    expect(promptText).not.toContain("req-1234567890");
  });
});
