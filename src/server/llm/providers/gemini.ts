import "server-only";

import type { LlmConfig } from "../../env";
import { readBoundedBody } from "./shared";

type Prompt = { system: string; user: string };

type GeminiResponse = {
  candidates?: Array<{
    content?: { parts?: Array<{ text?: unknown }> };
  }>;
};

function defaultBaseUrl(): string {
  return "https://generativelanguage.googleapis.com/v1beta";
}

function endpointFor(config: LlmConfig): string {
  const baseUrl = (config.baseUrl ?? defaultBaseUrl()).replace(/\/+$/u, "");
  return `${baseUrl}/models/${encodeURIComponent(config.model)}:generateContent`;
}

/** One Gemini generateContent request. No retries. */
export async function requestGemini(
  config: LlmConfig,
  prompt: Prompt,
  signal: AbortSignal,
): Promise<string> {
  const response = await fetch(endpointFor(config), {
    method: "POST",
    headers: {
      "content-type": "application/json",
      "x-goog-api-key": config.apiKey,
    },
    body: JSON.stringify({
      systemInstruction: { parts: [{ text: prompt.system }] },
      contents: [{ role: "user", parts: [{ text: prompt.user }] }],
      generationConfig: {
        temperature: 0.1,
        maxOutputTokens: 300,
        responseMimeType: "application/json",
      },
    }),
    signal,
    cache: "no-store",
    redirect: "error",
  });

  if (!response.ok) {
    throw new Error("provider_status");
  }

  const body = await readBoundedBody(response);
  if (body === null) {
    throw new Error("provider_body");
  }

  const parsed = JSON.parse(body) as GeminiResponse;
  const content = parsed.candidates?.[0]?.content?.parts?.[0]?.text;
  if (typeof content !== "string") {
    throw new Error("provider_shape");
  }

  return content;
}
