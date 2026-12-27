import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { getClientIp, isSameOrigin, rateLimit, safeEqual, verifyTotp } from '@stoncrops/shared/server';
import { audit, getAdminConfig, setSessionCookie } from '../../../../../lib/session';

const loginSchema = z.object({
  email: z.string().trim().toLowerCase().max(200),
  password: z.string().min(1).max(200),
  mfaCode: z.string().trim().max(10).optional(),
});

const fail = (error: string, status: number, extra = {}) =>
  NextResponse.json({ success: false, error, ...extra }, { status });

export async function POST(req: NextRequest) {
  try {
    if (!isSameOrigin(req.headers)) return fail('Invalid request', 403);
    const config = getAdminConfig();
    if (!config) return fail('Admin login is not configured. Check the server settings.', 503);

    const parsed = loginSchema.safeParse(await req.json().catch(() => null));
    if (!parsed.success) return fail('Email and password are required', 400);
    const { email, password, mfaCode } = parsed.data;

    if (!(await rateLimit('admin-login', getClientIp(req.headers), 8, 900))) {
      return fail('Too many attempts. Please wait 15 minutes.', 429);
    }

    // Always check both, and never say which one was wrong.
    const emailOk = safeEqual(email, config.email);
    const passwordOk = safeEqual(password, config.password);
    if (!emailOk || !passwordOk) return fail('Incorrect email or password', 401);

    if (config.totpSecret) {
      if (!mfaCode) return fail('Enter the 6-digit code from your authenticator app', 401, { requireMfa: true });
      // One limit for everyone: changing IP address must not buy more guesses at the code.
      // Only someone who already has the password gets here, so strangers cannot lock you out.
      if (!(await rateLimit('admin-login-code', 'all', 8, 900))) {
        return fail('Too many attempts. Please wait 15 minutes.', 429);
      }
      if (!verifyTotp(config.totpSecret, mfaCode)) return fail('Incorrect code', 401, { requireMfa: true });
    }

    const res = NextResponse.json({ success: true, user: { email: config.email } });
    setSessionCookie(res, config);
    await audit({ email: config.email }, 'login', 'admin', config.email).catch(() => {});
    return res;
  } catch (err) {
    console.error('[Admin Login Error]', String(err));
    return fail('Could not sign in. Please try again.', 500);
  }
}
