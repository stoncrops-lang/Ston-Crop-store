# Going live: hosting and your Spaceship domain

> **Using Railway instead of Vercel?** Follow [railway-setup.md](railway-setup.md) for hosting and DNS.
> The database, Razorpay, Google and email steps below stay the same.

| Part | Where | Address |
|---|---|---|
| Store | Vercel (project 1, folder `apps/storefront`) | `https://stoncrops.com` |
| Admin | Vercel (project 2, folder `apps/admin`) | `https://admin.stoncrops.com` |
| Database | Supabase | private, used only by the two apps |
| Domain | Spaceship | you keep it there; no transfer needed |

**Cost:** Vercel's free plan is for non-commercial use only, so a shop needs **Pro** ($20/month).
Supabase's free plan pauses a project after a week without activity. A paused database means no
orders, so use **Pro** ($25/month) once you sell for real. Check current prices on both sites.

Do the steps in this order.

## 1. Make the code private

On GitHub, for **both** repositories: Settings → General → Danger Zone → Change visibility → Private.
Old admin passwords are in the public history. The new code refuses them, but the code should not be public.

## 2. Database (Supabase)

1. Open your project at supabase.com. If it is paused, restore it. If it is gone, create a new one (region: Mumbai).
2. SQL Editor → New query → paste all of `supabase/full_setup.sql` → Run. It is safe to run again later.
3. Project Settings → API: copy the **Project URL** and the **service_role / secret key**.
   The secret key opens everything. Put it only in Vercel, never in a chat, email or GitHub.

## 3. Admin secrets

```powershell
node scripts/generate-secrets.mjs
```

Save the output in a password manager. Add the TOTP key to Google Authenticator or a similar app
("enter a setup key"). Admin login stays switched off until these are set.

## 4. Vercel settings

In each project: Settings → Environment Variables (Production). Redeploy after any change.

| Variable | Store | Admin |
|---|:---:|:---:|
| `NEXT_PUBLIC_SUPABASE_URL` | yes | yes |
| `SUPABASE_SERVICE_ROLE_KEY` | yes | yes |
| `NEXT_PUBLIC_SUPABASE_STORAGE_BUCKET` = `product-images` | | yes |
| `NEXT_PUBLIC_RAZORPAY_KEY_ID`, `RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET` | yes | |
| `RAZORPAY_WEBHOOK_SECRET` | yes | |
| `OWNER_EMAIL` | yes | yes |
| `ADMIN_PASSWORD`, `ADMIN_SESSION_SECRET`, `ADMIN_TOTP_SECRET` | | yes |
| `RESEND_API_KEY`, `EMAIL_FROM` | yes | |
| `WHATSAPP_API_TOKEN`, `WHATSAPP_PHONE_NUMBER_ID`, `OWNER_WHATSAPP_NUMBER` | yes | |
| `GOOGLE_SITE_VERIFICATION` (step 7) | optional | |

The Root Directory must be `apps/storefront` for the store and `apps/admin` for the admin.

## 5. Connect the Spaceship domain

**In Vercel first**
1. Store project → Settings → Domains → add `stoncrops.com` and `www.stoncrops.com`. Make `www` redirect to `stoncrops.com`.
2. Admin project → Settings → Domains → add `admin.stoncrops.com`.
3. Vercel now shows the exact record for each name. **Those values win over the table below.**

**Then in Spaceship:** Advanced DNS → choose `stoncrops.com` → DNS records → Custom records → Add.

| Type | Host | Value |
|---|---|---|
| A | `@` | the IP Vercel shows (generally `76.76.21.21`) |
| CNAME | `www` | the address the store project shows |
| CNAME | `admin` | the address the admin project shows |

- **Delete the existing A records on `@`.** On 25 December 2026 they pointed to `54.149.79.189` and
  `34.216.117.25`, which is not Vercel. If they stay, some visitors will not reach your store.
- Leave MX and TXT records alone: they are for email.
- Keep the Spaceship nameservers as they are.

Vercel shows "Valid Configuration" when it works, usually within minutes, sometimes up to a day. It adds HTTPS by itself.

## 6. Razorpay

1. Dashboard → Webhooks → Add: `https://stoncrops.com/api/webhooks/razorpay`
2. Events: `payment.captured` and `payment.failed`.
3. Make up a long random secret, enter it there and as `RAZORPAY_WEBHOOK_SECRET` in Vercel.
4. Place an order with **test** keys. Check that it shows as Paid in the admin.
5. Switch to **live** keys and create the webhook again in live mode. Buy one item yourself, then refund it.

## 7. Google

1. search.google.com/search-console → Add property → Domain → `stoncrops.com`. Add the TXT record it gives you in Spaceship.
2. Sitemaps → submit `https://stoncrops.com/sitemap.xml`.
3. URL inspection → `https://stoncrops.com` → Request indexing.

## 8. Email

`contact@stoncrops.com` and `orders@stoncrops.com` are printed on the site, so the mailboxes must exist.
Order emails are sent through Resend, which needs its own DNS records for the domain (Resend → Domains → Add).

## Final check

- [ ] `https://stoncrops.com` opens with a padlock, and `www` redirects to it
- [ ] The old admin password no longer works; the new one asks for a 6-digit code
- [ ] A test order appears in the admin with the right name, address, colour and size
- [ ] The order email arrives
- [ ] Stock is correct in Admin → Inventory
