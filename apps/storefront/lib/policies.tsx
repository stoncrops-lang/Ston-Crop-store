import React from 'react';

export interface Policy {
  title: string;
  description: string;
  body: React.ReactNode;
}

const mail = (address: string) => (
  <a href={`mailto:${address}`} className="font-semibold text-burgundy-700 underline underline-offset-2">
    {address}
  </a>
);

export const POLICIES: Record<string, Policy> = {
  shipping: {
    title: 'Shipping & Delivery Policy',
    description: 'Free delivery across India. Dispatch within 24 to 48 hours, delivery in 2 to 6 business days.',
    body: (
      <>
        <h2>Free shipping</h2>
        <p>Shipping is free on every order delivered within India.</p>
        <h2>Dispatch</h2>
        <p>
          Orders are dispatched within 24 to 48 hours of payment confirmation through courier partners such as Blue
          Dart, Delhivery and Xpressbees.
        </p>
        <h2>Delivery times</h2>
        <ul>
          <li>Metro cities (Bangalore, Mumbai, Delhi-NCR, Hyderabad, Chennai, Kolkata): 2 to 4 business days.</li>
          <li>Rest of India: 3 to 6 business days.</li>
        </ul>
        <h2>Tracking</h2>
        <p>We share your tracking details by WhatsApp or email once the courier has your parcel.</p>
      </>
    ),
  },
  returns: {
    title: 'Returns, Exchange & Refund Policy',
    description: '7-day size exchange on unworn garments. Free replacement or full refund for defects.',
    body: (
      <>
        <h2>Size exchange</h2>
        <p>
          Exchanges are accepted within <strong>7 days</strong> of delivery if the garment is unworn, unwashed and has
          all original tags attached. Please check the size guide before ordering.
        </p>
        <h2>Damaged or defective items</h2>
        <p>
          Email photos to {mail('orders@stoncrops.com')} within 48 hours of delivery for a free replacement or a full
          refund.
        </p>
        <h2>Refunds</h2>
        <p>
          Approved refunds go back to the original payment method through Razorpay within 5 to 7 business days.
        </p>
      </>
    ),
  },
  privacy: {
    title: 'Privacy Policy',
    description: 'What STONCROPS collects, why, and who it is shared with.',
    body: (
      <>
        <h2>What we collect</h2>
        <p>
          To deliver your order we collect your name, phone number, email and delivery address. To understand how the
          store is used we also record anonymous visit data: pages and buttons used, device type and the site you came
          from.
        </p>
        <h2>Who we share it with</h2>
        <p>
          Only the services needed to run the store: Razorpay for payments, our courier partners for delivery, and our
          hosting, database and messaging providers. We never sell or rent your personal data.
        </p>
        <h2>Payments</h2>
        <p>
          Payments are handled by Razorpay. We never receive or store your card details, bank login or UPI PIN.
        </p>
        <h2>Your choices</h2>
        <p>To see, correct or delete your data, email {mail('contact@stoncrops.com')}.</p>
      </>
    ),
  },
  terms: {
    title: 'Terms & Conditions',
    description: 'The terms that apply when you buy from STONCROPS.',
    body: (
      <>
        <h2>General</h2>
        <p>By placing an order on stoncrops.com you agree to these terms. All products are subject to availability.</p>
        <h2>Prices and taxes</h2>
        <p>Prices are in Indian rupees and include GST and all statutory taxes.</p>
        <h2>Order confirmation</h2>
        <p>An order is confirmed only after our server has verified your Razorpay payment.</p>
        <h2>Intellectual property</h2>
        <p>The STONCROPS wordmark, typography, garment designs and embroidery patterns belong to STONCROPS.</p>
      </>
    ),
  },
};
