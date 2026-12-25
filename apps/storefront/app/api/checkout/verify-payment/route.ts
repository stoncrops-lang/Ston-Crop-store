import { NextRequest, NextResponse } from 'next/server';
import { verifyPaymentSchema } from '@stoncrops/shared';
import {
  getSupabaseServiceClient,
  isSameOrigin,
  verifyRazorpaySignature,
} from '@stoncrops/shared/server';
import { finalizePaidOrder, paymentMode } from '../../../../lib/orders';

const fail = (error: string, status: number) =>
  NextResponse.json({ success: false, error }, { status });

export async function POST(req: NextRequest) {
  try {
    if (!isSameOrigin(req.headers)) return fail('Invalid request', 403);

    const parsed = verifyPaymentSchema.safeParse(await req.json().catch(() => null));
    if (!parsed.success) return fail('Missing payment details', 400);
    const { orderId, razorpayOrderId, razorpayPaymentId, razorpaySignature } = parsed.data;

    const mode = paymentMode();
    if (mode === 'unavailable') return fail('Payments are not configured', 503);

    if (mode === 'live' && !verifyRazorpaySignature(razorpayOrderId, razorpayPaymentId, razorpaySignature)) {
      console.error('[Security] invalid Razorpay signature for order', orderId);
      return fail('Payment could not be verified', 400);
    }

    // The signature proves THIS Razorpay order was paid. Our order must be the one
    // linked to it, otherwise one cheap payment could unlock a more expensive order.
    const { data: order, error } = await getSupabaseServiceClient()
      .from('orders')
      .select('id, order_number')
      .eq('id', orderId)
      .eq('razorpay_order_id', razorpayOrderId)
      .maybeSingle();
    if (error) throw new Error(error.message);
    if (!order) {
      console.error('[Security] payment does not belong to order', orderId);
      return fail('Payment does not match this order', 400);
    }

    await finalizePaidOrder({ orderId, razorpayOrderId, razorpayPaymentId, razorpaySignature });
    return NextResponse.json({ success: true, orderNumber: order.order_number, orderId });
  } catch (err) {
    // The Razorpay webhook retries, so a paid order is still completed later.
    console.error('[Verify Payment API Error]', String(err));
    return fail(
      'Your payment went through, but confirmation is taking longer than usual. Please do not pay again. If you do not hear from us within an hour, email contact@stoncrops.com.',
      500
    );
  }
}
