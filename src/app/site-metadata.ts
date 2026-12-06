import type { Metadata } from "next";

const DESCRIPTION =
  "Check a message, offer, email, or link for scam signals before you act.";

/**
 * Build the shared metadata contract. `metadataBase` is only set once a
 * deployment URL exists (`SITE_URL`); local builds must not advertise one.
 */
export function buildSiteMetadata(siteUrl: string | null): Metadata {
  return {
    ...(siteUrl === null ? {} : { metadataBase: new URL(siteUrl) }),
    title: {
      default: "AI Scam Shield",
      template: "%s | AI Scam Shield",
    },
    description: DESCRIPTION,
  };
}
