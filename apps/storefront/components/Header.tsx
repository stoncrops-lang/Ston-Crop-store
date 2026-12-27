'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { ShoppingBag, Menu, X, Instagram } from 'lucide-react';
import { useCart } from '../lib/cart-context';
import { BRAND_NAME, INSTAGRAM_URL } from '@stoncrops/shared';

const LINKS = [
  { href: '/#choose', label: 'The shirt' },
  { href: '/#fit', label: 'Sizes' },
  { href: '/#product', label: 'Photos' },
  { href: '/#reviews', label: 'Reviews' },
  { href: '/#faq', label: 'Questions' },
];

/** `overlay` floats the header on top of the 3D story until you scroll past it. */
export function Header({ overlay = false }: { overlay?: boolean }) {
  const { cart, openCart } = useCart();
  const [menu, setMenu] = useState(false);
  const [solid, setSolid] = useState(!overlay);

  useEffect(() => {
    const story = overlay && document.getElementById('story');
    if (!story) return;
    const check = () => setSolid(story.getBoundingClientRect().bottom < 64);
    check();
    addEventListener('scroll', check, { passive: true });
    return () => removeEventListener('scroll', check);
  }, [overlay]);

  const paper = solid || menu;
  return (
    <header className={`${overlay ? 'fixed inset-x-0' : 'sticky'} top-0 z-40 transition-colors duration-300 ${paper ? 'bg-cream-50 text-obsidian-950 border-b border-cream-300' : 'header-over'}`}>
      <div className="h-16 px-5 sm:px-10 lg:px-14 flex items-center justify-between gap-6">
        <Link href="/" className="wordmark text-lg sm:text-xl py-3" aria-label="STONCROPS home">{BRAND_NAME}</Link>
        <nav aria-label="Main" className="hidden lg:flex items-center gap-8 whitespace-nowrap text-[15px] font-medium">
          {LINKS.map((l) => <a key={l.href} href={l.href} className="py-2 underline-offset-8 decoration-2 hover:underline">{l.label}</a>)}
        </nav>
        <div className="flex items-center -mr-3">
          <a href={INSTAGRAM_URL} target="_blank" rel="noopener noreferrer" className="hidden sm:flex w-11 h-11 items-center justify-center" aria-label="STONCROPS on Instagram"><Instagram className="w-5 h-5" /></a>
          <button type="button" onClick={openCart} className="relative w-11 h-11 flex items-center justify-center" aria-label={`Shopping bag, ${cart?.quantity || 0} ${cart?.quantity === 1 ? 'item' : 'items'}`}>
            <ShoppingBag className="w-5 h-5" />
            {cart && <span className="absolute top-1 right-0.5 min-w-5 h-5 px-1 bg-burgundy-700 text-white text-xs font-bold rounded-full flex items-center justify-center">{cart.quantity}</span>}
          </button>
          <button type="button" onClick={() => setMenu(!menu)} className="lg:hidden w-11 h-11 flex items-center justify-center" aria-label="Menu" aria-expanded={menu}>
            {menu ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
          </button>
        </div>
      </div>
      {menu && (
        <nav aria-label="Main" className="lg:hidden px-5 sm:px-10 pb-6">
          {LINKS.map((l) => <a key={l.href} href={l.href} onClick={() => setMenu(false)} className="display block py-3 text-2xl">{l.label}</a>)}
        </nav>
      )}
    </header>
  );
}
