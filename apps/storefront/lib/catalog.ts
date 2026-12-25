import { FREE_SHIPPING_TEXT } from '@stoncrops/shared';
import { getSupabaseServiceClient } from '@stoncrops/shared/server';
import type { GarmentSize, Review, StockStatus } from '@stoncrops/types';

export type StockMap = Record<GarmentSize, StockStatus>;

/** Published reviews, newest first. An unreachable database shows none, never fake ones. */
export async function getApprovedReviews(): Promise<Review[]> {
  try {
    const { data, error } = await getSupabaseServiceClient()
      .from('reviews')
      .select('id, customer_name, rating, title, comment, is_verified_purchase, created_at')
      .eq('status', 'approved')
      .order('created_at', { ascending: false })
      .limit(60);
    if (error) throw new Error(error.message);
    return (data ?? []).map((r) => ({
      id: r.id,
      customerName: r.customer_name,
      rating: r.rating,
      title: r.title ?? undefined,
      comment: r.comment,
      isVerifiedPurchase: r.is_verified_purchase,
      status: 'approved' as const,
      createdAt: r.created_at,
    }));
  } catch (err) {
    console.warn('[Reviews unavailable]', String(err));
    return [];
  }
}

/** Stock per size, or null when it cannot be read. Checkout always re-checks the real count. */
export async function getStock(): Promise<StockMap | null> {
  try {
    const { data, error } = await getSupabaseServiceClient()
      .from('product_variants')
      .select('size, inventory (available_stock, low_stock_threshold)')
      .eq('is_active', true);
    if (error) throw new Error(error.message);
    const stock: StockMap = { S: 'sold_out', M: 'sold_out', L: 'sold_out' };
    for (const row of data ?? []) {
      // PostgREST returns an object for one-to-one relations and an array otherwise.
      const inv = Array.isArray(row.inventory) ? row.inventory[0] : (row.inventory as any);
      const available: number = inv?.available_stock ?? 0;
      stock[row.size as GarmentSize] =
        available <= 0 ? 'sold_out' : available <= (inv?.low_stock_threshold ?? 5) ? 'low_stock' : 'in_stock';
    }
    return stock;
  } catch (err) {
    console.warn('[Stock unavailable]', String(err));
    return null;
  }
}

/** Announcement bar text, editable in the admin panel under Settings. */
export async function getAnnouncement(): Promise<string> {
  try {
    const { data, error } = await getSupabaseServiceClient()
      .from('store_settings')
      .select('value')
      .eq('key', 'announcement_bar')
      .maybeSingle();
    if (error) throw new Error(error.message);
    if (typeof data?.value?.text === 'string' && data.value.text.trim()) return data.value.text;
  } catch (err) {
    console.warn('[Announcement unavailable]', String(err));
  }
  return `${FREE_SHIPPING_TEXT} • EMBROIDERED EDITION`;
}
