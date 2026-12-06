import { z } from "zod";

import {
  MAX_ACTIONS,
  MAX_EVIDENCE_PER_SIGNAL,
  MAX_QUOTE_CHARS,
  MAX_REPORT_LINKS,
  MAX_SCAM_TYPE_HINTS,
  MAX_SIGNALS,
  MAX_TACTICS,
  MAX_URL_HOST_CHARS,
  MAX_VERIFICATION_STEPS,
  SCHEMA_VERSION,
  URL_FETCH_MAX_BYTES,
} from "../constants";
import type { Result } from "../result";

export const riskLevelSchema = z.enum(["low", "caution", "high", "critical"]);
export type RiskLevel = z.infer<typeof riskLevelSchema>;

export const confidenceLevelSchema = z.enum(["low", "medium", "high"]);
export type ConfidenceLevel = z.infer<typeof confidenceLevelSchema>;

export const inputKindSchema = z.enum(["message", "email", "offer", "url"]);
export type InputKind = z.infer<typeof inputKindSchema>;

export const scamTypeSchema = z.enum([
  "phishing_message",
  "fraudulent_website",
  "fake_offer",
  "suspicious_email",
  "social_engineering",
]);
export type ScamType = z.infer<typeof scamTypeSchema>;

export const signalFamilySchema = z.enum([
  "url_domain",
  "credential_request",
  "urgency_pressure",
  "financial_lure",
  "impersonation",
  "manipulation_tactic",
  "language_obfuscation",
  "offer_anomaly",
]);
export type SignalFamily = z.infer<typeof signalFamilySchema>;

const signalIdSchema = z.string().min(1).max(64);

const textSpanEvidenceSchema = z
  .object({
    kind: z.literal("text_span"),
    source: z.enum(["input", "page"]),
    start: z.number().int().nonnegative(),
    end: z.number().int().positive(),
    quote: z.string().min(1).max(MAX_QUOTE_CHARS),
  })
  .strict();

const urlPartEvidenceSchema = z
  .object({
    kind: z.literal("url_part"),
    field: z.enum([
      "full",
      "scheme",
      "host",
      "registrable_domain",
      "path",
      "query",
    ]),
    start: z.number().int().nonnegative(),
    end: z.number().int().positive(),
    value: z.string().min(1).max(300),
  })
  .strict();

const emailHeaderEvidenceSchema = z
  .object({
    kind: z.literal("email_header"),
    field: z.enum(["from", "reply_to", "return_path", "subject"]),
    start: z.number().int().nonnegative(),
    end: z.number().int().positive(),
    quote: z.string().min(1).max(MAX_QUOTE_CHARS),
  })
  .strict();

const pageExcerptEvidenceSchema = z
  .object({
    kind: z.literal("page_excerpt"),
    field: z.enum(["title", "form", "body"]),
    quote: z.string().min(1).max(MAX_QUOTE_CHARS),
  })
  .strict();

export const evidenceSchema = z
  .discriminatedUnion("kind", [
    textSpanEvidenceSchema,
    urlPartEvidenceSchema,
    emailHeaderEvidenceSchema,
    pageExcerptEvidenceSchema,
  ])
  .superRefine((evidence, ctx) => {
    if ("start" in evidence && evidence.start >= evidence.end) {
      ctx.addIssue({
        code: "custom",
        path: ["end"],
        message: "end must be greater than start",
      });
    }
  });
export type Evidence = z.infer<typeof evidenceSchema>;

export const signalSchema = z
  .object({
    id: signalIdSchema,
    family: signalFamilySchema,
    severity: z.number().int().min(1).max(5),
    title: z.string().min(1).max(80),
    explanation: z.string().min(1).max(500),
    evidence: z.array(evidenceSchema).min(1).max(MAX_EVIDENCE_PER_SIGNAL),
    tacticIds: z.array(signalIdSchema).max(4),
  })
  .strict();
export type Signal = z.infer<typeof signalSchema>;

export const tacticSchema = z
  .object({
    id: signalIdSchema,
    label: z.string().min(1).max(60),
    description: z.string().min(1).max(300),
    signalIds: z.array(signalIdSchema).min(1).max(6),
  })
  .strict();
export type Tactic = z.infer<typeof tacticSchema>;

export const actionSchema = z
  .object({
    id: signalIdSchema,
    priority: z.number().int().min(1).max(5),
    kind: z.enum(["immediate", "verify", "report", "learn"]),
    title: z.string().min(1).max(90),
    detail: z.string().min(1).max(400),
  })
  .strict();
export type Action = z.infer<typeof actionSchema>;

export const verificationStepSchema = z
  .object({
    id: signalIdSchema,
    title: z.string().min(1).max(90),
    detail: z.string().min(1).max(400),
    safetyNote: z.string().max(240).optional(),
  })
  .strict();
export type VerificationStep = z.infer<typeof verificationStepSchema>;

export const reportLinkKeySchema = z.enum([
  "in_cybercrime",
  "in_sancharsaathi",
  "us_ftc",
  "us_ic3",
  "global_safebrowsing",
]);
export type ReportLinkKey = z.infer<typeof reportLinkKeySchema>;

export const reportLinkSchema = z
  .object({
    key: reportLinkKeySchema,
    label: z.string().min(1).max(90),
    url: z.url().max(500),
    jurisdiction: z.enum(["IN", "US", "GLOBAL"]),
    description: z.string().max(240),
  })
  .strict();
export type ReportLink = z.infer<typeof reportLinkSchema>;

