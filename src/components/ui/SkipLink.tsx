import type { ReactNode } from "react";

export type SkipLinkProps = {
  href?: string;
  children?: ReactNode;
  className?: string;
};

/** Must be the first focusable element inside `<body>`. */
export function SkipLink({
  href = "#main-content",
  children = "Skip to main content",
  className,
}: SkipLinkProps) {
  return (
    <a className={className === undefined ? "skip-link" : `skip-link ${className}`} href={href}>
      {children}
    </a>
  );
}
