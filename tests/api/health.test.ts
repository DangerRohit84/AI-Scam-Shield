import { describe, expect, it } from "vitest";

import { createHealthHandler } from "../../src/app/api/health/route";
import { parseServerEnv } from "../../src/server/env";
import { createHealthResponse } from "../../src/server/health";

const NOW = new Date("2026-12-06T12:34:56.000Z");

describe("health", () => {
  it("healthExposesNoSecretOrDeploymentDetail", async () => {
    const env = parseServerEnv({
      NODE_ENV: "test",
      LLM_PROVIDER: "gemini",
      LLM_API_KEY: "super-secret-key",
      LLM_MODEL: "gemini-secret-model",
      SITE_URL: "https://shield.example",
    });
    const body = createHealthResponse(env, NOW);

    expect(Object.keys(body).sort()).toEqual([
      "engineVersion",
      "llmConfigured",
      "status",
      "timestamp",
    ]);
    expect(body).toEqual({
      status: "ok",
      engineVersion: "1.0.0",
      llmConfigured: true,
      timestamp: NOW.toISOString(),
    });

    const serialized = JSON.stringify(body);
    expect(serialized).not.toContain("super-secret-key");
    expect(serialized).not.toContain("gemini-secret-model");
    expect(serialized).not.toContain("shield.example");

    const handler = createHealthHandler(env, () => NOW);
    const response = await handler(
      new Request("https://shield.example/api/health", { method: "GET" }),
    );
    expect(response.status).toBe(200);
    expect(response.headers.get("cache-control")).toBe("no-store");
    expect(await response.json()).toEqual(body);

    const post = await handler(
      new Request("https://shield.example/api/health", { method: "POST" }),
    );
    expect(post.status).toBe(405);
    expect(post.headers.get("allow")).toBe("GET");
    expect(await post.json()).toMatchObject({
      error: { code: "method_not_allowed" },
    });
  });

  it("llmConfiguredIsFalseWhenTheProviderIsIncomplete", () => {
    const env = parseServerEnv({
      NODE_ENV: "test",
      LLM_PROVIDER: "gemini",
      LLM_API_KEY: "only-a-key",
    });

    expect(createHealthResponse(env, NOW).llmConfigured).toBe(false);
  });
});
