import { describe, expect, it } from "vitest";

import { buildSiteMetadata } from "../../src/app/site-metadata";

describe("site metadata", () => {
  it("usesSiteUrlAsMetadataBaseOnlyWhenConfigured", () => {
    const configured = buildSiteMetadata("https://shield.example");

    expect(configured.metadataBase?.toString()).toBe("https://shield.example/");
    expect(configured.title).toEqual({
      default: "AI Scam Shield",
      template: "%s | AI Scam Shield",
    });
    expect(configured.description).toContain("Check a message");
    expect(buildSiteMetadata(null).metadataBase).toBeUndefined();
  });
});
