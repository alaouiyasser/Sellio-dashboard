import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  typescript: { ignoreBuildErrors: true },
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
