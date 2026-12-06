import type { Metadata } from "next";
import type { ReactNode } from "react";
import "./globals.css";

export const metadata: Metadata = {
  title: {
    default: "AI Scam Shield",
    template: "%s | AI Scam Shield",
  },
  description:
    "Check a message, offer, email, or link for scam signals before you act.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: ReactNode;
}>) {
  return (
    <html lang="en">
      <body>
        <header className="site-header">
          <a className="skip-link" href="#main-content">
            Skip to main content
          </a>
          <p className="site-name">AI Scam Shield</p>
          <p className="privacy-badge">No account. No stored scans.</p>
        </header>
        {children}
        <footer className="site-footer">
          <p>Educational tool, not legal or financial advice.</p>
        </footer>
      </body>
    </html>
  );
}
