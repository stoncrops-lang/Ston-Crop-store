import crypto from 'crypto';
import { NextRequest, NextResponse } from 'next/server';
import { createOrderSchema, PRODUCT_NAME, PRODUCT_PRICE } from '@stoncrops/shared';
import {
  createRazorpayOrder,
  getClientIp,
  getSupabaseServiceClient,
  isSameOrigin,
  rateLimit,
} from '@stoncrops/shared/server';
import { generateOrderNumber, paymentMode } from '../../../../lib/orders';

const fail = (error: string, status: number) =>
  NextResponse.json({ success: false, error }, { status });

const UNAVAILABLE = 'Checkout is temporarily unavailable. You have not been charged. Please try again shortly.';

export async function POST(req: NextRequest) {
  try {
    if (!isSameOrigin(req.headers)) return fail('Invalid request', 403);

    const parsed = createOrderSchema.safeParse(await req.json().catch(() => null));
    if (!parsed.success) {
      return fail(parsed.error.issues[0]?.message || 'Invalid checkout details', 400);
    }

    const mode = paymentMode();
    if (mode === 'unavailable') {
      console.error('[Checkout] Razorpay keys are missing in production');
      return fail(UNAVAILABLE, 503);
    }

    // Each attempt holds stock, so cap how many one visitor can start.
    if (!(await rateLimit('checkout', getClientIp(req.headers), 8, 600))) {
      return fail('Too many checkout attempts. Please wait a few minutes and try again.', 429);
    }

    const { size, color, quantity, shippingAddress } = parsed.data;
    const orderNumber = generateOrderNumber();
    const supabase = getSupabaseServiceClient();

    // 1. Save the order and hold the stock. No saved order means no payment, ever.
    const { data: created, error: createError } = await supabase.rpc('create_pending_order', {
      p_order_number: orderNumber,
      p_order_token: crypto.randomBytes(24).toString('base64url'),
      p_size: size,
      p_color: color,
      p_quantity: quantity,
      p_unit_price: PRODUCT_PRICE,
      p_product_name: PRODUCT_NAME,
      p_shipping: shippingAddress,
    });
    if (createError || !created) {
      console.error('[Checkout] could not save order', createError?.message);
      return fail(UNAVAILABLE, 503);
    }
    if (!created.success) {
      return fail(`Sorry, size ${size} is sold out or does not have ${quantity} left.`, 409);
    }

    const orderId = created.order_id as string;
    const amount = (created.total_amount as number) * 100;

    // 2. Create the matching Razorpay order and link the two.
    try {
      const razorpayOrderId =
        mode === 'live'
          ? (
              await createRazorpayOrder({
                amountInPaise: amount,
                receipt: orderNumber,
                notes: { orderNumber, size, color, quantity: String(quantity) },
              })
            ).id
          : `order_sim_${crypto.randomUUID()}`;

      const { error: linkError } = await supabase
        .from('orders')
        .update({ razorpay_order_id: razorpayOrderId })
        .eq('id', orderId);
      if (linkError) throw new Error(linkError.message);

      return NextResponse.json({
        success: true,
        orderId,
        orderNumber,
        razorpayOrderId,
        amount,
        currency: 'INR',
        keyId: process.env.NEXT_PUBLIC_RAZORPAY_KEY_ID || process.env.RAZORPAY_KEY_ID || '',
        isTestModeMock: mode === 'simulated',
      });
    } catch (err) {
      console.error('[Checkout] payment order failed', String(err));
      await supabase.rpc('cancel_pending_order', { p_order_id: orderId });
      return fail('Could not reach the payment gateway. You have not been charged. Please try again.', 502);
    }
  } catch (err) {
    console.error('[Create Order API Error]', String(err));
    return fail(UNAVAILABLE, 500);
  }
}
