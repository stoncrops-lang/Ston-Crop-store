import { NextResponse } from 'next/server';
import { getSupabaseServiceClient } from '@stoncrops/shared/server';
import { withAdmin } from '../../../../lib/session';

export const GET = withAdmin(async () => {
  const { data, error } = await getSupabaseServiceClient()
    .from('customers')
    .select('id, full_name, phone, email, total_orders, total_spent, created_at')
    .order('created_at', { ascending: false });
  if (error) throw error;
  return NextResponse.json({ customers: data });
});
