"use client";

import {
  forwardRef,
  type HTMLAttributes,
} from "react";

export type ErrorSummaryErrors = Readonly<
  Record<string, readonly string[]>
>;

export type ErrorSummaryProps = Omit<
  HTMLAttributes<HTMLDivElement>,
  "title" | "children"
> & {
  errors: ErrorSummaryErrors;
  title?: string;
  id?: string;
  /** Optional mapping from error key to the actual control id. */
  fieldIds?: Readonly<Record<string, string>>;
};

function classes(...values: Array<string | false | null | undefined>): string {
  return values.filter(Boolean).join(" ");
}

/** Focus target after a failed submit; each item links to its field. */
export const ErrorSummary = forwardRef<HTMLDivElement, ErrorSummaryProps>(
  function ErrorSummary(
    {
      errors,
      title = "Please check the form",
      id = "error-summary",
      fieldIds,
      className,
      ...rest
    },
    ref,
  ) {
    const titleId = `${id}-title`;
    const entries = Object.entries(errors).filter(
      ([, messages]) => messages.length > 0,
    );

    return (
      <div
        {...rest}
        ref={ref}
        id={id}
        role="alert"
        tabIndex={-1}
        aria-labelledby={titleId}
        className={classes("error-summary", className)}
      >
        <h2 id={titleId}>{title}</h2>
        <ul>
          {entries.map(([field, messages]) => (
            <li key={field}>
              <a href={`#${fieldIds?.[field] ?? field}`}>
                {messages.join(" ")}
              </a>
            </li>
          ))}
        </ul>
      </div>
    );
  },
);
