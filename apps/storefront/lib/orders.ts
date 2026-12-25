import crypto from 'crypto';
import { after } from 'next/server';
import { PRODUCT_COLORS, PRODUCT_NAME } from '@stoncrops/shared';
import {
  getSupabaseServiceClient,
  sendCustomerOrderConfirmation,
  sendOwnerOrderAlert,
  sendOwnerWhatsAppNotification,
} from '@stoncrops/shared/server';
import type { GarmentColor } from '@stoncrops/types';

/**
 * Simulated payments exist only for local development. A production build can
 * never accept an order without a real, verified Razorpay payment.
 */
export function paymentMode(): 'live' | 'simulated' | 'unavailable' {
  const configured =
    Boolean(process.env.RAZORPAY_KEY_ID || process.env.NEXT_PUBLIC_RAZORPAY_KEY_ID) &&
    Boolean(process.env.RAZORPAY_KEY_SECRET);
  if (configured) return 'live';
  return process.env.NODE_ENV === 'production' ? 'unavailable' : 'simulated';
}

/** Order numbers double as proof of purchase for reviews, so they must not be guessable. */
export function generateOrderNumber(): string {
  const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; // no 0/O or 1/I
  return 'SC-' + Array.from(crypto.randomBytes(8), (b) => alphabet[b % 32]).join('');
}

/**
 * Marks an order as paid. Safe to call from both the browser callback and the
 * Razorpay webhook: the database lets only one of them through, and only that
 * one sends notifications. Throws if the database did not confirm the change.
 */
export async function finalizePaidOrder(params: {
  orderId: string;
  razorpayOrderId: string;
  razorpayPaymentId: string;
  razorpaySignature?: string;
  method?: string;
}): Promise<void> {
  const supabase = getSupabaseServiceClient();
  const { data, error } = await supabase.rpc('commit_order_stock', {
    p_order_id: params.orderId,
    p_razorpay_payment_id: params.razorpayPaymentId,
  });
  if (error || !data?.success) {
    throw new Error(`Could not mark order ${params.orderId} paid: ${error?.message || 'not found'}`);
  }
  if (!data.newly_paid) return;

  // after() keeps the serverless function alive until this work finishes.
  after(async () => {
    try {
      await recordAndNotify(params);
    } catch (err) {
      console.error('[Post-payment work failed]', params.orderId, err);
    }
  });
}

async function recordAndNotify(params: Parameters<typeof finalizePaidOrder>[0]) {
  const supabase = getSupabaseServiceClient();
  const { data: order } = await supabase
    .from('orders')
    .select('*, order_items (*)')
    .eq('id', params.orderId)
    .single();
  if (!order) return;

  const { error: txError } = await supabase.from('payment_transactions').insert({
    order_id: params.orderId,
    razorpay_order_id: params.razorpayOrderId,
    razorpay_payment_id: params.razorpayPaymentId,
    razorpay_signature: params.razorpaySignature ?? null,
    amount: order.total_amount,
    currency: 'INR',
    status: 'captured',
    payment_method: params.method ?? null,
  });
  if (txError) console.error('[Payment transaction log failed]', txError.message);

  const address = order.shipping_address;
  const item = order.order_items?.[0];
  if (!item) return;

  const summary = {
    orderNumber: order.order_number as string,
    customerName: address.fullName as string,
    productName: PRODUCT_NAME,
    color: PRODUCT_COLORS[item.color as GarmentColor]?.label ?? 'Not recorded',
    size: item.size as string,
    quantity: item.quantity as number,
    totalAmount: order.total_amount as number,
  };

  const [whatsapp, customerEmail, ownerEmail] = await Promise.all([
    sendOwnerWhatsAppNotification({
      ...summary,
      customerPhone: address.phone,
      paymentStatus: 'captured',
      city: address.city,
      state: address.state,
    }),
    sendCustomerOrderConfirmation({ ...summary, toEmail: address.email, shippingAddress: address }),
    sendOwnerOrderAlert({ ...summary, customerPhone: address.phone, customerEmail: address.email }),
  ]);

  const log = (type: 'whatsapp' | 'email', recipient: string, kind: string, r: { success: boolean; error?: string }) => ({
    order_id: params.orderId,
    type,
    recipient,
    payload: { orderNumber: summary.orderNumber, kind },
    status: r.success ? 'sent' : 'failed',
    error_message: r.error ?? null,
  });
  const { error: logError } = await supabase.from('notifications').insert([
    log('whatsapp', 'owner', 'owner_alert', whatsapp),
    log('email', address.email, 'customer_confirmation', customerEmail),
    log('email', 'owner', 'owner_alert', ownerEmail),
  ]);
  if (logError) console.error('[Notification log failed]', logError.message);
}
