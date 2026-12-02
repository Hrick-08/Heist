const isDev = process.env.NODE_ENV !== "production";

// Next.js injects small inline scripts and styles, so 'unsafe-inline' is required
// unless a per-request nonce is wired in. Everything else is locked to same-origin.
const csp = [
  "default-src 'self'",
  // blob: = the crew's code served to the grader worker as an ES module, which
  // is why no 'unsafe-eval' is needed in production. 'wasm-unsafe-eval' is for
  // the self-hosted Pyodide / sql.js runtimes. connect-src stays same-origin:
  // the grader fetches nothing remote, and no crew code ever runs on the server.
  `script-src 'self' 'unsafe-inline' blob: 'wasm-unsafe-eval'${isDev ? " 'unsafe-eval'" : ""}`,
  "worker-src 'self' blob:",
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data: blob: https:",
  "font-src 'self' data:",
  `connect-src 'self'${isDev ? " ws: wss:" : ""}`,
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'self'",
  "frame-ancestors 'none'",
  ...(isDev ? [] : ["upgrade-insecure-requests"]),
].join("; ");

const securityHeaders = [
  { key: "Content-Security-Policy", value: csp },
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "X-Frame-Options", value: "DENY" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=(), payment=(), usb=()" },
  { key: "Cross-Origin-Opener-Policy", value: "same-origin" },
  { key: "Strict-Transport-Security", value: "max-age=63072000; includeSubDomains" },
];

/** @type {import('next').NextConfig} */
const nextConfig = {
  // Required: the pages use `export const instant` and lib/db.ts uses `io()`,
  // which only exist with Cache Components (Next 16).
  cacheComponents: true,
  partialPrefetching: true,
  // Keep the Mongo driver out of the server-component bundle: it relies on
  // native Node APIs that break when inlined on serverless hosts (Vercel).
  serverExternalPackages: ["mongodb"],
  poweredByHeader: false,
  reactStrictMode: true,
  async headers() {
    return [
      { source: "/:path*", headers: securityHeaders },
      {
        source: "/admin/:path*",
        headers: [{ key: "Cache-Control", value: "no-store" }],
      },
    ];
  },
};

export default nextConfig;
