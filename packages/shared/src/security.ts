import crypto from 'crypto';
import { isIP } from 'net';
import { getSupabaseServiceClient } from './supabase';

export function escapeHtml(value: unknown): string {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

/** Constant-time comparison. Hashing first hides the length of the secret. */
export function safeEqual(a: string, b: string): boolean {
  const ha = crypto.createHash('sha256').update(a, 'utf8').digest();
  const hb = crypto.createHash('sha256').update(b, 'utf8').digest();
  return crypto.timingSafeEqual(ha, hb);
}

// ---------------------------------------------------------------------------
// Signed session tokens
// ---------------------------------------------------------------------------

export function signToken(payload: Record<string, unknown>, secret: string): string {
  const body = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
  const mac = crypto.createHmac('sha256', secret).update(body).digest('base64url');
  return `${body}.${mac}`;
}

export function verifyToken<T extends { exp: number }>(
  token: string | undefined,
  secret: string
): T | null {
  if (!token) return null;
  const parts = token.split('.');
  if (parts.length !== 2) return null;
  const expected = crypto.createHmac('sha256', secret).update(parts[0]).digest('base64url');
  if (!safeEqual(parts[1], expected)) return null;
  try {
    const payload = JSON.parse(Buffer.from(parts[0], 'base64url').toString('utf8')) as T;
    return typeof payload.exp === 'number' && payload.exp > Date.now() ? payload : null;
  } catch {
    return null;
  }
}

// ---------------------------------------------------------------------------
// TOTP (RFC 6238) - works with Google Authenticator, Authy, 1Password
// ---------------------------------------------------------------------------

function base32Decode(input: string): Buffer {
  const alphabet = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';
  let bits = '';
  for (const ch of input.toUpperCase().replace(/[\s=]/g, '')) {
    const index = alphabet.indexOf(ch);
    if (index === -1) throw new Error('ADMIN_TOTP_SECRET is not valid base32');
    bits += index.toString(2).padStart(5, '0');
  }
  const bytes = bits.match(/.{8}/g) ?? [];
  return Buffer.from(bytes.map((b) => parseInt(b, 2)));
}

export function totpCode(secret: string, step: number): string {
  const counter = Buffer.alloc(8);
  counter.writeBigUInt64BE(BigInt(step));
  const hmac = crypto.createHmac('sha1', base32Decode(secret)).update(counter).digest();
  const offset = hmac[hmac.length - 1] & 0x0f;
  return String((hmac.readUInt32BE(offset) & 0x7fffffff) % 1_000_000).padStart(6, '0');
}

/** Accepts the current 30-second code and one step either side for clock drift. */
export function verifyTotp(secret: string, code: string, now = Date.now()): boolean {
  if (!/^\d{6}$/.test(code)) return false;
  const step = Math.floor(now / 30_000);
  return [step - 1, step, step + 1].some((s) => safeEqual(totpCode(secret, s), code));
}

// ---------------------------------------------------------------------------
// Request helpers
// ---------------------------------------------------------------------------

/**
 * Visitor address for rate limits. Vercel and Railway both set X-Real-IP at their edge.
 * If a visitor's own copy ever gets through as well, the host's value is the last one.
 */
export function getClientIp(headers: Headers): string {
  const value = headers.get('x-real-ip') || headers.get('x-forwarded-for') || '';
  const ip = value.split(',').pop()!.trim();
  return isIP(ip) ? ip : 'unknown';
}

/** CSRF check: a browser always sends Origin on cross-site POST/PATCH/DELETE. */
export function isSameOrigin(headers: Headers): boolean {
  const origin = headers.get('origin');
  const host = headers.get('x-forwarded-host') || headers.get('host');
  if (!origin || !host) return false;
  try {
    return new URL(origin).host === host;
  } catch {
    return false;
  }
}

// ---------------------------------------------------------------------------
// Rate limiting
// ---------------------------------------------------------------------------

const memory = new Map<string, { count: number; resetAt: number }>();

/** Per-server-instance limiter. Cheap, used for analytics and as a fallback. */
export function memoryRateLimit(key: string, max: number, windowSeconds: number): boolean {
  const now = Date.now();
  if (memory.size > 10_000) {
    memory.forEach((v, k) => v.resetAt <= now && memory.delete(k));
    if (memory.size > 10_000) memory.clear();
  }
  const entry = memory.get(key);
  if (!entry || entry.resetAt <= now) {
    memory.set(key, { count: 1, resetAt: now + windowSeconds * 1000 });
    return true;
  }
  entry.count += 1;
  return entry.count <= max;
}

/**
 * Limiter shared by every server instance through Postgres. The key is hashed
 * so no raw IP address is stored. Returns true when the request is allowed.
 */
export async function rateLimit(
  scope: string,
  id: string,
  max: number,
  windowSeconds: number
): Promise<boolean> {
  const key = `${scope}:${crypto.createHash('sha256').update(id).digest('hex').slice(0, 32)}`;
  if (!memoryRateLimit(key, max, windowSeconds)) return false;
  try {
    const { data, error } = await getSupabaseServiceClient().rpc('check_rate_limit', {
      p_key: key,
      p_max: max,
      p_window_seconds: windowSeconds,
    });
    if (error) throw new Error(error.message);
    return data !== false;
  } catch (err) {
    console.warn('[Rate limit] shared store unavailable, using per-instance limit:', String(err));
    return true;
  }
}
