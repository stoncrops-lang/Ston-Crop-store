import { NextResponse } from 'next/server';
import { z } from 'zod';
import { getSupabaseServiceClient } from '@stoncrops/shared/server';
import { audit, withAdmin } from '../../../../lib/session';

const PRODUCT_ID = 'a1b2c3d4-e5f6-4a7b-8c9d-0e1f2a3b4c5d';

const createSchema = z.object({
  customerName: z.string().trim().min(2).max(60),
  rating: z.number().int().min(1).max(5),
  title: z.string().trim().max(100).optional(),
  comment: z.string().trim().min(3).max(1000),
  status: z.enum(['approved', 'pending']).default('approved'),
});
const moderateSchema = z.object({
  reviewId: z.string().uuid(),
  status: z.enum(['approved', 'rejected', 'pending']),
});

const approvedAt = (status: string) => (status === 'approved' ? new Date().toISOString() : null);

export const GET = withAdmin(async () => {
  const { data, error } = await getSupabaseServiceClient()
    .from('reviews')
    .select('*')
    .order('created_at', { ascending: false });
  if (error) throw error;
  return NextResponse.json({ reviews: data });
});

export const POST = withAdmin(async (req, session) => {
  const parsed = createSchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json({ error: 'Name (2+ characters), rating and feedback are required.' }, { status: 400 });
  }
  const { customerName, rating, title, comment, status } = parsed.data;
  const { data, error } = await getSupabaseServiceClient()
    .from('reviews')
    .insert({
      product_id: PRODUCT_ID,
      customer_name: customerName,
      rating,
      title: title || null,
      comment,
      // The "verified purchase" badge is only ever earned by a real paid order.
      is_verified_purchase: false,
      status,
      approved_at: approvedAt(status),
    })
    .select()
    .single();
  if (error) throw error;
  await audit(session, 'create_review', 'reviews', data.id);
  return NextResponse.json({ success: true, review: data });
});

export const PATCH = withAdmin(async (req, session) => {
  const parsed = moderateSchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: 'Invalid review update' }, { status: 400 });
  const { reviewId, status } = parsed.data;
  const { data, error } = await getSupabaseServiceClient()
    .from('reviews')
    .update({ status, approved_at: approvedAt(status) })
    .eq('id', reviewId)
    .select()
    .single();
  if (error) throw error;
  await audit(session, 'moderate_review', 'reviews', reviewId, { status });
  return NextResponse.json({ success: true, review: data });
});

export const DELETE = withAdmin(async (req, session) => {
  const id = z.string().uuid().safeParse(req.nextUrl.searchParams.get('id'));
  if (!id.success) return NextResponse.json({ error: 'Review ID required' }, { status: 400 });
  const { error } = await getSupabaseServiceClient().from('reviews').delete().eq('id', id.data);
  if (error) throw error;
  await audit(session, 'delete_review', 'reviews', id.data);
  return NextResponse.json({ success: true });
});
