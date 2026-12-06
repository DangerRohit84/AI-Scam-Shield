import { afterEach, describe, expect, it, vi } from "vitest";

import fetchFailures from "../../fixtures/url/fetch-failures.json";
import { fetchPublicPage } from "../../../src/server/url/fetcher";
import { URL_FETCH_MAX_BYTES } from "../../../src/domain/constants";
import type {
  DnsAddress,
  DnsPort,
  HttpRequest,
  HttpResponse,
  HttpTransport,
} from "../../../src/server/url/types";

type RecordingDns = DnsPort & { readonly calls: string[] };
type RecordingHttp = HttpTransport & { readonly requests: HttpRequest[] };

const PUBLIC_ADDRESS: DnsAddress = {
  address: "93.184.216.34",
  family: 4,
};

const PRIVATE_ADDRESS: DnsAddress = {
  address: "10.0.0.1",
  family: 4,
};

function makeRecordingDns(
  addresses: readonly DnsAddress[],
): RecordingDns {
  const calls: string[] = [];

  return {
    calls,
    lookup: async (hostname) => {
      calls.push(hostname);
      return [...addresses];
    },
  };
}

function makeRecordingHttp(
  handler: (request: HttpRequest) => Promise<HttpResponse>,
): RecordingHttp {
  const requests: HttpRequest[] = [];

  return {
    requests,
    request: async (request) => {
      requests.push(request);
      return handler(request);
    },
  };
}

function makeResponse(
  status: number,
  headers: Record<string, string>,
  body: string | Buffer = "",
): HttpResponse {
  const buffer = typeof body === "string" ? Buffer.from(body) : body;

  return {
    status,
    headers,
    body: buffer,
    bytesRead: buffer.byteLength,
  };
}

function normalizedHeaders(request: HttpRequest): Record<string, string> {
  return Object.fromEntries(
    Object.entries(request.headers ?? {}).map(([key, value]) => [
      key.toLowerCase(),
      value,
    ]),
  );
}

afterEach(() => {
  vi.useRealTimers();
});

describe("fetchPublicPage success paths", () => {
  it("returns bounded HTML metadata and never exposes credentials", async () => {
    const html = "<!doctype html><title>Safe</title><p>Hello</p>";
    const dns = makeRecordingDns([PUBLIC_ADDRESS]);
    const http = makeRecordingHttp(async () =>
      makeResponse(200, { "content-type": "text/html; charset=utf-8" }, html),
    );

    const result = await fetchPublicPage("https://safe.example.com/page", {
      dns,
      http,
      now: () => 0,
    });

    expect(result.meta).toEqual({
      status: "success",
      httpStatus: 200,
      bytesRead: Buffer.byteLength(html),
    });
    expect(result.page).toEqual({
      html,
      finalUrl: "https://safe.example.com/page",
    });
    expect(dns.calls).toEqual(["safe.example.com"]);
    expect(http.requests).toHaveLength(1);

    const request = http.requests[0];
    expect(request).toBeDefined();
    if (request === undefined) {
      return;
    }

    expect(request.address).toBe(PUBLIC_ADDRESS.address);
    expect(request.hostname).toBe("safe.example.com");
    expect(request.maxBytes).toBe(URL_FETCH_MAX_BYTES);
    expect(request.url).not.toContain("@");

    const headers = normalizedHeaders(request);
    expect(headers["accept-encoding"]).toBe("identity");
    expect(headers["cookie"]).toBeUndefined();
    expect(headers["authorization"]).toBeUndefined();
    expect(headers["user-agent"]).toContain("AI-Scam-Shield");
  });

  it("allows text/plain pages", async () => {
    const dns = makeRecordingDns([PUBLIC_ADDRESS]);
    const http = makeRecordingHttp(async () =>
      makeResponse(200, { "content-type": "text/plain" }, "plain text"),
    );

    const result = await fetchPublicPage("https://safe.example.com/readme", {
      dns,
      http,
      now: () => 0,
    });

    expect(result.meta.status).toBe("success");
    expect(result.page).toEqual({
      html: "plain text",
      finalUrl: "https://safe.example.com/readme",
    });
  });
});

