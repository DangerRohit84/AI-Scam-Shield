// @vitest-environment jsdom

import { createRef } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { cleanup, render, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";

import RootLayout from "../../src/app/layout";
import { Button } from "../../src/components/ui/Button";
import { ErrorSummary } from "../../src/components/ui/ErrorSummary";
import { ExternalLink } from "../../src/components/ui/ExternalLink";
import { Field } from "../../src/components/ui/Field";
import { PrivacyBadge } from "../../src/components/ui/PrivacyBadge";
import { StatusMessage } from "../../src/components/ui/StatusMessage";

afterEach(cleanup);

describe("accessible shell and semantic primitives", () => {
  it("shellHasSkipLinkHeaderMainFooterAndOneH1", () => {
    const markup = renderToStaticMarkup(
      <RootLayout>
        <main id="main-content" tabIndex={-1}>
          <h1>Check a message before you act.</h1>
        </main>
      </RootLayout>,
    );
    const dom = new DOMParser().parseFromString(markup, "text/html");
    const body = dom.body;
    const first = body.firstElementChild;
    const skip = dom.querySelector(".skip-link");
    const header = dom.querySelector("header");
    const nav = dom.querySelector('nav[aria-label="Primary"]');
    const footer = dom.querySelector("footer");

    expect(first?.tagName).toBe("A");
    expect(first?.className).toContain("skip-link");
    expect(skip?.getAttribute("href")).toBe("#main-content");
    expect(skip?.textContent).toBe("Skip to main content");
    expect(header?.contains(skip)).toBe(false);
    expect(dom.querySelector("main#main-content")).not.toBeNull();
    expect(dom.querySelectorAll("h1")).toHaveLength(1);
    expect(footer?.textContent).toContain(
      "Educational tool, not legal or financial advice.",
    );

    expect(nav).not.toBeNull();
    if (nav === null) {
      throw new Error("Primary navigation is missing");
    }

    expect(
      Array.from(nav.querySelectorAll("a")).map((link) =>
        link.getAttribute("href"),
      ),
    ).toEqual(["/", "/prevention", "/library", "/quiz", "/about"]);
  });

  it("fieldAndErrorSummaryAreSemanticallyLinked", () => {
    const summaryRef = createRef<HTMLDivElement>();

    render(
      <>
        <Field
          id="message"
          label="Message"
          hint="Paste the suspicious message."
          error="Enter a message."
        >
          <textarea defaultValue="Suspicious text" />
        </Field>
        <ErrorSummary
          ref={summaryRef}
          errors={{ message: ["Enter a message."] }}
        />
      </>,
    );

    const textarea = screen.getByLabelText("Message");
    expect(textarea.tagName).toBe("TEXTAREA");
    expect(textarea).toHaveAttribute(
      "aria-describedby",
      "message-hint message-error",
    );
    expect(textarea).toHaveAttribute("aria-invalid", "true");

    const summary = screen.getByRole("alert");
    expect(summary).toHaveAttribute("tabindex", "-1");
    const link = within(summary).getByRole("link", {
      name: "Enter a message.",
    });
    expect(link).toHaveAttribute("href", "#message");

    summaryRef.current?.focus();
    expect(summary).toHaveFocus();
  });

  it("buttonAndStatusExposeBusyAndFocusStates", () => {
    render(
      <>
        <Button busy busyLabel="Analyzing your message">
          Analyze
        </Button>
        <StatusMessage tone="info" busy>
          Analyzing your message.
        </StatusMessage>
        <StatusMessage tone="error">
          Could not reach the server. Try again.
        </StatusMessage>
      </>,
    );

    const button = screen.getByRole("button");
    expect(button).toHaveAttribute("aria-busy", "true");
    expect(button).toHaveAttribute("aria-disabled", "true");
    expect(button).not.toBeDisabled();
    expect(button).toHaveTextContent("Analyzing your message");

    button.focus();
    expect(button).toHaveFocus();

    const statuses = screen.getAllByRole("status");
    expect(statuses.some((status) => status.textContent?.includes("Analyzing"))).toBe(
      true,
    );
    const alert = screen.getByRole("alert");
    expect(alert).toHaveTextContent("Could not reach the server. Try again.");
    expect(alert).toHaveAttribute("aria-live", "assertive");
  });

  it("externalLinkWarnsAndUsesSafeRel", () => {
    render(
      <ExternalLink href="https://example.com/report">Report it</ExternalLink>,
    );

    const link = screen.getByRole("link", {
      name: /Report it \(opens in a new tab\)/,
    });
    expect(link).toHaveAttribute("href", "https://example.com/report");
    expect(link).toHaveAttribute("target", "_blank");
    expect(link).toHaveAttribute("rel", "noopener noreferrer");
    expect(link).toHaveTextContent("opens in a new tab");
  });

  it("privacyBadgeStatesNoAccountNoStoredScans", () => {
    render(<PrivacyBadge />);

    const link = screen.getByRole("link", {
      name: "No account. No stored scans.",
    });
    expect(link).toHaveAttribute("href", "/about");
    expect(link).toHaveTextContent("No account. No stored scans.");
  });
});
