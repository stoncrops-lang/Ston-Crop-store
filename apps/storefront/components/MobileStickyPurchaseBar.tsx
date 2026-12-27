'use client';

import React, { useEffect, useState } from 'react';
import { PRODUCT_COLORS, PRODUCT_PRICE } from '@stoncrops/shared';
import { useCart } from '../lib/cart-context';
import type { StockMap } from '../lib/catalog';
import { useBuy } from './BuyPanel';

export function MobileStickyPurchaseBar({ stock }: { stock: StockMap | null }) {
  const { selectedSize, selectedColor } = useCart();
  const { soldOut, buy } = useBuy(stock);
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    // Hidden while the story or the main buying section is on screen: they have their own button.
    const parts = ['story', 'purchase'].map((id) => document.getElementById(id)).filter((e): e is HTMLElement => Boolean(e));
    const seen = new Map<Element, boolean>();
    const io = new IntersectionObserver((entries) => {
      entries.forEach((e) => seen.set(e.target, e.isIntersecting));
      setVisible(![...seen.values()].some(Boolean));
    });
    parts.forEach((p) => io.observe(p));
    return () => io.disconnect();
  }, []);

  if (!visible) return null;
  return (
    <div className="md:hidden fixed bottom-0 inset-x-0 z-30 bg-white border-t border-cream-300 pl-5 pr-3 pt-2.5 pb-[max(.625rem,env(safe-area-inset-bottom))] flex items-center justify-between gap-3 animate-fade-in">
      <a href="#purchase" className="leading-tight">
        <span className="block text-lg font-bold tnum">₹{PRODUCT_PRICE.toLocaleString('en-IN')}</span>
        <span className="text-[15px] underline underline-offset-4">{PRODUCT_COLORS[selectedColor].label}, size {selectedSize}</span>
      </a>
      <button type="button" onClick={buy} disabled={soldOut} className="h-12 px-8 bg-burgundy-700 text-white font-bold disabled:bg-obsidian-500">{soldOut ? 'Sold out' : 'Buy now'}</button>
    </div>
  );
}
