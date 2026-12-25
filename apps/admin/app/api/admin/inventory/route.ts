import { NextResponse } from 'next/server';
import { updateInventorySchema } from '@stoncrops/shared';
import { getSupabaseServiceClient } from '@stoncrops/shared/server';
import { audit, withAdmin } from '../../../../lib/session';

export const GET = withAdmin(async () => {
  const { data, error } = await getSupabaseServiceClient()
    .from('product_variants')
    .select('id, size, sku, inventory (available_stock, reserved_stock, sold_stock, low_stock_threshold)');
  if (error) throw error;

  const order = ['S', 'M', 'L'];
  const inventory = data
    .map((v) => {
      // PostgREST returns an object for one-to-one relations and an array otherwise.
      const inv = Array.isArray(v.inventory) ? v.inventory[0] : (v.inventory as any);
      const available = inv?.available_stock ?? 0;
      const reserved = inv?.reserved_stock ?? 0;
      const sold = inv?.sold_stock ?? 0;
      return {
        variantId: v.id,
        size: v.size as string,
        sku: v.sku,
        available,
        reserved,
        sold,
        totalStock: available + reserved + sold,
        lowStockThreshold: inv?.low_stock_threshold ?? 5,
      };
    })
    .sort((a, b) => order.indexOf(a.size) - order.indexOf(b.size));
  return NextResponse.json({ inventory });
});

export const PATCH = withAdmin(async (req, session) => {
  const parsed = updateInventorySchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json({ error: parsed.error.issues[0]?.message || 'Invalid stock update' }, { status: 400 });
  }
  const { variantId, availableStock, lowStockThreshold } = parsed.data;
  const update = {
    available_stock: availableStock,
    updated_at: new Date().toISOString(),
    ...(lowStockThreshold !== undefined && { low_stock_threshold: lowStockThreshold }),
  };

  const { data, error } = await getSupabaseServiceClient()
    .from('inventory')
    .update(update)
    .eq('variant_id', variantId)
    .select()
    .single();
  if (error) throw error;
  await audit(session, 'update_inventory', 'inventory', variantId, update);
  return NextResponse.json({ success: true, inventory: data });
});
