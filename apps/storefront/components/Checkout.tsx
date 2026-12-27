'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { Lock, Loader2, Minus, Plus } from 'lucide-react';
import { useCart } from '../lib/cart-context';
import { CheckoutFormData, GarmentColor } from '@stoncrops/types';
import { BRAND_NAME, PRODUCT_COLORS, PRODUCT_PRICE, SITE_URL, shippingAddressSchema } from '@stoncrops/shared';
import { trackEvent } from '../lib/analytics';
import confetti from 'canvas-confetti';

interface ConfirmedOrder {
  orderNumber: string;
  color: GarmentColor;
  size: string;
  quantity: number;
  totalAmount: number;
  customerName: string;
  shippingAddress: CheckoutFormData;
}

declare global {
  interface Window {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    Razorpay?: any;
  }
}

const STATES = [
  'Andaman and Nicobar Islands', 'Andhra Pradesh', 'Arunachal Pradesh', 'Assam', 'Bihar', 'Chandigarh', 'Chhattisgarh', 'Dadra and Nagar Haveli and Daman and Diu', 'Delhi', 'Goa', 'Gujarat', 'Haryana', 'Himachal Pradesh', 'Jammu and Kashmir', 'Jharkhand', 'Karnataka', 'Kerala', 'Ladakh', 'Lakshadweep', 'Madhya Pradesh', 'Maharashtra', 'Manipur', 'Meghalaya', 'Mizoram', 'Nagaland', 'Odisha', 'Puducherry', 'Punjab', 'Rajasthan', 'Sikkim', 'Tamil Nadu', 'Telangana', 'Tripura', 'Uttar Pradesh', 'Uttarakhand', 'West Bengal',
];

