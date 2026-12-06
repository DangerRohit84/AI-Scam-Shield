import { randomUUID } from "node:crypto";

import type { ApiError } from "../../../domain/schemas/error";
import { parseServerEnv } from "../../../server/env";
import {
  createHealthResponse,
  type HealthResponse,
} from "../../../server/health";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type HealthHandler = (request: Request) => Promise<Response>;

function noStoreHeaders(requestId: string): Headers {
  return new Headers({
    "Cache-Control": "no-store",
    "X-Request-Id": requestId,
    "X-Content-Type-Options": "nosniff",
  });
}

function methodNotAllowed(): Response {
  const requestId = randomUUID();
  const error: ApiError = {
    error: {
      code: "method_not_allowed",
      message: "Use GET for this endpoint.",
    },
    requestId,
  };
  const headers = noStoreHeaders(requestId);
  headers.set("Allow", "GET");

  return Response.json(error, { status: 405, headers });
}

/** Testable health handler: method guard plus a no-store minimal payload. */
export function createHealthHandler(
  env: Parameters<typeof createHealthResponse>[0],
  now: () => Date = () => new Date(),
): HealthHandler {
  return async (request: Request): Promise<Response> => {
    if (request.method !== "GET") {
      return methodNotAllowed();
    }

    const requestId = randomUUID();
    const body: HealthResponse = createHealthResponse(env, now());

    return Response.json(body, {
      status: 200,
      headers: noStoreHeaders(requestId),
    });
  };
}

function envForRequest(): Parameters<typeof createHealthResponse>[0] {
  return parseServerEnv(process.env);
}

export async function GET(request: Request): Promise<Response> {
  return createHealthHandler(envForRequest())(request);
}

export async function POST(): Promise<Response> {
  return methodNotAllowed();
}
