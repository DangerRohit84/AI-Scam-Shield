import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import RootLayout, { metadata } from "@/app/layout";
import HomePage from "@/app/page";

describe("accessible placeholder shell", () => {
  it("renders one main landmark, a skip link, and one h1", () => {
    const markup = renderToStaticMarkup(
      <RootLayout>
        <HomePage />
      </RootLayout>,
    );

    expect(markup).toContain('lang="en"');
    expect(markup).toContain('href="#main-content"');
    expect(markup).toContain('id="main-content"');
    expect(markup).toContain("Skip to main content");
    expect(markup).toContain("Private by design");
    expect(markup).toContain(
      "Educational tool, not legal or financial advice.",
    );
    expect(markup.match(/<h1/g)).toHaveLength(1);
  });

  it("declares metadata without claiming a deployment URL", () => {
    expect(metadata.title).toEqual({
      default: "AI Scam Shield",
      template: "%s | AI Scam Shield",
    });
    expect(metadata.description).toMatch(/scam signals/i);
  });
});
