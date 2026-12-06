"use client";

import {
  forwardRef,
  type ButtonHTMLAttributes,
  type MouseEvent,
  type ReactNode,
} from "react";

export type ButtonProps = ButtonHTMLAttributes<HTMLButtonElement> & {
  /** Keeps the button focusable while announcing work in progress. */
  busy?: boolean;
  busyLabel?: ReactNode;
};

function classes(...values: Array<string | false | null | undefined>): string {
  return values.filter(Boolean).join(" ");
}

export const Button = forwardRef<HTMLButtonElement, ButtonProps>(
  function Button(
    {
      busy = false,
      busyLabel = "Working",
      children,
      className,
      onClick,
      type = "button",
      ...rest
    },
    ref,
  ) {
    const handleClick = (event: MouseEvent<HTMLButtonElement>): void => {
      if (busy) {
        event.preventDefault();
        return;
      }

      onClick?.(event);
    };

    return (
      <button
        {...rest}
        ref={ref}
        type={type}
        className={classes("button", className)}
        aria-busy={busy || undefined}
        aria-disabled={busy || undefined}
        data-busy={busy ? "true" : undefined}
        onClick={handleClick}
      >
        {children}
        {busy ? (
          <span className="sr-only" role="status">
            {busyLabel}
          </span>
        ) : null}
      </button>
    );
  },
);
