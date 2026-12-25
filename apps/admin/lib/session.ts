import { NextRequest, NextResponse } from 'next/server';
import { getSupabaseServiceClient, isSameOrigin, signToken, verifyToken } from '@stoncrops/shared/server';

const SESSION_HOURS = 8;
const PRODUCTION = process.env.NODE_ENV === 'production';

// The __Host- prefix makes browsers refuse this cookie unless it is Secure and
// set by exactly this domain, so another subdomain cannot plant one.
export const SESSION_COOKIE = PRODUCTION ? '__Host-sc_admin' : 'sc_admin';

export interface AdminSession {
  email: string;
  exp: number;
}

// Passwords that were published in this project's public Git history.
const LEAKED_PASSWORDS = ['StoncropsAdmin2026!', 'admin123', 'stoncrops2026'];

export interface AdminConfig {
  email: string;
  password: string;
  sessionSecret: string;
  totpSecret: string | null;
}

/** Returns null (login disabled) unless every setting is present and strong. */
export function getAdminConfig(): AdminConfig | null {
  const email = (process.env.OWNER_EMAIL || '').trim().toLowerCase();
  const password = process.env.ADMIN_PASSWORD || '';
  const sessionSecret = process.env.ADMIN_SESSION_SECRET || '';

  const problems = [
    !email && 'OWNER_EMAIL is not set',
    password.length < 14 && 'ADMIN_PASSWORD must be at least 14 characters',
    LEAKED_PASSWORDS.includes(password) && 'ADMIN_PASSWORD is an old leaked password',
    sessionSecret.length < 32 && 'ADMIN_SESSION_SECRET must be at least 32 characters',
  ].filter(Boolean);
  if (problems.length > 0) {
    console.error(`[Admin login disabled] ${problems.join('; ')}. Run: node scripts/generate-secrets.mjs`);
    return null;
  }
  return { email, password, sessionSecret, totpSecret: process.env.ADMIN_TOTP_SECRET || null };
}

export function setSessionCookie(res: NextResponse, config: AdminConfig): void {
  const maxAge = SESSION_HOURS * 3600;
  const token = signToken({ email: config.email, exp: Date.now() + maxAge * 1000 }, config.sessionSecret);
  res.cookies.set(SESSION_COOKIE, token, {
    httpOnly: true, // page scripts can never read it
    secure: PRODUCTION,
    sameSite: 'strict', // never sent from another website
    path: '/',
    maxAge,
  });
}

export function clearSessionCookie(res: NextResponse): void {
  res.cookies.set(SESSION_COOKIE, '', { httpOnly: true, secure: PRODUCTION, sameSite: 'strict', path: '/', maxAge: 0 });
}

export function getSession(req: NextRequest): AdminSession | null {
  const config = getAdminConfig();
  if (!config) return null;
  const session = verifyToken<AdminSession>(req.cookies.get(SESSION_COOKIE)?.value, config.sessionSecret);
  // Changing OWNER_EMAIL ends every existing session.
  return session?.email === config.email ? session : null;
}

/**
 * Every admin endpoint must be wrapped in this. The check lives in the endpoint
 * itself, not only in routing middleware, which has been bypassable in the past.
 */
export function withAdmin(handler: (req: NextRequest, session: AdminSession) => Promise<NextResponse>) {
  return async (req: NextRequest): Promise<NextResponse> => {
    const session = getSession(req);
    if (!session) return NextResponse.json({ error: 'Please sign in' }, { status: 401 });
    if (req.method !== 'GET' && !isSameOrigin(req.headers)) {
      return NextResponse.json({ error: 'Invalid request' }, { status: 403 });
    }
    try {
      const res = await handler(req, session);
      res.headers.set('Cache-Control', 'no-store');
      return res;
    } catch (err) {
      // Full detail goes to the server log; the browser gets a generic message.
      console.error(`[Admin API] ${req.method} ${req.nextUrl.pathname}`, err);
      return NextResponse.json({ error: 'Something went wrong. Please try again.' }, { status: 500 });
    }
  };
}

export async function audit(
  session: { email: string },
  action: string,
  entityType: string,
  entityId: string,
  newValues?: Record<string, unknown>
): Promise<void> {
  const { error } = await getSupabaseServiceClient().from('audit_logs').insert({
    admin_email: session.email,
    action,
    entity_type: entityType,
    entity_id: entityId,
    new_values: newValues ?? null,
  });
  if (error) console.error('[Audit log failed]', action, error.message);
}
