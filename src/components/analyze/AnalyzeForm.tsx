"use client";

import {
  useEffect,
  useRef,
  useState,
  type FormEvent,
} from "react";

import { AnalyzeStatus, type AnalyzePhase } from "@/components/analyze/AnalyzeStatus";
import { InputModeSelector } from "@/components/analyze/InputModeSelector";
import { Button } from "@/components/ui/Button";
import { ErrorSummary } from "@/components/ui/ErrorSummary";
import { Field } from "@/components/ui/Field";
import { MAX_TEXT_CHARS, MAX_URL_CHARS } from "@/domain/constants";
import type { FieldErrors } from "@/domain/result";
import type { AnalysisResult } from "@/domain/schemas/result";
import { postAnalyze } from "@/lib/analyze-client";
import {
  validateAnalyzeDraft,
  type AnalyzeDraftMode,
} from "@/lib/client-validation";

const TEXT_FIELDS = {
  message: {
    label: "Suspicious message",
    hint: "Paste the full message, including any sender name or link.",
  },
  email: {
    label: "Email content",
    hint: "Paste the email body and any visible header lines.",
  },
  offer: {
    label: "Offer or deal",
    hint: "Paste the offer exactly as you received it.",
  },
} as const;

const EXAMPLES: Record<
  AnalyzeDraftMode,
  { button: string; value: string }
> = {
  message: {
    button: "Use example message",
    value:
      "Hi, this is your bank. Your account is blocked. Verify now at https://secure-login.example/verify",
  },
  email: {
    button: "Use example email",
    value:
      "From: alerts@bank-support.example\nSubject: Urgent account review\n\nYour account will be closed today. Confirm your password at https://bank-check.example/login",
  },
  offer: {
    button: "Use example offer",
    value:
      "Congratulations! You won a shopping voucher. Pay a small processing fee at https://prize-claim.example/winner",
  },
  url: {
    button: "Use example website",
    value: "https://login-verify.example/account",
  },
};

const NETWORK_ERROR =
  "Could not reach the server. Check your connection and try again.";

const FIELD_IDS = {
  text: "analyze-text",
  url: "analyze-url",
  request: "analyze-form",
} as const;

export type AnalyzeFormProps = {
  aiConfigured: boolean;
};

