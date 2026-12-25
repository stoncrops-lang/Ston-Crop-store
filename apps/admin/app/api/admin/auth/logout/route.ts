import { NextRequest, NextResponse } from 'next/server';
import { isSameOrigin } from '@stoncrops/shared/server';
import { clearSessionCookie } from '../../../../../lib/session';

export async function POST(req: NextRequest) {
  if (!isSameOrigin(req.headers)) return NextResponse.json({ error: 'Invalid request' }, { status: 403 });
  const res = NextResponse.json({ success: true });
  clearSessionCookie(res);
  return res;
}
