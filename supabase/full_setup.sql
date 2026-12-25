-- ==============================================================================
-- STONCROPS — COMPLETE PRODUCTION DATABASE SETUP & SEED SCRIPT
-- ==============================================================================
-- Execute this single script in your Supabase SQL Editor:
-- Supabase dashboard -> SQL Editor -> New query -> paste -> Run
--
-- This script is 100% idempotent and safe to run multiple times.
-- It creates all tables, indexes, storage buckets, RLS policies, and seed data.
-- ==============================================================================

-- 1. Enable Cryptographic Extensions
CREATE EXTENSION IF NOT EXISTS "pgcrypto";
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";

-- ==============================================================================
-- 2. CREATE CORE E-COMMERCE TABLES
-- ==============================================================================

-- 2.1 PRODUCTS TABLE
CREATE TABLE IF NOT EXISTS public.products (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    name TEXT NOT NULL,
    slug TEXT UNIQUE NOT NULL,
    subtitle TEXT,
    collection TEXT NOT NULL,
    description TEXT NOT NULL,
    material TEXT NOT NULL,
    base_color TEXT NOT NULL,
    silhouette TEXT NOT NULL,
    embroidery_details TEXT NOT NULL,
    chest_branding TEXT NOT NULL,
    price INTEGER NOT NULL DEFAULT 1199,
    currency TEXT NOT NULL DEFAULT 'INR',
    free_shipping BOOLEAN NOT NULL DEFAULT true,
    is_active BOOLEAN NOT NULL DEFAULT true,
    care_instructions TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[],
    created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now()),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now())
);

-- 2.2 PRODUCT VARIANTS TABLE (Sizes: S, M, L)
CREATE TABLE IF NOT EXISTS public.product_variants (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    product_id UUID NOT NULL REFERENCES public.products(id) ON DELETE CASCADE,
    size TEXT NOT NULL CHECK (size IN ('S', 'M', 'L')),
    sku TEXT UNIQUE NOT NULL,
    price INTEGER NOT NULL DEFAULT 1199,
    is_active BOOLEAN NOT NULL DEFAULT true,
    created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now()),
    CONSTRAINT unique_product_size UNIQUE (product_id, size)
);

-- 2.3 PRODUCT IMAGES TABLE
CREATE TABLE IF NOT EXISTS public.product_images (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    product_id UUID NOT NULL REFERENCES public.products(id) ON DELETE CASCADE,
    image_url TEXT NOT NULL,
    alt_text TEXT NOT NULL,
    sort_order INTEGER NOT NULL DEFAULT 0,
    is_primary BOOLEAN NOT NULL DEFAULT false,
    caption TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now())
);

-- 2.4 INVENTORY TABLE (Atomic Stock Counters)
CREATE TABLE IF NOT EXISTS public.inventory (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    variant_id UUID NOT NULL REFERENCES public.product_variants(id) ON DELETE CASCADE UNIQUE,
    available_stock INTEGER NOT NULL DEFAULT 0 CHECK (available_stock >= 0),
    reserved_stock INTEGER NOT NULL DEFAULT 0 CHECK (reserved_stock >= 0),
    sold_stock INTEGER NOT NULL DEFAULT 0 CHECK (sold_stock >= 0),
    low_stock_threshold INTEGER NOT NULL DEFAULT 5,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now())
);

-- 2.5 INVENTORY RESERVATIONS TABLE
CREATE TABLE IF NOT EXISTS public.inventory_reservations (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    variant_id UUID NOT NULL REFERENCES public.product_variants(id) ON DELETE CASCADE,
    session_id TEXT NOT NULL,
    quantity INTEGER NOT NULL CHECK (quantity > 0),
    expires_at TIMESTAMPTZ NOT NULL,
    is_committed BOOLEAN NOT NULL DEFAULT false,
    created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now())
);

-- 2.6 CUSTOMERS TABLE
CREATE TABLE IF NOT EXISTS public.customers (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    full_name TEXT NOT NULL,
    phone TEXT NOT NULL,
    email TEXT NOT NULL,
    total_orders INTEGER NOT NULL DEFAULT 0,
    total_spent INTEGER NOT NULL DEFAULT 0,
    created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now()),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now())
);

-- 2.7 ORDERS TABLE
CREATE TABLE IF NOT EXISTS public.orders (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    order_number TEXT UNIQUE NOT NULL,
    customer_id UUID REFERENCES public.customers(id) ON DELETE SET NULL,
    total_amount INTEGER NOT NULL,
    currency TEXT NOT NULL DEFAULT 'INR',
    status TEXT NOT NULL DEFAULT 'pending_payment' CHECK (
        status IN ('pending_payment', 'paid', 'processing', 'shipped', 'delivered', 'cancelled', 'refunded')
    ),
    payment_status TEXT NOT NULL DEFAULT 'pending' CHECK (
        payment_status IN ('pending', 'authorized', 'captured', 'failed', 'refunded')
    ),
    shipping_address JSONB NOT NULL,
    razorpay_order_id TEXT UNIQUE,
    razorpay_payment_id TEXT UNIQUE,
    payment_details JSONB,
    tracking_number TEXT,
    courier_name TEXT,
    notes TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now()),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now())
);

