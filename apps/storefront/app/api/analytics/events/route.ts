import { NextRequest, NextResponse } from 'next/server';
import { analyticsEventSchema } from '@stoncrops/shared';
import { getClientIp, getSupabaseServiceClient, isSameOrigin, memoryRateLimit } from '@stoncrops/shared/server';

// Analytics must never disturb a shopper, so every outcome is a quiet 204.
const done = () => new NextResponse(null, { status: 204 });

export async function POST(req: NextRequest) {
  try {
    const parsed = analyticsEventSchema.safeParse(await req.json());
    if (!parsed.success || !isSameOrigin(req.headers)) return done();
    if (!memoryRateLimit(`event:${getClientIp(req.headers)}`, 60, 60)) return done();

    const { sessionId, eventType, pagePath, metadata } = parsed.data;
    await getSupabaseServiceClient().from('analytics_events').insert({
      session_id: sessionId,
      event_type: eventType,
      page_path: pagePath || '/',
      metadata: metadata || {},
    });
  } catch {}
  return done();
}
