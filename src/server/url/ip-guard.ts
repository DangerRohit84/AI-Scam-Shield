import "server-only";

import { isIP } from "node:net";

import { MAX_URL_HOST_CHARS } from "../../domain/constants";
import { parseUrlInput } from "../../domain/parsing/url";
import type { Result } from "../../domain/result";
import type { UrlFetchReason } from "../../domain/schemas/result";
import type { ValidatedFetchUrl } from "./types";

const IPV4_BLOCKS: readonly (readonly [number, number])[] = [
  [0x00000000, 8],
  [0x0a000000, 8],
  [0x64400000, 10],
  [0x7f000000, 8],
  [0xa9fe0000, 16],
  [0xac100000, 12],
  [0xc0000000, 24],
  [0xc0000200, 24],
  [0xc0586300, 24],
  [0xc0a80000, 16],
  [0xc6120000, 15],
  [0xc6336400, 24],
  [0xcb007100, 24],
  [0xe0000000, 4],
  [0xf0000000, 4],
];

const FULL_IPV6_MASK = (1n << 128n) - 1n;

const BLOCKED_HOST_SUFFIXES: readonly string[] = [
  ".alt",
  ".arpa",
  ".example",
  ".home.arpa",
  ".internal",
  ".invalid",
  ".local",
  ".localhost",
  ".localdomain",
  ".test",
  ".onion",
];

const BLOCKED_HOSTNAMES: readonly string[] = [
  "localhost",
  "metadata.google.internal",
  "metadata.goog",
  "instance-data",
];

const CONTROL_OR_SPACE_PATTERN = /[\u0000-\u001f\u007f-\u009f\s]/;
const LABEL_PATTERN = /^[a-z0-9-]+$/i;

function stripAddressDecorations(value: string): string {
  let normalized = value.trim();

  if (normalized.startsWith("[") && normalized.endsWith("]")) {
    normalized = normalized.slice(1, -1);
  }

  const zoneIndex = normalized.indexOf("%");
  if (zoneIndex >= 0) {
    normalized = normalized.slice(0, zoneIndex);
  }

  return normalized;
}

function parseIpv4Int(value: string): number | null {
  const parts = value.split(".");

  if (parts.length !== 4) {
    return null;
  }

  let result = 0;

  for (const part of parts) {
    if (!/^(?:0|[1-9]\d{0,2})$/.test(part)) {
      return null;
    }

    const octet = Number(part);
    if (!Number.isInteger(octet) || octet < 0 || octet > 255) {
      return null;
    }

    result = ((result << 8) | octet) >>> 0;
  }

  return result;
}

/**
 * Expand an IPv6 literal into its 128-bit numeric value. IPv4 tails (including
 * IPv4-mapped and NAT64 forms) are converted to two hexadecimal groups first.
 */
function parseIpv6Int(value: string): bigint | null {
  let address = stripAddressDecorations(value);

  if (!address.includes(":")) {
    return null;
  }

  const lastColon = address.lastIndexOf(":");
  const tail = address.slice(lastColon + 1);

  if (tail.includes(".")) {
    const embedded = parseIpv4Int(tail);
    if (embedded === null) {
      return null;
    }

    const high = ((embedded >>> 16) & 0xffff).toString(16);
    const low = (embedded & 0xffff).toString(16);
    address = `${address.slice(0, lastColon + 1)}${high}:${low}`;
  }

  const halves = address.split("::");
  if (halves.length > 2) {
    return null;
  }

  let groups: string[];

  if (halves.length === 2) {
    const left = halves[0] ?? "";
    const right = halves[1] ?? "";
    const leftGroups = left.length === 0 ? [] : left.split(":");
    const rightGroups = right.length === 0 ? [] : right.split(":");
    const zeroGroups = 8 - leftGroups.length - rightGroups.length;

    if (zeroGroups < 1) {
      return null;
    }

    groups = [
      ...leftGroups,
      ...Array.from({ length: zeroGroups }, () => "0"),
      ...rightGroups,
    ];
  } else {
    groups = address.split(":");
    if (groups.length !== 8) {
      return null;
    }
  }

  let result = 0n;

  for (const group of groups) {
    if (!/^[0-9a-f]{1,4}$/i.test(group)) {
      return null;
    }

    result = (result << 16n) | BigInt(Number.parseInt(group, 16));
  }

  return result;
}

function makeIpv6Block(cidr: string, bits: number): bigint {
  const prefix = parseIpv6Int(cidr);

  if (prefix === null) {
    throw new Error(`Invalid IPv6 block prefix: ${cidr}/${bits}`);
  }

  return prefix;
}

const IPV6_BLOCKS: readonly { readonly prefix: bigint; readonly bits: number }[] =
  [
    { prefix: makeIpv6Block("fec0::", 10), bits: 10 },
    { prefix: makeIpv6Block("fc00::", 7), bits: 7 },
    { prefix: makeIpv6Block("fe80::", 10), bits: 10 },
    { prefix: makeIpv6Block("ff00::", 8), bits: 8 },
    { prefix: makeIpv6Block("100::", 64), bits: 64 },
    { prefix: makeIpv6Block("2001:2::", 48), bits: 48 },
    { prefix: makeIpv6Block("2001:10::", 28), bits: 28 },
    { prefix: makeIpv6Block("2001:20::", 28), bits: 28 },
    { prefix: makeIpv6Block("2001::", 32), bits: 32 },
    { prefix: makeIpv6Block("2001:db8::", 32), bits: 32 },
    { prefix: makeIpv6Block("2002::", 16), bits: 16 },
    { prefix: makeIpv6Block("3fff::", 20), bits: 20 },
    { prefix: makeIpv6Block("5f00::", 16), bits: 16 },
    { prefix: makeIpv6Block("64:ff9b:1::", 48), bits: 48 },
  ];

