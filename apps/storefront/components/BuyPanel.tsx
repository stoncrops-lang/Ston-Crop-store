'use client';

import React from 'react';
import { PRODUCT_COLORS, PRODUCT_PRICE } from '@stoncrops/shared';
import type { GarmentColor } from '@stoncrops/types';
import { useCart } from '../lib/cart-context';
import { trackEvent } from '../lib/analytics';
import type { StockMap } from '../lib/catalog';

export function ColorPicker() {
  const { selectedColor, setSelectedColor } = useCart();
  return (
    <div role="group" aria-label="Colour" className="grid grid-cols-2 gap-2">
      {(Object.keys(PRODUCT_COLORS) as GarmentColor[]).map((c) => (
        <button
          key={c}
          type="button"
          aria-pressed={selectedColor === c}
          onClick={() => setSelectedColor(c)}
          className={`h-12 flex items-center justify-center gap-2.5 text-[15px] font-semibold border-2 transition-colors ${
            selectedColor === c ? 'border-obsidian-950' : 'border-cream-300 hover:border-obsidian-500'
          }`}
        >
          <span aria-hidden className={`w-5 h-5 rounded-full border ${c === 'white' ? 'bg-white border-cream-400' : 'bg-obsidian-950 border-obsidian-950'}`} />
          {PRODUCT_COLORS[c].label}
        </button>
      ))}
    </div>
  );
}

export function SizePicker({ stock }: { stock: StockMap | null }) {
  const { selectedSize, setSelectedSize } = useCart();
  return (
    <div role="group" aria-label="Size" className="grid grid-cols-3 gap-2">
      {(['S', 'M', 'L'] as const).map((s) => {
        const out = stock?.[s] === 'sold_out';
        const on = selectedSize === s;
        return (
          <button
            key={s}
            type="button"
            aria-pressed={on}
            disabled={out}
            onClick={() => { setSelectedSize(s); trackEvent('size_select', { size: s }); }}
            className={`h-12 text-base font-bold border-2 transition-colors disabled:cursor-not-allowed disabled:text-obsidian-400 disabled:line-through ${
              on && !out ? 'bg-obsidian-950 border-obsidian-950 text-white' : 'border-cream-300 hover:border-obsidian-500 disabled:hover:border-cream-300'
            }`}
          >
            {s}
          </button>
        );
      })}
    </div>
  );
}

/** Says how many are left only when the real count is low. */
export function StockNote({ stock }: { stock: StockMap | null }) {
  const { selectedSize } = useCart();
  const s = stock?.[selectedSize];
  if (s === 'sold_out') return <p className="text-sm font-medium text-burgundy-700">Size {selectedSize} is sold out.</p>;
  if (s === 'low_stock') return <p className="text-sm font-medium text-burgundy-700">Only a few left in size {selectedSize}.</p>;
  return null;
}

export function useBuy(stock: StockMap | null) {
  const { selectedSize, selectedColor, buyNow } = useCart();
  const soldOut = stock?.[selectedSize] === 'sold_out';
  const buy = () => {
    if (soldOut) return;
    trackEvent('buy_now_click', { size: selectedSize, color: selectedColor, price: PRODUCT_PRICE });
    buyNow();
  };
  return { soldOut, buy };
}

/** The short version of the shop, shown beside the 3D shirt. */
export function BuyPanel({ stock }: { stock: StockMap | null }) {
  const { openSizeGuide } = useCart();
  const { soldOut, buy } = useBuy(stock);
  return (
    <div className="bg-white text-obsidian-950 p-4 pb-[max(1rem,env(safe-area-inset-bottom))] sm:p-6 beside:p-7 space-y-3 beside:space-y-5 short:!p-3 short:!px-4 short:!space-y-2">
      <div className="flex items-baseline justify-between gap-4">
        <h2 className="text-lg lg:text-xl font-bold">Embroidered Edition</h2>
        <p className="text-lg lg:text-xl font-bold tnum">₹{PRODUCT_PRICE.toLocaleString('en-IN')}</p>
      </div>
      <ColorPicker />
      <SizePicker stock={stock} />
      <StockNote stock={stock} />
      <button type="button" onClick={buy} disabled={soldOut} className="w-full h-14 short:h-12 bg-burgundy-700 text-white text-base font-bold hover:bg-burgundy-800 transition-colors disabled:bg-obsidian-500 disabled:cursor-not-allowed">
        {soldOut ? 'Sold out' : 'Buy now'}
      </button>
      <div className="flex justify-between gap-4 text-sm text-obsidian-600">
        <span>Free delivery across India</span>
        <button type="button" onClick={() => { trackEvent('size_guide_open'); openSizeGuide(); }} className="font-semibold text-obsidian-950 underline underline-offset-4">Size guide</button>
      </div>
    </div>
  );
}
