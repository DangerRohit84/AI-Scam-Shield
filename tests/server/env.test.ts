import { describe, expect, it } from "vitest";

import { ConfigurationError, parseServerEnv } from "../../src/server/env";

function makeEnv(values: Readonly<Record<string, string>> = {}): NodeJS.ProcessEnv {
  return { NODE_ENV: "test", ...values };
}

const completeLlmEnv = {
  LLM_PROVIDER: "gemini",
  LLM_API_KEY: "test-key-value",
  LLM_MODEL: "gemini-test-model",
  LLM_TIMEOUT_MS: "3500",
  LLM_DAILY_LIMIT: "200",
  LLM_MAX_SNAPSHOT_CHARS: "12000",
} as const;

describe("parseServerEnv", () => {
  it("emptyEnvDisablesLlmAndUsesDocumentedDefaults", () => {
    const env = parseServerEnv(makeEnv());

    expect(env.siteUrl).toBeNull();
    expect(env.llm).toBeNull();
    expect(env.limits.maxBodyBytes).toBe(65536);
    expect(env.limits.maxTextChars).toBe(20000);
    expect(env.limits.maxUrlChars).toBe(2048);
    expect(env.rateLimit.windowMs).toBe(60000);
    expect(env.rateLimit.analyzeMax).toBe(20);
    expect(env.rateLimit.aiMax).toBe(5);
    expect(env.urlFetch.timeoutMs).toBe(4000);
    expect(env.urlFetch.maxBytes).toBe(786432);
    expect(env.urlFetch.maxRedirects).toBe(3);
    expect(env.urlFetch.cacheTtlMs).toBe(60000);
    expect(env.trustProxyHeaders).toBe(false);
    expect(env.logLevel).toBe("info");
  });

  it("trustProxyHeadersIsExplicitAndFailsSafe", () => {
    expect(
      parseServerEnv(makeEnv({ TRUST_PROXY_HEADERS: "true" }))
        .trustProxyHeaders,
    ).toBe(true);

    const parse = () => parseServerEnv(makeEnv({ TRUST_PROXY_HEADERS: "yes" }));
    expect(parse).toThrow(ConfigurationError);
    try {
      parse();
    } catch (error) {
      const message = error instanceof Error ? error.message : "";
      expect(message).toContain("TRUST_PROXY_HEADERS");
      expect(message).not.toContain("yes");
    }
  });

  it("partialLlmConfigFailsClosedWithoutLeakingValues", () => {
    const env = parseServerEnv(makeEnv({ LLM_PROVIDER: "gemini" }));
    const serialized = JSON.stringify(env);

    expect(env.llm).toBeNull();
    expect(serialized).not.toContain("gemini");
    expect(serialized).not.toMatch(/api[_-]?key|llm[_-]?provider|secret/i);
  });

  it("completeLlmConfigReturnsAdapterSettings", () => {
    const env = parseServerEnv(makeEnv(completeLlmEnv));

    expect(env.llm?.provider).toBe("gemini");
    expect(env.llm?.apiKey).toBe("test-key-value");
    expect(env.llm?.model).toBe("gemini-test-model");
    expect(env.llm?.timeoutMs).toBe(3500);
    expect(env.llm?.dailyLimit).toBe(200);
    expect(env.llm?.maxSnapshotChars).toBe(12000);
    expect(env.llm?.baseUrl).toBeUndefined();
  });

  it("invalidBodyLimitThrowsSafeConfigurationError", () => {
    const parse = () => parseServerEnv(makeEnv({ MAX_BODY_BYTES: "0" }));

    expect(parse).toThrow(ConfigurationError);

    try {
      parse();
    } catch (error) {
      expect(error).toBeInstanceOf(ConfigurationError);
      const message = error instanceof Error ? error.message : "";
      expect(message).toContain("MAX_BODY_BYTES");
      expect(message).not.toMatch(/\b0\b/);
    }
  });

  it("siteUrlAndLogLevelOverridesAreParsed", () => {
    const env = parseServerEnv(
      makeEnv({
        SITE_URL: "https://shield.example",
        LOG_LEVEL: "warn",
      }),
    );

    expect(env.siteUrl).toBe("https://shield.example");
    expect(env.logLevel).toBe("warn");
  });

  it("invalidSiteUrlThrowsSafeConfigurationError", () => {
    const parse = () => parseServerEnv(makeEnv({ SITE_URL: "not a url" }));

    expect(parse).toThrow(ConfigurationError);

    try {
      parse();
    } catch (error) {
      const message = error instanceof Error ? error.message : "";
      expect(message).toContain("SITE_URL");
      expect(message).not.toContain("not a url");
    }
  });

  it("invalidLogLevelThrowsSafeConfigurationError", () => {
    const parse = () => parseServerEnv(makeEnv({ LOG_LEVEL: "verbose" }));

    expect(parse).toThrow(ConfigurationError);

    try {
      parse();
    } catch (error) {
      const message = error instanceof Error ? error.message : "";
      expect(message).toContain("LOG_LEVEL");
      expect(message).not.toContain("verbose");
    }
  });

  it("nonNumericLimitThrowsSafeConfigurationError", () => {
    const parse = () => parseServerEnv(makeEnv({ MAX_TEXT_CHARS: "many" }));

    expect(parse).toThrow(ConfigurationError);

    try {
      parse();
    } catch (error) {
      const message = error instanceof Error ? error.message : "";
      expect(message).toContain("MAX_TEXT_CHARS");
      expect(message).not.toContain("many");
    }
  });

  it("malformedLlmNumericConfigFailsClosedWithoutLeakingValues", () => {
    const env = parseServerEnv(
      makeEnv({
        ...completeLlmEnv,
        LLM_API_KEY: "super-secret-test-key",
        LLM_TIMEOUT_MS: "not-a-number",
      }),
    );
    const serialized = JSON.stringify(env);

    expect(env.llm).toBeNull();
    expect(serialized).not.toContain("super-secret-test-key");
    expect(serialized).not.toContain("not-a-number");
  });

  it("openAiCompatibleConfigIncludesBaseUrl", () => {
    const env = parseServerEnv(
      makeEnv({
        LLM_PROVIDER: "openai-compatible",
        LLM_API_KEY: "test-key-value",
        LLM_MODEL: "test-model",
        LLM_BASE_URL: "https://llm.example/v1",
      }),
    );

    expect(env.llm?.provider).toBe("openai-compatible");
    expect(env.llm?.baseUrl).toBe("https://llm.example/v1");
    expect(env.llm?.timeoutMs).toBe(3500);
    expect(env.llm?.dailyLimit).toBe(200);
    expect(env.llm?.maxSnapshotChars).toBe(12000);
  });

  it("emptyStringsAreTreatedAsUnset", () => {
    const env = parseServerEnv(
      makeEnv({
        SITE_URL: "",
        LLM_PROVIDER: "",
        LLM_API_KEY: "",
        LLM_MODEL: "",
        LLM_BASE_URL: "",
        LOG_LEVEL: "",
        MAX_BODY_BYTES: "",
      }),
    );

    expect(env.siteUrl).toBeNull();
    expect(env.llm).toBeNull();
    expect(env.logLevel).toBe("info");
    expect(env.limits.maxBodyBytes).toBe(65536);
  });

  it("zeroRedirectsAreAllowed", () => {
    const env = parseServerEnv(makeEnv({ URL_FETCH_MAX_REDIRECTS: "0" }));

    expect(env.urlFetch.maxRedirects).toBe(0);
  });
});
