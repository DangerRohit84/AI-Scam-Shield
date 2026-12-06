import { describe, expect, it } from "vitest";

import { parseEmailInput } from "../../../src/domain/parsing/email";
import type {
  EmailAddress,
  EmailHeaders,
  EmailSubject,
} from "../../../src/domain/parsing/email";

function requireAddress(value: EmailAddress | null): EmailAddress {
  if (value === null) {
    throw new Error("expected a parsed email address");
  }
  return value;
}

function requireSubject(value: EmailSubject | null): EmailSubject {
  if (value === null) {
    throw new Error("expected a parsed subject");
  }
  return value;
}

function expectResolvableValue(
  text: string,
  span: { start: number; end: number },
): string {
  expect(span.start).toBeGreaterThanOrEqual(0);
  expect(span.end).toBeGreaterThan(span.start);
  expect(span.end).toBeLessThanOrEqual(text.length);
  return text.slice(span.start, span.end);
}

describe("email headers", () => {
  it("emailParserHandlesDisplayNameReplyToAndMalformedHeadersWithoutThrowing", () => {
    const body = "Dear customer,\nYour account needs verification.";
    const email = [
      'From: "Bank Support" <support@secure-bank.example>',
      "Reply-To: help@other.example",
      "Return-Path: <bounce@secure-bank.example>",
      "Subject: Verify your account now",
      "",
      body,
    ].join("\r\n");

    const headers: EmailHeaders = parseEmailInput(email);

    const from = requireAddress(headers.from);
    expect(from.displayName).toBe("Bank Support");
    expect(from.address).toBe("support@secure-bank.example");
    expect(expectResolvableValue(email, from)).toContain(
      "<support@secure-bank.example>",
    );

    const replyTo = requireAddress(headers.replyTo);
    expect(replyTo.displayName).toBeNull();
    expect(replyTo.address).toBe("help@other.example");
    expect(expectResolvableValue(email, replyTo)).toBe(
      "help@other.example",
    );

    const returnPath = requireAddress(headers.returnPath);
    expect(returnPath.address).toBe("bounce@secure-bank.example");
    expect(expectResolvableValue(email, returnPath)).toBe(
      "<bounce@secure-bank.example>",
    );

    const subject = requireSubject(headers.subject);
    expect(subject.value).toBe("Verify your account now");
    expect(expectResolvableValue(email, subject)).toBe(subject.value);
    expect(headers.body).toBe(body);
    expect(headers.warnings).toEqual([]);

    // Body-only input fabricates no header evidence.
    const bodyOnlyText = "Hi, your appointment is at 10:30 AM.\nBring an ID.";
    const bodyOnly = parseEmailInput(bodyOnlyText);
    expect(bodyOnly.from).toBeNull();
    expect(bodyOnly.replyTo).toBeNull();
    expect(bodyOnly.returnPath).toBeNull();
    expect(bodyOnly.subject).toBeNull();
    expect(bodyOnly.body).toBe(bodyOnlyText);
    expect(bodyOnly.warnings).toEqual([]);

    // Folded header values are unfolded for address checks while offsets stay
    // anchored to the original string.
    const folded = parseEmailInput(
      [
        'From: "Bank Support"',
        " <support@secure-bank.example>",
        "Subject: Account notice",
        " continued",
        "",
        "Body",
      ].join("\r\n"),
    );
    expect(requireAddress(folded.from).address).toBe(
      "support@secure-bank.example",
    );
    expect(requireSubject(folded.subject).value).toContain("Account notice");
    expect(folded.body).toBe("Body");

    // An empty header value is absent, not an empty-string fabrication.
    const emptySubject = parseEmailInput("Subject:\r\n\r\nBody");
    expect(emptySubject.subject).toBeNull();
    expect(emptySubject.body).toBe("Body");

    const emptyFrom = parseEmailInput("From:\r\n\r\nBody");
    expect(emptyFrom.from).toBeNull();
    expect(emptyFrom.warnings).toContain("malformed_from");

    expect(parseEmailInput("")).toEqual({
      from: null,
      replyTo: null,
      returnPath: null,
      subject: null,
      body: "",
      warnings: [],
    });

    // A leading blank line means the whole paste is body, not headers.
    const leadingBlank = parseEmailInput("\r\nBody only");
    expect(leadingBlank.from).toBeNull();
    expect(leadingBlank.body).toBe("\r\nBody only");

    // Headers can end at the first non-header line even without a blank line.
    const noSeparator = parseEmailInput(
      [
        "From: Bank Support <support@secure-bank.example>",
        "This is the body",
      ].join("\r\n"),
    );
    expect(requireAddress(noSeparator.from).displayName).toBe("Bank Support");
    expect(noSeparator.body).toBe("This is the body");

    // A duplicate header does not replace the first header of that name.
    const duplicate = parseEmailInput(
      [
        "From: first@bank.example",
        "From: second@bank.example",
        "",
        "Body",
      ].join("\r\n"),
    );
    expect(requireAddress(duplicate.from).address).toBe("first@bank.example");

    // Headers-only pastes keep an empty body and still parse fields.
    const headersOnly = parseEmailInput("From: a@bank.example");
    expect(requireAddress(headersOnly.from).address).toBe("a@bank.example");
    expect(headersOnly.body).toBe("");

    // Malformed and oversized headers degrade to warnings, never throws.
    const oversizedSubject = "S".repeat(3_000);
    const oversizedFrom = "x".repeat(3_000);
    const malformedText = [
      `From: ${oversizedFrom}`,
      "Reply-To: <<<>>>",
      "Return-Path: .help@bank.example",
      `Subject: ${oversizedSubject}`,
      "",
      "Body",
    ].join("\r\n");
    const malformed = parseEmailInput(malformedText);
    expect(malformed.from).toBeNull();
    expect(malformed.replyTo).toBeNull();
    expect(malformed.returnPath).toBeNull();
    const malformedSubject = requireSubject(malformed.subject);
    expect(malformedSubject.value).toHaveLength(160);
    expect(expectResolvableValue(malformedText, malformedSubject)).toBe(
      malformedSubject.value,
    );
    expect(malformed.warnings).toContain("malformed_from");
    expect(malformed.warnings).toContain("malformed_reply_to");
    expect(malformed.warnings).toContain("malformed_return_path");
    expect(malformed.warnings).toContain("oversized_header_value");
    expect(malformed.body).toBe("Body");

    const unclosedAngle = parseEmailInput(
      "From: Bank Support <support@secure-bank.example\r\n\r\nBody",
    );
    expect(unclosedAngle.from).toBeNull();
    expect(unclosedAngle.warnings).toContain("malformed_from");

    // An oversized header block is bounded; headers past the bound are
    // ignored instead of parsed from a truncated block.
    const oversizedBlock = parseEmailInput(
      [
        `X-Pad: ${"p".repeat(9_000)}`,
        "From: <a@bank.example>",
        "",
        "Body",
      ].join("\r\n"),
    );
    expect(oversizedBlock.warnings).toContain("header_block_truncated");
    expect(oversizedBlock.from).toBeNull();
    expect(oversizedBlock.body).toBe("Body");
  });
});
