import { NextResponse } from 'next/server';
import { withAdmin } from '../../../../../lib/session';

export const GET = withAdmin(async (_req, session) => NextResponse.json({ user: { email: session.email } }));
