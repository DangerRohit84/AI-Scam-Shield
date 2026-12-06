import "server-only";

import { z } from "zod";

import {
  MAX_BODY_BYTES as DEFAULT_MAX_BODY_BYTES,
  MAX_TEXT_CHARS as DEFAULT_MAX_TEXT_CHARS,
  MAX_URL_CHARS as DEFAULT_MAX_URL_CHARS,
  URL_FETCH_MAX_BYTES as DEFAULT_URL_FETCH_MAX_BYTES,
} from "../domain/constants";

export class ConfigurationError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "ConfigurationError";
  }
}

const logLevelSchema = z.enum(["debug", "info", "warn", "error"]);
const llmProviderSchema = z.enum(["gemini", "openai-compatible"]);

export type LogLevel = z.infer<typeof logLevelSchema>;
export type LlmProvider = z.infer<typeof llmProviderSchema>;

function blankToUndefined(value: unknown): unknown {
  if (typeof value !== "string") {
    return value;
  }

  const trimmed = value.trim();
  return trimmed.length === 0 ? undefined : trimmed;
}

function integer(defaultValue: number, minimum: number) {
  return z.preprocess(
    blankToUndefined,
    z
      .string()
      .regex(/^(0|[1-9]\d*)$/)
      .transform((value) => Number(value))
      .refine(
        (value) => Number.isSafeInteger(value) && value >= minimum,
        "must be a valid integer",
      )
      .default(defaultValue),
  );
}

const positiveInteger = (defaultValue: number) => integer(defaultValue, 1);
const nonNegativeInteger = (defaultValue: number) => integer(defaultValue, 0);

function booleanFlag(defaultValue: boolean) {
  return z.preprocess(
    blankToUndefined,
    z
      .enum(["true", "false"])
      .transform((value) => value === "true")
      .default(defaultValue),
  );
}

const coreEnvSchema = z.object({
  SITE_URL: z.preprocess(blankToUndefined, z.url().optional()),
  RATE_LIMIT_WINDOW_MS: positiveInteger(60000),
  RATE_LIMIT_ANALYZE_MAX: positiveInteger(20),
  RATE_LIMIT_AI_MAX: positiveInteger(5),
  TRUST_PROXY_HEADERS: booleanFlag(false),
  MAX_BODY_BYTES: positiveInteger(DEFAULT_MAX_BODY_BYTES),
  MAX_TEXT_CHARS: positiveInteger(DEFAULT_MAX_TEXT_CHARS),
  MAX_URL_CHARS: positiveInteger(DEFAULT_MAX_URL_CHARS),
  URL_FETCH_TIMEOUT_MS: positiveInteger(4000),
  URL_FETCH_MAX_BYTES: positiveInteger(DEFAULT_URL_FETCH_MAX_BYTES),
  URL_FETCH_MAX_REDIRECTS: nonNegativeInteger(3),
  URL_CACHE_TTL_MS: nonNegativeInteger(60000),
  LOG_LEVEL: z.preprocess(blankToUndefined, logLevelSchema.default("info")),
});

const llmEnvSchema = z
  .object({
    LLM_PROVIDER: z.preprocess(blankToUndefined, llmProviderSchema.optional()),
    LLM_API_KEY: z.preprocess(blankToUndefined, z.string().min(1).optional()),
    LLM_MODEL: z.preprocess(blankToUndefined, z.string().min(1).optional()),
    LLM_BASE_URL: z.preprocess(blankToUndefined, z.url().optional()),
    LLM_TIMEOUT_MS: positiveInteger(3500),
    LLM_DAILY_LIMIT: positiveInteger(200),
    LLM_MAX_SNAPSHOT_CHARS: positiveInteger(12000),
  })
  .strict();

const llmConfigSchema = z
  .object({
    provider: llmProviderSchema,
    apiKey: z.string().min(1),
    model: z.string().min(1),
    baseUrl: z.url().optional(),
    timeoutMs: z.number().int().positive(),
    dailyLimit: z.number().int().positive(),
    maxSnapshotChars: z.number().int().positive(),
  })
  .strict();

export type LlmConfig = z.infer<typeof llmConfigSchema>;

const serverEnvSchema = z
  .object({
    siteUrl: z.url().nullable(),
    llm: llmConfigSchema.nullable(),
    limits: z
      .object({
        maxBodyBytes: z.number().int().positive(),
        maxTextChars: z.number().int().positive(),
        maxUrlChars: z.number().int().positive(),
      })
      .strict(),
    rateLimit: z
      .object({
        windowMs: z.number().int().positive(),
        analyzeMax: z.number().int().positive(),
        aiMax: z.number().int().positive(),
      })
      .strict(),
    urlFetch: z
      .object({
        timeoutMs: z.number().int().positive(),
        maxBytes: z.number().int().positive(),
        maxRedirects: z.number().int().nonnegative(),
        cacheTtlMs: z.number().int().nonnegative(),
      })
      .strict(),
    trustProxyHeaders: z.boolean(),
    logLevel: logLevelSchema,
  })
  .strict();

