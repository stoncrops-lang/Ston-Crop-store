import { NextRequest, NextResponse } from 'next/server';
import { reviewSubmissionSchema } from '@stoncrops/shared';
import { getClientIp, getSupabaseServiceClient, isSameOrigin, rateLimit } from '@stoncrops/shared/server';

const PRODUCT_ID = 'a1b2c3d4-e5f6-4a7b-8c9d-0e1f2a3b4c5d';
const RECEIVED = { success: true, message: 'Review received. It will be published after moderation.' };

const fail = (error: string, status: number) =>
  NextResponse.json({ success: false, error }, { status });

export async function POST(req: NextRequest) {
  try {
    if (!isSameOrigin(req.headers)) return fail('Invalid request', 403);

    const parsed = reviewSubmissionSchema.safeParse(await req.json().catch(() => null));
    if (!parsed.success) return fail(parsed.error.issues[0]?.message || 'Invalid review', 400);
    const { customerName, rating, title, comment, orderNumber, website_url } = parsed.data;

    if (website_url) return NextResponse.json(RECEIVED); // honeypot: tell bots nothing

    if (!(await rateLimit('review', getClientIp(req.headers), 3, 3600))) {
      return fail('You have sent several reviews already. Please try again later.', 429);
    }

    const supabase = getSupabaseServiceClient();
    let orderId: string | null = null;
    if (orderNumber) {
      const { data } = await supabase
        .from('orders')
        .select('id')
        .eq('order_number', orderNumber.toUpperCase())
        .eq('payment_status', 'captured')
        .maybeSingle();
      orderId = data?.id ?? null;
    }

    const { error } = await supabase.from('reviews').insert({
      product_id: PRODUCT_ID,
      customer_name: customerName,
      rating,
      title: title || null,
      comment,
      order_id: orderId,
      is_verified_purchase: Boolean(orderId),
      status: 'pending',
    });
    if (error) throw new Error(error.message);

    return NextResponse.json(RECEIVED);
  } catch (err) {
    console.error('[Review Submit Error]', String(err));
    return fail('Could not save your review. Please try again later.', 500);
  }
}
