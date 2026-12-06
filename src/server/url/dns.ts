import "server-only";

import { isIP } from "node:net";

import type { Result } from "../../domain/result";
import type { UrlFetchReason } from "../../domain/schemas/result";
import { isBlockedIp } from "./ip-guard";
import type { DnsAddress, DnsPort } from "./types";

export type PinnedAddress = {
  address: DnsAddress;
  family: 4 | 6;
};

/**
 * Resolve once, validate every answer, and pin the first address.
 *
 * Rejecting a mixed answer is deliberate: if any DNS result is private or
 * malformed, the hostname is not safe to dial even when another answer looks
 * public. This closes the "public first, private second" rebinding window.
 */
export async function resolveAndPin(
  hostname: string,
  dns: DnsPort,
): Promise<Result<PinnedAddress, UrlFetchReason>> {
  let answers: DnsAddress[];

  try {
    answers = await dns.lookup(hostname);
  } catch {
    return { ok: false, error: "dns_failure" };
  }

  if (!Array.isArray(answers) || answers.length === 0) {
    return { ok: false, error: "dns_failure" };
  }

  for (const answer of answers) {
    if (typeof answer !== "object" || answer === null) {
      return { ok: false, error: "dns_failure" };
    }

    const rawAddress: unknown = answer.address;
    if (typeof rawAddress !== "string") {
      return { ok: false, error: "dns_failure" };
    }

    const address = rawAddress.trim();
    const family = isIP(address);

    if (family !== 4 && family !== 6) {
      return { ok: false, error: "dns_failure" };
    }

    if (answer.family !== family) {
      return { ok: false, error: "dns_failure" };
    }

    if (isBlockedIp(address)) {
      return { ok: false, error: "blocked_private_address" };
    }
  }

  const first = answers[0];

  if (first === undefined) {
    return { ok: false, error: "dns_failure" };
  }

  return {
    ok: true,
    value: {
      address: {
        address: first.address.trim(),
        family: first.family,
      },
      family: first.family,
    },
  };
}
