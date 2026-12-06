import {
  forwardRef,
  type AnchorHTMLAttributes,
} from "react";

export type ExternalLinkProps = Omit<
  AnchorHTMLAttributes<HTMLAnchorElement>,
  "href" | "target" | "rel"
> & {
  href: string;
};

/** Opens a new tab while guaranteeing safe rel and a screen-reader warning. */
export const ExternalLink = forwardRef<HTMLAnchorElement, ExternalLinkProps>(
  function ExternalLink({ children, className, href, ...rest }, ref) {
    return (
      <a
        {...rest}
        ref={ref}
        href={href}
        target="_blank"
        rel="noopener noreferrer"
        className={
          className === undefined ? "external-link" : `external-link ${className}`
        }
      >
        {children}
        <span className="sr-only"> (opens in a new tab)</span>
      </a>
    );
  },
);
