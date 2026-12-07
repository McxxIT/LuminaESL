import type { NextConfig } from "next";

/**
 * The browser only talks to this Next app. `/api/v1/*` is proxied to the
 * Fastify backend so the httpOnly refresh cookie stays first-party: browsers
 * do not send `SameSite=Lax` cookies on cross-site fetches, and they
 * increasingly block third-party cookies outright. A direct
 * `frontend.vercel.app -> backend.vercel.app` call therefore could not refresh
 * the access token and signed users out after ~15 minutes (which also stopped
 * their class-start reminders).
 *
 * `API_PROXY_TARGET` is an optional server-only override; otherwise the
 * existing `NEXT_PUBLIC_API_URL` is reused as the proxy destination.
 */
const apiProxyTarget = (
  process.env.API_PROXY_TARGET ??
  process.env.NEXT_PUBLIC_API_URL ??
  "http://localhost:4000/api/v1"
).replace(/\/+$/, "");

// Relative targets would rewrite to themselves; skip the rule in that case.
const canProxyApi = /^https?:\/\//i.test(apiProxyTarget);

const nextConfig: NextConfig = {
  /* config options here */
  output: "standalone",
  devIndicators: false,
  experimental: {
    agentFeedback: true,
  },
  cacheComponents: true,
  partialPrefetching: true,
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
  async rewrites() {
    if (!canProxyApi) return [];
    return [
      {
        source: "/api/v1/:path*",
        destination: `${apiProxyTarget}/:path*`,
      },
    ];
  },
};

export default nextConfig;
