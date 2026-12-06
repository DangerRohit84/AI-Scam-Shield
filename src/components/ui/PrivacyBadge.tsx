import Link from "next/link";

export type PrivacyBadgeProps = {
  className?: string;
};

export function PrivacyBadge({ className }: PrivacyBadgeProps) {
  return (
    <Link
      className={className === undefined ? "privacy-badge" : `privacy-badge ${className}`}
      href="/about"
    >
      No account. No stored scans.
    </Link>
  );
}
