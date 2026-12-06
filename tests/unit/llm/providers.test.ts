import { afterEach, describe, expect, it, vi } from "vitest";

import type { LlmConfig } from "../../../src/server/env";
import { requestGemini } from "../../../src/server/llm/providers/gemini";
import { requestOpenAiCompatible } from "../../../src/server/llm/providers/openai-compatible";
import { readBoundedBody } from "../../../src/server/llm/providers/shared";

const BASE_CONFIG: LlmConfig = {
  provider: "gemini",
  apiKey: "test-key",
  model: "gemini-test",
  timeoutMs: 250,
  dailyLimit: 10,
  maxSnapshotChars: 12_000,
};

const PROMPT = { system: "system", user: "user" };

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("provider adapters", () => {
  it("geminiSendsOneBoundedStructuredRequest", async () => {
    const fetchMock = vi.fn(
      async (input: RequestInfo | URL, init?: RequestInit) => {
        expect(String(input)).toBe(
          "https://generativelanguage.googleapis.com/v1beta/models/gemini-test:generateContent",
        );
        expect(init?.method).toBe("POST");
        expect(new Headers(init?.headers).get("x-goog-api-key")).toBe(
          "test-key",
        );
        if (typeof init?.body !== "string") {
          throw new Error("expected JSON body");
        }
        expect(JSON.parse(init.body)).toMatchObject({
          systemInstruction: { parts: [{ text: "system" }] },
          contents: [{ role: "user", parts: [{ text: "user" }] }],
          generationConfig: {
            temperature: 0.1,
            maxOutputTokens: 300,
            responseMimeType: "application/json",
          },
        });
        return new Response(
          JSON.stringify({
            candidates: [{ content: { parts: [{ text: "gemini text" }] } }],
          }),
          { status: 200 },
        );
      },
    );
    vi.stubGlobal("fetch", fetchMock);

    const text = await requestGemini(
      BASE_CONFIG,
      PROMPT,
      new AbortController().signal,
    );

    expect(text).toBe("gemini text");
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("geminiRejectsStatusOversizedBodyAndMalformedShape", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => new Response("nope", { status: 500 })),
    );
    await expect(
      requestGemini(BASE_CONFIG, PROMPT, new AbortController().signal),
    ).rejects.toThrow("provider_status");

    vi.stubGlobal(
      "fetch",
      vi.fn(
        async () =>
          new Response("a".repeat(132_000), {
            status: 200,
            headers: { "content-type": "application/json" },
          }),
      ),
    );
    await expect(
      requestGemini(BASE_CONFIG, PROMPT, new AbortController().signal),
    ).rejects.toThrow("provider_body");

    vi.stubGlobal(
      "fetch",
      vi.fn(async () => new Response("{}", { status: 200 })),
    );
    await expect(
      requestGemini(BASE_CONFIG, PROMPT, new AbortController().signal),
    ).rejects.toThrow("provider_shape");
  });

  it("openAiCompatibleUsesTheDocumentedDefaultEndpoint", async () => {
    const fetchMock = vi.fn(
      async (input: RequestInfo | URL, init?: RequestInit) => {
        expect(String(input)).toBe(
          "https://api.openai.com/v1/chat/completions",
        );
        expect(new Headers(init?.headers).get("authorization")).toBe(
          "Bearer openai-key",
        );
        return new Response(
          JSON.stringify({
            choices: [{ message: { content: "openai text" } }],
          }),
          { status: 200 },
        );
      },
    );
    vi.stubGlobal("fetch", fetchMock);

    const text = await requestOpenAiCompatible(
      {
        ...BASE_CONFIG,
        provider: "openai-compatible",
        apiKey: "openai-key",
      },
      PROMPT,
      new AbortController().signal,
    );

    expect(text).toBe("openai text");
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("boundedBodyHandlesDeclaredNullAndStreamingOverflow", async () => {
    const declaredTooLarge = new Response("ok", {
      headers: { "content-length": "100" },
    });
    expect(await readBoundedBody(declaredTooLarge, 10)).toBeNull();

    const noBody = new Response(null, { status: 204 });
    expect(await readBoundedBody(noBody, 10)).toBe("");

    const streamTooLarge = new Response("a".repeat(20));
    expect(await readBoundedBody(streamTooLarge, 10)).toBeNull();

    const smallBody = new Response("hello");
    expect(await readBoundedBody(smallBody, 10)).toBe("hello");
  });
});