-- 2.8 ORDER ITEMS TABLE
CREATE TABLE IF NOT EXISTS public.order_items (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    order_id UUID NOT NULL REFERENCES public.orders(id) ON DELETE CASCADE,
    product_id UUID NOT NULL REFERENCES public.products(id),
    variant_id UUID NOT NULL REFERENCES public.product_variants(id),
    size TEXT NOT NULL CHECK (size IN ('S', 'M', 'L')),
    quantity INTEGER NOT NULL DEFAULT 1 CHECK (quantity > 0),
    unit_price INTEGER NOT NULL,
    subtotal INTEGER NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now())
);

-- 2.9 ORDER STATUS HISTORY TABLE
CREATE TABLE IF NOT EXISTS public.order_status_history (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    order_id UUID NOT NULL REFERENCES public.orders(id) ON DELETE CASCADE,
    previous_status TEXT,
    new_status TEXT NOT NULL,
    changed_by TEXT NOT NULL DEFAULT 'system',
    notes TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now())
);

-- 2.10 ADMIN ROLES & USERS TABLES
CREATE TABLE IF NOT EXISTS public.admin_roles (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    name TEXT UNIQUE NOT NULL,
    description TEXT,
    permissions TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[],
    created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now())
);

CREATE TABLE IF NOT EXISTS public.admin_users (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    email TEXT UNIQUE NOT NULL,
    full_name TEXT NOT NULL,
    role_id UUID REFERENCES public.admin_roles(id) ON DELETE RESTRICT,
    is_active BOOLEAN NOT NULL DEFAULT true,
    last_login_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now())
);

CREATE TABLE IF NOT EXISTS public.admin_sessions (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL REFERENCES public.admin_users(id) ON DELETE CASCADE,
    token_hash TEXT NOT NULL,
    expires_at TIMESTAMPTZ NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now())
);

-- 2.11 REVIEWS TABLE
CREATE TABLE IF NOT EXISTS public.reviews (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    product_id UUID NOT NULL REFERENCES public.products(id) ON DELETE CASCADE,
    order_id UUID REFERENCES public.orders(id) ON DELETE SET NULL,
    customer_name TEXT NOT NULL,
    rating INTEGER NOT NULL CHECK (rating >= 1 AND rating <= 5),
    title TEXT,
    comment TEXT NOT NULL,
    is_verified_purchase BOOLEAN NOT NULL DEFAULT false,
    status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'approved', 'rejected')),
    approved_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now())
);

-- 2.12 SESSIONS & ANALYTICS EVENTS TABLES
CREATE TABLE IF NOT EXISTS public.sessions (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    session_id TEXT UNIQUE NOT NULL,
    first_seen TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now()),
    last_heartbeat TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now()),
    page_views INTEGER NOT NULL DEFAULT 1,
    is_active BOOLEAN NOT NULL DEFAULT true,
    referrer TEXT,
    utm_source TEXT,
    utm_medium TEXT,
    utm_campaign TEXT,
    device_type TEXT,
    browser TEXT,
    os TEXT,
    ip_hash TEXT
);

CREATE TABLE IF NOT EXISTS public.analytics_events (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    session_id TEXT NOT NULL,
    event_type TEXT NOT NULL,
    event_data JSONB NOT NULL DEFAULT '{}'::jsonb,
    page_path TEXT NOT NULL DEFAULT '/',
    created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now())
);

-- 2.13 STORE SETTINGS TABLE
CREATE TABLE IF NOT EXISTS public.store_settings (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    key TEXT UNIQUE NOT NULL,
    value JSONB NOT NULL,
    description TEXT,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now())
);

-- 2.14 AUDIT LOGS TABLE
CREATE TABLE IF NOT EXISTS public.audit_logs (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID,
    action TEXT NOT NULL,
    entity_type TEXT NOT NULL,
    entity_id TEXT,
    old_values JSONB,
    new_values JSONB,
    ip_address TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now())
);

-- ==============================================================================
-- 3. STORAGE BUCKET CONFIGURATION (for image uploads)
-- ==============================================================================

INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES (
    'product-images',
    'product-images',
    true,
    5242880, -- 5 MB
    ARRAY['image/jpeg', 'image/png', 'image/webp']
)
ON CONFLICT (id) DO UPDATE SET
    public = true,
    file_size_limit = 5242880,
    allowed_mime_types = ARRAY['image/jpeg', 'image/png', 'image/webp'];

-- ==============================================================================
-- 5. SEED DATA (Product, Variants, Inventory, Images, Settings)
-- ==============================================================================