describe("fetchPublicPage failure paths", () => {
  it("reports DNS failure as degraded metadata", async () => {
    const dns: DnsPort = {
      lookup: async () => {
        throw Object.assign(new Error("no such host"), { code: "ENOTFOUND" });
      },
    };
    const http = makeRecordingHttp(async () =>
      makeResponse(200, { "content-type": "text/html" }, "unexpected"),
    );

    const result = await fetchPublicPage("https://missing.example.com/", {
      dns,
      http,
      now: () => 0,
    });

    expect(result.meta).toEqual({
      status: "failed",
      reason: "dns_failure",
    });
    expect(result.page).toBeNull();
    expect(http.requests).toHaveLength(0);
  });

  it("blocks a host whose DNS answers are all private", async () => {
    const dns = makeRecordingDns([PRIVATE_ADDRESS]);
    const http = makeRecordingHttp(async () =>
      makeResponse(200, { "content-type": "text/html" }, "unexpected"),
    );

    const result = await fetchPublicPage("https://private.example.com/", {
      dns,
      http,
      now: () => 0,
    });

    expect(result.meta).toEqual({
      status: "blocked",
      reason: "blocked_private_address",
    });
    expect(result.page).toBeNull();
    expect(http.requests).toHaveLength(0);
  });

  it("returns a typed timeout and aborts the in-flight request", async () => {
    vi.useFakeTimers();
    const dns = makeRecordingDns([PUBLIC_ADDRESS]);
    const http = makeRecordingHttp(
      async (request) =>
        new Promise<HttpResponse>((_resolve, reject) => {
          request.signal.addEventListener(
            "abort",
            () => {
              reject(new DOMException("Aborted", "AbortError"));
            },
            { once: true },
          );
        }),
    );

    const pending = fetchPublicPage("https://slow.example.com/", {
      dns,
      http,
      now: () => Date.now(),
    });

    await vi.advanceTimersByTimeAsync(4_001);
    const result = await pending;

    expect(result.meta.status).toBe("failed");
    expect(result.meta.reason).toBe("timeout");
    expect(result.page).toBeNull();
  });

  it("maps TLS and abrupt-close transport errors without throwing", async () => {
    const dns = makeRecordingDns([PUBLIC_ADDRESS]);
    const tlsError = Object.assign(new Error("self-signed certificate"), {
      code: "DEPTH_ZERO_SELF_SIGNED_CERT",
    });
    const tlsHttp = makeRecordingHttp(async () => {
      throw tlsError;
    });

    const tlsResult = await fetchPublicPage("https://tls.example.com/", {
      dns,
      http: tlsHttp,
      now: () => 0,
    });

    expect(tlsResult.meta).toEqual({
      status: "failed",
      reason: "tls_failure",
    });

    const resetError = Object.assign(new Error("socket hang up"), {
      code: "ECONNRESET",
    });
    const resetHttp = makeRecordingHttp(async () => {
      throw resetError;
    });

    const resetResult = await fetchPublicPage("https://reset.example.com/", {
      dns,
      http: resetHttp,
      now: () => 0,
    });

    expect(resetResult.meta).toEqual({
      status: "failed",
      reason: "unknown",
    });
  });

  it("rejects oversized and declared-oversized bodies", async () => {
    const dns = makeRecordingDns([PUBLIC_ADDRESS]);
    const oversized = Buffer.alloc(URL_FETCH_MAX_BYTES + 1);
    const oversizedHttp = makeRecordingHttp(async () =>
      makeResponse(200, { "content-type": "text/html" }, oversized),
    );

    const oversizedResult = await fetchPublicPage(
      "https://large.example.com/",
      {
        dns,
        http: oversizedHttp,
        now: () => 0,
      },
    );

    expect(oversizedResult.meta).toEqual({
      status: "failed",
      reason: "too_large",
      httpStatus: 200,
    });
    expect(oversizedResult.page).toBeNull();

    const declaredHttp = makeRecordingHttp(async () =>
      makeResponse(
        200,
        {
          "content-type": "text/html",
          "content-length": String(URL_FETCH_MAX_BYTES + 1),
        },
        "small",
      ),
    );

    const declaredResult = await fetchPublicPage(
      "https://declared.example.com/",
      {
        dns,
        http: declaredHttp,
        now: () => 0,
      },
    );

    expect(declaredResult.meta).toEqual({
      status: "failed",
      reason: "too_large",
      httpStatus: 200,
    });
  });

  it.each(fetchFailures)(
    "$id degrades to $reason metadata",
    async ({ status, headers, body, reason }) => {
      const dns = makeRecordingDns([PUBLIC_ADDRESS]);
      const http = makeRecordingHttp(async () =>
        makeResponse(status, headers as Record<string, string>, body),
      );

      const result = await fetchPublicPage("https://fixture.example.com/", {
        dns,
        http,
        now: () => 0,
      });

      expect(result.meta).toMatchObject({
        status: "failed",
        reason,
        httpStatus: status,
      });
      expect(result.page).toBeNull();
    },
  );
});