export const urlFetchStatusSchema = z.enum([
  "skipped",
  "success",
  "blocked",
  "failed",
]);
export type UrlFetchStatus = z.infer<typeof urlFetchStatusSchema>;

export const urlFetchReasonSchema = z.enum([
  "not_url_input",
  "blocked_private_address",
  "blocked_scheme",
  "blocked_port",
  "blocked_hostname",
  "dns_failure",
  "tls_failure",
  "timeout",
  "too_large",
  "unsupported_content_type",
  "redirect_limit",
  "redirect_downgrade",
  "http_error",
  "unsupported_encoding",
  "unknown",
]);
export type UrlFetchReason = z.infer<typeof urlFetchReasonSchema>;

export const urlFetchMetaSchema = z
  .object({
    status: urlFetchStatusSchema,
    reason: urlFetchReasonSchema.optional(),
    httpStatus: z.number().int().min(100).max(599).optional(),
    bytesRead: z
      .number()
      .int()
      .nonnegative()
      .max(URL_FETCH_MAX_BYTES)
      .optional(),
  })
  .strict();
export type UrlFetchMeta = z.infer<typeof urlFetchMetaSchema>;

const sha256HexSchema = z
  .string()
  .length(64)
  .regex(/^[0-9a-fA-F]{64}$/, "must be a 64-character SHA-256 hex digest");

export const aiExplanationSchema = z
  .object({
    status: z.enum(["used", "fallback"]),
    text: z.string().min(1).max(600).optional(),
    note: z.string().max(240).optional(),
    basedOnResultHash: sha256HexSchema,
  })
  .strict()
  .superRefine((explanation, ctx) => {
    if (explanation.status === "used" && explanation.text === undefined) {
      ctx.addIssue({
        code: "custom",
        path: ["text"],
        message: "text is required when status is used",
      });
    }

    if (explanation.status === "fallback" && explanation.note === undefined) {
      ctx.addIssue({
        code: "custom",
        path: ["note"],
        message: "note is required when status is fallback",
      });
    }
  });
export type AiExplanation = z.infer<typeof aiExplanationSchema>;

const resultInputSchema = z
  .object({
    kind: inputKindSchema,
    characterCount: z.number().int().nonnegative(),
    urlHost: z.string().max(MAX_URL_HOST_CHARS).optional(),
  })
  .strict();

const confidenceSchema = z
  .object({
    level: confidenceLevelSchema,
    rationale: z.string().min(1).max(240),
  })
  .strict();

const scamTypeHintSchema = z
  .object({
    type: scamTypeSchema,
    rationaleSignalIds: z.array(signalIdSchema).min(1).max(4),
  })
  .strict();

const resultMetaSchema = z
  .object({
    durationMs: z.number().int().nonnegative(),
    urlFetch: urlFetchMetaSchema,
    llmRequested: z.boolean(),
    deterministicResultHash: sha256HexSchema,
  })
  .strict();

export const analysisResultSchema = z
  .object({
    schemaVersion: z.literal(SCHEMA_VERSION),
    engineVersion: z.string().min(1).max(32),
    input: resultInputSchema,
    score: z.number().int().min(0).max(100),
    level: riskLevelSchema,
    confidence: confidenceSchema,
    headline: z.string().min(1).max(160),
    summary: z.string().min(1).max(600),
    scamTypeHints: z.array(scamTypeHintSchema).max(MAX_SCAM_TYPE_HINTS),
    signals: z.array(signalSchema).max(MAX_SIGNALS),
    tactics: z.array(tacticSchema).max(MAX_TACTICS),
    actions: z.array(actionSchema).min(1).max(MAX_ACTIONS),
    verificationSteps: z
      .array(verificationStepSchema)
      .min(1)
      .max(MAX_VERIFICATION_STEPS),
    reportLinks: z.array(reportLinkSchema).max(MAX_REPORT_LINKS),
    disclaimer: z.string().min(1).max(400),
    aiExplanation: aiExplanationSchema.optional(),
    meta: resultMetaSchema,
  })
  .strict()
  .superRefine((result, ctx) => {
    const explanation = result.aiExplanation;

    if (explanation === undefined) {
      if (result.meta.llmRequested) {
        ctx.addIssue({
          code: "custom",
          path: ["aiExplanation"],
          message: "aiExplanation is required when meta.llmRequested is true",
        });
      }
      return;
    }

    if (!result.meta.llmRequested) {
      ctx.addIssue({
        code: "custom",
        path: ["aiExplanation"],
        message: "aiExplanation must be absent when meta.llmRequested is false",
      });
    }

    if (
      explanation.basedOnResultHash !== result.meta.deterministicResultHash
    ) {
      ctx.addIssue({
        code: "custom",
        path: ["aiExplanation", "basedOnResultHash"],
        message: "must equal meta.deterministicResultHash",
      });
    }
  });
export type AnalysisResult = z.infer<typeof analysisResultSchema>;

function formatIssues(error: z.ZodError): string[] {
  return error.issues.map((issue) => {
    const path = issue.path.map((part) => String(part)).join(".");
    return path.length === 0 ? issue.message : `${path}: ${issue.message}`;
  });
}

/** Validate an assembled result without throwing. */
export function parseAnalysisResult(
  value: unknown,
): Result<AnalysisResult, string[]> {
  const parsed = analysisResultSchema.safeParse(value);

  if (parsed.success) {
    return { ok: true, value: parsed.data };
  }

  return { ok: false, error: formatIssues(parsed.error) };
}
