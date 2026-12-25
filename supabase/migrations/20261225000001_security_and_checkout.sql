-- ==============================================================================
-- STONCROPS: security lockdown + reliable checkout
-- Safe to run more than once, and on top of either earlier version of the schema.
--
-- Access model: the browser NEVER talks to the database. Only our own servers do,
-- with the service_role key. So the public roles (anon, authenticated) get nothing.
-- ==============================================================================

-- ------------------------------------------------------------------------------
-- 1. Bring both earlier schema versions to the columns the application uses
-- ------------------------------------------------------------------------------
ALTER TABLE public.orders ADD COLUMN IF NOT EXISTS order_token TEXT;
ALTER TABLE public.orders ADD COLUMN IF NOT EXISTS razorpay_payment_id TEXT;
CREATE UNIQUE INDEX IF NOT EXISTS uq_orders_order_token ON public.orders(order_token);
CREATE UNIQUE INDEX IF NOT EXISTS uq_orders_razorpay_payment_id ON public.orders(razorpay_payment_id);

ALTER TABLE public.order_items ADD COLUMN IF NOT EXISTS product_name TEXT;
ALTER TABLE public.order_items ADD COLUMN IF NOT EXISTS total_price INTEGER;
ALTER TABLE public.order_items ADD COLUMN IF NOT EXISTS color TEXT;

ALTER TABLE public.sessions ADD COLUMN IF NOT EXISTS session_token TEXT;
ALTER TABLE public.sessions ADD COLUMN IF NOT EXISTS first_seen TIMESTAMPTZ NOT NULL DEFAULT now();
ALTER TABLE public.sessions ADD COLUMN IF NOT EXISTS device_type TEXT;
ALTER TABLE public.sessions ADD COLUMN IF NOT EXISTS referrer TEXT;
ALTER TABLE public.sessions ADD COLUMN IF NOT EXISTS utm_source TEXT;
CREATE UNIQUE INDEX IF NOT EXISTS uq_sessions_session_token ON public.sessions(session_token);

ALTER TABLE public.analytics_events ADD COLUMN IF NOT EXISTS metadata JSONB;
CREATE INDEX IF NOT EXISTS idx_analytics_events_type ON public.analytics_events(event_type);
ALTER TABLE public.audit_logs ADD COLUMN IF NOT EXISTS admin_email TEXT;

-- Columns only one of the two versions had must not block inserts any more.
DO $$
DECLARE c RECORD;
BEGIN
    FOR c IN
        SELECT table_name, column_name FROM information_schema.columns
        WHERE table_schema = 'public' AND is_nullable = 'NO'
          AND (table_name, column_name) IN
              (('order_items', 'product_id'), ('order_items', 'subtotal'), ('sessions', 'session_id'))
    LOOP
        EXECUTE format('ALTER TABLE public.%I ALTER COLUMN %I DROP NOT NULL', c.table_name, c.column_name);
    END LOOP;
END $$;

CREATE TABLE IF NOT EXISTS public.payment_transactions (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    order_id UUID NOT NULL REFERENCES public.orders(id) ON DELETE CASCADE,
    razorpay_order_id TEXT NOT NULL,
    razorpay_payment_id TEXT,
    razorpay_signature TEXT,
    amount INTEGER NOT NULL,
    currency TEXT NOT NULL DEFAULT 'INR',
    status TEXT NOT NULL DEFAULT 'created',
    payment_method TEXT,
    error_code TEXT,
    error_description TEXT,
    raw_payload JSONB,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.notifications (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    order_id UUID NOT NULL REFERENCES public.orders(id) ON DELETE CASCADE,
    type TEXT NOT NULL CHECK (type IN ('whatsapp', 'email')),
    recipient TEXT NOT NULL,
    payload JSONB NOT NULL,
    status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'sent', 'failed')),
    attempts INTEGER NOT NULL DEFAULT 0,
    error_message TEXT,
    sent_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.rate_limits (
    key TEXT PRIMARY KEY,
    count INTEGER NOT NULL,
    reset_at TIMESTAMPTZ NOT NULL
);

-- ------------------------------------------------------------------------------
-- 2. Functions (called only by our servers)
-- ------------------------------------------------------------------------------

-- Shared rate limiter. Returns true while the caller is under the limit.
CREATE OR REPLACE FUNCTION public.check_rate_limit(p_key TEXT, p_max INTEGER, p_window_seconds INTEGER)
RETURNS BOOLEAN AS $$
DECLARE v_count INTEGER;
BEGIN
    IF random() < 0.01 THEN
        DELETE FROM public.rate_limits WHERE reset_at < now() - INTERVAL '1 day';
    END IF;

    INSERT INTO public.rate_limits AS r (key, count, reset_at)
    VALUES (p_key, 1, now() + make_interval(secs => p_window_seconds))
    ON CONFLICT (key) DO UPDATE SET
        count = CASE WHEN r.reset_at <= now() THEN 1 ELSE r.count + 1 END,
        reset_at = CASE WHEN r.reset_at <= now() THEN EXCLUDED.reset_at ELSE r.reset_at END
    RETURNING r.count INTO v_count;

    RETURN v_count <= p_max;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = '';

