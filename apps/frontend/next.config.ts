import type { NextConfig } from 'next';

const backendInternalUrl = process.env.BACKEND_INTERNAL_URL?.trim().replace(/\/+$/, '');

const securityHeaders = [
  { key: 'X-DNS-Prefetch-Control', value: 'on' },
  { key: 'X-Frame-Options', value: 'DENY' },
  { key: 'X-Content-Type-Options', value: 'nosniff' },
  { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
  {
    key: 'Permissions-Policy',
    value: 'camera=(), microphone=(), geolocation=(), browsing-topics=()',
  },
];

const nextConfig: NextConfig = {
  reactStrictMode: true,
  poweredByHeader: false,
  compress: true,
  output: 'standalone',
  transpilePackages: ['@discord-utils/shared'],
  images: {
    formats: ['image/avif', 'image/webp'],
    remotePatterns: [
      {
        protocol: 'https',
        hostname: 'cdn.discordapp.com',
        pathname: '/**',
      },
    ],
  },
  experimental: {
    optimizePackageImports: ['lucide-react', 'iconsax-reactjs'],
    // Scale static-page build workers to available memory; otherwise Next.js
    // spawns one per CPU core and can hit V8 OOM on low-memory hosts.
    memoryBasedWorkersCount: true,
    // Quest completion requests can run for up to ~15 minutes (Play tasks).
    // Next.js proxies /api/* with a 30s timeout by default, which returns a
    // 500 ECONNRESET while the backend keeps working. Allow up to 20 minutes.
    proxyTimeout: 1_200_000,
  },
  async headers() {
    return [
      {
        source: '/(.*)',
        headers: securityHeaders,
      },
    ];
  },
  async rewrites() {
    if (!backendInternalUrl) {
      return [];
    }

    return [
      {
        source: '/api/:path*',
        destination: `${backendInternalUrl}/api/:path*`,
      },
    ];
  },
};

export default nextConfig;
