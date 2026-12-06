import { trimToQuoteSpan } from "./text";

/** One parsed mailbox found in a pasted header value. */
export type EmailAddress = {
  /** Display name with surrounding quotes removed; `null` when absent. */
  displayName: string | null;
  /** Best-effort addr-spec, preserving original case. */
  address: string;
  /** Start offset of the trimmed, quote-capped header value. */
  start: number;
  /** End offset of the trimmed, quote-capped header value. */
  end: number;
};

/**
 * A parsed `Subject` value and the original-string span it came from.
 * `value` is exactly `text.slice(start, end)`; folded headers keep their
 * original fold whitespace so offsets never drift.
 */
export type EmailSubject = {
  value: string;
  start: number;
  end: number;
};

/**
 * Best-effort pasted-email parse. This is not SPF, DKIM, or DMARC
 * validation; it only reads headers the user pasted.
 */
export type EmailHeaders = {
  from: EmailAddress | null;
  replyTo: EmailAddress | null;
  returnPath: EmailAddress | null;
  subject: EmailSubject | null;
  /** Original text after the header/body separator, unmodified. */
  body: string;
  /** Stable warning codes for malformed or oversized header input. */
  warnings: string[];
};

const MAX_EMAIL_HEADER_BLOCK_CHARS = 8_192;
const MAX_EMAIL_HEADER_VALUE_CHARS = 2_048;
const HEADER_LINE_PATTERN = /^([A-Za-z][A-Za-z0-9-]{0,63}):/;
const ADDRESS_TOKEN_PATTERN = /[^\s<>@,;:"()[\]\\]+@[^\s<>@,;:"()[\]\\]+/;
const RECOGNIZED_HEADERS = new Set(["from", "reply-to", "return-path", "subject"]);

type EmailLine = {
  start: number;
  contentEnd: number;
  next: number;
  text: string;
};

type RawHeader = {
  name: string;
  valueStart: number;
  valueEnd: number;
};

function isBlankLine(line: EmailLine): boolean {
  return line.text.trim().length === 0;
}

/** Split into lines while preserving original offsets and line endings. */
function scanLines(text: string): EmailLine[] {
  const lines: EmailLine[] = [];
  let start = 0;

  while (start < text.length) {
    let contentEnd = start;
    while (
      contentEnd < text.length &&
      text.charAt(contentEnd) !== "\n" &&
      text.charAt(contentEnd) !== "\r"
    ) {
      contentEnd += 1;
    }

    let next = contentEnd;
    if (next < text.length) {
      if (text.charAt(next) === "\r" && text.charAt(next + 1) === "\n") {
        next += 2;
      } else {
        next += 1;
      }
    }

    lines.push({
      start,
      contentEnd,
      next,
      text: text.slice(start, contentEnd),
    });
    start = next;
  }

  return lines;
}

function matchHeaderName(line: string): string | null {
  const match = HEADER_LINE_PATTERN.exec(line);
  return match?.[1] ?? null;
}

function flattenHeaderValue(value: string): string {
  return value.replace(/\s+/g, " ").trim();
}

function stripSurroundingQuotes(value: string): string {
  if (value.length < 2) {
    return value;
  }

  const first = value.charAt(0);
  const last = value.charAt(value.length - 1);
  if ((first === '"' && last === '"') || (first === "'" && last === "'")) {
    return value.slice(1, -1).trim();
  }

  return value;
}

function extractAddressToken(value: string): string | null {
  const match = ADDRESS_TOKEN_PATTERN.exec(value);
  if (match === null) {
    return null;
  }

  const address = match[0];
  // The token pattern guarantees at least one non-empty part on each side.
  const atIndex = address.indexOf("@");
  const localPart = address.slice(0, atIndex);
  const domainPart = address.slice(atIndex + 1);
  if (
    localPart.startsWith(".") ||
    localPart.endsWith(".") ||
    localPart.includes("..") ||
    domainPart.startsWith(".") ||
    domainPart.endsWith(".") ||
    domainPart.includes("..")
  ) {
    return null;
  }

  return address;
}

type Mailbox = {
  displayName: string | null;
  address: string;
};

function parseMailbox(rawValue: string): Mailbox | null {
  const value = flattenHeaderValue(rawValue);
  const openIndex = value.lastIndexOf("<");
  if (openIndex !== -1) {
    const closeIndex = value.indexOf(">", openIndex + 1);
    if (closeIndex === -1) {
      return null;
    }

    const address = extractAddressToken(
      value.slice(openIndex + 1, closeIndex),
    );
    if (address === null) {
      return null;
    }

    const displayName = stripSurroundingQuotes(
      value.slice(0, openIndex).trim(),
    );
    return {
      displayName: displayName.length === 0 ? null : displayName,
      address,
    };
  }

  const address = extractAddressToken(value);
  if (address === null) {
    return null;
  }

  return { displayName: null, address };
}