-- Give back stock held by checkouts that were never paid.
CREATE OR REPLACE FUNCTION public.release_expired_reservations()
RETURNS INTEGER AS $$
DECLARE
    v_expired RECORD;
    v_released INTEGER := 0;
BEGIN
    FOR v_expired IN
        SELECT id, variant_id, quantity FROM public.inventory_reservations
        WHERE expires_at < now() AND is_committed = false
        FOR UPDATE SKIP LOCKED
    LOOP
        UPDATE public.inventory
        SET available_stock = available_stock + v_expired.quantity,
            reserved_stock = GREATEST(0, reserved_stock - v_expired.quantity),
            updated_at = now()
        WHERE variant_id = v_expired.variant_id;
        DELETE FROM public.inventory_reservations WHERE id = v_expired.id;
        v_released := v_released + 1;
    END LOOP;
    RETURN v_released;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = '';

-- Create the order, its item, the customer and the stock hold in ONE transaction.
CREATE OR REPLACE FUNCTION public.create_pending_order(
    p_order_number TEXT,
    p_order_token TEXT,
    p_size TEXT,
    p_color TEXT,
    p_quantity INTEGER,
    p_unit_price INTEGER,
    p_product_name TEXT,
    p_shipping JSONB,
    p_hold_seconds INTEGER DEFAULT 1200
)
RETURNS JSONB AS $$
DECLARE
    v_variant_id UUID;
    v_customer_id UUID;
    v_order_id UUID;
BEGIN
    IF p_quantity < 1 OR p_quantity > 5 OR p_unit_price < 1 THEN
        RETURN jsonb_build_object('success', false, 'error', 'invalid_request');
    END IF;

    PERFORM public.release_expired_reservations();

    SELECT id INTO v_variant_id FROM public.product_variants
    WHERE size = p_size AND is_active = true ORDER BY created_at LIMIT 1;
    IF v_variant_id IS NULL THEN
        RETURN jsonb_build_object('success', false, 'error', 'sold_out');
    END IF;

    -- Single conditional UPDATE: two buyers can never take the same last piece.
    UPDATE public.inventory
    SET available_stock = available_stock - p_quantity,
        reserved_stock = reserved_stock + p_quantity,
        updated_at = now()
    WHERE variant_id = v_variant_id AND available_stock >= p_quantity;
    IF NOT FOUND THEN
        RETURN jsonb_build_object('success', false, 'error', 'sold_out');
    END IF;

    SELECT id INTO v_customer_id FROM public.customers
    WHERE phone = p_shipping->>'phone' ORDER BY created_at LIMIT 1;
    IF v_customer_id IS NULL THEN
        INSERT INTO public.customers (full_name, phone, email)
        VALUES (p_shipping->>'fullName', p_shipping->>'phone', p_shipping->>'email')
        RETURNING id INTO v_customer_id;
    END IF;

    INSERT INTO public.orders (order_number, order_token, customer_id, total_amount, shipping_address)
    VALUES (p_order_number, p_order_token, v_customer_id, p_unit_price * p_quantity, p_shipping)
    RETURNING id INTO v_order_id;

    INSERT INTO public.order_items (order_id, variant_id, product_name, size, color, quantity, unit_price, total_price)
    VALUES (v_order_id, v_variant_id, p_product_name, p_size, p_color, p_quantity, p_unit_price, p_unit_price * p_quantity);

    -- session_id holds the order id, which ties the hold to exactly one order.
    INSERT INTO public.inventory_reservations (variant_id, session_id, quantity, expires_at)
    VALUES (v_variant_id, v_order_id::TEXT, p_quantity, now() + make_interval(secs => p_hold_seconds));

    RETURN jsonb_build_object('success', true, 'order_id', v_order_id, 'total_amount', p_unit_price * p_quantity);
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = '';

-- Undo a pending order when the payment gateway could not be reached.
CREATE OR REPLACE FUNCTION public.cancel_pending_order(p_order_id UUID)
RETURNS VOID AS $$
BEGIN
    UPDATE public.orders SET status = 'cancelled', payment_status = 'failed', updated_at = now()
    WHERE id = p_order_id AND payment_status = 'pending';
    IF FOUND THEN
        UPDATE public.inventory_reservations SET expires_at = now() - INTERVAL '1 second'
        WHERE session_id = p_order_id::TEXT AND is_committed = false;
        PERFORM public.release_expired_reservations();
    END IF;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = '';

-- Mark an order paid exactly once. Both the browser callback and the Razorpay
-- webhook call this; only the first caller gets newly_paid = true.
CREATE OR REPLACE FUNCTION public.commit_order_stock(p_order_id UUID, p_razorpay_payment_id TEXT)
RETURNS JSONB AS $$
DECLARE
    v_order RECORD;
    v_item RECORD;
    v_held INTEGER;
    v_short BOOLEAN := false;