export type ServerEnv = z.infer<typeof serverEnvSchema>;

function configurationErrorFor(error: z.ZodError): ConfigurationError {
  const firstPathPart = error.issues[0]?.path[0];
  const name = typeof firstPathPart === "string" ? firstPathPart : "environment";

  return new ConfigurationError(
    `Invalid server configuration for ${name}: expected a documented value.`,
  );
}

function parseLlmEnv(raw: NodeJS.ProcessEnv): LlmConfig | null {
  const parsed = llmEnvSchema.safeParse({
    LLM_PROVIDER: raw.LLM_PROVIDER,
    LLM_API_KEY: raw.LLM_API_KEY,
    LLM_MODEL: raw.LLM_MODEL,
    LLM_BASE_URL: raw.LLM_BASE_URL,
    LLM_TIMEOUT_MS: raw.LLM_TIMEOUT_MS,
    LLM_DAILY_LIMIT: raw.LLM_DAILY_LIMIT,
    LLM_MAX_SNAPSHOT_CHARS: raw.LLM_MAX_SNAPSHOT_CHARS,
  });

  if (!parsed.success) {
    return null;
  }

  const {
    LLM_PROVIDER,
    LLM_API_KEY,
    LLM_MODEL,
    LLM_BASE_URL,
    LLM_TIMEOUT_MS,
    LLM_DAILY_LIMIT,
    LLM_MAX_SNAPSHOT_CHARS,
  } = parsed.data;

  if (
    LLM_PROVIDER === undefined ||
    LLM_API_KEY === undefined ||
    LLM_MODEL === undefined
  ) {
    return null;
  }

  const config: LlmConfig = {
    provider: LLM_PROVIDER,
    apiKey: LLM_API_KEY,
    model: LLM_MODEL,
    timeoutMs: LLM_TIMEOUT_MS,
    dailyLimit: LLM_DAILY_LIMIT,
    maxSnapshotChars: LLM_MAX_SNAPSHOT_CHARS,
  };

  if (LLM_BASE_URL !== undefined) {
    config.baseUrl = LLM_BASE_URL;
  }

  return config;
}

export function parseServerEnv(raw: NodeJS.ProcessEnv): ServerEnv {
  const parsed = coreEnvSchema.safeParse({
    SITE_URL: raw.SITE_URL,
    RATE_LIMIT_WINDOW_MS: raw.RATE_LIMIT_WINDOW_MS,
    RATE_LIMIT_ANALYZE_MAX: raw.RATE_LIMIT_ANALYZE_MAX,
    RATE_LIMIT_AI_MAX: raw.RATE_LIMIT_AI_MAX,
    TRUST_PROXY_HEADERS: raw.TRUST_PROXY_HEADERS,
    MAX_BODY_BYTES: raw.MAX_BODY_BYTES,
    MAX_TEXT_CHARS: raw.MAX_TEXT_CHARS,
    MAX_URL_CHARS: raw.MAX_URL_CHARS,
    URL_FETCH_TIMEOUT_MS: raw.URL_FETCH_TIMEOUT_MS,
    URL_FETCH_MAX_BYTES: raw.URL_FETCH_MAX_BYTES,
    URL_FETCH_MAX_REDIRECTS: raw.URL_FETCH_MAX_REDIRECTS,
    URL_CACHE_TTL_MS: raw.URL_CACHE_TTL_MS,
    LOG_LEVEL: raw.LOG_LEVEL,
  });

  if (!parsed.success) {
    throw configurationErrorFor(parsed.error);
  }

  const data = parsed.data;

  return serverEnvSchema.parse({
    siteUrl: data.SITE_URL ?? null,
    llm: parseLlmEnv(raw),
    limits: {
      maxBodyBytes: data.MAX_BODY_BYTES,
      maxTextChars: data.MAX_TEXT_CHARS,
      maxUrlChars: data.MAX_URL_CHARS,
    },
    rateLimit: {
      windowMs: data.RATE_LIMIT_WINDOW_MS,
      analyzeMax: data.RATE_LIMIT_ANALYZE_MAX,
      aiMax: data.RATE_LIMIT_AI_MAX,
    },
    urlFetch: {
      timeoutMs: data.URL_FETCH_TIMEOUT_MS,
      maxBytes: data.URL_FETCH_MAX_BYTES,
      maxRedirects: data.URL_FETCH_MAX_REDIRECTS,
      cacheTtlMs: data.URL_CACHE_TTL_MS,
    },
    trustProxyHeaders: data.TRUST_PROXY_HEADERS,
    logLevel: data.LOG_LEVEL,
  });
}
