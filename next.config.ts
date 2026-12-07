import type { NextConfig } from "next";
import createNextIntlPlugin from "next-intl/plugin";

const withNextIntl = createNextIntlPlugin("./src/i18n/request.ts");

const nextConfig: NextConfig = {
  images: {
    // Allow tuned qualities for hero (LCP) vs blurred overlay copies
    qualities: [55, 75, 80, 85, 100],
  },
  async headers() {
    const adminOnly = [
      { key: "X-Robots-Tag", value: "noindex, nofollow, noarchive" },
      { key: "X-Frame-Options", value: "DENY" },
      { key: "Content-Security-Policy", value: "frame-ancestors 'none'" },
      { key: "Cache-Control", value: "no-store" },
    ];
    return [
      {
        source: "/:path*",
        headers: [
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
        ],
      },
      { source: "/admin/:path*", headers: adminOnly },
      { source: "/admin", headers: adminOnly },
      { source: "/api/admin/:path*", headers: adminOnly },
    ];
  },
  // Addresses from before the booking flows were merged keep working. Temporary redirects:
  // opening one never changes a booking, it only leads to the page where staff press Confirm.
  async redirects() {
    return [
      { source: "/reserve-v2", destination: "/reserve", permanent: false },
      { source: "/:locale(en|pt)/reserve-v2", destination: "/:locale/reserve", permanent: false },
      {
        source: "/:locale(en|pt)/confirm/:kind(v1|v2)/:token",
        destination: "/:locale/confirm/:token",
        permanent: false,
      },
      {
        source: "/api/reservations/confirm",
        has: [{ type: "query", key: "token", value: "(?<token>.+)" }],
        destination: "/en/confirm/:token",
        permanent: false,
      },
      {
        source: "/api/reservations-v2/confirm",
        has: [{ type: "query", key: "token", value: "(?<token>.+)" }],
        destination: "/en/confirm/:token",
        permanent: false,
      },
    ];
  },
};

export default withNextIntl(nextConfig);
