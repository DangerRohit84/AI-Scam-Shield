import "server-only";

import type { LlmConfig } from "../../env";
import { readBoundedBody } from "./shared";

type Prompt = { system: string; user: string };

type OpenAiChatResponse = {
  choices?: Array<{ message?: { content?: unknown } }>;
};

function defaultBaseUrl(): string {
  return "https://api.openai.com/v1";
}

function endpointFor(config: LlmConfig): string {
  const baseUrl = (config.baseUrl ?? defaultBaseUrl()).replace(/\/+$/u, "");
  return `${baseUrl}/chat/completions`;
}

/** One OpenAI-compatible chat completion request. No retries. */
export async function requestOpenAiCompatible(
  config: LlmConfig,
  prompt: Prompt,
  signal: AbortSignal,
): Promise<string> {
  const response = await fetch(endpointFor(config), {
    method: "POST",
    headers: {
      "content-type": "application/json",
      authorization: `Bearer ${config.apiKey}`,
    },
    body: JSON.stringify({
      model: config.model,
      temperature: 0.1,
      max_tokens: 300,
      response_format: { type: "json_object" },
      messages: [
        { role: "system", content: prompt.system },
        { role: "user", content: prompt.user },
      ],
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

  const parsed = JSON.parse(body) as OpenAiChatResponse;
  const content = parsed.choices?.[0]?.message?.content;
  if (typeof content !== "string") {
    throw new Error("provider_shape");
  }

  return content;
}
