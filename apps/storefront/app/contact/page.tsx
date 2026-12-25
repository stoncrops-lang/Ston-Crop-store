import type { Metadata } from 'next';
import { INSTAGRAM_HANDLE, INSTAGRAM_URL } from '@stoncrops/shared';
import { InfoPage } from '../../components/InfoPage';

export const metadata: Metadata = {
  title: 'Contact Us',
  description: 'Contact STONCROPS about orders, sizing, exchanges and support.',
  alternates: { canonical: '/contact' },
};

const link = 'font-semibold text-burgundy-700 underline underline-offset-2';

export default function ContactPage() {
  return (
    <InfoPage title="Contact Us">
      <h2>Questions and support</h2>
      <p>
        Email <a className={link} href="mailto:contact@stoncrops.com">contact@stoncrops.com</a>, Monday to Saturday,
        10:00 AM to 7:00 PM IST.
      </p>
      <h2>Problem with an order</h2>
      <p>
        Email <a className={link} href="mailto:orders@stoncrops.com">orders@stoncrops.com</a> with your order number
        (it starts with SC-).
      </p>
      <h2>Instagram</h2>
      <p>
        <a className={link} href={INSTAGRAM_URL} target="_blank" rel="noopener noreferrer">{INSTAGRAM_HANDLE}</a>
      </p>
      <h2>Fulfilment</h2>
      <p>Bangalore, Karnataka, India</p>
    </InfoPage>
  );
}
