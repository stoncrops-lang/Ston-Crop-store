'use client';

import React, { useEffect, useState } from 'react';
import { PRODUCT_COLORS, PRODUCT_PRICE } from '@stoncrops/shared';
import { Zap } from 'lucide-react';
import { useCart } from '../lib/cart-context';
import type { StockMap } from '../lib/catalog';

export function MobileStickyPurchaseBar({ stock }: { stock: StockMap | null }) {
  const { selectedSize, selectedColor, buyNow } = useCart();
  const [visible, setVisible] = useState(false);
  const soldOut = stock?.[selectedSize] === 'sold_out';

  useEffect(() => {
    // Show only once the main Buy button has scrolled off the top of the screen.
    const button = document.getElementById('buy-now');
    if (!button) return;
    const observer = new IntersectionObserver(([entry]) =>
      setVisible(!entry.isIntersecting && entry.boundingClientRect.top < 0)
    );
    observer.observe(button);
    return () => observer.disconnect();
  }, []);

  if (!visible) return null;

  return (
    <div className="md:hidden fixed bottom-0 inset-x-0 z-40 bg-white/95 backdrop-blur-md border-t border-cream-300 px-4 pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] flex items-center justify-between gap-3 shadow-lg animate-fade-in">
      <div>
        <span className="text-base font-black text-obsidian-950 block">₹{PRODUCT_PRICE.toLocaleString('en-IN')}</span>
        <a href="#purchase" className="text-xs text-burgundy-700 font-semibold underline underline-offset-2">
          {PRODUCT_COLORS[selectedColor].label}, size {selectedSize}
        </a>
      </div>
      <button
        type="button"
        onClick={buyNow}
        disabled={soldOut}
        className="px-6 py-3 bg-obsidian-950 text-white text-sm font-bold flex items-center gap-1.5 active:bg-burgundy-800 transition-colors disabled:opacity-50"
      >
        <Zap className="w-4 h-4 fill-white" aria-hidden />
        {soldOut ? 'Sold out' : 'Buy now'}
      </button>
    </div>
  );
}
