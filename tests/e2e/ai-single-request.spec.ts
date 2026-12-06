import { spawn, type ChildProcess } from "node:child_process";
import { createServer, type IncomingMessage, type Server } from "node:http";


import { expect, test } from "@playwright/test";

const APP_PORT = 3210;
const PROVIDER_PORT = 4010;
const APP_URL = `http://127.0.0.1:${APP_PORT}`;
const KYC_TEXT =
  "URGENT: Your bank KYC will expire today. Your account will be blocked. " +
  "Share the OTP and card CVV immediately, then confirm at " +
  "http://kyc-update.example/verify-now";

let app: ChildProcess | undefined;
let provider: Server | undefined;
let providerMode: "success" | "failure" = "success";
let providerHits = 0;
let lastSnapshotHash: string | undefined;

function readBody(request: IncomingMessage): Promise<string> {
  return new Promise((resolve, reject) => {
    const chunks: Buffer[] = [];
    request.on("data", (chunk: Buffer) => chunks.push(chunk));
    request.on("end", () => resolve(Buffer.concat(chunks).toString("utf8")));
    request.on("error", reject);
  });
}

function snapshotFromPrompt(prompt: string): {
  basedOnResultHash?: string;
  score?: number;
  level?: string;
  signals?: Array<{ id?: string }>;
} {
  const match = /<untrusted_snapshot>\s*([\s\S]*?)\s*<\/untrusted_snapshot>/u.exec(
    prompt,
  );
  if (match?.[1] === undefined) {
    return {};
  }

  try {
    return JSON.parse(match[1]) as {
      basedOnResultHash?: string;
      score?: number;
      level?: string;
      signals?: Array<{ id?: string }>;
    };
  } catch {
    return {};
  }
}

async function waitForUrl(url: string, timeoutMs = 60_000): Promise<void> {
  const deadline = Date.now() + timeoutMs;

  while (Date.now() < deadline) {
    try {
      const response = await fetch(url, { signal: AbortSignal.timeout(2_000) });
      if (response.ok) {
        return;
      }
    } catch {
      // The production server is still starting.
    }
    await new Promise((resolve) => setTimeout(resolve, 250));
  }

  throw new Error(`Timed out waiting for ${url}`);
}

test.describe.configure({ mode: "serial" });

test.beforeAll(async () => {
  provider = createServer(async (request, response) => {
    if (request.method !== "POST" || request.url !== "/v1/chat/completions") {
      response.writeHead(404).end();
      return;
    }

    providerHits += 1;
    const raw = await readBody(request);

    if (providerMode === "failure") {
      response.writeHead(500, { "content-type": "application/json" });
      response.end(JSON.stringify({ error: "fake provider failure" }));
      return;
    }

    const parsed = JSON.parse(raw) as {
      messages?: Array<{ content?: string }>;
    };
    const prompt = parsed.messages?.[1]?.content ?? "";
    const snapshot = snapshotFromPrompt(prompt);
    lastSnapshotHash = snapshot.basedOnResultHash;
    const signalId = snapshot.signals?.[0]?.id;

    const wording = {
      basedOnResultHash: snapshot.basedOnResultHash,
      score: snapshot.score,
      level: snapshot.level,
      referencedSignalIds: signalId === undefined ? [] : [signalId],
      text:
        "This message combines account pressure with a request for a one-time code, so confirm the sender through an official app before responding.",
    };

    response.writeHead(200, { "content-type": "application/json" });
    response.end(
      JSON.stringify({
        choices: [{ message: { content: JSON.stringify(wording) } }],
      }),
    );
  });

  await new Promise<void>((resolve) => {
    provider?.listen(PROVIDER_PORT, "127.0.0.1", () => resolve());
  });

  app = spawn(
    process.execPath,
    ["node_modules/next/dist/bin/next", "start", "--port", String(APP_PORT)],
    {
      cwd: process.cwd(),
      env: {
        ...process.env,
        LLM_PROVIDER: "openai-compatible",
        LLM_API_KEY: "e2e-fake-key",
        LLM_MODEL: "e2e-fake-model",
        LLM_BASE_URL: `http://127.0.0.1:${PROVIDER_PORT}/v1`,
        LLM_TIMEOUT_MS: "2000",
        LLM_DAILY_LIMIT: "20",
        LLM_MAX_SNAPSHOT_CHARS: "12000",
        RATE_LIMIT_ANALYZE_MAX: "100",
        RATE_LIMIT_AI_MAX: "20",
        SITE_URL: APP_URL,
      },
      stdio: "ignore",
    },
  );

  await waitForUrl(`${APP_URL}/api/health`);
});

