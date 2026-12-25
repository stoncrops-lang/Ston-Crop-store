const dev = process.env.NODE_ENV !== 'production';

// Razorpay's checkout loads its script and opens its payment window from these hosts.
const razorpay = 'https://*.razorpay.com';

const csp = [
  "default-src 'self'",
  `script-src 'self' 'unsafe-inline' https://checkout.razorpay.com https://cdn.razorpay.com${dev ? " 'unsafe-eval'" : ''}`,
  "style-src 'self' 'unsafe-inline'",
  `img-src 'self' data: blob: ${razorpay}`,
  "font-src 'self' data:",
  `connect-src 'self' ${razorpay}${dev ? ' ws:' : ''}`,
  `frame-src ${razorpay}`,
  "frame-ancestors 'none'", // clickjacking: no other site may embed the store
  "object-src 'none'",
  "base-uri 'self'",
  `form-action 'self' ${razorpay}`,
].join('; ');

/** @type {import('next').NextConfig} */
const nextConfig = {
  transpilePackages: ['@stoncrops/shared', '@stoncrops/types'],
  poweredByHeader: false,
  async headers() {
    return [
      {
        source: '/(.*)',
        headers: [
          { key: 'Content-Security-Policy', value: csp },
          { key: 'Strict-Transport-Security', value: 'max-age=63072000; includeSubDomains' },
          { key: 'X-Frame-Options', value: 'DENY' },
          { key: 'X-Content-Type-Options', value: 'nosniff' },
          { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
          { key: 'Permissions-Policy', value: 'camera=(), microphone=(), geolocation=()' },
          // allow-popups: some banks finish payment in a pop-up window
          { key: 'Cross-Origin-Opener-Policy', value: 'same-origin-allow-popups' },
        ],
      },
    ];
  },
};

export default nextConfig;
