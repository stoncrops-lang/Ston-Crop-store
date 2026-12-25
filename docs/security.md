# Security

## Who can reach what
- **Database:** only our two servers, with the service_role key. Row Level Security is on for every table, there are no public policies, and the public roles have no rights. The browser never talks to Supabase.
- **Admin API:** every endpoint is wrapped in `withAdmin` (`apps/admin/lib/session.ts`), which checks a signed, httpOnly, SameSite=Strict cookie (8 hours). New endpoints must use it too.
- **Admin login:** one owner account from environment variables, an optional 6-digit authenticator code, and 8 attempts per 15 minutes. Login is off if a setting is missing, weak or one of the old leaked passwords.

## Payments
- The price comes from the server, never from the browser.
- An order is saved and its stock held **before** payment starts. If the database is down, checkout stops and nobody is charged.
- An order is marked paid only with a valid Razorpay signature for **that** order, or a signed webhook with the exact amount. Doing it twice has no effect.
- Production never accepts simulated payments.

## Browser protection
- Content-Security-Policy with `frame-ancestors 'none'` (clickjacking), HSTS, nosniff, and an Origin check on every request that changes data.
- The policy allows inline scripts, because the store's pages are pre-built for speed. React escapes customer text, and the emails and JSON-LD are escaped separately.

## Abuse
- Limits per visitor: 8 checkouts per 10 minutes, 3 reviews per hour.
- Reviews are always held for approval. "Verified" needs a paid order number.
- Uploads: JPEG, PNG or WebP by actual content, up to 4 MB, admin only.
- CSV exports neutralise spreadsheet formulas.

## Upkeep
- Monthly: `pnpm audit --prod`, then update packages if it reports anything.
- If a key leaks, replace it at its source (Supabase, Razorpay, Resend) and in Vercel. Changing `ADMIN_SESSION_SECRET` signs everyone out.
