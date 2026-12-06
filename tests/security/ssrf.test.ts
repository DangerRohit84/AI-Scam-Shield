import { describe, expect, it } from "vitest";

import blockedCases from "../fixtures/url/ssrf-blocked.json";
import redirectCases from "../fixtures/url/redirects.json";
import { resolveAndPin } from "../../src/server/url/dns";
import { fetchPublicPage } from "../../src/server/url/fetcher";
import { isBlockedIp, validateFetchUrl } from "../../src/server/url/ip-guard";
import type {
  DnsAddress,
  DnsPort,
  HttpRequest,
  HttpResponse,
  HttpTransport,
} from "../../src/server/url/types";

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
  answers: Readonly<Record<string, readonly DnsAddress[]>>,
): RecordingDns {
  const calls: string[] = [];

  return {
    calls,
    lookup: async (hostname) => {
      calls.push(hostname);
      const addresses = answers[hostname];

      if (addresses === undefined) {
        throw Object.assign(new Error("unexpected DNS lookup"), {
          code: "ENOTFOUND",
        });
      }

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
  body = "",
): HttpResponse {
  const buffer = Buffer.from(body);

  return {
    status,
    headers,
    body: buffer,
    bytesRead: buffer.byteLength,
  };
}

describe("SSRF URL guard", () => {
  it.each(blockedCases)(
    "$id blocks $url before DNS or HTTP",
    async ({ url }) => {
      const dns = makeRecordingDns({});
      const http = makeRecordingHttp(async () =>
        makeResponse(200, { "content-type": "text/html" }, "unexpected"),
      );

      const result = await fetchPublicPage(url, {
        dns,
        http,
        now: () => 0,
      });

      expect(result.meta.status).toBe("blocked");
      expect(result.page).toBeNull();
      expect(dns.calls).toHaveLength(0);
      expect(http.requests).toHaveLength(0);
    },
  );

  it("rejects unsupported schemes and ports as typed results", () => {
    expect(validateFetchUrl("ftp://www.wikipedia.org/")).toEqual({
      ok: false,
      error: "blocked_scheme",
    });
    expect(validateFetchUrl("javascript:alert(1)")).toEqual({
      ok: false,
      error: "blocked_scheme",
    });
    expect(validateFetchUrl("http://www.wikipedia.org:8080/")).toEqual({
      ok: false,
      error: "blocked_port",
    });
  });

  it("returns normalized host and effective port for public URLs", () => {
    const https = validateFetchUrl("https://www.wikipedia.org/wiki/Test");

    expect(https.ok).toBe(true);
    if (https.ok) {
      expect(https.value.hostname).toBe("www.wikipedia.org");
      expect(https.value.port).toBe(443);
    }

    const http = validateFetchUrl("http://www.wikipedia.org:80/");

    expect(http.ok).toBe(true);
    if (http.ok) {
      expect(http.value.port).toBe(80);
    }
  });
});

describe("isBlockedIp", () => {
  it("blocks every documented IPv4 and IPv6 special-use range", () => {
    const blocked = [
      "0.0.0.0",
      "0.255.255.255",
      "10.0.0.0",
      "10.255.255.255",
      "100.64.0.0",
      "100.127.255.255",
      "127.0.0.1",
      "127.255.255.255",
      "169.254.169.254",
      "172.16.0.0",
      "172.31.255.255",
      "192.0.0.1",
      "192.0.2.1",
      "192.168.0.1",
      "192.88.99.1",
      "198.18.0.0",
      "198.19.255.255",
      "198.51.100.1",
      "203.0.113.1",
      "224.0.0.0",
      "240.0.0.0",
      "255.255.255.255",
      "0177.0.0.1",
      "0x7f000001",
      "::",
      "::1",
      "fc00::1",
      "fec0::1",
      "fdff:ffff:ffff:ffff:ffff:ffff:ffff:ffff",
      "fe80::1%eth0",
      "ff00::1",
      "100::1",
      "2001:2::1",
      "2001:10::1",
      "2001:20::1",
      "2001:db8::1",
      "2001::1",
      "2002::1",
      "3fff::1",
      "5f00::1",
      "64:ff9b::10.0.0.1",
      "64:ff9b:1::1",
      "::ffff:10.0.0.1",
      "::ffff:0:10.0.0.1",
      "::192.168.1.1",
      "not-an-ip",
    ];

    for (const ip of blocked) {
      expect(isBlockedIp(ip), ip).toBe(true);
    }
  });

  it("allows public addresses and public embedded IPv4 forms", () => {
    const publicIps = [
      "1.1.1.1",
      "8.8.8.8",
      "93.184.216.34",
      "172.32.0.1",
      "192.167.255.255",
      "192.169.0.1",
      "198.17.255.255",
      "198.20.0.0",
      "2606:4700:4700::1111",
      "2001:4860:4860::8888",
      "::ffff:8.8.8.8",
      "64:ff9b::8.8.8.8",
      "::ffff:0:8.8.8.8",
    ];

    for (const ip of publicIps) {
      expect(isBlockedIp(ip), ip).toBe(false);
    }
  });
});

describe("resolveAndPin", () => {
  it("rejects a mixed public/private DNS answer", async () => {
    const dns = makeRecordingDns({
      "rebind.example.com": [PUBLIC_ADDRESS, PRIVATE_ADDRESS],
    });

    const result = await resolveAndPin("rebind.example.com", dns);

    expect(result).toEqual({
      ok: false,
      error: "blocked_private_address",
    });
  });

  it("rejects empty, invalid, and failed DNS answers", async () => {
    const empty = makeRecordingDns({ "empty.example.com": [] });
    const invalid = makeRecordingDns({
      "invalid.example.com": [{ address: "not-an-ip", family: 4 }],
    });
    const failed: DnsPort = {
      lookup: async () => {
        throw Object.assign(new Error("DNS unavailable"), {
          code: "EAI_AGAIN",
        });
      },
    };

    await expect(resolveAndPin("empty.example.com", empty)).resolves.toEqual({
      ok: false,
      error: "dns_failure",
    });
    await expect(resolveAndPin("invalid.example.com", invalid)).resolves.toEqual(
      {
        ok: false,
        error: "dns_failure",
      },
    );
    await expect(resolveAndPin("failed.example.com", failed)).resolves.toEqual({
      ok: false,
      error: "dns_failure",
    });
  });
});

describe("redirect safety", () => {
  it("dnsRebindingUsesOnlyPinnedAddress", async () => {
    let lookups = 0;
    const dns: DnsPort = {
      lookup: async () => {
        lookups += 1;
        return lookups === 1 ? [PUBLIC_ADDRESS] : [PRIVATE_ADDRESS];
      },
    };
    const http = makeRecordingHttp(async (request) => {
      expect(request.address).toBe(PUBLIC_ADDRESS.address);
      return makeResponse(200, { "content-type": "text/html" }, "pinned");
    });

    const result = await fetchPublicPage("https://pin.example.com/", {
      dns,
      http,
      now: () => 0,
    });

    expect(result.meta.status).toBe("success");
    expect(lookups).toBe(1);
    expect(http.requests).toHaveLength(1);
    expect(http.requests[0]?.address).toBe(PUBLIC_ADDRESS.address);
  });

  it("blocks a redirect whose public host resolves to a private address", async () => {
    const dns = makeRecordingDns({
      "start.example.com": [PUBLIC_ADDRESS],
      "private.example.com": [PRIVATE_ADDRESS],
    });
    const http = makeRecordingHttp(async () =>
      makeResponse(302, { location: redirectCases.privateTarget }),
    );

    const result = await fetchPublicPage("http://start.example.com/", {
      dns,
      http,
      now: () => 0,
    });

    expect(result.meta.status).toBe("blocked");
    expect(result.meta.reason).toBe("blocked_private_address");
    expect(result.page).toBeNull();
    expect(http.requests).toHaveLength(1);
  });

  it("blocks an HTTPS to HTTP downgrade", async () => {
    const dns = makeRecordingDns({
      "start.example.com": [PUBLIC_ADDRESS],
    });
    const http = makeRecordingHttp(async () =>
      makeResponse(302, { location: redirectCases.downgradeTarget }),
    );

    const result = await fetchPublicPage(redirectCases.start, {
      dns,
      http,
      now: () => 0,
    });

    expect(result.meta).toEqual({
      status: "failed",
      reason: "redirect_downgrade",
      httpStatus: 302,
    });
    expect(result.page).toBeNull();
    expect(http.requests).toHaveLength(1);
  });

  it("fails a non-HTTP redirect Location", async () => {
    const dns = makeRecordingDns({
      "start.example.com": [PUBLIC_ADDRESS],
    });
    const http = makeRecordingHttp(async () =>
      makeResponse(302, { location: redirectCases.nonHttpTarget }),
    );

    const result = await fetchPublicPage("https://start.example.com/", {
      dns,
      http,
      now: () => 0,
    });

    expect(result.meta.status).toBe("failed");
    expect(result.meta.reason).toBe("blocked_scheme");
    expect(result.page).toBeNull();
  });

  it("follows up to three public redirects", async () => {
    const dns = makeRecordingDns({
      "start.example.com": [PUBLIC_ADDRESS],
    });
    let requestCount = 0;
    const http = makeRecordingHttp(async () => {
      requestCount += 1;

      if (requestCount <= redirectCases.maxRedirects) {
        return makeResponse(302, {
          location: redirectCases.relativeChain[requestCount - 1] ?? "/",
        });
      }

      return makeResponse(200, { "content-type": "text/html" }, "final");
    });

    const result = await fetchPublicPage(redirectCases.start, {
      dns,
      http,
      now: () => 0,
    });

    expect(result.meta.status).toBe("success");
    expect(result.page).toEqual({
      html: "final",
      finalUrl: "https://start.example.com/three",
    });
    expect(http.requests).toHaveLength(4);
  });

  it("fails after more than three redirects", async () => {
    const dns = makeRecordingDns({
      "start.example.com": [PUBLIC_ADDRESS],
    });
    const http = makeRecordingHttp(async () =>
      makeResponse(302, { location: "/again" }),
    );

    const result = await fetchPublicPage(redirectCases.start, {
      dns,
      http,
      now: () => 0,
    });

    expect(result.meta.status).toBe("failed");
    expect(result.meta.reason).toBe("redirect_limit");
    expect(result.page).toBeNull();
    expect(http.requests).toHaveLength(4);
  });
});

describe("URL guard edge cases", () => {
  it("rejects malformed URLs, credentials, dotless hosts, and bad labels", () => {
    expect(validateFetchUrl("http://")).toEqual({
      ok: false,
      error: "blocked_hostname",
    });
    expect(validateFetchUrl("not a url")).toEqual({
      ok: false,
      error: "blocked_hostname",
    });
    expect(validateFetchUrl("http://user:pass@example.com/")).toEqual({
      ok: false,
      error: "blocked_hostname",
    });
    expect(validateFetchUrl("http://intranet/")).toEqual({
      ok: false,
      error: "blocked_hostname",
    });
    expect(validateFetchUrl("http://exa_mple.com/")).toEqual({
      ok: false,
      error: "blocked_hostname",
    });
    expect(
      validateFetchUrl(null as unknown as string),
    ).toEqual({ ok: false, error: "blocked_hostname" });
  });

  it("derives default ports without an explicit port", () => {
    const https = validateFetchUrl("https://www.wikipedia.org/");
    const http = validateFetchUrl("http://www.wikipedia.org/");
    expect(https.ok && https.value.port).toBe(443);
    expect(http.ok && http.value.port).toBe(80);
  });

  it("blocks bracketed private IPv6 and strips address decorations", () => {
    expect(validateFetchUrl("http://[::1]/")).toEqual({
      ok: false,
      error: "blocked_private_address",
    });
    expect(isBlockedIp("[::1]")).toBe(true);
    expect(isBlockedIp(" ")).toBe(true);
    expect(isBlockedIp(undefined as unknown as string)).toBe(true);
  });

  it("fails closed on malformed IPv4 and IPv6 forms", () => {
    const malformed = [
      "256.1.1.1",
      "1.2.3",
      "1.2.3.04",
      "1.2.3.-1",
      "::ffff:999.1.1.1",
      "1:2:3:4:5:6:7:8::",
      "1:2:3",
      "::gggg",
      "::1::2",
      "::ffff:1.2.3",
    ];

    for (const ip of malformed) {
      expect(isBlockedIp(ip), ip).toBe(true);
    }
  });

  it("rejects malformed DNS answer records and family mismatches", async () => {
    const cases: unknown[] = [
      [null],
      [{ address: 42, family: 4 }],
      [{ address: "93.184.216.34", family: 6 }],
    ];

    for (const answers of cases) {
      const dns: DnsPort = {
        lookup: async () => answers as DnsAddress[],
      };
      await expect(
        resolveAndPin("malformed.example.com", dns),
      ).resolves.toEqual({ ok: false, error: "dns_failure" });
    }
  });
});