BEGIN
    UPDATE public.orders
    SET status = 'paid', payment_status = 'captured',
        razorpay_payment_id = p_razorpay_payment_id, updated_at = now()
    WHERE id = p_order_id AND payment_status NOT IN ('captured', 'refunded')
    RETURNING customer_id, total_amount INTO v_order;

    IF NOT FOUND THEN
        RETURN jsonb_build_object(
            'success', EXISTS (SELECT 1 FROM public.orders WHERE id = p_order_id),
            'newly_paid', false);
    END IF;

    FOR v_item IN SELECT variant_id, quantity FROM public.order_items WHERE order_id = p_order_id
    LOOP
        UPDATE public.inventory_reservations SET is_committed = true
        WHERE session_id = p_order_id::TEXT AND variant_id = v_item.variant_id AND is_committed = false;
        GET DIAGNOSTICS v_held = ROW_COUNT;

        IF v_held > 0 THEN
            UPDATE public.inventory
            SET reserved_stock = GREATEST(0, reserved_stock - v_item.quantity),
                sold_stock = sold_stock + v_item.quantity, updated_at = now()
            WHERE variant_id = v_item.variant_id;
        ELSE
            -- Paid after the hold expired: take it from open stock and flag any shortfall.
            SELECT available_stock < v_item.quantity INTO v_short
            FROM public.inventory WHERE variant_id = v_item.variant_id FOR UPDATE;
            UPDATE public.inventory
            SET available_stock = GREATEST(0, available_stock - v_item.quantity),
                sold_stock = sold_stock + v_item.quantity, updated_at = now()
            WHERE variant_id = v_item.variant_id;
        END IF;
    END LOOP;

    IF v_short THEN
        UPDATE public.orders
        SET notes = concat_ws(E'\n', notes, 'CHECK STOCK: paid after the hold expired and stock had run out.')
        WHERE id = p_order_id;
    END IF;

    UPDATE public.customers
    SET total_orders = total_orders + 1, total_spent = total_spent + v_order.total_amount, updated_at = now()
    WHERE id = v_order.customer_id;

    RETURN jsonb_build_object('success', true, 'newly_paid', true);
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = '';

-- ------------------------------------------------------------------------------
-- 3. Lock everything down
-- ------------------------------------------------------------------------------

-- Remove EVERY existing policy on our tables, then turn RLS on for all of them.
DO $$
DECLARE r RECORD;
BEGIN
    FOR r IN SELECT tablename, policyname FROM pg_policies WHERE schemaname = 'public' LOOP
        EXECUTE format('DROP POLICY %I ON public.%I', r.policyname, r.tablename);
    END LOOP;
    FOR r IN SELECT tablename FROM pg_tables WHERE schemaname = 'public' LOOP
        EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY', r.tablename);
    END LOOP;
END $$;

REVOKE ALL ON ALL TABLES IN SCHEMA public FROM anon, authenticated;
REVOKE ALL ON ALL SEQUENCES IN SCHEMA public FROM anon, authenticated;
REVOKE ALL ON ALL ROUTINES IN SCHEMA public FROM PUBLIC, anon, authenticated;
ALTER DEFAULT PRIVILEGES IN SCHEMA public REVOKE ALL ON TABLES FROM anon, authenticated;
ALTER DEFAULT PRIVILEGES IN SCHEMA public REVOKE ALL ON SEQUENCES FROM anon, authenticated;
ALTER DEFAULT PRIVILEGES IN SCHEMA public REVOKE ALL ON ROUTINES FROM anon, authenticated;
ALTER DEFAULT PRIVILEGES REVOKE EXECUTE ON ROUTINES FROM PUBLIC;

GRANT USAGE ON SCHEMA public TO service_role;
GRANT ALL ON ALL TABLES IN SCHEMA public TO service_role;
GRANT ALL ON ALL SEQUENCES IN SCHEMA public TO service_role;
GRANT EXECUTE ON ALL ROUTINES IN SCHEMA public TO service_role;
ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT ALL ON TABLES TO service_role;
ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT ALL ON SEQUENCES TO service_role;
ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT EXECUTE ON ROUTINES TO service_role;

-- Storage: the old "admin upload" policy really allowed anyone to upload, replace or
-- delete product photos. The bucket is public, so viewing needs no policy at all.
DROP POLICY IF EXISTS "Service role / admin upload to product images" ON storage.objects;
DROP POLICY IF EXISTS "Public can view product images in storage" ON storage.objects;

-- ------------------------------------------------------------------------------
-- 4. Remove the invented sample reviews that were labelled "verified purchase"
-- ------------------------------------------------------------------------------
DELETE FROM public.reviews
WHERE order_id IS NULL
  AND (customer_name, title) IN (
    ('Aarav Mehta', 'Flawless boxy drape & embroidery'),
    ('Rohan Varma', 'True Loopnet heavyweight fabric'),
    ('Priya Sharma', 'Premium quality throughout'),
    ('Vikramaditya K.', 'Attention to detail is unmatched')
  );
