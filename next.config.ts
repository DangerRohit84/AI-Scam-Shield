import type { NextConfig } from "next";

import { baselineSecurityHeaders } from "./src/server/security/headers";

const baseSecurityHeaders = baselineSecurityHeaders(
  process.env.NODE_ENV === "production",
);

const nextConfig: NextConfig = {
  reactStrictMode: true,
  poweredByHeader: false,
  async headers() {
    return [
      {
        source: "/:path*",
        headers: Object.entries(baseSecurityHeaders).map(([key, value]) => ({
          key,
          value,
        })),
      },
    ];
  },
};

export default nextConfig;