export function AnalyzeForm({ aiConfigured }: AnalyzeFormProps) {
  const [mode, setMode] = useState<AnalyzeDraftMode>("message");
  const [text, setText] = useState("");
  const [url, setUrl] = useState("");
  const [aiExplanation, setAiExplanation] = useState(false);
  const [fieldErrors, setFieldErrors] = useState<FieldErrors>({});
  const [phase, setPhase] = useState<AnalyzePhase>("idle");
  const [errorMessage, setErrorMessage] = useState<string>();
  const [result, setResult] = useState<AnalysisResult>();
  const summaryRef = useRef<HTMLDivElement>(null);
  const headingRef = useRef<HTMLHeadingElement>(null);
  const abortRef = useRef<AbortController | null>(null);

  const hasErrors = Object.keys(fieldErrors).length > 0;
  const isSubmitting = phase === "submitting";

  useEffect(() => {
    if (hasErrors) {
      summaryRef.current?.focus();
    }
  }, [fieldErrors, hasErrors]);

  useEffect(
    () => () => {
      abortRef.current?.abort();
    },
    [],
  );

  function clearOutcome(): void {
    setFieldErrors({});
    setErrorMessage(undefined);

    if (phase === "error" || phase === "success") {
      setPhase("idle");
      setResult(undefined);
    }
  }

  function handleModeChange(nextMode: AnalyzeDraftMode): void {
    setMode(nextMode);
    clearOutcome();
  }

  function applyExample(): void {
    const example = EXAMPLES[mode];

    if (mode === "url") {
      setUrl(example.value);
      document.getElementById("analyze-url")?.focus();
    } else {
      setText(example.value);
      document.getElementById("analyze-text")?.focus();
    }

    clearOutcome();
  }

  function reset(): void {
    abortRef.current?.abort();
    abortRef.current = null;
    setMode("message");
    setText("");
    setUrl("");
    setAiExplanation(false);
    setFieldErrors({});
    setPhase("idle");
    setErrorMessage(undefined);
    setResult(undefined);
    headingRef.current?.focus();
  }

  async function runAnalysis(): Promise<void> {
    if (isSubmitting) {
      return;
    }

    const validation = validateAnalyzeDraft({
      mode,
      text,
      url,
      aiExplanation: aiConfigured && aiExplanation,
    });

    if (!validation.ok) {
      setFieldErrors(validation.error);
      setPhase("idle");
      setErrorMessage(undefined);
      setResult(undefined);
      return;
    }

    setFieldErrors({});
    setErrorMessage(undefined);
    setResult(undefined);
    setPhase("submitting");

    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;

    try {
      const outcome = await postAnalyze(validation.value, controller.signal);

      if (controller.signal.aborted) {
        return;
      }

      if (outcome.ok) {
        setResult(outcome.value);
        setPhase("success");
        return;
      }

      setErrorMessage(outcome.error.error.message || NETWORK_ERROR);
      setPhase("error");
    } catch {
      if (controller.signal.aborted) {
        return;
      }

      setErrorMessage(NETWORK_ERROR);
      setPhase("error");
    }
  }

  function handleSubmit(event: FormEvent<HTMLFormElement>): void {
    event.preventDefault();
    void runAnalysis();
  }

  const textField = mode === "url" ? TEXT_FIELDS.message : TEXT_FIELDS[mode];
  const textError = fieldErrors.text?.[0];
  const urlError = fieldErrors.url?.[0];
  const count =
    mode === "url"
      ? `${url.length.toLocaleString("en-US")} of ${MAX_URL_CHARS.toLocaleString("en-US")} characters`
      : `${text.length.toLocaleString("en-US")} of ${MAX_TEXT_CHARS.toLocaleString("en-US")} characters`;

  return (
    <section className="analyze-panel" aria-labelledby="analyze-heading">
      <h2 id="analyze-heading" ref={headingRef} tabIndex={-1}>
        Analyze a suspicious message
      </h2>
      <p className="field-hint">
        Check a message, email, offer, or website before you act. Nothing is
        saved, and AI wording is optional.
      </p>

      <InputModeSelector
        value={mode}
        onChange={handleModeChange}
        disabled={isSubmitting}
      />

      <form
        id="analyze-form"
        className="analyze-form"
        noValidate
        onSubmit={handleSubmit}
      >
        {hasErrors ? (
          <ErrorSummary
            ref={summaryRef}
            id="analyze-errors"
            errors={fieldErrors}
            fieldIds={FIELD_IDS}
          />
        ) : null}

        {mode === "url" ? (
          <Field
            id="analyze-url"
            label="Website URL"
            hint="Use the full address, including http:// or https://."
            {...(urlError === undefined ? {} : { error: urlError })}
          >
            <input
              type="url"
              inputMode="url"
              autoCapitalize="none"
              autoCorrect="off"
              spellCheck={false}
              autoComplete="off"
              maxLength={MAX_URL_CHARS}
              value={url}
              disabled={isSubmitting}
              aria-describedby="analyze-url-count"
              onChange={(event) => {
                setUrl(event.target.value);
                clearOutcome();
              }}
            />
          </Field>
        ) : (
          <Field
            id="analyze-text"
            label={textField.label}
            hint={textField.hint}
            {...(textError === undefined ? {} : { error: textError })}
          >
            <textarea
              rows={8}
              autoCapitalize="sentences"
              spellCheck
              maxLength={MAX_TEXT_CHARS}
              value={text}
              disabled={isSubmitting}
              aria-describedby="analyze-text-count"
              onChange={(event) => {
                setText(event.target.value);
                clearOutcome();
              }}
            />
          </Field>
        )}

        <p className="char-count" id={mode === "url" ? "analyze-url-count" : "analyze-text-count"}>
          {count}
        </p>

        <div className="examples">
          <span className="field-hint">Try a fictional example:</span>
          <button
            className="text-button"
            type="button"
            disabled={isSubmitting}
            onClick={applyExample}
          >
            {EXAMPLES[mode].button}
          </button>
        </div>

        {aiConfigured ? (
          <div className="checkbox-field">
            <input
              id="ai-explanation"
              type="checkbox"
              checked={aiExplanation}
              disabled={isSubmitting}
              aria-describedby="ai-explanation-hint"
              onChange={(event) => setAiExplanation(event.target.checked)}
            />
            <label htmlFor="ai-explanation">Also simplify wording with AI</label>
            <p className="field-hint" id="ai-explanation-hint">
              Sends the deterministic assessment snapshot and evidence quotes
              to the configured AI provider. Your full message, full URL, and
              input metadata are not sent.
            </p>
          </div>
        ) : null}

        <div className="form-actions">
          <Button
            type="submit"
            busy={isSubmitting}
            busyLabel="Analyzing your submission"
          >
            Analyze
          </Button>
        </div>
      </form>

      <AnalyzeStatus
        phase={phase}
        {...(errorMessage === undefined ? {} : { errorMessage })}
        {...(result === undefined ? {} : { result })}
        onRetry={() => void runAnalysis()}
        onReset={reset}
      />
    </section>
  );
}
