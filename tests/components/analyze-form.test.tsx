// @vitest-environment jsdom

import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import {
  afterEach,
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from "vitest";

import { AnalyzeForm } from "../../src/components/analyze/AnalyzeForm";
import { MAX_TEXT_CHARS, MAX_URL_CHARS } from "../../src/domain/constants";
import type { AnalysisResult } from "../../src/domain/schemas/result";

const VALID_RESULT: AnalysisResult = {
  schemaVersion: "1",
  engineVersion: "1.0.0",
  input: { kind: "message", characterCount: 48 },
  score: 10,
  level: "low",
  confidence: { level: "high", rationale: "Few scam signals were found." },
  headline: "No strong scam signals detected.",
  summary:
    "This message does not show strong signs of a scam, but no automated check can guarantee safety.",
  scamTypeHints: [],
  signals: [],
  tactics: [],
  actions: [
    {
      id: "action.low_caution",
      priority: 3,
      kind: "learn",
      title: "Stay cautious",
      detail: "Verify unexpected requests through an official channel.",
    },
  ],
  verificationSteps: [
    {
      id: "verify.independent",
      title: "Verify independently",
      detail: "Open the organisation's official app or website yourself.",
    },
  ],
  reportLinks: [],
  disclaimer: "Educational tool, not legal or financial advice.",
  meta: {
    durationMs: 5,
    urlFetch: { status: "skipped" },
    llmRequested: false,
    deterministicResultHash: "a".repeat(64),
  },
};

function jsonResponse(body: unknown, status = 200): Response {
  return {
    ok: status >= 200 && status < 300,
    status,
    json: async () => body,
  } as Response;
}

function deferredResponse(): {
  promise: Promise<Response>;
  reject: (reason: unknown) => void;
} {
  let reject!: (reason: unknown) => void;
  const promise = new Promise<Response>((_resolve, rejectPromise) => {
    reject = rejectPromise;
  });

  return { promise, reject };
}

beforeEach(() => {
  vi.stubGlobal("fetch", vi.fn());
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("accessible analyze form", () => {
  it("rendersNativeRadioModesAndConditionalFields", async () => {
    const user = userEvent.setup();
    render(<AnalyzeForm aiConfigured={false} />);

    const group = screen.getByRole("group", {
      name: /what are you checking/i,
    });
    expect(within(group).getAllByRole("radio")).toHaveLength(4);
    expect(screen.getByRole("radio", { name: "Message" })).toBeChecked();
    expect(
      screen.getByRole("textbox", { name: /suspicious message/i }),
    ).toBeInTheDocument();
    expect(
      screen.queryByRole("textbox", { name: /website url/i }),
    ).not.toBeInTheDocument();

    await user.click(screen.getByRole("radio", { name: "Website" }));

    const url = screen.getByRole("textbox", { name: /website url/i });
    expect(url).toHaveAttribute("type", "url");
    expect(url).toHaveAttribute("inputmode", "url");
    expect(url).toHaveAttribute("autocapitalize", "none");
    expect(url).toHaveAttribute("spellcheck", "false");
    expect(
      screen.queryByRole("textbox", { name: /suspicious message/i }),
    ).not.toBeInTheDocument();

    await user.click(screen.getByRole("radio", { name: "Email" }));
    expect(
      screen.getByRole("textbox", { name: /email content/i }),
    ).toBeInTheDocument();
  });

  it("blocksEmptyAndOversizedInputBeforeFetch", async () => {
    const user = userEvent.setup();
    const fetchMock = vi.mocked(fetch);
    render(<AnalyzeForm aiConfigured={false} />);

    await user.click(screen.getByRole("button", { name: "Analyze" }));
    expect(screen.getByRole("alert")).toHaveTextContent(/enter a message/i);
    expect(fetchMock).not.toHaveBeenCalled();

    const textarea = screen.getByRole("textbox", {
      name: /suspicious message/i,
    });
    fireEvent.change(textarea, {
      target: { value: "a".repeat(MAX_TEXT_CHARS + 1) },
    });
    await user.click(screen.getByRole("button", { name: "Analyze" }));
    expect(screen.getByRole("alert")).toHaveTextContent(/20,000/);
    expect(fetchMock).not.toHaveBeenCalled();

    await user.click(screen.getByRole("radio", { name: "Website" }));
    const url = screen.getByRole("textbox", { name: /website url/i });
    fireEvent.change(url, {
      target: {
        value: `https://example.com/${"a".repeat(MAX_URL_CHARS)}`,
      },
    });
    await user.click(screen.getByRole("button", { name: "Analyze" }));
    expect(screen.getByRole("alert")).toHaveTextContent(/2,048/);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("movesFocusToErrorSummaryAndPreservesInput", async () => {
    const user = userEvent.setup();
    render(<AnalyzeForm aiConfigured={false} />);

    const textarea = screen.getByRole("textbox", {
      name: /suspicious message/i,
    });
    const entered = `Keep this text. ${"a".repeat(MAX_TEXT_CHARS)}`;
    fireEvent.change(textarea, { target: { value: entered } });

    await user.click(screen.getByRole("button", { name: "Analyze" }));

    expect(screen.getByRole("alert")).toHaveFocus();
    expect(textarea).toHaveValue(entered);
  });

  it("showsPreSubmitAiToggleOnlyWhenConfiguredAndSendsOnePost", async () => {
    const user = userEvent.setup();
    const fetchMock = vi
      .mocked(fetch)
      .mockResolvedValue(jsonResponse(VALID_RESULT));

    const withoutAi = render(<AnalyzeForm aiConfigured={false} />);
    expect(
      screen.queryByLabelText(/simplify wording with ai/i),
    ).not.toBeInTheDocument();
    withoutAi.unmount();

    render(<AnalyzeForm aiConfigured />);
    const toggle = screen.getByLabelText(/simplify wording with ai/i);
    expect(toggle).not.toBeChecked();
    expect(
      screen.getByText(
        /deterministic assessment snapshot and evidence quotes/i,
      ),
    ).toBeInTheDocument();

    await user.click(toggle);
    expect(toggle).toBeChecked();

    const text = "Your account is blocked. Verify at https://secure.example/login";
    await user.type(
      screen.getByRole("textbox", { name: /suspicious message/i }),
      text,
    );
    await user.click(screen.getByRole("button", { name: "Analyze" }));

    await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(1));
    const [endpoint, init] = fetchMock.mock.calls[0] ?? [];
    expect(endpoint).toBe("/api/analyze");
    expect(init?.method).toBe("POST");
    expect(JSON.parse(String(init?.body))).toEqual({
      kind: "text",
      channel: "message",
      text,
      aiExplanation: true,
    });

    await screen.findByRole("heading", { name: /your risk assessment/i });
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("announcesBusyStateAndRendersRecoverableNetworkError", async () => {
    const user = userEvent.setup();
    const pending = deferredResponse();
    const fetchMock = vi.mocked(fetch).mockReturnValue(pending.promise);
    const setItem = vi.spyOn(Storage.prototype, "setItem");
    const sendBeacon = vi.fn();

    Object.defineProperty(navigator, "sendBeacon", {
      value: sendBeacon,
      configurable: true,
    });

    render(<AnalyzeForm aiConfigured={false} />);
    const text = "Please verify your account at https://secure.example/login";
    const textarea = screen.getByRole("textbox", {
      name: /suspicious message/i,
    });
    await user.type(textarea, text);
    await user.click(screen.getByRole("button", { name: "Analyze" }));

    const submit = screen.getByRole("button", { name: /analyze/i });
    expect(submit).toHaveAttribute("aria-busy", "true");
    expect(
      screen
        .getAllByRole("status")
        .some((status) => status.textContent?.match(/analyzing/i)),
    ).toBe(true);

    pending.reject(new TypeError("Failed to fetch"));

    const alert = await screen.findByRole("alert");
    expect(alert).toHaveTextContent(/could not reach the server/i);
    expect(textarea).toHaveValue(text);
    expect(screen.getByRole("button", { name: /try again/i })).toBeEnabled();
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(setItem).not.toHaveBeenCalled();
    expect(sendBeacon).not.toHaveBeenCalled();
  });

  it("exampleButtonsFillWithoutAutoSubmit", async () => {
    const user = userEvent.setup();
    const fetchMock = vi.mocked(fetch);
    render(<AnalyzeForm aiConfigured={false} />);

    await user.click(
      screen.getByRole("button", { name: /use example message/i }),
    );

    const textarea = screen.getByRole("textbox", {
      name: /suspicious message/i,
    });
    expect(textarea).not.toHaveValue("");
    expect(String((textarea as HTMLTextAreaElement).value)).toMatch(
      /\.example/u,
    );
    expect(fetchMock).not.toHaveBeenCalled();

    await user.click(screen.getByRole("radio", { name: "Website" }));
    await user.click(
      screen.getByRole("button", { name: /use example website/i }),
    );

    const url = screen.getByRole("textbox", { name: /website url/i });
    expect(String((url as HTMLInputElement).value)).toMatch(/\.example/u);
    expect(fetchMock).not.toHaveBeenCalled();
  });
});
