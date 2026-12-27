'use client';

import React from 'react';
import { motion } from 'framer-motion';
import { X, Plus, Minus } from 'lucide-react';
import { useCart } from '../lib/cart-context';
import { useDialog } from '../lib/use-dialog';
import { PRODUCT_COLORS, PRODUCT_PRICE } from '@stoncrops/shared';

export function CartDrawer() {
  const { cart, isCartOpen, closeCart, openCheckout, updateQuantity, clearCart } = useCart();
  const dialogRef = useDialog(isCartOpen, closeCart);
  if (!isCartOpen) return null;
  const total = `₹${(PRODUCT_PRICE * (cart?.quantity || 0)).toLocaleString('en-IN')}`;

  return (
    <div className="fixed inset-0 z-50">
      <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} onClick={closeCart} className="absolute inset-0 bg-obsidian-950/60" />
      <motion.div
        ref={dialogRef} role="dialog" aria-modal="true" aria-label="Your bag" tabIndex={-1}
        initial={{ x: '100%' }} animate={{ x: 0 }} transition={{ type: 'spring', damping: 32, stiffness: 300 }}
        className="absolute inset-y-0 right-0 w-full sm:max-w-md bg-white flex flex-col focus:outline-none"
      >
        <div className="h-16 pl-5 sm:pl-7 pr-3 flex items-center justify-between">
          <h2 className="display text-2xl">Your bag</h2>
          <button type="button" onClick={closeCart} className="w-11 h-11 flex items-center justify-center" aria-label="Close bag"><X className="w-6 h-6" /></button>
        </div>
        {cart ? (
          <>
            <div className="flex-1 overflow-y-auto px-5 sm:px-7 py-4 flex gap-5 items-start">
              <img src={PRODUCT_COLORS[cart.color].image} alt="" className="w-32 h-40 object-cover bg-cream-100 shrink-0" />
              <div className="flex-1 min-w-0">
                <p className="text-lg font-bold">Embroidered Edition</p>
                <p className="text-obsidian-600">{PRODUCT_COLORS[cart.color].label}, size {cart.size}</p>
                <div className="mt-4 inline-flex items-center border border-cream-300">
                  <button type="button" onClick={() => updateQuantity(cart.quantity - 1)} aria-label="One less" className="w-11 h-11 flex items-center justify-center"><Minus className="w-4 h-4" /></button>
                  <span className="w-7 text-center font-bold tnum" aria-live="polite">{cart.quantity}</span>
                  <button type="button" disabled={cart.quantity >= 5} onClick={() => updateQuantity(cart.quantity + 1)} aria-label="One more" className="w-11 h-11 flex items-center justify-center disabled:text-cream-400"><Plus className="w-4 h-4" /></button>
                </div>
                <button type="button" onClick={clearCart} className="block mt-3 py-1 text-[15px] font-semibold underline underline-offset-4">Remove</button>
              </div>
            </div>
            <div className="px-5 sm:px-7 pt-5 pb-[max(1.5rem,env(safe-area-inset-bottom))] border-t border-cream-300">
              <div className="flex justify-between text-xl font-bold tnum"><span>Total</span><span>{total}</span></div>
              <p className="mt-1 text-[15px] text-obsidian-600">Delivery is free.</p>
              <button type="button" onClick={openCheckout} className="mt-5 w-full h-14 bg-burgundy-700 text-white text-lg font-bold hover:bg-burgundy-800 transition-colors">Checkout</button>
            </div>
          </>
        ) : (
          <div className="flex-1 px-5 sm:px-7 pt-8">
            <p className="text-lg">Nothing here yet. Pick a colour and a size to start.</p>
            <button type="button" onClick={closeCart} className="mt-6 h-14 px-8 bg-obsidian-950 text-white text-lg font-bold hover:bg-burgundy-700 transition-colors">Keep looking</button>
          </div>
        )}
      </motion.div>
    </div>
  );
}
