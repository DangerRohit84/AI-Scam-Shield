"use client";

import {
  forwardRef,
  type HTMLAttributes,
  type ReactNode,
} from "react";

export type StatusTone = "info" | "success" | "error";

export type StatusMessageProps = HTMLAttributes<HTMLParagraphElement> & {
  tone?: StatusTone;
  busy?: boolean;
  children: ReactNode;
};

function classes(...values: Array<string | false | null | undefined>): string {
  return values.filter(Boolean).join(" ");
}

export const StatusMessage = forwardRef<
  HTMLParagraphElement,
  StatusMessageProps
>(function StatusMessage(
  { tone = "info", busy = false, children, className, ...rest },
  ref,
) {
  const isError = tone === "error";

  return (
    <p
      {...rest}
      ref={ref}
      role={isError ? "alert" : "status"}
      aria-live={isError ? "assertive" : "polite"}
      aria-atomic="true"
      aria-busy={busy || undefined}
      className={classes("status-message", `status-${tone}`, className)}
    >
      {children}
    </p>
  );
});
