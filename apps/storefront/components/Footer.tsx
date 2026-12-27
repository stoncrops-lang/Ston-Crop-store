import React from 'react';
import Link from 'next/link';
import { BRAND_NAME, INSTAGRAM_HANDLE, INSTAGRAM_URL } from '@stoncrops/shared';

const LINKS = [
  ['/policies/shipping', 'Delivery'],
  ['/policies/returns', 'Returns and exchanges'],
  ['/policies/privacy', 'Privacy'],
  ['/policies/terms', 'Terms'],
  ['/contact', 'Contact'],
];

export function Footer() {
  return (
    <footer id="about" className="bg-burgundy-700 text-white overflow-hidden">
      <div className="px-5 sm:px-10 lg:px-14 pt-16 lg:pt-20">
        <div className="grid md:grid-cols-[1.5fr_1fr_1fr] gap-10">
          <p className="text-xl leading-relaxed max-w-[34ch]">STONCROPS makes one shirt at a time: heavyweight fabric, a loose cut and embroidery you can feel. Sent from Bangalore.</p>
          <ul className="text-lg">{LINKS.map(([href, label]) => <li key={href}><Link href={href} className="inline-block py-1.5 underline-offset-4 hover:underline">{label}</Link></li>)}</ul>
          <ul className="text-lg">
            <li><a href="mailto:contact@stoncrops.com" className="inline-block py-1.5 underline-offset-4 hover:underline">contact@stoncrops.com</a></li>
            <li><a href={INSTAGRAM_URL} target="_blank" rel="noopener noreferrer" className="inline-block py-1.5 underline-offset-4 hover:underline">{INSTAGRAM_HANDLE}</a></li>
          </ul>
        </div>
        <p className="mt-12 text-[15px]">© {new Date().getFullYear()} {BRAND_NAME}. Payments by Razorpay.</p>
      </div>
      <p aria-hidden className="wordmark text-[14.6vw] leading-[.72] mt-8 -mb-[1.2vw] text-center select-none text-burgundy-800">{BRAND_NAME}</p>
    </footer>
  );
}
