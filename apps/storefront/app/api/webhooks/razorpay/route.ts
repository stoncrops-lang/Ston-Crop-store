import { NextRequest, NextResponse } from 'next/server';
import { getSupabaseServiceClient, verifyRazorpayWebhookSignature } from '@stoncrops/shared/server';
import { finalizePaidOrder } from '../../../../lib/orders';

export async function POST(req: NextRequest) {
  // Without the secret a request cannot be trusted, so refuse rather than accept it.
  if (!process.env.RAZORPAY_WEBHOOK_SECRET) {
    console.error('[Webhook] RAZORPAY_WEBHOOK_SECRET is not set');
    return NextResponse.json({ error: 'Webhook not configured' }, { status: 503 });
  }

  const rawBody = await req.text();
  const signature = req.headers.get('x-razorpay-signature');
  if (!signature || !verifyRazorpayWebhookSignature(rawBody, signature)) {
    console.error('[Security] webhook signature rejected');
    return NextResponse.json({ error: 'Invalid webhook signature' }, { status: 400 });
  }

  try {
    const event = JSON.parse(rawBody);
    const payment = event.payload?.payment?.entity;
    const razorpayOrderId: string | undefined = payment?.order_id;
    if (!razorpayOrderId || !['payment.captured', 'payment.failed'].includes(event.event)) {
      return NextResponse.json({ received: true });
    }

    const supabase = getSupabaseServiceClient();
    const { data: order, error } = await supabase
      .from('orders')
      .select('id, total_amount')
      .eq('razorpay_order_id', razorpayOrderId)
      .maybeSingle();
    if (error) throw new Error(error.message); // 500 makes Razorpay retry
    if (!order) {
      console.warn('[Webhook] no order for', razorpayOrderId);
      return NextResponse.json({ received: true });
    }

    if (event.event === 'payment.captured') {
      if (payment.currency !== 'INR' || payment.amount !== order.total_amount * 100) {
        console.error('[Security] captured amount does not match order', order.id);
        return NextResponse.json({ received: true });
      }
      await finalizePaidOrder({
        orderId: order.id,
        razorpayOrderId,
        razorpayPaymentId: payment.id,
        method: payment.method,
      });
    } else {
      // A failed first attempt can arrive after a successful retry: never downgrade a paid order.
      const { error: updateError } = await supabase
        .from('orders')
        .update({
          payment_status: 'failed',
          notes: `Payment failed: ${String(payment.error_description || 'Unknown error').slice(0, 300)}`,
        })
        .eq('id', order.id)
        .eq('payment_status', 'pending');
      if (updateError) throw new Error(updateError.message);
    }

    return NextResponse.json({ received: true });
  } catch (err) {
    console.error('[Razorpay Webhook Exception]', String(err));
    return NextResponse.json({ error: 'Webhook processing error' }, { status: 500 });
  }
}
