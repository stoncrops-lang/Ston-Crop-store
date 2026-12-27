'use client';

import React, { useState } from 'react';
import { OFFICIAL_MEASUREMENTS } from '@stoncrops/shared';
import { useCart } from '../lib/cart-context';
import type { StockMap } from '../lib/catalog';
import { SHIRT_OUTLINE } from '../lib/shirt-outline';
import { SizePicker, StockNote } from './BuyPanel';

const SCALE = { S: 0.94, M: 0.97, L: 1 };

/** The size choice, with the real measurements drawn on the real outline. */
export function FitSection({ stock }: { stock: StockMap | null }) {
  const { selectedSize, selectedColor, openSizeGuide } = useCart();
  const [unit, setUnit] = useState<'in' | 'cm'>('in');
  const m = OFFICIAL_MEASUREMENTS[selectedSize];
  const show = (inches: number, cm: number) => (unit === 'in' ? `${inches}″` : `${cm} cm`);
  const dark = selectedColor === 'black';
  const line = dark ? '#F6F6F4' : '#121214';

  return (
    <section id="fit" className="bg-cream-200 overflow-hidden">
      <div className="px-5 sm:px-10 lg:px-14 py-16 lg:py-24 grid lg:grid-cols-[1fr_1.15fr] gap-10 lg:gap-16 items-center">
        <div className="max-w-md">
          <h2 className="display text-[clamp(2rem,4.4vw,4rem)]">Find your size</h2>
          <p className="mt-6 text-lg leading-relaxed text-obsidian-700">
            It is cut to hang loose, with dropped shoulders. Take your usual size for that look, or one size down for a closer fit.
          </p>
          <div className="mt-8 space-y-3">
            <SizePicker stock={stock} />
            <StockNote stock={stock} />
          </div>
          <div className="mt-6 flex flex-wrap items-center gap-x-6 gap-y-2 text-[15px]">
            <div role="group" aria-label="Units" className="flex">
              {(['in', 'cm'] as const).map((u) => (
                <button key={u} type="button" aria-pressed={unit === u} onClick={() => setUnit(u)} className={`h-11 px-4 font-semibold ${unit === u ? 'bg-obsidian-950 text-white' : 'bg-white'}`}>{u === 'in' ? 'Inches' : 'Centimetres'}</button>
              ))}
            </div>
            <button type="button" onClick={openSizeGuide} className="h-11 font-semibold underline underline-offset-4">How to measure</button>
          </div>
        </div>

        <svg viewBox="-560 -70 1120 900" className="w-full max-w-[680px] mx-auto tnum" role="img" aria-label={`Size ${selectedSize}, laid flat: chest ${show(m.chestInches, m.chestCm)}, length ${show(m.lengthInches, m.lengthCm)}, shoulder ${show(m.shoulderInches, m.shoulderCm)}, sleeve ${show(m.sleeveInches, m.sleeveCm)}`}>
          <g style={{ transform: `scale(${SCALE[selectedSize]})`, transformOrigin: '0 8px', transition: 'transform .5s cubic-bezier(.2,.7,.2,1)' }}>
            <path d={SHIRT_OUTLINE} fill={dark ? '#201E1D' : '#FFFFFF'} stroke={dark ? '#201E1D' : '#A9A7A1'} strokeWidth="2" strokeLinejoin="round" style={{ transition: 'fill .4s' }} />
            <path d="M-78,9 C-60,110 60,110 78,9" fill="none" stroke={line} strokeOpacity=".35" strokeWidth="2" />
            <g stroke="#C4323A" strokeWidth="3" fill="none">
              <path d="M-256,440H256M-256,428v24M256,428v24" />
              <path d="M0,112V774M-12,112h24M-12,774h24" />
              <path d="M-272,170H272M-272,158v24M272,158v24" />
              <path d="M300,104L398,250L530,714M288,110l24,-13M518,717l24,-7" />
            </g>
            <g fontSize="34" fontWeight="700" textAnchor="middle" className="font-sans">
              {[['Chest', show(m.chestInches, m.chestCm), -122, 440], ['Length', show(m.lengthInches, m.lengthCm), 0, 610], ['Shoulder', show(m.shoulderInches, m.shoulderCm), 0, 196]].map(([k, v, x, y]) => (
                <g key={k} transform={`translate(${x} ${y})`}>
                  <rect x="-84" y="-44" width="168" height="88" fill={dark ? '#201E1D' : '#FFFFFF'} />
                  <text y="-8" fill={line} fontSize="28" fontWeight="500">{k}</text><text y="28" fill={line}>{v}</text>
                </g>
              ))}
              <g transform="translate(488 330)"><text y="-8" fill="#121214" fontSize="28" fontWeight="500">Sleeve</text><text y="28" fill="#121214">{show(m.sleeveInches, m.sleeveCm)}</text></g>
            </g>
          </g>
        </svg>
      </div>
    </section>
  );
}
