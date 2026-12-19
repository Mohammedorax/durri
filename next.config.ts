import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  output: "standalone",
  /* صفحة الهبوط التعريفية بمسار نظيف */
  async rewrites() {
    return [{ source: "/landing", destination: "/landing.html" }];
  },
  /* أخطاء الأنواع تُسقط البناء — لا إخفاء لها في الإنتاج (tsc نظيف في CI المحلي) */
  typescript: {
    ignoreBuildErrors: false,
  },
  reactStrictMode: false,
  /* ترويسات الحماية على كل الاستجابات (OWASP secure headers baseline) */
  async headers() {
    return [
      {
        source: "/:path*",
        headers: [
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "X-Frame-Options", value: "DENY" },
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
          { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=()" },
          {
            key: "Content-Security-Policy",
            value: [
              "default-src 'self'",
              "script-src 'self' 'unsafe-inline'",
              "style-src 'self' 'unsafe-inline'",
              "img-src 'self' data: blob:",
              "font-src 'self'",
              "connect-src 'self'",
              "frame-ancestors 'none'",
              "base-uri 'self'",
              "form-action 'self'",
            ].join("; "),
          },
          ...(process.env.NODE_ENV === "production"
            ? [{ key: "Strict-Transport-Security", value: "max-age=63072000; includeSubDomains" }]
            : []),
        ],
      },
    ];
  },
};

export default nextConfig;
