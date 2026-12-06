import { expect, test } from "@playwright/test";

const SECRET_PATTERNS = [
  /LLM_API_KEY/u,
  /LLM_PROVIDER/u,
  /LLM_BASE_URL/u,
  /\bsk-[A-Za-z0-9]{8,}/u,
  /AIza[0-9A-Za-z_-]{20,}/u,
  /BEGIN (?:RSA |EC )?PRIVATE KEY/u,
];

function assertSecurityHeaders(headers: Record<string, string>): void {
  const csp = headers["content-security-policy"] ?? "";
  expect(csp).toContain("nonce-");
  expect(csp).toContain("'strict-dynamic'");
  expect(csp).toMatch(/script-src[^;]*'self'/u);
  expect(csp).not.toMatch(/script-src[^;]*'unsafe-inline'/u);
  expect(csp).not.toMatch(/script-src[^;]*'unsafe-eval'/u);
  expect(headers["x-content-type-options"]).toBe("nosniff");
  expect(headers["x-frame-options"]).toBe("DENY");
  expect(headers["referrer-policy"]).toBeTruthy();
  expect(headers["permissions-policy"]).toBeTruthy();
  expect(headers["strict-transport-security"]).toBeTruthy();
}

test("serves strict headers on the page and health endpoint", async ({
  page,
  request,
}) => {
  const pageResponse = await page.goto("/");
  expect(pageResponse?.status()).toBe(200);
  const pageHeaders = pageResponse?.headers() ?? {};
  assertSecurityHeaders(pageHeaders);

  const health = await request.get("/api/health");
  expect(health.status()).toBe(200);
  expect(health.headers()["cache-control"]).toContain("no-store");
  assertSecurityHeaders(health.headers());

  const analyze = await request.post("/api/analyze", {
    headers: { "content-type": "application/json" },
    data: {
      kind: "text",
      channel: "message",
      text: "A neutral reminder about a meeting tomorrow.",
      aiExplanation: false,
    },
  });
  expect(analyze.status()).toBe(200);
  expect(analyze.headers()["cache-control"]).toContain("no-store");
  assertSecurityHeaders(analyze.headers());
});

test("renders user URLs as text and never as anchors", async ({ page }) => {
  await page.goto("/");

  await page
    .getByRole("textbox", { name: /suspicious message/i })
    .fill(
      "URGENT: verify your account at https://secure-login.example/verify and share the OTP.",
    );
  await page.getByRole("button", { name: "Analyze", exact: true }).click();

  await expect(
    page.getByRole("heading", { level: 2, name: "Your risk assessment" }),
  ).toBeVisible({ timeout: 15_000 });
  await expect(page.getByText(/secure-login\.example/u).first()).toBeVisible();
  await expect(page.locator('a[href*="secure-login.example"]')).toHaveCount(0);
});

test("client chunks contain no provider secret names or key patterns", async ({
  page,
  request,
}) => {
  await page.goto("/");

  const sources = await page
    .locator("script[src]")
    .evaluateAll((nodes) =>
      nodes
        .map((node) => node.getAttribute("src"))
        .filter((value): value is string => value !== null),
    );

  expect(sources.length).toBeGreaterThan(0);

  for (const source of sources) {
    const response = await request.get(source);
    expect(response.status(), source).toBe(200);
    const body = await response.text();
    for (const pattern of SECRET_PATTERNS) {
      expect(body, `${source} matched ${pattern}`).not.toMatch(pattern);
    }
  }
});
