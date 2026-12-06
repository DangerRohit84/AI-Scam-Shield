import "server-only";

import { Buffer } from "node:buffer";
import { lookup } from "node:dns/promises";
import { request as httpRequest } from "node:http";
import type { ClientRequest, IncomingMessage } from "node:http";
import { request as httpsRequest } from "node:https";
import { isIP } from "node:net";
import { checkServerIdentity as tlsCheckServerIdentity } from "node:tls";

import type {
  DnsAddress,
  DnsPort,
  HttpRequest,
  HttpResponse,
  HttpTransport,
} from "./types";

const CONNECT_TIMEOUT_MS = 4_000;

export function createNodeDnsPort(): DnsPort {
  return {
    async lookup(hostname: string): Promise<DnsAddress[]> {
      const answers = await lookup(hostname, {
        all: true,
        verbatim: true,
      });

      return answers.flatMap((answer) => {
        if (answer.family !== 4 && answer.family !== 6) {
          return [];
        }

        return [{ address: answer.address, family: answer.family }];
      });
    },
  };
}

function responseHeaders(
  headers: NodeJS.Dict<string | string[]>,
): Record<string, string> {
  const output: Record<string, string> = {};

  for (const [key, value] of Object.entries(headers)) {
    if (value === undefined) {
      continue;
    }

    output[key] = Array.isArray(value) ? value.join(", ") : value;
  }

  return output;
}

function requestOnce(input: HttpRequest): Promise<HttpResponse> {
  return new Promise<HttpResponse>((resolve, reject) => {
    let settled = false;
    let timer: ReturnType<typeof setTimeout> | undefined;
    let activeRequest: ClientRequest | undefined;

    const cleanup = (): void => {
      if (timer !== undefined) {
        clearTimeout(timer);
        timer = undefined;
      }
      input.signal.removeEventListener("abort", onAbort);
    };

    const fail = (error: Error): void => {
      if (settled) {
        return;
      }
      settled = true;
      cleanup();
      activeRequest?.destroy();
      reject(error);
    };

    const succeed = (response: HttpResponse): void => {
      if (settled) {
        return;
      }
      settled = true;
      cleanup();
      resolve(response);
    };

    const onAbort = (): void => {
      fail(new Error("aborted"));
    };

    if (input.signal.aborted) {
      fail(new Error("aborted"));
      return;
    }

    let url: URL;
    try {
      url = new URL(input.url);
    } catch {
      fail(new Error("invalid_request_url"));
      return;
    }

    if (url.protocol !== "http:" && url.protocol !== "https:") {
      fail(new Error("unsupported_scheme"));
      return;
    }

    if (isIP(input.address) === 0) {
      fail(new Error("invalid_pinned_address"));
      return;
    }

    const isHttps = url.protocol === "https:";
    const explicitPort = url.port === "" ? null : Number(url.port);
    const port = explicitPort ?? (isHttps ? 443 : 80);

    if (port !== 80 && port !== 443) {
      fail(new Error("unsupported_port"));
      return;
    }

    const defaultPort = isHttps ? 443 : 80;
    const hostHeader =
      port === defaultPort ? input.hostname : `${input.hostname}:${port}`;
    const headers: Record<string, string> = {
      ...(input.headers ?? {}),
      Host: hostHeader,
    };

    input.signal.addEventListener("abort", onAbort, { once: true });

    timer = setTimeout(() => {
      fail(new Error("timeout"));
    }, CONNECT_TIMEOUT_MS);

    const requestOptions = {
      hostname: input.address,
      port,
      path: `${url.pathname}${url.search}`,
      method: "GET" as const,
      headers,
      agent: false,
      signal: input.signal,
    };

    const onResponse = (response: IncomingMessage): void => {
      const chunks: Buffer[] = [];
      let bytesRead = 0;

      response.on("data", (chunk: Buffer | string) => {
        if (settled) {
          return;
        }

        const buffer = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk);
        bytesRead += buffer.byteLength;

        if (bytesRead > input.maxBytes) {
          response.destroy();
          fail(new Error("response_too_large"));
          return;
        }

        chunks.push(buffer);
      });

      response.on("end", () => {
        succeed({
          status: response.statusCode ?? 0,
          headers: responseHeaders(response.headers),
          body: Buffer.concat(chunks, bytesRead),
          bytesRead,
        });
      });

      response.on("error", (error: Error) => {
        fail(error);
      });

      response.on("aborted", () => {
        fail(new Error("response_aborted"));
      });
    };

    try {
      const request = isHttps
        ? httpsRequest(
            {
              ...requestOptions,
              servername: input.hostname,
              rejectUnauthorized: true,
              minVersion: "TLSv1.2",
              checkServerIdentity: (_host, certificate) =>
                tlsCheckServerIdentity(input.hostname, certificate),
            },
            onResponse,
          )
        : httpRequest(requestOptions, onResponse);

      activeRequest = request;

      request.on("error", (error: Error) => {
        fail(error);
      });

      request.end();
    } catch (error) {
      fail(error instanceof Error ? error : new Error("request_failed"));
    }
  });
}

/** Production transport: pinned numeric destination, logical Host + TLS SNI. */
export function createNodeHttpTransport(): HttpTransport {
  return {
    request: requestOnce,
  };
}
