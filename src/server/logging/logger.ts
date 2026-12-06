import "server-only";

import type { LogLevel } from "../env";
import { sanitizeLogContext } from "./redact";

export type LogFields = Record<string, unknown>;

export type Logger = {
  debug(event: string, fields?: LogFields): void;
  info(event: string, fields?: LogFields): void;
  warn(event: string, fields?: LogFields): void;
  error(event: string, fields?: LogFields): void;
};

type LogSink = Pick<Console, "log" | "warn" | "error">;

const LEVEL_WEIGHT: Record<LogLevel, number> = {
  debug: 10,
  info: 20,
  warn: 30,
  error: 40,
};

const CONTROL_CHARS = /[\u0000-\u001f\u007f-\u009f]/gu;
const MAX_EVENT_CHARS = 80;
const MAX_FIELD_KEY_CHARS = 64;
const MAX_STRING_CHARS = 200;

function safeString(value: string): string {
  const normalized = value.replace(CONTROL_CHARS, " ").trim();
  return normalized.length <= MAX_STRING_CHARS
    ? normalized
    : `${normalized.slice(0, MAX_STRING_CHARS - 3)}...`;
}

function safeFields(fields: LogFields | undefined): Record<string, unknown> {
  const output: Record<string, unknown> = {};
  const sanitized = sanitizeLogContext(fields ?? {});

  for (const [key, value] of Object.entries(sanitized)) {
    if (value === undefined) {
      continue;
    }

    const safeKey = key.replace(CONTROL_CHARS, "").slice(0, MAX_FIELD_KEY_CHARS);
    if (safeKey.length === 0) {
      continue;
    }

    if (typeof value === "string") {
      output[safeKey] = safeString(value);
    } else if (typeof value === "number") {
      output[safeKey] = Number.isFinite(value) ? value : null;
    } else if (typeof value === "boolean" || value === null) {
      output[safeKey] = value;
    }
  }

  return output;
}

/** Structured JSON logger. Callers must pass metadata, never raw inputs. */
export function createJsonLogger(
  level: LogLevel,
  sink: LogSink = console,
): Logger {
  const threshold = LEVEL_WEIGHT[level];

  const write = (
    eventLevel: LogLevel,
    event: string,
    fields?: LogFields,
  ): void => {
    if (LEVEL_WEIGHT[eventLevel] < threshold) {
      return;
    }

    const record = {
      level: eventLevel,
      event: safeString(event).slice(0, MAX_EVENT_CHARS),
      ...safeFields(fields),
    };
    const line = JSON.stringify(record);

    if (eventLevel === "error") {
      sink.error(line);
    } else if (eventLevel === "warn") {
      sink.warn(line);
    } else {
      sink.log(line);
    }
  };

  return {
    debug: (event, fields) => write("debug", event, fields),
    info: (event, fields) => write("info", event, fields),
    warn: (event, fields) => write("warn", event, fields),
    error: (event, fields) => write("error", event, fields),
  };
}
