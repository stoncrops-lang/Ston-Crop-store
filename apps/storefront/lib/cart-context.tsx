'use client';

import React, { createContext, useContext, useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { CartItem, GarmentColor, GarmentSize } from '@stoncrops/types';
import { colorEnumSchema, sizeEnumSchema } from '@stoncrops/shared';

const CART_KEY = 'stoncrops_cart';
const MAX_QUANTITY = 5;

interface CartContextType {
  cart: CartItem | null;
  /** False until the saved bag has been read, so pages do not flash "empty". */
  ready: boolean;
  isCartOpen: boolean;
  isSizeGuideOpen: boolean;
  selectedSize: GarmentSize;
  selectedColor: GarmentColor;
  setSelectedSize: (size: GarmentSize) => void;
  setSelectedColor: (color: GarmentColor) => void;
  openCart: () => void;
  closeCart: () => void;
  openCheckout: () => void;
  openSizeGuide: () => void;
  closeSizeGuide: () => void;
  addToCart: () => void;
  buyNow: () => void;
  updateQuantity: (quantity: number) => void;
  updateCart: (change: Partial<CartItem>) => void;
  clearCart: () => void;
}

const CartContext = createContext<CartContextType | undefined>(undefined);

/** Saved carts can be old or edited by hand, so only accept known values. */
function readSavedCart(): CartItem | null {
  try {
    const saved = JSON.parse(localStorage.getItem(CART_KEY) || 'null');
    const size = sizeEnumSchema.safeParse(saved?.size);
    const color = colorEnumSchema.safeParse(saved?.color);
    const quantity = Number(saved?.quantity);
    if (!size.success || !color.success || !Number.isInteger(quantity) || quantity < 1) return null;
    return { size: size.data, color: color.data, quantity: Math.min(MAX_QUANTITY, quantity) };
  } catch {
    return null;
  }
}

export function CartProvider({ children }: { children: React.ReactNode }) {
  const [cart, setCart] = useState<CartItem | null>(null);
  const [isCartOpen, setIsCartOpen] = useState(false);
  const [ready, setReady] = useState(false);
  const router = useRouter();
  const [isSizeGuideOpen, setIsSizeGuideOpen] = useState(false);
  const [selectedSize, setSelectedSize] = useState<GarmentSize>('M');
  const [selectedColor, setSelectedColor] = useState<GarmentColor>('white');

  useEffect(() => {
    setCart(readSavedCart());
    setReady(true);
    try {
      // Older versions stored the customer's name, phone and address here.
      localStorage.removeItem('stoncrops_checkout_pref');
    } catch {}
  }, []);

  const saveCart = (next: CartItem | null) => {
    setCart(next);
    try {
      if (next) localStorage.setItem(CART_KEY, JSON.stringify(next));
      else localStorage.removeItem(CART_KEY);
    } catch {}
  };

  const selection = (): CartItem => ({ size: selectedSize, color: selectedColor, quantity: 1 });

  return (
    <CartContext.Provider
      value={{
        cart,
        isCartOpen,
        ready,
        isSizeGuideOpen,
        selectedSize,
        selectedColor,
        setSelectedSize,
        setSelectedColor,
        openCart: () => setIsCartOpen(true),
        closeCart: () => setIsCartOpen(false),
        openCheckout: () => {
          setIsCartOpen(false);
          router.push('/checkout');
        },
        openSizeGuide: () => setIsSizeGuideOpen(true),
        closeSizeGuide: () => setIsSizeGuideOpen(false),
        addToCart: () => {
          saveCart(selection());
          setIsCartOpen(true);
        },
        buyNow: () => {
          saveCart(selection());
          setIsCartOpen(false);
          router.push('/checkout');
        },
        updateQuantity: (quantity) => {
          if (cart) saveCart(quantity <= 0 ? null : { ...cart, quantity: Math.min(MAX_QUANTITY, quantity) });
        },
        updateCart: (change) => {
          if (cart) saveCart({ ...cart, ...change });
        },
        clearCart: () => saveCart(null),
      }}
    >
      {children}
    </CartContext.Provider>
  );
}

export function useCart() {
  const context = useContext(CartContext);
  if (!context) throw new Error('useCart must be used within a CartProvider');
  return context;
}
