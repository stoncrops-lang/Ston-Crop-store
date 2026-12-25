import { NextResponse } from 'next/server';
import { updateOrderStatusSchema } from '@stoncrops/shared';
import { getSupabaseServiceClient } from '@stoncrops/shared/server';
import { audit, withAdmin } from '../../../../lib/session';

/** Quote for CSV, and stop Excel from running customer text such as "=HYPERLINK(...)". */
function csvCell(value: unknown): string {
  let text = String(value ?? '');
  if (/^[=+\-@\t\r]/.test(text)) text = `'${text}`;
  return `"${text.replace(/"/g, '""')}"`;
}

export const GET = withAdmin(async (req, session) => {
  const { searchParams } = req.nextUrl;
  const status = searchParams.get('status');
  // Only characters found in order and payment ids: anything else could change the query.
  const search = (searchParams.get('search') || '').replace(/[^A-Za-z0-9_-]/g, '').slice(0, 50);

  let query = getSupabaseServiceClient()
    .from('orders')
    .select('*, order_items (*)')
    .order('created_at', { ascending: false });
  if (status && status !== 'all') query = query.eq('status', status);
  if (search) query = query.or(`order_number.ilike.%${search}%,razorpay_payment_id.ilike.%${search}%`);

  const { data: orders, error } = await query;
  if (error) throw error;

  if (searchParams.get('export') === 'csv') {
    const header = [
      'Order Number', 'Date', 'Customer Name', 'Phone', 'Email', 'Colour', 'Size', 'Qty',
      'Total Amount', 'Payment Status', 'Fulfillment Status', 'Address', 'City', 'State', 'PIN Code',
    ];
    const rows = orders.map((o) => {
      const addr = o.shipping_address || {};
      const item = o.order_items?.[0] || {};
      return [
        o.order_number, new Date(o.created_at).toISOString(), addr.fullName, addr.phone, addr.email,
        item.color, item.size, item.quantity, o.total_amount, o.payment_status, o.status,
        [addr.houseBuilding, addr.streetAddress, addr.areaLocality].filter(Boolean).join(', '),
        addr.city, addr.state, addr.pincode,
      ];
    });
    await audit(session, 'export_orders_csv', 'orders', 'all', { rows: rows.length });
    const csv = [header, ...rows].map((r) => r.map(csvCell).join(',')).join('\r\n');
    return new NextResponse('\uFEFF' + csv, {
      headers: {
        'Content-Type': 'text/csv; charset=utf-8',
        'Content-Disposition': `attachment; filename="stoncrops-orders-${new Date().toISOString().slice(0, 10)}.csv"`,
      },
    });
  }

  return NextResponse.json({ orders });
});

export const PATCH = withAdmin(async (req, session) => {
  const parsed = updateOrderStatusSchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: 'Invalid order update' }, { status: 400 });
  const { orderId, status, notes } = parsed.data;
  const update = {
    updated_at: new Date().toISOString(),
    ...(status && { status }),
    ...(notes !== undefined && { notes }),
  };

  const { data, error } = await getSupabaseServiceClient()
    .from('orders')
    .update(update)
    .eq('id', orderId)
    .select()
    .single();
  if (error) throw error;
  await audit(session, 'update_order_status', 'orders', orderId, update);
  return NextResponse.json({ success: true, order: data });
});