function oversizedHeaderValue(text: string, header: RawHeader): boolean {
  const flattened = flattenHeaderValue(
    text.slice(header.valueStart, header.valueEnd),
  );
  return flattened.length > MAX_EMAIL_HEADER_VALUE_CHARS;
}

function toAddress(
  text: string,
  header: RawHeader | undefined,
  warningCode: string,
  warnings: string[],
): EmailAddress | null {
  if (header === undefined) {
    return null;
  }

  const span = trimToQuoteSpan(text, header.valueStart, header.valueEnd);
  if (oversizedHeaderValue(text, header)) {
    warnings.push("oversized_header_value");
  }
  if (span === null) {
    warnings.push(warningCode);
    return null;
  }

  const mailbox = parseMailbox(
    text.slice(header.valueStart, header.valueEnd),
  );
  if (mailbox === null) {
    warnings.push(warningCode);
    return null;
  }

  return {
    displayName: mailbox.displayName,
    address: mailbox.address,
    start: span.start,
    end: span.end,
  };
}

function toSubject(
  text: string,
  header: RawHeader | undefined,
  warnings: string[],
): EmailSubject | null {
  if (header === undefined) {
    return null;
  }

  if (oversizedHeaderValue(text, header)) {
    warnings.push("oversized_header_value");
  }

  const span = trimToQuoteSpan(text, header.valueStart, header.valueEnd);
  if (span === null) {
    return null;
  }

  return { value: span.quote, start: span.start, end: span.end };
}

function dedupe(values: readonly string[]): string[] {
  return [...new Set(values)];
}

/**
 * Parse pasted email headers plus body. Header parsing stops at the first
 * blank line or the first non-header line. Missing headers stay `null`; a
 * body-only paste never fabricates evidence. Malformed and oversized header
 * input degrades to stable warning codes instead of throwing.
 */
export function parseEmailInput(text: string): EmailHeaders {
  if (text.length === 0) {
    return {
      from: null,
      replyTo: null,
      returnPath: null,
      subject: null,
      body: "",
      warnings: [],
    };
  }

  const lines = scanLines(text);
  const rawHeaders: RawHeader[] = [];
  const warnings: string[] = [];
  let current: RawHeader | null = null;
  let inHeaders = false;
  let bodyStart: number | null = null;

  for (const line of lines) {
    if (!inHeaders) {
      if (isBlankLine(line)) {
        break;
      }

      const name = matchHeaderName(line.text);
      if (name === null) {
        break;
      }

      inHeaders = true;
    }

    if (isBlankLine(line)) {
      bodyStart = line.next;
      break;
    }

    if (line.text.startsWith(" ") || line.text.startsWith("\t")) {
      if (current !== null) {
        const foldedEnd = line.start + line.text.trimEnd().length;
        if (foldedEnd > current.valueEnd) {
          current.valueEnd = foldedEnd;
        }
      }
      continue;
    }

    const name = matchHeaderName(line.text);
    if (name === null) {
      bodyStart = line.start;
      break;
    }

    current = {
      name,
      valueStart: line.start + name.length + 1,
      valueEnd: line.contentEnd,
    };
    rawHeaders.push(current);
  }

  if (!inHeaders) {
    return {
      from: null,
      replyTo: null,
      returnPath: null,
      subject: null,
      body: text,
      warnings: [],
    };
  }

  const resolvedBodyStart = bodyStart ?? text.length;
  const headerBlockEnd = resolvedBodyStart;
  const byName = new Map<string, RawHeader>();

  for (const header of rawHeaders) {
    const key = header.name.toLowerCase();
    if (!RECOGNIZED_HEADERS.has(key) || byName.has(key)) {
      continue;
    }
    if (header.valueStart > MAX_EMAIL_HEADER_BLOCK_CHARS) {
      continue;
    }
    byName.set(key, header);
  }

  if (headerBlockEnd > MAX_EMAIL_HEADER_BLOCK_CHARS) {
    warnings.push("header_block_truncated");
  }

  const from = toAddress(text, byName.get("from"), "malformed_from", warnings);
  const replyTo = toAddress(
    text,
    byName.get("reply-to"),
    "malformed_reply_to",
    warnings,
  );
  const returnPath = toAddress(
    text,
    byName.get("return-path"),
    "malformed_return_path",
    warnings,
  );
  const subject = toSubject(text, byName.get("subject"), warnings);

  return {
    from,
    replyTo,
    returnPath,
    subject,
    body: text.slice(resolvedBodyStart),
    warnings: dedupe(warnings),
  };
}
