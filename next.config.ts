import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  images: {
    // Cloudflare Workers can't run Next.js's built-in image optimizer
    // (it needs sharp, a native Node addon unavailable in the Workers
    // runtime). Serve /public images as-is instead of via /_next/image.
    unoptimized: true,
  },
  // Audit 4 Dec 2026: the live site sent no security headers and named its
  // framework. A Content-Security-Policy is NOT set here: the partner widgets
  // (flights white label, Stay22, maps) load scripts from many hosts, so a
  // CSP needs its own test round (report-only first).
  poweredByHeader: false,
  async headers() {
    return [
      {
        source: "/:path*",
        headers: [
          { key: "Strict-Transport-Security", value: "max-age=31536000" },
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "X-Frame-Options", value: "SAMEORIGIN" },
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
          { key: "Permissions-Policy", value: "camera=(), microphone=(), payment=(), usb=()" },
        ],
      },
    ];
  },
};

export default nextConfig;
