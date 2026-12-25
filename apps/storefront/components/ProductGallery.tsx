'use client';

import React, { useRef, useState } from 'react';
import Image from 'next/image';
import { ChevronLeft, ChevronRight, ZoomIn } from 'lucide-react';
import { PRODUCT_COLORS } from '@stoncrops/shared';
import { GarmentColor } from '@stoncrops/types';
import { useCart } from '../lib/cart-context';

interface GalleryImage {
  url: string;
  alt: string;
  label: string;
}

const GALLERY: Record<GarmentColor, GalleryImage[]> = {
  white: [
    { url: '/images/product/white-front.jpeg', alt: 'Off-White oversized full-sleeve T-shirt with embroidered chest logo, front view', label: 'Front' },
    { url: '/images/product/white-embroidery.jpeg', alt: 'Close-up of red floral embroidery on the Off-White sleeve', label: 'Embroidery' },
    { url: '/images/product/white-back.webp', alt: 'Off-White oversized drop-shoulder T-shirt, back view', label: 'Back' },
  ],
  black: [
    { url: '/images/product/black-front.jpeg', alt: 'Jet Black oversized full-sleeve T-shirt with embroidered chest logo, front view', label: 'Front' },
    { url: '/images/product/black-embroidery.jpeg', alt: 'Close-up of red and silver floral embroidery on the Jet Black sleeve', label: 'Embroidery' },
    { url: '/images/product/black-back.webp', alt: 'Jet Black oversized drop-shoulder T-shirt, back view', label: 'Back' },
  ],
};

export function ProductGallery() {
  const { selectedColor } = useCart();
  const [activeIndex, setActiveIndex] = useState(0);
  const [zoom, setZoom] = useState<{ x: number; y: number } | null>(null);
  const touchStart = useRef<number | null>(null);

  const images = GALLERY[selectedColor];
  const active = images[activeIndex];
  const step = (by: number) => setActiveIndex((i) => (i + by + images.length) % images.length);

  const handleMouseMove = (e: React.MouseEvent<HTMLDivElement>) => {
    if (!window.matchMedia('(hover: hover) and (pointer: fine)').matches) return;
    const box = e.currentTarget.getBoundingClientRect();
    setZoom({ x: ((e.clientX - box.left) / box.width) * 100, y: ((e.clientY - box.top) / box.height) * 100 });
  };

  const handleTouchEnd = (e: React.TouchEvent) => {
    if (touchStart.current === null) return;
    const moved = touchStart.current - e.changedTouches[0].clientX;
    if (Math.abs(moved) > 50) step(moved > 0 ? 1 : -1);
    touchStart.current = null;
  };

  const arrow =
    'absolute top-1/2 -translate-y-1/2 w-11 h-11 flex items-center justify-center bg-white/90 hover:bg-white rounded-full text-obsidian-950 shadow-md active:scale-95 transition-all';

  return (
    <div className="space-y-3 sm:space-y-4">
      <div
        className="relative w-full aspect-[4/5] max-h-[65vh] sm:max-h-none bg-white border border-cream-300 overflow-hidden select-none group touch-pan-y"
        onMouseMove={handleMouseMove}
        onMouseLeave={() => setZoom(null)}
        onTouchStart={(e) => (touchStart.current = e.touches[0].clientX)}
        onTouchEnd={handleTouchEnd}
      >
        <Image
          key={active.url}
          src={active.url}
          alt={active.alt}
          fill
          priority={activeIndex === 0}
          sizes="(min-width: 1280px) 700px, (min-width: 1024px) 58vw, 100vw"
          className={`object-contain sm:object-cover transition-transform duration-200 ${zoom ? 'scale-150' : ''}`}
          style={zoom ? { transformOrigin: `${zoom.x}% ${zoom.y}%` } : undefined}
        />

        <span className="hidden sm:flex absolute top-4 right-4 bg-obsidian-950/80 px-2.5 py-1 text-[11px] font-semibold text-white items-center gap-1.5 pointer-events-none">
          <ZoomIn className="w-3 h-3" aria-hidden />
          Hover to zoom
        </span>
        <span className="sm:hidden absolute top-3 right-3 bg-obsidian-950/80 px-2.5 py-1 rounded text-[11px] font-semibold text-white pointer-events-none">
          {activeIndex + 1} / {images.length}
        </span>

        <button type="button" onClick={() => step(-1)} className={`${arrow} left-2.5`} aria-label="Previous photo">
          <ChevronLeft className="w-5 h-5" />
        </button>
        <button type="button" onClick={() => step(1)} className={`${arrow} right-2.5`} aria-label="Next photo">
          <ChevronRight className="w-5 h-5" />
        </button>
      </div>

      <div className="grid grid-cols-3 gap-2 sm:gap-3">
        {images.map((img, index) => (
          <button
            type="button"
            key={img.url}
            onClick={() => setActiveIndex(index)}
            aria-label={`Show ${PRODUCT_COLORS[selectedColor].label} ${img.label.toLowerCase()} photo`}
            aria-current={index === activeIndex}
            className={`relative aspect-[4/5] bg-white border overflow-hidden transition-all ${
              index === activeIndex ? 'border-obsidian-950 ring-1 ring-obsidian-950' : 'border-cream-300 opacity-70 hover:opacity-100'
            }`}
          >
            <Image src={img.url} alt="" fill sizes="(min-width: 1024px) 230px, 33vw" className="object-cover" />
            <span className="absolute bottom-0 inset-x-0 bg-obsidian-950/80 text-[10px] sm:text-[11px] font-semibold text-white text-center py-1">
              {img.label}
            </span>
          </button>
        ))}
      </div>
    </div>
  );
}