-- 5.1 Seed Core Product
INSERT INTO public.products (
    id,
    name,
    slug,
    subtitle,
    collection,
    description,
    material,
    base_color,
    silhouette,
    embroidery_details,
    chest_branding,
    price,
    currency,
    free_shipping,
    is_active,
    care_instructions
) VALUES (
    'a1b2c3d4-e5f6-4a7b-8c9d-0e1f2a3b4c5d',
    'STONCROPS — Embroidered Edition',
    'embroidered-edition',
    'Embroidered Edition',
    'Embroidered Edition',
    'A statement oversized silhouette cut from heavyweight Loopnet fabric. Features bespoke burgundy floral embroidery cascading down both sleeves and minimal STONCROPS chest typography. Engineered with a structured drop-shoulder drape that retains its shape wear after wear.',
    'Loopnet',
    'Off-white / Cream',
    'Boxy drop-shoulder',
    'Burgundy floral embroidery on both sleeves',
    'STONCROPS',
    1199,
    'INR',
    true,
    true,
    ARRAY[
        'Detach the metal chain accessory before washing.',
        'Machine wash cold inside-out on a gentle cycle to preserve the custom embroidery work.',
        'Do not bleach or tumble dry.',
        'Warm iron on reverse side if needed; avoid direct iron on embroidery.'
    ]
)
ON CONFLICT (slug) DO UPDATE SET
    name = EXCLUDED.name,
    price = EXCLUDED.price,
    description = EXCLUDED.description;

-- 5.2 Seed S, M, L Variants
INSERT INTO public.product_variants (
    id,
    product_id,
    size,
    sku,
    price,
    is_active
) VALUES 
    ('11111111-1111-4111-8111-111111111111', 'a1b2c3d4-e5f6-4a7b-8c9d-0e1f2a3b4c5d', 'S', 'SC-EMB-S', 1199, true),
    ('22222222-2222-4222-8222-222222222222', 'a1b2c3d4-e5f6-4a7b-8c9d-0e1f2a3b4c5d', 'M', 'SC-EMB-M', 1199, true),
    ('33333333-3333-4333-8333-333333333333', 'a1b2c3d4-e5f6-4a7b-8c9d-0e1f2a3b4c5d', 'L', 'SC-EMB-L', 1199, true)
ON CONFLICT (sku) DO NOTHING;

-- 5.3 Seed Inventory Units (S: 25, M: 40, L: 20)
INSERT INTO public.inventory (
    variant_id,
    available_stock,
    reserved_stock,
    sold_stock,
    low_stock_threshold
) VALUES
    ('11111111-1111-4111-8111-111111111111', 25, 0, 0, 5),
    ('22222222-2222-4222-8222-222222222222', 40, 0, 0, 5),
    ('33333333-3333-4333-8333-333333333333', 20, 0, 0, 5)
ON CONFLICT (variant_id) DO NOTHING; -- re-running must never reset real stock

-- 5.5 Seed Store Settings
INSERT INTO public.store_settings (key, value, description) VALUES
    ('hero_content', '{"headline": "STONCROPS", "subheadline": "Full-sleeve oversized T-shirt in off-white Loopnet with bespoke burgundy floral sleeve embroidery.", "ctaText": "SHOP NOW"}'::jsonb, 'Hero section headline and copy'),
    ('announcement_bar', '{"enabled": true, "text": "FREE SHIPPING ON ALL ORDERS ACROSS INDIA — EMBROIDERED EDITION"}'::jsonb, 'Announcement bar at the top of the storefront'),
    ('contact_info', '{"email": "contact@stoncrops.com", "instagram": "@stonecrops.in", "supportHours": "Mon - Sat: 10:00 AM - 7:00 PM IST"}'::jsonb, 'Store customer service and social links')
ON CONFLICT (key) DO UPDATE SET
    value = EXCLUDED.value;

-- 5.6 Seed Admin Roles & Demo User
INSERT INTO public.admin_roles (id, name, description, permissions) VALUES
    ('aaaaaaaa-1111-4aaa-aaaa-111111111111', 'super_admin', 'Full platform administrative access', ARRAY['*']),
    ('bbbbbbbb-2222-4bbb-bbbb-222222222222', 'manager', 'Order and inventory management access', ARRAY['orders:read', 'orders:write', 'inventory:read', 'inventory:write', 'products:read', 'products:write']),
    ('cccccccc-3333-4ccc-cccc-333333333333', 'support', 'Customer support and order inquiry read-only access', ARRAY['orders:read', 'customers:read', 'reviews:read'])
ON CONFLICT (name) DO NOTHING;

INSERT INTO public.admin_users (email, full_name, role_id, is_active) VALUES
    ('founder@stoncrops.com', 'STONCROPS Founder', 'aaaaaaaa-1111-4aaa-aaaa-111111111111', true)
ON CONFLICT (email) DO NOTHING;

-- ##############################################################################
-- The rest of this file is migrations/20261225000001_security_and_checkout.sql
-- ##############################################################################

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

SELECT 'STONCROPS database setup completed' AS status;
