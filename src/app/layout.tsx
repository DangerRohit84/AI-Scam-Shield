import type { Metadata } from "next";
import Link from "next/link";
import type { ReactNode } from "react";

import { PrivacyBadge } from "@/components/ui/PrivacyBadge";
import { SkipLink } from "@/components/ui/SkipLink";
import "./globals.css";

// Per-request rendering is required for the nonce-based CSP: prerendered HTML
// cannot carry the request nonce, and scripts without it are blocked.
export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: {
    default: "AI Scam Shield",
    template: "%s | AI Scam Shield",
  },
  description:
    "Check a message, offer, email, or link for scam signals before you act.",
};

const NAV_ITEMS = [
  { href: "/", label: "Home" },
  { href: "/prevention", label: "Prevention" },
  { href: "/library", label: "Library" },
  { href: "/quiz", label: "Quiz" },
  { href: "/about", label: "About" },
] as const;

export default function RootLayout({
  children,
}: Readonly<{
  children: ReactNode;
}>) {
  return (
    <html lang="en">
      <body>
        <SkipLink />
        <header className="site-header">
          <Link className="site-name" href="/">
            AI Scam Shield
          </Link>
          <nav className="site-nav" aria-label="Primary">
            {NAV_ITEMS.map((item) => (
              <Link key={item.href} href={item.href}>
                {item.label}
              </Link>
            ))}
          </nav>
          <PrivacyBadge />
        </header>
        <div className="site-content">{children}</div>
        <footer className="site-footer">
          <p>Educational tool, not legal or financial advice.</p>
        </footer>
      </body>
    </html>
  );
}
