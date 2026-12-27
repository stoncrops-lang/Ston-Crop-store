'use client';

import React, { useState } from 'react';
import { PRODUCT_PRICE } from '@stoncrops/shared';
import { useCart } from '../lib/cart-context';
import type { StockMap } from '../lib/catalog';
import { trackEvent } from '../lib/analytics';
import { ColorPicker, SizePicker, StockNote, useBuy } from './BuyPanel';

export function ProductPurchaseCard({ stock }: { stock: StockMap | null }) {
  const { selectedSize, selectedColor, openSizeGuide, addToCart } = useCart();
  const { soldOut, buy } = useBuy(stock);
  const [pin, setPin] = useState('');
  const [answer, setAnswer] = useState<{ ok: boolean; text: string } | null>(null);

  const checkPin = (e: React.FormEvent) => {
    e.preventDefault();
    // We ship everywhere in India; times match the shipping policy.
    setAnswer(/^[1-9][0-9]{5}$/.test(pin)
      ? { ok: true, text: 'Yes, delivery is free. Metro cities usually take 2 to 4 business days, other places 3 to 6.' }
      : { ok: false, text: 'Enter a 6-digit Indian PIN code.' });
  };

  return (
    <div id="purchase" className="space-y-7">
      <div>
        <h2 className="display text-3xl lg:text-4xl">Embroidered Edition</h2>
        <p className="mt-3 text-2xl font-bold tnum">₹{PRODUCT_PRICE.toLocaleString('en-IN')}</p>
        <p className="mt-1 text-[15px] text-obsidian-600">All taxes included. Free delivery across India.</p>
      </div>
      <div className="space-y-2.5"><p className="font-semibold">Colour</p><ColorPicker /></div>
      <div className="space-y-2.5">
        <div className="flex justify-between items-baseline"><p className="font-semibold">Size</p>
          <button type="button" onClick={() => { trackEvent('size_guide_open'); openSizeGuide(); }} className="text-[15px] font-semibold underline underline-offset-4">Size guide</button></div>
        <SizePicker stock={stock} /><StockNote stock={stock} />
      </div>
      <div className="grid gap-2.5">
        <button id="buy-now" type="button" onClick={buy} disabled={soldOut} className="h-14 bg-burgundy-700 text-white text-lg font-bold hover:bg-burgundy-800 transition-colors disabled:bg-obsidian-500 disabled:cursor-not-allowed">
          {soldOut ? 'Sold out' : 'Buy now'}
        </button>
        <button type="button" disabled={soldOut} onClick={() => { addToCart(); trackEvent('add_to_cart', { size: selectedSize, color: selectedColor, price: PRODUCT_PRICE }); }} className="h-14 border-2 border-obsidian-950 text-lg font-bold hover:bg-obsidian-950 hover:text-white transition-colors disabled:opacity-40 disabled:pointer-events-none">
          Add to bag
        </button>
      </div>
      <form onSubmit={checkPin} className="pt-6 border-t border-cream-300">
        <label htmlFor="pin-check" className="font-semibold">When will it arrive?</label>
        <div className="mt-2.5 flex">
          <input id="pin-check" inputMode="numeric" autoComplete="postal-code" maxLength={6} value={pin} placeholder="PIN code" onChange={(e) => { setPin(e.target.value.replace(/\D/g, '')); setAnswer(null); }} className="field !border-r-0" />
          <button type="submit" className="h-12 px-6 bg-obsidian-950 text-white font-semibold hover:bg-obsidian-700">Check</button>
        </div>
        {answer && <p role="status" className={`mt-2.5 text-[15px] ${answer.ok ? 'text-obsidian-700' : 'text-burgundy-700 font-medium'}`}>{answer.text}</p>}
      </form>
    </div>
  );
}
