/**
 * Runtime-neutral redaction for structured logs and per-request CSP nonces.
 * No Node-only APIs so the Edge middleware can share this module.
 */

const REDACTED = "[redacted]";
const MAX_LOG_STRING_CHARS = 300;

const SENSITIVE_TOKENS = new Set([
  "message",
  "text",
  "input",
  "url",
  "uri",
  "host",
  "hostname",
  "email",
  "phone",
  "mobile",
  "ip",
  "address",
  "prompt",
  "completion",
  "snapshot",
  "content",
  "body",
  "html",
  "headers",
  "cookie",
  "token",
  "authorization",
  "search",
  "query",
  "password",
  "secret",
  "otp",
]);

const URL_PATTERN = /\bhttps?:\/\/[^\s"'<>]+/giu;
const EMAIL_PATTERN = /\b[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}\b/giu;
const IPV4_PATTERN = /\b(?:\d{1,3}\.){3}\d{1,3}\b/gu;
const IPV6_PATTERN = /\b(?:[A-F0-9]{1,4}:){2,7}[A-F0-9]{1,4}\b/giu;
const PHONE_PATTERN = /\+?\d[\d\s().-]{7,}\d/gu;
const CONTROL_CHARS = /[\u0000-\u001f\u007f-\u009f]/gu;

function keyTokens(key: string): string[] {
  return key
    .replace(/([a-z0-9])([A-Z])/gu, "$1 $2")
    .toLowerCase()
    .split(/[^a-z0-9]+/u)
    .filter((token) => token.length > 0);
}

function isSensitiveKey(key: string): boolean {
  return keyTokens(key).some((token) => SENSITIVE_TOKENS.has(token));
}

function scrubString(value: string): string {
  const scrubbed = value
    .replace(CONTROL_CHARS, " ")
    .replace(URL_PATTERN, "[redacted-url]")
    .replace(EMAIL_PATTERN, "[redacted-email]")
    .replace(IPV4_PATTERN, "[redacted-ip]")
    .replace(IPV6_PATTERN, "[redacted-ip]")
    .replace(PHONE_PATTERN, "[redacted-phone]")
    .trim();

  return scrubbed.length <= MAX_LOG_STRING_CHARS
    ? scrubbed
    : `${scrubbed.slice(0, MAX_LOG_STRING_CHARS - 3)}...`;
}

function sanitizeValue(value: unknown): unknown {
  if (typeof value === "string") {
    return scrubString(value);
  }
  if (typeof value === "number") {
    return Number.isFinite(value) ? value : null;
  }
  if (typeof value === "boolean" || value === null) {
    return value;
  }
  if (value === undefined) {
    return undefined;
  }
  return REDACTED;
}

/**
 * Keep only approved scalar metadata. Keys that name user content or
 * identifiers are replaced; allowed strings are pattern-scrubbed so a URL or
 * email cannot slip through a generic field such as `note`.
 */
export function sanitizeLogContext(
  context: Record<string, unknown>,
): Record<string, unknown> {
  const output: Record<string, unknown> = {};

  for (const [key, value] of Object.entries(context)) {
    if (value === undefined) {
      continue;
    }

    const safeKey = key.replace(CONTROL_CHARS, "").slice(0, 64);
    if (safeKey.length === 0) {
      continue;
    }

    output[safeKey] = isSensitiveKey(safeKey) ? REDACTED : sanitizeValue(value);
  }

  return output;
}

/** 128-bit base64 nonce for the per-request CSP. Web Crypto keeps Edge safe. */
export function createNonce(): string {
  const bytes = new Uint8Array(16);
  globalThis.crypto.getRandomValues(bytes);

  let binary = "";
  for (const byte of bytes) {
    binary += String.fromCharCode(byte);
  }

  return btoa(binary);
}
