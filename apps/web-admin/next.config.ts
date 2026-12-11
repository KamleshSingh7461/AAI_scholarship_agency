import path from 'node:path';
import type { NextConfig } from 'next';

/**
 * All browser API calls go to same-origin /api/* and are proxied to the gateway, so the
 * refresh-token cookie is first-party for this app and there is no CORS in the browser.
 */
const API_GATEWAY_URL = process.env.API_GATEWAY_URL ?? 'http://localhost:8080';

/**
 * Identifies this build. Baked into the page and into /version at build time, so an open tab can tell when a newer
 * release is live (components/release-watch.tsx). A deploy may pass RELEASE (for example the git revision).
 */
const RELEASE = process.env.RELEASE || new Date().toISOString();

/**
 * Content-Security-Policy: only our own scripts run (Next.js needs inline bootstrap scripts, so 'unsafe-inline';
 * no third-party script hosts), no plugins, no framing by other sites, forms and <base> stay on trusted targets.
 * Uploads go straight to file storage and receipts may load images, so connect/img allow https:.
 */
const isDev = process.env.NODE_ENV !== 'production';
const contentSecurityPolicy = [
  "default-src 'self'",
  `script-src 'self' 'unsafe-inline'${isDev ? " 'unsafe-eval'" : ''}`,
  "style-src 'self' 'unsafe-inline'",
  `img-src 'self' data: blob: https:${isDev ? ' http:' : ''}`,
  "font-src 'self' data:",
  `connect-src 'self' https:${isDev ? ' http: ws:' : ''}`,
  "media-src 'self' https:",
  "frame-src 'self' https:",
  "frame-ancestors 'none'",
  "object-src 'none'",
  "base-uri 'self'",
  `form-action 'self' https:${isDev ? ' http:' : ''}`,
  ...(isDev ? [] : ['upgrade-insecure-requests']),
].join('; ');

const securityHeaders = [
  { key: 'Content-Security-Policy', value: contentSecurityPolicy },
  { key: 'X-Content-Type-Options', value: 'nosniff' },
  { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
  { key: 'X-Frame-Options', value: 'DENY' },
  { key: 'Permissions-Policy', value: 'camera=(), microphone=(), geolocation=()' },
];

const config: NextConfig = {
  output: 'standalone',
  outputFileTracingRoot: path.join(__dirname, '../../'),
  transpilePackages: ['@aci/web-shared'],
  poweredByHeader: false,
  env: { NEXT_PUBLIC_RELEASE: RELEASE },
  reactStrictMode: true,
  async rewrites() {
    return [{ source: '/api/:path*', destination: `${API_GATEWAY_URL}/api/:path*` }];
  },
  async headers() {
    return [{ source: '/:path*', headers: securityHeaders }];
  },
};

export default config;
