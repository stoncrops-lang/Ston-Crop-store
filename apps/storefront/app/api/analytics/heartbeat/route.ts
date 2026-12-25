import { NextRequest, NextResponse } from 'next/server';
import { heartbeatSchema } from '@stoncrops/shared';
import { getClientIp, getSupabaseServiceClient, isSameOrigin, memoryRateLimit } from '@stoncrops/shared/server';

const done = () => new NextResponse(null, { status: 204 });

function deviceType(userAgent: string): string {
  if (/ipad|tablet/i.test(userAgent)) return 'tablet';
  return /mobi|android|iphone/i.test(userAgent) ? 'mobile' : 'desktop';
}

export async function POST(req: NextRequest) {
  try {
    const parsed = heartbeatSchema.safeParse(await req.json());
    if (!parsed.success || !isSameOrigin(req.headers)) return done();
    if (!memoryRateLimit(`beat:${getClientIp(req.headers)}`, 30, 60)) return done();

    const { sessionId, isClosing, referrer, utmSource } = parsed.data;
    const supabase = getSupabaseServiceClient();
    if (isClosing) {
      await supabase.from('sessions').update({ is_active: false }).eq('session_token', sessionId);
    } else {
      await supabase.from('sessions').upsert(
        {
          session_token: sessionId,
          last_heartbeat: new Date().toISOString(),
          is_active: true,
          device_type: deviceType(req.headers.get('user-agent') || ''),
          ...(referrer && { referrer }),
          ...(utmSource && { utm_source: utmSource }),
        },
        { onConflict: 'session_token' }
      );
    }
  } catch {}
  return done();
}
