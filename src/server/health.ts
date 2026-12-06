import "server-only";

import { ENGINE_VERSION } from "../domain/constants";
import type { ServerEnv } from "./env";

export type HealthResponse = {
  status: "ok";
  engineVersion: string;
  llmConfigured: boolean;
  timestamp: string;
};

/** Minimal liveness payload. Never include config values or deployment data. */
export function createHealthResponse(
  env: ServerEnv,
  now: Date,
): HealthResponse {
  return {
    status: "ok",
    engineVersion: ENGINE_VERSION,
    llmConfigured: env.llm !== null,
    timestamp: now.toISOString(),
  };
}
