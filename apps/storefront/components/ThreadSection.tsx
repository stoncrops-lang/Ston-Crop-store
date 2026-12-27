'use client';

import React from 'react';
import Image from 'next/image';
import { PRODUCT_COLORS } from '@stoncrops/shared';
import { useCart } from '../lib/cart-context';

/** One subject: the embroidery, as large as the screen allows. */
export function ThreadSection() {
  const { selectedColor } = useCart();
  return (
    <section id="details" className="bg-white">
      <div className="grid lg:grid-cols-[1.25fr_1fr] lg:min-h-[92vh]">
        <div className="relative aspect-[4/5] lg:aspect-auto overflow-hidden">
          <Image src={`/images/product/${selectedColor}-embroidery.jpeg`} alt={`Close-up of the floral embroidery on the ${PRODUCT_COLORS[selectedColor].label} sleeve`} fill sizes="(min-width: 1024px) 56vw, 100vw" className="object-cover scale-[1.18] origin-[45%_40%]" />
        </div>
        <div className="px-5 sm:px-10 lg:px-14 py-14 lg:py-24 self-center">
          <h2 className="display text-[clamp(2rem,4.4vw,4rem)] max-w-[11ch]">Stitched, never printed</h2>
          <p className="mt-6 text-lg leading-relaxed text-obsidian-700 max-w-[38ch]">
            One long branch climbs each sleeve in raised thread. The flowers are red on both shirts. The stems are black on Off-White and silver on Jet Black.
          </p>
        </div>
      </div>
    </section>
  );
}
