import { describe, expect, it } from "vitest";

import {
  extractUrls,
  parseUrlInput,
} from "../../../src/domain/parsing/url";

describe("url extraction and parsing", () => {
  it("urlExtractorCapsAtFiveAndPreservesOffsets", () => {
    const urls = [
      "http://one.example/a",
      "https://two.example/b",
      "http://three.example/c",
      "https://four.example/d",
      "http://five.example/e",
      "https://six.example/f",
    ];
    const text = urls.map((url, index) => `Link ${index + 1}: ${url}`).join(" ");

    const extracted = extractUrls(text);
    expect(extracted).toHaveLength(5);
    expect(extracted.map((item) => item.raw)).toEqual(urls.slice(0, 5));
    for (const item of extracted) {
      expect(text.slice(item.start, item.end)).toBe(item.raw);
      expect(item.parsed).toBeInstanceOf(URL);
      expect(item.end).toBeGreaterThan(item.start);
    }
    expect(text.includes("https://six.example/f")).toBe(true);

    expect(extractUrls(text, 0)).toEqual([]);

    // Sentence punctuation and unbalanced closing brackets are not part of
    // the extracted raw URL, while balanced brackets are preserved.
    const prose =
      "Open https://example.com/verify. Or (https://example.com/help). " +
      "See https://example.com/wiki/Scam_(fraud) now.";
    const proseUrls = extractUrls(prose);
    expect(proseUrls.map((item) => item.raw)).toEqual([
      "https://example.com/verify",
      "https://example.com/help",
      "https://example.com/wiki/Scam_(fraud)",
    ]);
    for (const item of proseUrls) {
      expect(prose.slice(item.start, item.end)).toBe(item.raw);
    }

    // Non-URL text and scheme-only fragments produce nothing and never throw.
    expect(extractUrls("Broken https:// now")).toEqual([]);
    expect(extractUrls("Broken https://. now")).toEqual([]);
  });

  it("urlParserRejectsNonHttpSchemesButRetainsCredentialAndPortForms", () => {
    expect(parseUrlInput("javascript:alert(1)")).toEqual({
      ok: false,
      error: "unsupported_scheme",
    });
    expect(parseUrlInput("data:text/html,hi")).toEqual({
      ok: false,
      error: "unsupported_scheme",
    });
    expect(parseUrlInput("file:///etc/passwd")).toEqual({
      ok: false,
      error: "unsupported_scheme",
    });

    const credentials = parseUrlInput("https://user:pass@example.com/path");
    expect(credentials.ok).toBe(true);
    if (credentials.ok) {
      expect(credentials.value.hasCredentials).toBe(true);
      expect(credentials.value.raw).toBe(
        "https://user:pass@example.com/path",
      );
      expect(credentials.value.parsed.username).toBe("user");
      expect(credentials.value.parsed.password).toBe("pass");
      expect(credentials.value.parsed.href).toBe(
        "https://user:pass@example.com/path",
      );
      expect(credentials.value.scheme).toBe("https:");
      expect(credentials.value.port).toBeNull();
    }

    const portForm = parseUrlInput("http://example.com:8080/x");
    expect(portForm.ok).toBe(true);
    if (portForm.ok) {
      expect(portForm.value.port).toBe(8080);
      expect(portForm.value.scheme).toBe("http:");
      expect(portForm.value.hasCredentials).toBe(false);
      expect(portForm.value.parsed.port).toBe("8080");
    }

    const defaultPort = parseUrlInput("https://example.com:443/x");
    expect(defaultPort.ok).toBe(true);
    if (defaultPort.ok) {
      expect(defaultPort.value.port).toBeNull();
    }

    expect(parseUrlInput("")).toEqual({
      ok: false,
      error: "invalid_url",
    });
    expect(parseUrlInput("   ")).toEqual({
      ok: false,
      error: "invalid_url",
    });
    expect(parseUrlInput("http://./")).toEqual({
      ok: false,
      error: "invalid_url",
    });
    expect(parseUrlInput("example.com")).toEqual({
      ok: false,
      error: "invalid_url",
    });
    expect(parseUrlInput("http://exa\nmple.com/")).toEqual({
      ok: false,
      error: "invalid_url",
    });
    expect(parseUrlInput("http://")).toEqual({
      ok: false,
      error: "invalid_url",
    });
    expect(parseUrlInput("http:/example.com")).toEqual({
      ok: false,
      error: "invalid_url",
    });
    expect(parseUrlInput("http:///foo")).toEqual({
      ok: false,
      error: "invalid_url",
    });
    expect(parseUrlInput("http://[::1")).toEqual({
      ok: false,
      error: "invalid_url",
    });
    expect(parseUrlInput("ftp://example.com/file")).toEqual({
      ok: false,
      error: "unsupported_scheme",
    });
  });

  it("urlParserNormalizesHostForChecksButPreservesOriginal", () => {
    const raw = "https://ACCOUNT.Example.COM/Verify?x=1";
    const parsed = parseUrlInput(raw);
    expect(parsed.ok).toBe(true);
    if (parsed.ok) {
      expect(parsed.value.raw).toBe(raw);
      expect(parsed.value.hostname).toBe("account.example.com");
      expect(parsed.value.registrableDomain).toBe("example.com");
      expect(parsed.value.scheme).toBe("https:");
      expect(parsed.value.parsed.href).toBe(
        "https://account.example.com/Verify?x=1",
      );
    }

    const idnaRaw = "https://BÜCHER.example/Path";
    const idna = parseUrlInput(idnaRaw);
    expect(idna.ok).toBe(true);
    if (idna.ok) {
      expect(idna.value.raw).toBe(idnaRaw);
      expect(idna.value.hostname).toBe("xn--bcher-kva.example");
      expect(idna.value.parsed.href).toBe(
        "https://xn--bcher-kva.example/Path",
      );
    }

    const trailingDot = parseUrlInput("https://example.com./path");
    expect(trailingDot.ok).toBe(true);
    if (trailingDot.ok) {
      expect(trailingDot.value.raw).toBe("https://example.com./path");
      expect(trailingDot.value.hostname).toBe("example.com.");
      expect(trailingDot.value.registrableDomain).toBe("example.com");
    }

    expect(parseUrlInput("https://a..b/")).toEqual({
      ok: false,
      error: "invalid_url",
    });
    expect(parseUrlInput(`https://${"a".repeat(64)}.example.com/`)).toEqual({
      ok: false,
      error: "invalid_url",
    });
    const overlongHost = `https://${("a".repeat(60) + ".").repeat(5)}example.com/`;
    expect(overlongHost.length).toBeLessThanOrEqual(2_048);
    expect(parseUrlInput(overlongHost)).toEqual({
      ok: false,
      error: "invalid_url",
    });
    expect(
      parseUrlInput(`https://example.com/${"a".repeat(2_049)}`),
    ).toEqual({ ok: false, error: "too_long" });

    const ipv6 = parseUrlInput("http://[::1]/");
    expect(ipv6.ok).toBe(true);
    if (ipv6.ok) {
      expect(ipv6.value.hostname).toBe("[::1]");
      expect(ipv6.value.hasCredentials).toBe(false);
    }
  });
});