test.afterAll(async () => {
  app?.kill();
  await new Promise<void>((resolve) => {
    if (provider === undefined) {
      resolve();
      return;
    }
    provider.closeAllConnections();
    provider.close(() => resolve());
  });
});

test("successful AI wording is one analyze POST and one provider attempt", async ({
  page,
}) => {
  providerMode = "success";
  providerHits = 0;
  lastSnapshotHash = undefined;

  let analyzePosts = 0;
  page.on("request", (request) => {
    if (
      request.method() === "POST" &&
      new URL(request.url()).pathname === "/api/analyze"
    ) {
      analyzePosts += 1;
    }
  });

  await page.goto(APP_URL);
  const toggle = page.getByLabel(/simplify wording with ai/i);
  await expect(toggle).toBeVisible();

  await page.getByRole("textbox", { name: /suspicious message/i }).fill(KYC_TEXT);
  await toggle.check();

  const responsePromise = page.waitForResponse(
    (response) =>
      new URL(response.url()).pathname === "/api/analyze" &&
      response.request().method() === "POST",
  );
  await page.getByRole("button", { name: "Analyze", exact: true }).click();

  const response = await responsePromise;
  expect(response.status()).toBe(200);
  const result: {
    level?: string;
    meta?: { llmRequested?: boolean; deterministicResultHash?: string };
    aiExplanation?: {
      status?: string;
      text?: string;
      basedOnResultHash?: string;
    };
  } = await response.json();

  expect(result.meta?.llmRequested).toBe(true);
  expect(result.aiExplanation?.status).toBe("used");
  expect(result.aiExplanation?.basedOnResultHash).toBe(
    result.meta?.deterministicResultHash,
  );
  expect(lastSnapshotHash).toBe(result.meta?.deterministicResultHash);
  expect(analyzePosts).toBe(1);
  expect(providerHits).toBe(1);

  await expect(
    page.getByRole("heading", { level: 3, name: "AI-assisted wording" }),
  ).toBeVisible();
  await expect(
    page.getByText(/combines account pressure with a request for a one-time code/iu),
  ).toBeVisible();
  await expect(page.getByText(/High risk|Critical risk/u)).toBeVisible();

  await page.getByRole("button", { name: "Check another item" }).click();
  await expect(
    page.getByRole("heading", { level: 2, name: "Analyze a suspicious message" }),
  ).toBeFocused();
  expect(analyzePosts).toBe(1);
  expect(providerHits).toBe(1);
});

test("provider failure falls back once and leaves the deterministic result intact", async ({
  page,
}) => {
  providerMode = "failure";
  providerHits = 0;

  let analyzePosts = 0;
  page.on("request", (request) => {
    if (
      request.method() === "POST" &&
      new URL(request.url()).pathname === "/api/analyze"
    ) {
      analyzePosts += 1;
    }
  });

  await page.goto(APP_URL);
  await page.getByRole("textbox", { name: /suspicious message/i }).fill(KYC_TEXT);
  await page.getByLabel(/simplify wording with ai/i).check();

  const responsePromise = page.waitForResponse(
    (response) =>
      new URL(response.url()).pathname === "/api/analyze" &&
      response.request().method() === "POST",
  );
  await page.getByRole("button", { name: "Analyze", exact: true }).click();

  const response = await responsePromise;
  expect(response.status()).toBe(200);
  const result: {
    level?: string;
    meta?: { llmRequested?: boolean; deterministicResultHash?: string };
    aiExplanation?: { status?: string; note?: string; basedOnResultHash?: string };
  } = await response.json();

  expect(result.meta?.llmRequested).toBe(true);
  expect(result.aiExplanation?.status).toBe("fallback");
  expect(result.aiExplanation?.note).toMatch(/deterministic assessment is unchanged/iu);
  expect(result.aiExplanation?.basedOnResultHash).toBe(
    result.meta?.deterministicResultHash,
  );
  expect(result.level).toMatch(/high|critical/u);
  expect(analyzePosts).toBe(1);
  expect(providerHits).toBe(1);

  await expect(
    page.getByRole("heading", { level: 3, name: "AI-assisted wording" }),
  ).toBeVisible();
  await expect(page.getByText(/deterministic assessment is unchanged/iu)).toBeVisible();
  await expect(page.getByText(/High risk|Critical risk/u)).toBeVisible();

  expect(analyzePosts).toBe(1);
  expect(providerHits).toBe(1);
});
