import { describe, expect, it } from "vitest";

import { createJsonLogger } from "../../src/server/logging/logger";
import {
  createNonce,
  sanitizeLogContext,
} from "../../src/server/logging/redact";
import {
  createProcessSalt,
  toCachedPage,
  UrlPageCache,
} from "../../src/server/url/cache";
import type { PageContext } from "../../src/domain/analysis/types";
import type { Signal } from "../../src/domain/schemas/result";

function captureLogs(): {
  lines: string[];
  logger: ReturnType<typeof createJsonLogger>;
} {
  const lines: string[] = [];
  const logger = createJsonLogger("debug", {
    log: (line: string) => lines.push(line),
    warn: (line: string) => lines.push(line),
    error: (line: string) => lines.push(line),
  });
  return { lines, logger };
}

describe("sanitized structured logging", () => {
  it("logsContainNoRawInputUrlEmailIpOrPrompt", () => {
    const { lines, logger } = captureLogs();

    logger.info("analyze.completed", {
      requestId: "req-123",
      status: 200,
      durationMs: 12,
      message: "Your account is locked. OTP 381922.",
      text: "FULL_MESSAGE_TOKEN",
      input: "INPUT_BODY_TOKEN",
      url: "https://evil.example/login?token=QUERY_TOKEN",
      host: "evil.example",
      email: "victim@example.com",
      phone: "+91 98765 43210",
      ip: "203.0.113.7",
      prompt: "PROMPT_TOKEN",
      completion: "COMPLETION_TOKEN",
      snapshot: { html: "<html>SNAPSHOT_TOKEN</html>" },
    });

    expect(lines).toHaveLength(1);
    const serialized = lines[0] ?? "";
    for (const secret of [
      "381922",
      "FULL_MESSAGE_TOKEN",
      "INPUT_BODY_TOKEN",
      "QUERY_TOKEN",
      "evil.example",
      "victim@example.com",
      "98765",
      "43210",
      "203.0.113.7",
      "PROMPT_TOKEN",
      "COMPLETION_TOKEN",
      "SNAPSHOT_TOKEN",
    ]) {
      expect(serialized).not.toContain(secret);
    }

    const record = JSON.parse(serialized) as Record<string, unknown>;
    expect(record.level).toBe("info");
    expect(record.event).toBe("analyze.completed");
    expect(record.requestId).toBe("req-123");
    expect(record.status).toBe(200);
    expect(record.durationMs).toBe(12);

    const scrubbed = sanitizeLogContext({
      note: "Contact victim@example.com from 203.0.113.7 via https://evil.example/a",
    });
    const scrubbedText = JSON.stringify(scrubbed);
    expect(scrubbedText).not.toContain("victim@example.com");
    expect(scrubbedText).not.toContain("203.0.113.7");
    expect(scrubbedText).not.toContain("evil.example");

    const first = createNonce();
    const second = createNonce();
    expect(first).toMatch(/^[A-Za-z0-9+/=]{20,}$/u);
    expect(first).not.toBe(second);
  });

  it("cacheAndLogInspectionShowNoRawContent", () => {
    const finalUrl = "https://secret.example/private?token=abc";
    const context: PageContext = {
      finalUrl,
      title: "Sign in",
      text: `FULL_PAGE_TEXT_MARKER ${"long page text ".repeat(20)}`,
      formCounts: { password: 1, email: 1, hidden: 0 },
      warnings: ["Rendered without JavaScript."],
      formActions: ["https://secret.example/post"],
    };
    const signals: Signal[] = [
      {
        id: "credential.otp_request",
        family: "credential_request",
        severity: 5,
        title: "Asks for a code",
        explanation: "The page asks for a one-time code.",
        evidence: [
          {
            kind: "page_excerpt",
            field: "body",
            quote: "Enter the code 381922",
          },
          {
            kind: "url_part",
            field: "full",
            start: 0,
            end: finalUrl.length,
            value: finalUrl,
          },
        ],
        tacticIds: [],
      },
    ];

    const cached = toCachedPage(context, { status: "success" }, signals);
    const cachedJson = JSON.stringify(cached);
    for (const secret of [
      "https://secret.example",
      "secret.example",
      "token=abc",
      "FULL_PAGE_TEXT_MARKER",
      "<html>",
    ]) {
      expect(cachedJson).not.toContain(secret);
    }
    expect(cachedJson).toContain("Enter the code 381922");

    const cache = new UrlPageCache({
      now: () => 0,
      salt: createProcessSalt(),
    });
    const key = cache.keyFor(finalUrl);
    expect(key).toMatch(/^[a-f0-9]{64}$/u);
    expect(key).not.toContain("secret");
    cache.set(key, cached);
    const roundTrip = JSON.stringify(cache.get(key));
    expect(roundTrip).not.toContain("secret.example");
    expect(roundTrip).not.toContain("FULL_PAGE_TEXT_MARKER");

    const { lines, logger } = captureLogs();
    logger.info("analyze.url_fetch", {
      requestId: "req-cache",
      status: "success",
      url: finalUrl,
      host: "secret.example",
      title: context.title,
      text: context.text,
      excerptCount: cached.excerpts.length,
    });
    const logJson = lines[0] ?? "";
    for (const secret of [
      "secret.example",
      "token=abc",
      "FULL_PAGE_TEXT_MARKER",
    ]) {
      expect(logJson).not.toContain(secret);
    }
    const record = JSON.parse(logJson) as Record<string, unknown>;
    expect(record.requestId).toBe("req-cache");
    expect(record.excerptCount).toBe(cached.excerpts.length);
  });
});
