import { getDomain } from "tldts";

import { BRAND_DEFINITIONS } from "../../../content/brands";
import type { ExtractedUrl } from "../../parsing/url";
import type { Evidence, Signal } from "../../schemas/result";
import { getSignalDefinition } from "../signal-defs";
import type { DetectionContext } from "../types";
import {
  hostContainsBrandToken,
  isOfficialHost,
} from "./brand-match";
import { buildUrlPartEvidence, pushSignal } from "./shared";

const SHORTENER_DOMAINS = new Set([
  "bit.ly",
  "tinyurl.com",
  "t.co",
  "goo.gl",
  "ow.ly",
  "is.gd",
  "buff.ly",
  "rebrand.ly",
  "cutt.ly",
  "rb.gy",
  "shorturl.at",
  "tiny.cc",
  "lnkd.in",
  "s.id",
  "bit.do",
  "t.ly",
  "v.gd",
  "clck.ru",
  "shorte.st",
  "trib.al",
  "x.co",
  "surl.li",
]);

/**
 * Reviewed high-abuse and reserved/non-routable TLDs. This is deliberately
 * small and static; it is a weak contextual signal, not a blocklist.
 */
const RESERVED_TLDS = new Set([
  "example",
  "test",
  "invalid",
  "localhost",
  "local",
  "internal",
  "top",
  "xyz",
  "tk",
  "ml",
  "ga",
  "cf",
  "gq",
  "zip",
  "mov",
  "review",
  "country",
  "stream",
  "download",
  "win",
  "bid",
  "loan",
  "click",
  "link",
  "work",
  "men",
  "date",
  "party",
  "trade",
  "science",
  "gdn",
  "icu",
  "buzz",
  "cam",
  "rest",
  "monster",
  "quest",
  "cyou",
  "sbs",
  "cfd",
  "lol",
  "autos",
  "bond",
  "beauty",
  "hair",
  "makeup",
  "skin",
  "mom",
  "pics",
  "sexy",
  "wtf",
  "xxx",
  "adult",
  "porn",
]);

const IPV4_LITERAL_PATTERN = /^\d{1,3}(?:\.\d{1,3}){3}$/;

function isIpLiteral(hostname: string): boolean {
  if (hostname.startsWith("[") && hostname.endsWith("]")) {
    return true;
  }
  return IPV4_LITERAL_PATTERN.test(hostname);
}

function hasPunycodeLabel(hostname: string): boolean {
  return hostname
    .toLowerCase()
    .split(".")
    .some((label) => label.startsWith("xn--"));
}

function topLevelDomain(hostname: string): string {
  const normalized = hostname.toLowerCase().replace(/\.$/, "");
  const lastDot = normalized.lastIndexOf(".");
  return lastDot === -1 ? normalized : normalized.slice(lastDot + 1);
}

function subdomainCount(hostname: string): number | null {
  if (isIpLiteral(hostname)) {
    return null;
  }

  const registrableDomain = getDomain(hostname);
  if (registrableDomain === null) {
    return null;
  }

  const hostLabels = hostname.toLowerCase().replace(/\.$/, "").split(".");
  const domainLabels = registrableDomain.split(".");
  return Math.max(0, hostLabels.length - domainLabels.length);
}

function lookalikeEvidence(
  context: DetectionContext,
  url: ExtractedUrl,
): Evidence | null {
  const hostname = url.parsed.hostname;
  if (isIpLiteral(hostname)) {
    return null;
  }

  for (const brand of BRAND_DEFINITIONS) {
    if (!hostContainsBrandToken(hostname, brand)) {
      continue;
    }
    if (isOfficialHost(hostname, brand)) {
      continue;
    }
    return buildUrlPartEvidence(context, url, "host");
  }

  return null;
}

/**
 * URL/domain family. Every check is lexical and network-free; evidence points
 * at the original URL substring and never at a normalized copy.
 */
export function detectUrlDomain(context: DetectionContext): Signal[] {
  const signals: Signal[] = [];

  for (const url of context.urls) {
    const hostname = url.parsed.hostname;

    pushSignal(
      signals,
      getSignalDefinition("url.lookalike_domain"),
      lookalikeEvidence(context, url),
    );

    if (hasPunycodeLabel(hostname)) {
      pushSignal(
        signals,
        getSignalDefinition("url.punycode_host"),
        buildUrlPartEvidence(context, url, "host"),
      );
    }

    if (isIpLiteral(hostname)) {
      pushSignal(
        signals,
        getSignalDefinition("url.ip_literal"),
        buildUrlPartEvidence(context, url, "host"),
      );
    }

    if (url.parsed.username.length > 0 || url.parsed.password.length > 0) {
      pushSignal(
        signals,
        getSignalDefinition("url.userinfo"),
        buildUrlPartEvidence(context, url, "full"),
      );
    }

    const registrableDomain = getDomain(hostname);
    if (
      registrableDomain !== null &&
      SHORTENER_DOMAINS.has(registrableDomain)
    ) {
      pushSignal(
        signals,
        getSignalDefinition("url.shortener"),
        buildUrlPartEvidence(context, url, "host"),
      );
    }

    if (url.parsed.port !== "") {
      pushSignal(
        signals,
        getSignalDefinition("url.nonstandard_port"),
        buildUrlPartEvidence(context, url, "host"),
      );
    }

    if (RESERVED_TLDS.has(topLevelDomain(hostname))) {
      pushSignal(
        signals,
        getSignalDefinition("url.reserved_tld"),
        buildUrlPartEvidence(context, url, "host"),
      );
    }

    if (url.parsed.protocol === "http:") {
      pushSignal(
        signals,
        getSignalDefinition("url.http_not_https"),
        buildUrlPartEvidence(context, url, "scheme"),
      );
    }

    const subdomains = subdomainCount(hostname);
    if (subdomains !== null && subdomains > 2) {
      pushSignal(
        signals,
        getSignalDefinition("url.excess_subdomains"),
        buildUrlPartEvidence(context, url, "host"),
      );
    }
  }

  return signals;
}
