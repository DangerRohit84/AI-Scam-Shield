import { describe, expect, it } from "vitest";

import { detectAll } from "../../../src/domain/analysis/detectors";
import {
  expectSignalResolves,
  idsOf,
  urlContext,
} from "./test-context";

describe("url domain detector", () => {
  it("urlSignalsFireWithResolvableUrlEvidence", () => {
    const cases = [
      {
        raw: "http://paytm-kyc.top/verify",
        expected: [
          "url.lookalike_domain",
          "url.reserved_tld",
          "url.http_not_https",
        ],
      },
      {
        raw: "https://xn--pypal-4ve.com/",
        expected: ["url.punycode_host"],
      },
      {
        raw: "http://2130706433/login",
        expected: ["url.ip_literal"],
      },
      {
        raw: "https://user:pass@example.com/",
        expected: ["url.userinfo"],
      },
      {
        raw: "https://bit.ly/abc",
        expected: ["url.shortener"],
      },
      {
        raw: "https://example.com:8443/",
        expected: ["url.nonstandard_port"],
      },
      {
        raw: "https://login.secure.account.example.com/",
        expected: ["url.excess_subdomains"],
      },
    ] as const;

    for (const testCase of cases) {
      const context = urlContext(testCase.raw);
      const signals = detectAll(context);
      const ids = idsOf(signals);

      for (const expectedId of testCase.expected) {
        expect(ids, testCase.raw).toContain(expectedId);
      }
      for (const signal of signals) {
        expectSignalResolves(context, signal);
      }
    }
  });

  it("officialAndPlainUrlsDoNotEmitLookalikeSignals", () => {
    const safeUrls = [
      "https://www.amazon.in/",
      "https://sbi.co.in/web/personal-banking",
      "https://example.com/",
      "https://www.onlinesbi.sbi/",
    ];

    for (const raw of safeUrls) {
      expect(idsOf(detectAll(urlContext(raw))), raw).toEqual([]);
    }
  });

  it("lookalikeHostsAreDetectedButOfficialDomainsAreNot", () => {
    const lookalikeHosts = [
      "https://amaz0n-offer.com/",
      "https://sbi-kyc.com/",
      "https://amazon.in.evil.com/",
    ];

    for (const raw of lookalikeHosts) {
      expect(idsOf(detectAll(urlContext(raw))), raw).toContain(
        "url.lookalike_domain",
      );
    }

    const nearMisses = [
      "https://notamazon.com/",
      "https://paytm.com/",
      "https://www.amazon.in/",
    ];
    for (const raw of nearMisses) {
      expect(idsOf(detectAll(urlContext(raw))), raw).not.toContain(
        "url.lookalike_domain",
      );
    }
  });

  it("benignUrlFragmentsDoNotFabricateSignals", () => {
    const context = urlContext("https://example.com/path?q=hello");
    expect(detectAll(context)).toEqual([]);
  });
});
