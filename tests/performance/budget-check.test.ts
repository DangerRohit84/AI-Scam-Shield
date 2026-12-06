import { describe, expect, it } from "vitest";

import { checkBudgets } from "../../scripts/check-budgets.mjs";

const KB = 1024;

describe("performance budgets", () => {
  it("bundleAndResponseBudgetsAreChecked", () => {
    expect(
      checkBudgets({
        jsGzipBytes: 180 * KB,
        cssGzipBytes: 30 * KB,
        responseBytes: 64 * KB,
      }),
    ).toEqual({ ok: true, failures: [] });

    const over = checkBudgets({
      jsGzipBytes: 180 * KB + 1,
      cssGzipBytes: 30 * KB + 1,
      responseBytes: 64 * KB + 1,
    });
    expect(over.ok).toBe(false);
    expect(over.failures).toHaveLength(3);
    const joined = over.failures.join("\n");
    expect(joined).toMatch(/JavaScript/iu);
    expect(joined).toMatch(/CSS/iu);
    expect(joined).toMatch(/response/iu);

    expect(
      checkBudgets({ jsGzipBytes: 10 * KB, cssGzipBytes: 1 * KB }).ok,
    ).toBe(true);
  });
});
