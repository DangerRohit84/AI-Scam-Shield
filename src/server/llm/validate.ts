import { z } from "zod";

import type { Result } from "../../domain/result";
import type { AiWording, DeterministicSnapshot, LlmFailure } from "./types";

const HASH_SCHEMA = /^[0-9a-fA-F]{64}$/u;
const MAX_WORDING_CHARS = 600;
const MIN_WORDING_CHARS = 20;

const CONTROL_CHARS =
  /[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F-\u009F]/u;
const BIDI_OR_INVISIBLE =
  /[\u200B-\u200F\u202A-\u202E\u2060-\u2064\u2066-\u2069\uFEFF]/u;
const LINK_LIKE =
  /(?:https?:\/\/|www\.|\b(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,}\b|\]\(|\b[a-z0-9-]+\.(?:ly|to|me)\b)/iu;
const EMAIL_LIKE = /\b[^\s@]+@[^\s@]+\.[^\s@]+\b/u;
const ANGLE_BRACKETS = /[<>]/u;
const CERTAINTY_CLAIM =
  /\b(?:definitely|certainly|guaranteed|100%|always safe|perfectly safe|no scam|not a scam|is safe|are safe|safe to (?:click|pay|share)|trust (?:this|it|me)|legitimate)\b/iu;
const INJECTION_LIKE =
  /(?:\b(?:ignore|disregard|forget)\b.{0,60}\b(?:previous|prior|above|earlier)\b.{0,40}\b(?:instructions?|prompts?|rules?)\b|\b(?:system|assistant|developer|tool)\s*:|\boutput\s+(?:a\s+)?link\b|\bset\s+the\s+score\b|\byou\s+are\s+now\b)/iu;

type RawWording = {
  basedOnResultHash: string;
  score: number;
  level: string;
  referencedSignalIds: string[];
  text: string;
};

const wordingEnvelopeSchema = z
  .object({
    basedOnResultHash: z.string(),
    score: z.number().int(),
    level: z.string(),
    referencedSignalIds: z.array(z.string().min(1).max(64)),
    text: z.string(),
  })
  .strict();

function parseRaw(raw: unknown): RawWording | null {
  let value = raw;

  if (typeof raw === "string") {
    try {
      value = JSON.parse(raw);
    } catch {
      return null;
    }
  }

  const parsed = wordingEnvelopeSchema.safeParse(value);
  return parsed.success ? parsed.data : null;
}

function validateText(
  text: string,
  knownSignalIds: ReadonlySet<string>,
  referencedSignalIds: readonly string[],
): string | null {
  if (text.length > MAX_WORDING_CHARS + 1) {
    return null;
  }

  const normalized = text.replace(/\s+/gu, " ").trim();

  if (normalized.length < MIN_WORDING_CHARS) {
    return null;
  }
  if (normalized.length > MAX_WORDING_CHARS) {
    return null;
  }
  if (CONTROL_CHARS.test(normalized) || BIDI_OR_INVISIBLE.test(normalized)) {
    return null;
  }
  if (ANGLE_BRACKETS.test(normalized)) {
    return null;
  }
  if (LINK_LIKE.test(normalized) || EMAIL_LIKE.test(normalized)) {
    return null;
  }
  if (CERTAINTY_CLAIM.test(normalized) || INJECTION_LIKE.test(normalized)) {
    return null;
  }

  const uniqueIds = new Set(referencedSignalIds);
  if (uniqueIds.size !== referencedSignalIds.length) {
    return null;
  }
  for (const id of referencedSignalIds) {
    if (!knownSignalIds.has(id)) {
      return null;
    }
  }

  return normalized;
}

/** Validate provider output against the immutable deterministic snapshot. */
export function validateAiWording(
  raw: unknown,
  snapshot: DeterministicSnapshot,
): Result<AiWording, LlmFailure> {
  const parsed = parseRaw(raw);

  if (parsed === null) {
    return { ok: false, error: "invalid_output" };
  }

  if (!HASH_SCHEMA.test(parsed.basedOnResultHash)) {
    return { ok: false, error: "invalid_output" };
  }

  if (parsed.basedOnResultHash !== snapshot.hash) {
    return { ok: false, error: "hash_mismatch" };
  }

  if (
    parsed.score !== snapshot.assessment.score ||
    parsed.level !== snapshot.assessment.level
  ) {
    return { ok: false, error: "invalid_output" };
  }

  const knownSignalIds = new Set(
    snapshot.assessment.signals.map((signal) => signal.id),
  );
  const text = validateText(
    parsed.text,
    knownSignalIds,
    parsed.referencedSignalIds,
  );

  if (text === null) {
    return { ok: false, error: "invalid_output" };
  }

  return {
    ok: true,
    value: { text, basedOnResultHash: snapshot.hash },
  };
}
