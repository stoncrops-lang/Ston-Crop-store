# Moving the store and admin to Railway

Vercel keeps running until step 6, so the site stays online while you set this up.
Your database, Razorpay account and webhook address do not change.

**Cost:** the Hobby plan is $5/month and includes $5 of usage. Anything above that is charged extra.

## 1. Sign up

1. Go to railway.com and sign in with the GitHub account that owns the store repository.
2. Choose the **Hobby** plan. The free trial stops after 30 days and allows only one custom domain.

## 2. Add the project

1. New Project → **Deploy from GitHub repo** → `Ston-Crop-store`. Both sites are built from this one repository.
2. Railway finds several packages. Keep **storefront** and **admin**. Remove **shared** and **types** if they are listed.
3. **Do not deploy yet.** The settings in step 4 must be in place first, because some are built into the site.

## 3. Check each service

Open the service → Settings:

| Setting | storefront | admin |
|---|---|---|
| Root Directory | leave empty | leave empty |
| Build Command | `pnpm --filter @stoncrops/storefront build` | `pnpm --filter @stoncrops/admin build` |
| Start Command | `pnpm --filter @stoncrops/storefront start` | `pnpm --filter @stoncrops/admin start` |
| Watch Paths | `/apps/storefront/**` and `/packages/**` | `/apps/admin/**` and `/packages/**` |
| Healthcheck Path | `/` | `/login` |
| Region | Southeast Asia (Singapore) | Southeast Asia (Singapore) |
| Serverless | off | on (saves money; the first page after a break opens slowly) |

- Without `/packages/**`, some updates would not reach the live site.
- Leave **CDN Caching** off. It has made all visitors look like one person, which would block real customers at checkout.
- Do not add a TCP proxy to either service.

## 4. Add the settings

Service → Variables → Raw Editor. Use the same values as in Vercel.

| Variable | storefront | admin |
|---|:---:|:---:|
| `NEXT_PUBLIC_SUPABASE_URL` | yes | yes |
| `SUPABASE_SERVICE_ROLE_KEY` | yes | yes |
| `OWNER_EMAIL` | yes | yes |
| `NEXT_PUBLIC_RAZORPAY_KEY_ID`, `RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET` | yes | |
| `RAZORPAY_WEBHOOK_SECRET` | yes | |
| `ADMIN_PASSWORD`, `ADMIN_SESSION_SECRET`, `ADMIN_TOTP_SECRET` | | yes |
| `NEXT_PUBLIC_SUPABASE_STORAGE_BUCKET` = `product-images` | | yes |
| `NEXT_TELEMETRY_DISABLED` = `1` | yes | yes |

If you use them: `RESEND_API_KEY`, `EMAIL_FROM`, the WhatsApp settings and `GOOGLE_SITE_VERIFICATION` go in storefront.
Do not add `PORT`; Railway sets it.

## 5. Deploy and test

1. Click **Deploy** and wait until both services are green.
2. In each service: Settings → Networking → **Generate Domain**. You get an address ending in `.up.railway.app`.
3. Open both. Check that the store loads and that you can log in to the admin.
4. Check the login limit: from a private window, enter a wrong password 9 times. The 9th try must say
   "Too many attempts". Then try once on your phone with Wi-Fi off. It must say "Incorrect email or password",
   which proves visitors are counted separately. Login from your own connection works again after 15 minutes.

Do not go on until all of this works.

## 6. Move the domain

**In Railway** (service → Settings → Networking → Custom Domain):
- storefront: add `stoncrops.com` and `www.stoncrops.com`
- admin: add `admin.stoncrops.com`

Railway shows a **CNAME** and a **TXT** record for each. You need both; without the TXT record the site shows a 404.

**In Spaceship** (Advanced DNS → `stoncrops.com` → DNS records):
1. Add all the TXT records first.
2. Delete the A record on `@` (`216.198.79.1`) and the old `www` CNAME. Both point to Vercel.
3. Add the CNAME records Railway shows, with the hosts `@`, `www` and `admin`.

Spaceship says it treats a CNAME on `@` as an ALIAS record, which Railway needs for a main domain. If it refuses
the record, stop and put the A record `216.198.79.1` back. The store then keeps running on Vercel.

HTTPS usually starts within an hour. The store itself sends `www` visitors to `stoncrops.com`.

## 7. Final check

- [ ] `https://stoncrops.com` opens with a padlock, and `www` goes to it
- [ ] `https://admin.stoncrops.com` opens and login works
- [ ] A Razorpay **test** order shows as Paid in the admin
- [ ] Razorpay → Webhooks shows the delivery to `https://stoncrops.com/api/webhooks/razorpay` as successful

When all four are done, delete the two Vercel projects so that no second copy of the store or admin stays online.
In Railway, set a usage limit (Workspace → Usage) so a busy month cannot surprise you.
