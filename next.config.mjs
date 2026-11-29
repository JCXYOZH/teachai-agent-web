import { buildContentSecurityPolicy } from './lib/security/content-security-policy.mjs';

/** @type {import('next').NextConfig} */
const nextConfig = {
  output: 'standalone',
  reactStrictMode: true,
  poweredByHeader: false,
  async headers() {
    return [
      {
        source: '/(.*)',
        headers: [
          { key: 'X-Content-Type-Options', value: 'nosniff' },
          { key: 'X-Frame-Options', value: 'DENY' },
          { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
          { key: 'Permissions-Policy', value: 'camera=(), microphone=(), geolocation=()' },
          {
            key: 'Content-Security-Policy',
            value: buildContentSecurityPolicy({
              apiBaseUrl: process.env.NEXT_PUBLIC_API_BASE_URL,
              dev: process.env.NODE_ENV === 'development',
            }),
          },
        ],
      },
    ];
  },
};

export default nextConfig;