export function Checkout() {
  const { cart, ready, clearCart, updateQuantity } = useCart();

  const [formData, setFormData] = useState<CheckoutFormData>({
    fullName: '',
    phone: '',
    email: '',
    houseBuilding: '',
    streetAddress: '',
    areaLocality: '',
    city: '',
    state: '',
    pincode: '',
  });

  const [formErrors, setFormErrors] = useState<Record<string, string>>({});
  const [loading, setLoading] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [confirmedOrder, setConfirmedOrder] = useState<ConfirmedOrder | null>(null);

  const hasBag = Boolean(cart);
  useEffect(() => {
    if (hasBag) trackEvent('checkout_start');
  }, [hasBag]);

  useEffect(() => {
    if (confirmedOrder) window.scrollTo(0, 0);
  }, [confirmedOrder]);

  const totalAmount = PRODUCT_PRICE * (cart?.quantity || 1);

  const handleInputChange = (field: keyof CheckoutFormData, value: string) => {
    setFormData((prev) => ({ ...prev, [field]: value }));
    if (formErrors[field]) {
      setFormErrors((prev) => {
        const next = { ...prev };
        delete next[field];
        return next;
      });
    }
  };

  const loadRazorpayScript = (): Promise<boolean> => {
    return new Promise((resolve) => {
      if (typeof window !== 'undefined' && window.Razorpay) {
        resolve(true);
        return;
      }
      const script = document.createElement('script');
      script.src = 'https://checkout.razorpay.com/v1/checkout.js';
      script.onload = () => resolve(true);
      script.onerror = () => resolve(false);
      document.body.appendChild(script);
    });
  };

  const handleProceedToPayment = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage(null);

    if (!cart) {
      setErrorMessage('Your bag is empty. Choose a size first.');
      return;
    }

    // Validate using Zod schema
    const validation = shippingAddressSchema.safeParse(formData);
    if (!validation.success) {
      const errors: Record<string, string> = {};
      validation.error.issues.forEach((err) => {
        if (err.path[0] && !errors[String(err.path[0])]) {
          errors[String(err.path[0])] = err.message;
        }
      });
      setFormErrors(errors);
      document.getElementById(`co-${Object.keys(errors)[0]}`)?.focus();
      return;
    }

    try {
      setLoading(true);
      trackEvent('payment_attempt');

      // 1. Create order on server
      const createRes = await fetch('/api/checkout/create-razorpay-order', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          size: cart.size,
          color: cart.color,
          quantity: cart.quantity,
          shippingAddress: formData,
        }),
      });

      const orderData = await createRes.json();
      if (!createRes.ok || !orderData.success) {
        throw new Error(orderData.error || 'Failed to initialize payment order');
      }

      // Check if server operates in Sandbox / Mock verification mode (e.g. before live Razorpay API keys are configured by owner)
      if (orderData.isTestModeMock) {
        // Automatically verify mock test order on server
        const verifyRes = await fetch('/api/checkout/verify-payment', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            orderId: orderData.orderId,
            razorpayOrderId: orderData.razorpayOrderId,
            razorpayPaymentId: `pay_mock_${Date.now()}`,
            razorpaySignature: 'mock_verified_signature',
          }),
        });

        const verifyData = await verifyRes.json();
        if (verifyData.success) {
          triggerSuccess(verifyData.orderNumber || orderData.orderNumber);
        } else {
          throw new Error(verifyData.error || 'Payment verification failed');
        }
        return;
      }

      // 2. Load official Razorpay Checkout SDK
      const isLoaded = await loadRazorpayScript();
      if (!isLoaded) {
        throw new Error('Failed to load secure Razorpay gateway. Please check your network connection.');
      }

      // 3. Open Razorpay UPI Modal
      const options = {
        key: orderData.keyId,
        amount: orderData.amount,
        currency: orderData.currency,
        name: 'STONCROPS',
        description: `Embroidered Edition, ${PRODUCT_COLORS[cart.color].label}, size ${cart.size}`,
        image: `${SITE_URL}/icon-512.png`,
        order_id: orderData.razorpayOrderId,
        prefill: {
          name: formData.fullName,
          email: formData.email,
          contact: formData.phone,
        },
        theme: {
          color: '#A81C24',
        },
        modal: {
          ondismiss: () => {
            setLoading(false);
          },
        },
        handler: async (response: {
          razorpay_payment_id: string;
          razorpay_order_id: string;
          razorpay_signature: string;
        }) => {
          try {
            // 4. Server-Side Signature Verification (Never trust browser alone)
            const verifyRes = await fetch('/api/checkout/verify-payment', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({
                orderId: orderData.orderId,
                razorpayOrderId: response.razorpay_order_id,
                razorpayPaymentId: response.razorpay_payment_id,
                razorpaySignature: response.razorpay_signature,
              }),
            });

            const verifyData = await verifyRes.json();
            if (verifyData.success) {
              triggerSuccess(verifyData.orderNumber || orderData.orderNumber);
            } else {
              throw new Error(verifyData.error || 'Payment verification failed on server');
            }
          } catch (err: unknown) {
            const msg = err instanceof Error ? err.message : String(err);
            setErrorMessage(`${msg} (Order ${orderData.orderNumber})`);
            setLoading(false);
          }
        },
      };

      const rzp = new window.Razorpay(options);
      rzp.on('payment.failed', (resp: { error: { description: string } }) => {
        trackEvent('payment_failed');
        setErrorMessage(resp.error?.description || 'Payment was unsuccessful. Please retry with UPI.');
        setLoading(false);
      });
      rzp.open();
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : String(err);
      setErrorMessage(message);
      setLoading(false);
    }
  };

  const triggerSuccess = (orderNumber: string) => {
    if (!cart) return;
    trackEvent('payment_success');
    setConfirmedOrder({
      orderNumber,
      color: cart.color,
      size: cart.size,
      quantity: cart.quantity,
      totalAmount,
      customerName: formData.fullName,
      shippingAddress: { ...formData },
    });
    clearCart();
    setLoading(false);

    try {
      // No background worker: the site's security rules block those.
      confetti.create(undefined, { resize: true, useWorker: false })({
        particleCount: 80,
        spread: 70,
        origin: { y: 0.6 },
        colors: ['#A81C24', '#F6F6F4', '#121214'],
      });
    } catch { }
  };

  const rupees = (n: number) => `₹${n.toLocaleString('en-IN')}`;

  const field = (name: keyof CheckoutFormData, label: string, props: React.InputHTMLAttributes<HTMLInputElement> = {}) => (
    <div>
      <label htmlFor={`co-${name}`} className="block mb-1.5 text-[15px] font-semibold">{label}</label>
      <input
        id={`co-${name}`}
        type="text"
        required
        value={formData[name]}
        aria-invalid={Boolean(formErrors[name])}
        aria-describedby={formErrors[name] ? `co-${name}-error` : undefined}
        onChange={(e) => handleInputChange(name, props.inputMode === 'numeric' ? e.target.value.replace(/\D/g, '') : e.target.value)}
        className="field"
        {...props}
      />
      {formErrors[name] && <p id={`co-${name}-error`} className="mt-1.5 text-[15px] font-medium text-burgundy-700">{formErrors[name]}</p>}
    </div>
  );

  const shell = (children: React.ReactNode) => (
    <main className="min-h-screen bg-white">
      <header className="h-16 px-5 sm:px-10 lg:px-14 flex items-center justify-between border-b border-cream-300">
        <Link href="/" className="wordmark text-lg sm:text-xl py-3" aria-label="STONCROPS home">{BRAND_NAME}</Link>
        <span className="flex items-center gap-2 text-[15px] font-medium"><Lock className="w-4 h-4" aria-hidden /> Secure checkout</span>
      </header>
      {children}
    </main>
  );

  if (confirmedOrder) {
    const o = confirmedOrder;
    const a = o.shippingAddress;
    return shell(
      <div className="px-5 sm:px-10 lg:px-14 py-14 lg:py-20 grid lg:grid-cols-[1.2fr_1fr] gap-12 lg:gap-20">
        <div>
          <h1 className="display text-[clamp(2.25rem,6vw,5rem)] max-w-[10ch]">Thank you, {o.customerName.split(' ')[0]}</h1>
          <p className="mt-6 text-xl leading-relaxed max-w-[34ch]">Your order is paid. We send it within 24 to 48 hours and share the tracking link by WhatsApp or email.</p>
          <p className="mt-8 text-lg">Order number<strong className="block text-3xl tnum select-all">{o.orderNumber}</strong></p>
          <Link href="/" className="mt-10 inline-flex items-center h-14 px-8 bg-obsidian-950 text-white text-lg font-bold hover:bg-burgundy-700 transition-colors">Back to the shop</Link>
        </div>
        <div className="bg-cream-100 p-6 sm:p-8 self-start text-lg leading-relaxed">
          <div className="flex gap-5 pb-6 border-b border-cream-300">
            <img src={PRODUCT_COLORS[o.color].image} alt="" className="w-24 h-28 object-cover bg-white" />
            <div><p className="font-bold">Embroidered Edition</p><p>{PRODUCT_COLORS[o.color].label}, size {o.size}</p><p>Quantity {o.quantity}</p><p className="font-bold tnum">{rupees(o.totalAmount)}</p></div>
          </div>
          <p className="pt-6 font-bold">Going to</p>
          <p>{a.houseBuilding}, {a.streetAddress}<br />{a.areaLocality}<br />{a.city}, {a.state} {a.pincode}<br />Phone {a.phone}</p>
        </div>
      </div>
    );
  }

  if (!ready) return shell(null);

  if (!cart) {
    return shell(
      <div className="px-5 sm:px-10 lg:px-14 py-20 lg:py-28">
        <h1 className="display text-[clamp(2.25rem,6vw,5rem)]">Your bag is empty</h1>
        <p className="mt-5 text-xl">Pick a colour and size first.</p>
        <Link href="/#choose" className="mt-10 inline-flex items-center h-14 px-8 bg-burgundy-700 text-white text-lg font-bold hover:bg-burgundy-800 transition-colors">Choose your shirt</Link>
      </div>
    );
  }

  return shell(
    <div className="lg:grid lg:grid-cols-[1.35fr_1fr] lg:min-h-[calc(100vh-4rem)]">
      {/* What you are buying: first on a phone, on the right on a computer */}
      <aside className="lg:order-2 bg-cream-100 px-5 sm:px-10 lg:px-14 py-6 lg:py-14">
        <div className="lg:sticky lg:top-14">
          <h2 className="sr-only">Your order</h2>
          <div className="flex gap-4 lg:gap-6">
            <img src={PRODUCT_COLORS[cart.color].image} alt="" className="w-20 h-24 lg:w-36 lg:h-44 object-cover bg-white shrink-0" />
            <div className="flex-1 min-w-0">
              <p className="font-bold text-lg">Embroidered Edition</p>
              <p className="text-obsidian-600">{PRODUCT_COLORS[cart.color].label}, size {cart.size}</p>
              <div className="mt-3 flex items-center justify-between gap-3">
                <div className="flex items-center bg-white border border-cream-300">
                  <button type="button" disabled={loading || cart.quantity <= 1} onClick={() => updateQuantity(cart.quantity - 1)} aria-label="One less" className="w-11 h-11 flex items-center justify-center disabled:text-cream-400"><Minus className="w-4 h-4" /></button>
                  <span className="w-7 text-center font-bold tnum" aria-live="polite">{cart.quantity}</span>
                  <button type="button" disabled={loading || cart.quantity >= 5} onClick={() => updateQuantity(cart.quantity + 1)} aria-label="One more" className="w-11 h-11 flex items-center justify-center disabled:text-cream-400"><Plus className="w-4 h-4" /></button>
                </div>
                <Link href="/#product" className="text-[15px] font-semibold underline underline-offset-4">Change</Link>
              </div>
            </div>
          </div>
          <dl className="mt-4 lg:mt-10 text-lg space-y-1.5 tnum">
            <div className="hidden lg:flex justify-between"><dt>{cart.quantity} × {rupees(PRODUCT_PRICE)}</dt><dd>{rupees(totalAmount)}</dd></div>
            <div className="flex justify-between"><dt>Delivery</dt><dd>Free</dd></div>
            <div className="flex justify-between pt-3 mt-3 border-t border-cream-300 text-xl font-bold"><dt>Total</dt><dd>{rupees(totalAmount)}</dd></div>
          </dl>
          <p className="hidden lg:block mt-8 text-[15px] leading-relaxed text-obsidian-600">Size exchanges within 7 days of delivery. See the <Link href="/policies/returns" className="underline underline-offset-4">returns policy</Link>.</p>
        </div>
      </aside>

      <form id="checkout-form" onSubmit={handleProceedToPayment} noValidate className="px-5 sm:px-10 lg:px-14 py-10 lg:py-14 lg:max-w-3xl w-full lg:justify-self-end">
        <h1 className="display text-3xl lg:text-5xl">Where should we send it?</h1>
        <p className="mt-3 text-lg text-obsidian-600">No account needed. We deliver anywhere in India.</p>

        <fieldset disabled={loading} className="mt-9 grid sm:grid-cols-2 gap-x-4 gap-y-5">
          <div className="sm:col-span-2">{field('fullName', 'Full name', { autoComplete: 'name' })}</div>
          {field('phone', 'Mobile number', { type: 'tel', inputMode: 'numeric', maxLength: 12, autoComplete: 'tel-national', placeholder: '10 digits' })}
          {field('email', 'Email', { type: 'email', autoComplete: 'email', autoCapitalize: 'none' })}
          <div className="sm:col-span-2">{field('houseBuilding', 'Flat, house number or building', { autoComplete: 'address-line1' })}</div>
          <div className="sm:col-span-2">{field('streetAddress', 'Street or road', { autoComplete: 'address-line2' })}</div>
          <div className="sm:col-span-2">{field('areaLocality', 'Area or landmark', { autoComplete: 'address-line3' })}</div>
          {field('pincode', 'PIN code', { inputMode: 'numeric', maxLength: 6, autoComplete: 'postal-code' })}
          {field('city', 'City or town', { autoComplete: 'address-level2' })}
          <div className="sm:col-span-2">
            <label htmlFor="co-state" className="block mb-1.5 text-[15px] font-semibold">State</label>
            <select id="co-state" required autoComplete="address-level1" value={formData.state} aria-invalid={Boolean(formErrors.state)} aria-describedby={formErrors.state ? 'co-state-error' : undefined} onChange={(e) => handleInputChange('state', e.target.value)} className="field">
              <option value="">Choose your state</option>
              {STATES.map((s) => <option key={s}>{s}</option>)}
            </select>
            {formErrors.state && <p id="co-state-error" className="mt-1.5 text-[15px] font-medium text-burgundy-700">{formErrors.state}</p>}
          </div>
        </fieldset>

        {errorMessage && <p role="alert" className="mt-6 p-4 bg-burgundy-50 border-2 border-burgundy-700 text-burgundy-900 text-base font-medium">{errorMessage}</p>}

        <div className="sticky bottom-0 -mx-5 px-5 sm:mx-0 sm:px-0 mt-8 py-3 pb-[max(.75rem,env(safe-area-inset-bottom))] bg-white border-t border-cream-300 sm:static sm:border-0 sm:p-0">
          <button type="submit" disabled={loading} className="w-full h-14 bg-burgundy-700 text-white text-lg font-bold hover:bg-burgundy-800 transition-colors flex items-center justify-center gap-2.5 disabled:bg-obsidian-500">
            {loading ? <><Loader2 className="w-5 h-5 animate-spin" aria-hidden /> Opening payment</> : <>Pay {rupees(totalAmount)}</>}
          </button>
        </div>
        <p className="mt-4 text-[15px] leading-relaxed text-obsidian-600">You pay on the next step with UPI through Razorpay. We never see your card details or UPI PIN.</p>
      </form>
    </div>
  );
}
