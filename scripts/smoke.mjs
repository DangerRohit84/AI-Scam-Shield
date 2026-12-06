#!/usr/bin/env node

const TIMEOUT_MS = 15_000;
const KYC_TEXT =
  "URGENT: Your bank KYC will expire today. Your account will be blocked. " +
  "Share the OTP sent to your phone and confirm at " +
  "https://kyc-update.example/verify-now";

function fail(message) {
  process.stderr.write(`SMOKE FAIL: ${message}\n`);
  process.exitCode = 1;
}

function pass(message) {
  process.stdout.write(`SMOKE PASS: ${message}\n`);
}

function usage() {
  process.stderr.write(
    "Usage: node scripts/smoke.mjs <base-url> [--ai]\n" +
      "Set SMOKE_ALLOW_AI=1 only after explicit deployment approval.\n",
  );
  process.exitCode = 2;
}

const [baseArg, ...flags] = process.argv.slice(2);

if (baseArg === undefined || baseArg.startsWith("-")) {
  usage();
  process.exit();
}

let base;
try {
  base = new URL(baseArg);
} catch {
  usage();
  process.exit();
}

if (base.protocol !== "https:" && base.protocol !== "http:") {
  usage();
  process.exit();
}

const baseUrl = base.href.replace(/\/+$/u, "");
const wantAi = flags.includes("--ai");
const knownFlags = new Set(["--ai"]);

for (const flag of flags) {
  if (!knownFlags.has(flag)) {
    fail(`unknown flag ${flag}`);
    process.exit();
  }
}

if (wantAi && process.env.SMOKE_ALLOW_AI !== "1") {
  fail(
    "AI smoke requires explicit deployment approval; set SMOKE_ALLOW_AI=1 and pass --ai.",
  );
  process.exit();
}

let requests = 0;

async function request(path, init = {}) {
  requests += 1;
  const response = await fetch(`${baseUrl}${path}`, {
    ...init,
    redirect: "manual",
    signal: AbortSignal.timeout(TIMEOUT_MS),
    headers: {
      accept: "application/json",
      ...(init.headers ?? {}),
    },
  });
  return response;
}

function assert(condition, message) {
  if (!condition) {
    throw new Error(message);
  }
}

function assertNoStore(response, label) {
  const value = response.headers.get("cache-control") ?? "";
  assert(value.toLowerCase().includes("no-store"), `${label} missing no-store`);
}

function assertSecurityHeaders(response, label) {
  const csp = response.headers.get("content-security-policy") ?? "";
  assert(csp.includes("nonce-"), `${label} CSP missing nonce`);
  assert(
    csp.includes("'strict-dynamic'"),
    `${label} CSP missing strict-dynamic`,
  );
  const scriptSrc = csp
    .split(";")
    .map((part) => part.trim())
    .find((part) => part.startsWith("script-src"));
  assert(scriptSrc !== undefined, `${label} CSP missing script-src`);
  assert(
    !scriptSrc.includes("'unsafe-inline'"),
    `${label} CSP allows script unsafe-inline`,
  );
  assert(
    (response.headers.get("x-content-type-options") ?? "") === "nosniff",
    `${label} missing nosniff`,
  );
  assert(
    (response.headers.get("x-frame-options") ?? "").toUpperCase() === "DENY",
    `${label} missing frame denial`,
  );
  assert(
    response.headers.get("referrer-policy") !== null,
    `${label} missing referrer policy`,
  );
  assert(
    response.headers.get("permissions-policy") !== null,
    `${label} missing permissions policy`,
  );
  if (base.protocol === "https:") {
    assert(
      response.headers.get("strict-transport-security") !== null,
      `${label} missing HSTS on HTTPS`,
    );
  }

  return csp;
}

async function json(response, label) {
  const contentType = response.headers.get("content-type") ?? "";
  assert(contentType.includes("application/json"), `${label} returned non-JSON`);
  return response.json();
}

