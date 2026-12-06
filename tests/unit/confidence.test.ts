import { describe, expect, it } from "vitest";

import {
  computeConfidence,
  type ConfidenceInput,
} from "../../src/domain/analysis/confidence";

function input(overrides: Partial<ConfidenceInput>): ConfidenceInput {
  return {
    distinctFamilies: 0,
    strongSignals: 0,
    inputLength: 100,
    urlFetchStatus: "skipped",
    emailHeadersParsed: false,
    conflictingCues: false,
    urlPresent: false,
    ...overrides,
  };
}

describe("confidence", () => {
  it("confidenceFactorsAndClamp", () => {
    const base = computeConfidence(input({}));
    const short = computeConfidence(input({ inputLength: 20 }));
    expect(short.level).toBe("low");

    const oneFamily = computeConfidence(input({ distinctFamilies: 1 }));
    const threeFamilies = computeConfidence(
      input({ distinctFamilies: 3, strongSignals: 2 }),
    );
    expect(threeFamilies.level).not.toBe("low");
    expect(threeFamilies.rationale).toContain("warning categor");
    expect(threeFamilies.rationale).toContain("strong signal");

    const urlSuccess = computeConfidence(
      input({ urlPresent: true, urlFetchStatus: "success" }),
    );
    const urlFailure = computeConfidence(
      input({ urlPresent: true, urlFetchStatus: "failed" }),
    );
    const urlBlocked = computeConfidence(
      input({ urlPresent: true, urlFetchStatus: "blocked" }),
    );
    const emailParsed = computeConfidence(
      input({ emailHeadersParsed: true }),
    );
    const conflicting = computeConfidence(
      input({ conflictingCues: true }),
    );

    // The formula is monotone in the documented directions.
    expect(short.level).toBe("low");
    expect(base.level).toBe("low");
    expect(oneFamily.level).toBe("low");
    expect(threeFamilies.level).toBe("medium");
    expect(urlSuccess.level).toBe(base.level);
    expect(urlFailure.level).toBe("low");
    expect(urlBlocked.level).toBe("low");
    expect(emailParsed.level).toBe(base.level);
    expect(conflicting.level).toBe("low");

    const many = computeConfidence(
      input({
        distinctFamilies: 8,
        strongSignals: 8,
        inputLength: 500,
        urlPresent: true,
        urlFetchStatus: "success",
        emailHeadersParsed: true,
      }),
    );
    expect(["medium", "high"]).toContain(many.level);

    const floor = computeConfidence(
      input({
        inputLength: 0,
        urlPresent: true,
        urlFetchStatus: "blocked",
        conflictingCues: true,
      }),
    );
    expect(floor.level).toBe("low");

    for (const result of [
      base,
      short,
      oneFamily,
      threeFamilies,
      urlSuccess,
      urlFailure,
      urlBlocked,
      emailParsed,
      conflicting,
      many,
      floor,
    ]) {
      expect(result.rationale.length).toBeGreaterThan(0);
      expect(result.rationale.length).toBeLessThanOrEqual(240);
      expect(result.rationale.toLowerCase()).not.toContain(
        "probability of scam",
      );
      expect(result.rationale.toLowerCase()).not.toContain(
        "probability this is a scam",
      );
    }

    // High labels require strong evidence; the level never exceeds high and
    // the numeric rationale stays deterministic.
    const repeated = computeConfidence(
      input({
        distinctFamilies: 8,
        strongSignals: 8,
        inputLength: 500,
        urlPresent: true,
        urlFetchStatus: "success",
        emailHeadersParsed: true,
      }),
    );
    expect(repeated.rationale).toBe(many.rationale);
  });
});
