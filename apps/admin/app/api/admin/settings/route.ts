import { NextResponse } from 'next/server';
import { z } from 'zod';
import { getSupabaseServiceClient } from '@stoncrops/shared/server';
import { audit, withAdmin } from '../../../../lib/session';

const settingSchema = z.object({
  key: z.enum(['announcement_bar', 'hero_content', 'contact_info']),
  value: z.record(z.string().max(50), z.union([z.string().max(500), z.boolean(), z.number()])),
});

export const GET = withAdmin(async () => {
  const { data, error } = await getSupabaseServiceClient().from('store_settings').select('*');
  if (error) throw error;
  return NextResponse.json({ settings: data });
});

export const PATCH = withAdmin(async (req, session) => {
  const parsed = settingSchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: 'Invalid setting' }, { status: 400 });
  const { key, value } = parsed.data;

  const { error } = await getSupabaseServiceClient()
    .from('store_settings')
    .upsert({ key, value, updated_at: new Date().toISOString() }, { onConflict: 'key' });
  if (error) throw error;
  await audit(session, 'update_setting', 'store_settings', key, value);
  return NextResponse.json({ success: true });
});