try {
  const healthResponse = await request("/api/health");
  assert(healthResponse.status === 200, `health status ${healthResponse.status}`);
  assertNoStore(healthResponse, "health");
  assertSecurityHeaders(healthResponse, "health");
  const health = await json(healthResponse, "health");
  assert(health.status === "ok", "health status body is not ok");
  assert(typeof health.engineVersion === "string", "health missing engineVersion");
  assert(typeof health.llmConfigured === "boolean", "health missing llmConfigured");
  assert(typeof health.timestamp === "string", "health missing timestamp");
  pass("health contract and headers");

  const homeResponse = await request("/");
  assert(homeResponse.status === 200, `homepage status ${homeResponse.status}`);
  assertSecurityHeaders(homeResponse, "homepage");
  const home = await homeResponse.text();
  assert(home.includes("AI Scam Shield"), "homepage missing product name");
  assert(
    home.includes("Check a message, offer, email, or link before you act."),
    "homepage missing primary heading",
  );
  pass("homepage and headers");

  const textResponse = await request("/api/analyze", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({
      kind: "text",
      channel: "message",
      text: KYC_TEXT,
      aiExplanation: false,
    }),
  });
  assert(textResponse.status === 200, `text analyze status ${textResponse.status}`);
  assertNoStore(textResponse, "text analyze");
  assertSecurityHeaders(textResponse, "text analyze");
  const textResult = await json(textResponse, "text analyze");
  assert(typeof textResult.level === "string", "text result missing level");
  assert(Array.isArray(textResult.signals), "text result missing signals");
  assert(textResult.signals.length > 0, "text result returned no signals");
  assert(Array.isArray(textResult.actions), "text result missing actions");
  assert(Array.isArray(textResult.verificationSteps), "text result missing verification");
  assert(textResult.meta?.llmRequested === false, "text result unexpectedly requested AI");
  assert(
    /^[0-9a-f]{64}$/u.test(textResult.meta?.deterministicResultHash ?? ""),
    "text result missing deterministic hash",
  );
  pass("text analyze result");

  const blockedResponse = await request("/api/analyze", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({
      kind: "url",
      url: "http://127.0.0.1/",
      aiExplanation: false,
    }),
  });
  assert(blockedResponse.status === 200, `blocked URL status ${blockedResponse.status}`);
  assertNoStore(blockedResponse, "blocked URL");
  const blockedResult = await json(blockedResponse, "blocked URL");
  assert(
    blockedResult.meta?.urlFetch?.status === "blocked",
    "private URL was not reported blocked",
  );
  assert(
    Array.isArray(blockedResult.verificationSteps) &&
      blockedResult.verificationSteps.length > 0,
    "blocked URL result is incomplete",
  );
  pass("blocked private URL degrades safely");

  if (wantAi) {
    const beforeAi = requests;
    const aiResponse = await request("/api/analyze", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        kind: "text",
        channel: "message",
        text: KYC_TEXT,
        aiExplanation: true,
      }),
    });
    assert(aiResponse.status === 200, `AI analyze status ${aiResponse.status}`);
    const aiResult = await json(aiResponse, "AI analyze");
    assert(aiResult.meta?.llmRequested === true, "AI request was not requested");
    assert(
      aiResult.aiExplanation?.status === "used" ||
        aiResult.aiExplanation?.status === "fallback",
      "AI result missing used/fallback status",
    );
    assert(
      aiResult.aiExplanation?.basedOnResultHash ===
        aiResult.meta?.deterministicResultHash,
      "AI wording hash does not match deterministic hash",
    );
    assert(requests - beforeAi === 1, "AI smoke made more than one request");
    pass("single approved AI-enabled request");
  } else {
    process.stdout.write(
      "SMOKE SKIP: AI-enabled request not run (requires approval and --ai).\n",
    );
  }

  if (process.exitCode === undefined || process.exitCode === 0) {
    process.stdout.write("SMOKE COMPLETE\n");
  }
} catch (error) {
  fail(error instanceof Error ? error.message : String(error));
}
