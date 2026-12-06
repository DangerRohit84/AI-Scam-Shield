// @vitest-environment jsdom
import { render } from "@testing-library/react";
import { axe } from "vitest-axe";
import { describe, expect, it } from "vitest";

import { Button } from "../../src/components/ui/Button";
import { ExternalLink } from "../../src/components/ui/ExternalLink";
import { Field } from "../../src/components/ui/Field";
import { StatusMessage } from "../../src/components/ui/StatusMessage";
import { ResultView } from "../../src/components/result/ResultView";
import { makeUnsafeResult } from "../helpers/result-fixture";

describe("component accessibility", () => {
  it("vitestAxeHasZeroViolationsOnKeyComponents", async () => {
    const { container } = render(
      <main>
        <h1>Component check</h1>
        <Field id="email" label="Email" hint="We never send email.">
          <input type="email" />
        </Field>
        <Button>Save</Button>
        <StatusMessage tone="success">Saved.</StatusMessage>
        <ExternalLink href="https://example.com/help">Help</ExternalLink>
        <ResultView result={makeUnsafeResult()} onReset={() => undefined} />
      </main>,
    );

    // jsdom cannot rasterize canvas, so color contrast is covered by the
    // Playwright axe pass in a real browser.
    const results = await axe(container, {
      rules: { "color-contrast": { enabled: false } },
    });
    expect(results.violations).toEqual([]);
  });
});
