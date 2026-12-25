# Deployment

Follow [hosting-and-domain.md](hosting-and-domain.md). In short:

- Two Vercel projects: Root Directory `apps/storefront` and `apps/admin`. Install and build commands come from each `vercel.json`.
- Database: run `supabase/full_setup.sql` in the Supabase SQL Editor. It works on an empty project and on either older version, and is safe to repeat.
- `supabase/migrations/20261225000001_security_and_checkout.sql` is also included at the end of `full_setup.sql`. Change both together.
