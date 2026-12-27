import type { NextConfig } from "next";

// Sent with every page (dashboard, stores, team app). The camera stays allowed: the team app scans parcel labels.
const securityHeaders = [
  { key: 'X-Content-Type-Options', value: 'nosniff' },
  { key: 'X-Frame-Options', value: 'SAMEORIGIN' },
  { key: 'Content-Security-Policy', value: "frame-ancestors 'self'; base-uri 'self'; object-src 'none'" },
  { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
  { key: 'Permissions-Policy', value: 'camera=(self), microphone=(), geolocation=()' },
]

const nextConfig: NextConfig = {
  typescript: { ignoreBuildErrors: true },
  poweredByHeader: false,
  async headers() {
    return [{ source: '/:path*', headers: securityHeaders }]
  },
  async redirects() {
    // The setup questionnaire is gone (27 Dec 2026). A merchant who left for YouCan / Shopify / WooCommerce from it comes
    // back here with ?store=…&status=…: the query is kept.
    return [{ source: '/onboarding', destination: '/integrations', permanent: false }]
  },
  async rewrites() {
    return [
      {
        source: '/api/:path*',
        destination: 'https://sellio-production-ccf6.up.railway.app/api/:path*',
      },
      {
        // The closed list of cities of the delivery fees (the buyer's city picker). Before the generic rule below.
        source: '/storefront-api/_cities',
        destination: 'https://sellio-production-ccf6.up.railway.app/shipping-cities',
      },
      {
        // Public store API (GET /s/<slug>, POST /s/<slug>/orders, POST /s/<slug>/shipping-quote), same origin for the store pages.
        source: '/storefront-api/:path*',
        destination: 'https://sellio-production-ccf6.up.railway.app/s/:path*',
      },
      {
        source: '/webhook/:path*',
        destination: 'https://sellio-production-ccf6.up.railway.app/webhook/:path*',
      },
    ]
  },
};

export default nextConfig;
