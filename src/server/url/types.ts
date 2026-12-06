import "server-only";

import type { Buffer } from "node:buffer";

/** One validated DNS answer. Untrusted at runtime and checked before use. */
export type DnsAddress = {
  address: string;
  family: 4 | 6;
};

/** DNS port. Implementations must not be called more than once per hop. */
export type DnsPort = {
  lookup(hostname: string): Promise<DnsAddress[]>;
};

/**
 * One HTTP request, already pinned to `address`.
 *
 * `hostname` supplies the logical Host header and SNI name, while `address` is
 * the only socket destination the transport may dial. Header values are fixed
 * by the fetcher; transports must not add cookies or authorization.
 */
export type HttpRequest = {
  url: string;
  address: string;
  hostname: string;
  signal: AbortSignal;
  maxBytes: number;
  headers?: Readonly<Record<string, string>>;
};

/** A fully buffered response. The transport enforces `maxBytes` first. */
export type HttpResponse = {
  status: number;
  headers: Record<string, string>;
  body: Buffer;
  bytesRead: number;
};

/** Injected HTTP port so tests never open a socket. */
export type HttpTransport = {
  request(input: HttpRequest): Promise<HttpResponse>;
};

/** A URL that passed syntax, host, credential, and port checks. */
export type ValidatedFetchUrl = {
  rawUrl: string;
  url: URL;
  hostname: string;
  port: 80 | 443;
};