const NAT64_WELL_KNOWN = makeIpv6Block("64:ff9b::", 96);
const IPV4_TRANSLATED = makeIpv6Block("::ffff:0:0:0", 96);

function ipv4Mask(bits: number): number {
  if (bits === 0) {
    return 0;
  }

  return (0xffffffff << (32 - bits)) >>> 0;
}

function isBlockedIpv4Int(value: number): boolean {
  return IPV4_BLOCKS.some(([network, bits]) => {
    const mask = ipv4Mask(bits);
    return ((value & mask) >>> 0) === ((network & mask) >>> 0);
  });
}

function matchesIpv6Prefix(value: bigint, prefix: bigint, bits: number): boolean {
  if (bits === 0) {
    return true;
  }

  const mask = FULL_IPV6_MASK ^ ((1n << BigInt(128 - bits)) - 1n);
  return (value & mask) === (prefix & mask);
}

function isBlockedIpv6Int(value: bigint): boolean {
  // `::/96` includes `::`, `::1`, and deprecated IPv4-compatible forms.
  if ((value >> 32n) === 0n) {
    return true;
  }

  // IPv4-mapped `::ffff:0:0/96`: validate the embedded IPv4 address.
  if ((value >> 32n) === 0xffffn) {
    return isBlockedIpv4Int(Number(value & 0xffffffffn));
  }

  // NAT64 `64:ff9b::/96`: validate the embedded IPv4 address.
  if ((value >> 32n) === (NAT64_WELL_KNOWN >> 32n)) {
    return isBlockedIpv4Int(Number(value & 0xffffffffn));
  }

  // Deprecated IPv4-translated `::ffff:0:0:0/96`: validate the tail too.
  if ((value >> 32n) === (IPV4_TRANSLATED >> 32n)) {
    return isBlockedIpv4Int(Number(value & 0xffffffffn));
  }

  return IPV6_BLOCKS.some(({ prefix, bits }) =>
    matchesIpv6Prefix(value, prefix, bits),
  );
}

/**
 * True for malformed addresses as well as every blocked special-use range.
 * Failing closed here keeps a malformed DNS answer from reaching a socket.
 */
export function isBlockedIp(ip: string): boolean {
  if (typeof ip !== "string") {
    return true;
  }

  const normalized = stripAddressDecorations(ip);

  if (normalized.length === 0) {
    return true;
  }

  const ipv4 = parseIpv4Int(normalized);
  if (ipv4 !== null) {
    return isBlockedIpv4Int(ipv4);
  }

  const ipv6 = parseIpv6Int(normalized);
  if (ipv6 !== null) {
    return isBlockedIpv6Int(ipv6);
  }

  return true;
}

function isBlockedHostname(hostname: string): boolean {
  if (
    hostname.length === 0 ||
    hostname.length > MAX_URL_HOST_CHARS ||
    CONTROL_OR_SPACE_PATTERN.test(hostname) ||
    hostname.includes("[") ||
    hostname.includes("]")
  ) {
    return true;
  }

  if (hostname.endsWith(".")) {
    return true;
  }

  if (BLOCKED_HOSTNAMES.includes(hostname)) {
    return true;
  }

  if (!hostname.includes(".")) {
    return true;
  }

  const labels = hostname.split(".");
  if (
    labels.some(
      (label) => label.length === 0 || label.length > 63 || !LABEL_PATTERN.test(label),
    )
  ) {
    return true;
  }

  return BLOCKED_HOST_SUFFIXES.some(
    (suffix) => hostname === suffix.slice(1) || hostname.endsWith(suffix),
  );
}

function stripIpv6Brackets(hostname: string): string {
  if (hostname.startsWith("[") && hostname.endsWith("]")) {
    return hostname.slice(1, -1);
  }

  return hostname;
}

/**
 * Validate a URL before DNS resolution. Reserved hosts, IP literals, embedded
 * credentials, non-HTTP schemes, and non-80/443 ports never reach a resolver.
 */
export function validateFetchUrl(
  rawUrl: string,
): Result<ValidatedFetchUrl, UrlFetchReason> {
  if (typeof rawUrl !== "string") {
    return { ok: false, error: "blocked_hostname" };
  }

  const parsed = parseUrlInput(rawUrl);

  if (!parsed.ok) {
    const reason: UrlFetchReason =
      parsed.error === "unsupported_scheme"
        ? "blocked_scheme"
        : "blocked_hostname";
    return { ok: false, error: reason };
  }

  const { parsed: url, hostname, hasCredentials, port } = parsed.value;

  if (hasCredentials) {
    return { ok: false, error: "blocked_hostname" };
  }

  if (port !== null && port !== 80 && port !== 443) {
    return { ok: false, error: "blocked_port" };
  }

  const unbracketed = stripIpv6Brackets(hostname);
  if (isIP(unbracketed) !== 0) {
    return {
      ok: false,
      error: isBlockedIp(unbracketed)
        ? "blocked_private_address"
        : "blocked_hostname",
    };
  }

  if (isBlockedHostname(hostname)) {
    return { ok: false, error: "blocked_hostname" };
  }

  const effectivePort: 80 | 443 =
    port === 80 || port === 443
      ? port
      : url.protocol === "https:"
        ? 443
        : 80;

  return {
    ok: true,
    value: {
      rawUrl,
      url,
      hostname,
      port: effectivePort,
    },
  };
}
