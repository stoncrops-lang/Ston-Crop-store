'use client';

import React, { useEffect, useRef, useState } from 'react';
import { ArrowDown, MoveHorizontal } from 'lucide-react';
import { PRODUCT_PRICE } from '@stoncrops/shared';
import { useCart } from '../../lib/cart-context';
import type { StockMap } from '../../lib/catalog';
import { BuyPanel } from '../BuyPanel';
import { BEATS, Film } from './film';
import type { Stage } from './stage';

const VIEWS = [
  { label: 'Front', angle: 0 },
  { label: 'Side', angle: 1.13 },
  { label: 'Back', angle: Math.PI },
];

/** Reduced motion and data saver get one still picture instead of the film. */
function canPlay(): boolean {
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return false;
  if ((navigator as Navigator & { connection?: { saveData?: boolean } }).connection?.saveData) return false;
  return 'VideoDecoder' in window && Boolean(document.createElement('canvas').getContext('webgl2'));
}
/** Older devices see the film and can turn the shirt; they only miss the chain. */
const canDress = () => 'DecompressionStream' in window;

export function Story({ stock }: { stock: StockMap | null }) {
  const { selectedColor } = useCart();
  const section = useRef<HTMLElement>(null);
  const holder = useRef<HTMLDivElement>(null);
  const film = useRef<Film | null>(null);
  const stage = useRef<Stage | null>(null);
  const controls = useRef<HTMLDivElement>(null);
  const panel = useRef<HTMLDivElement>(null);
  const wake = useRef<() => void>(() => {});
  const live = useRef(false);
  const grip = useRef<'chain' | 'turn' | null>(null);
  const lastX = useRef(0);
  const color = useRef(selectedColor);
  color.current = selectedColor;

  const [still, setStill] = useState(false);
  const [progress, setProgress] = useState(0);
  const [beat, setBeat] = useState<'land' | 'move' | 'velvet' | 'thread' | 'room'>('land');
  const [turnable, setTurnable] = useState(false);
  const [down, setDown] = useState(false); // the box lies on the ground
  const [chain, setChain] = useState(false);
  const [canChain, setCanChain] = useState(false);
  const [chainUsed, setChainUsed] = useState(false);

  useEffect(() => {
    if (!canPlay()) return setStill(true);
    const el = section.current!, box = holder.current!;
    const make = () => { const c = document.createElement('canvas'); c.className = 'absolute inset-0 w-full h-full'; c.setAttribute('aria-hidden', 'true'); return c; };
    const under = make(), over = make(); over.style.transition = 'opacity .35s'; over.style.opacity = '0'; let f: Film; try { f = film.current = new Film(under); } catch { return setStill(true); }
    let gone = false, seen = true, raf = 0, last = 0, busy = 2, scroll = 0, asked = false, s: Stage | null = null, since = 0, quiet = 0, dressed = false, dt = 0, real = 0, chainMoves = false;
    wake.current = () => { busy = 2; f.touch(); };

    const read = () => { const r = el.getBoundingClientRect(); scroll = Math.min(1, Math.max(0, -r.top / Math.max(1, r.height - box.clientHeight))); busy = 2; };
    const size = () => { if (gone || !controls.current || !panel.current) return; // the shirt gets the place that the menu, the buttons and the order form leave free
      const w = box.clientWidth, h = box.clientHeight, at = box.getBoundingClientRect(), c = controls.current.getBoundingClientRect(), p = panel.current.getBoundingClientRect(), beside = p.top < at.top + h * 0.45 && p.left > at.left + w * 0.3;
      f.setShape(w < h ? 'tall' : 'wide'); f.resize(w, h, { x: beside ? Math.min(w * 0.36, (p.left - at.left) / 2) : w / 2, top: h < 540 ? 44 : 62, bottom: Math.min(c.top - at.top - 6, beside ? h : p.top - at.top) }); s?.resize(w, h); read();
    };
    const fetchStage = async () => {
      asked = true; if (!canDress()) return; void f.other(color.current === 'white' ? 'black' : 'white'); // so that changing the colour is instant
      const { Stage } = await import('./stage'); if (gone) return;
      const made = new Stage(over, f.sway); await made.load(color.current); if (gone) return made.dispose();
      made.onChain = (on) => setChain(on); made.resize(box.clientWidth, box.clientHeight); made.setColor(color.current); s = stage.current = made; setCanChain(true); busy = 2;
    };
    f.onRoom = (v, yaw) => { chainMoves = live.current && s ? s.step(dt, v, yaw, real) : false; };
    f.onMove = (p, landed) => {
      if (f.time > 3.7 || landed) setDown(true);
      setBeat(p < 0.045 ? 'land' : p > BEATS.thread[0] && p < BEATS.thread[1] ? 'thread' : p >= BEATS.room - 0.03 ? 'room' : p > BEATS.box + 0.03 ? 'velvet' : 'move');
      if (p !== scroll) quiet = performance.now();
      if (landed && !asked && performance.now() - quiet > 500 && p >= BEATS.room - 0.05 && f.rail.full(color.current)) fetchStage().catch((e) => console.warn('[chain unavailable]', e)); // never while something moves
    };

    let could = false;
    const frame = (now: number) => {
      raf = requestAnimationFrame(frame);
      real = Math.min(0.5, (now - last) / 1000); dt = Math.min(real, 1 / 20); last = now;
      const can = f.turnReady && scroll >= BEATS.room - 0.004; if (can !== could) { could = can; setTurnable(can); }
      const there = can && Boolean(s?.ready); if (there !== live.current) { live.current = there; since = now; over.style.opacity = there ? '1' : '0'; busy = 2; f.touch(); }
      if (there && !dressed && now - since > 400) { dressed = true; s!.wearChain(); f.touch(); }
      if (busy <= 0) return;
      f.scroll = scroll; if (chainMoves) f.touch(); busy = f.step(dt) || chainMoves || (can && !asked) || (there && !dressed) ? 2 : busy - 1; // stays awake until the chain is there
    };
    const play = () => { cancelAnimationFrame(raf); if (seen && !document.hidden) { last = performance.now(); raf = requestAnimationFrame(frame); } };

    size(); const ro = new ResizeObserver(size); ro.observe(box); ro.observe(panel.current!); ro.observe(controls.current!);
    const io = new IntersectionObserver(([e]) => { seen = e.isIntersecting; play(); }); io.observe(el);
    addEventListener('scroll', read, { passive: true }); document.addEventListener('visibilitychange', play);
    // a finger on the chain moves the chain, not the page
    const hold = (e: TouchEvent) => { if (grip.current === 'chain' && e.cancelable) e.preventDefault(); };
    box.addEventListener('touchstart', hold, { passive: false }); box.addEventListener('touchmove', hold, { passive: false });
    f.setColor(color.current);
    f.load((share) => !gone && setProgress(share)).then(() => {
      if (gone) return; since = performance.now(); if (scroll > 0.02) f.skipIntro();
      box.append(under, over); under.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 300 }); size(); play();
    }).catch((e) => { console.warn('[film unavailable]', e); if (!gone) setStill(true); });
    if (process.env.NODE_ENV !== 'production' || location.hash === '#test') Object.assign(window, { __film: f, __stage: () => s, __live: () => live.current });
    return () => {
      gone = true; cancelAnimationFrame(raf); ro.disconnect(); io.disconnect(); removeEventListener('scroll', read); document.removeEventListener('visibilitychange', play);
      box.removeEventListener('touchstart', hold); box.removeEventListener('touchmove', hold); under.remove(); over.remove(); f.dispose(); s?.dispose(); film.current = stage.current = null; live.current = false;
    };
  }, []);

  useEffect(() => { film.current?.setColor(selectedColor); stage.current?.setColor(selectedColor); wake.current(); }, [selectedColor]);

  // The header sits on top of the story, so its colour follows what is behind it.
  const room = still || beat === 'room';
  const dark = room || beat === 'velvet' || beat === 'thread';
  useEffect(() => { document.documentElement.dataset.story = dark ? 'dark' : 'light'; }, [dark]);

  const at = (e: React.PointerEvent) => { const r = e.currentTarget.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top] as const; };
  const release = (e: React.PointerEvent) => {
    if (grip.current === 'chain') { stage.current?.up(...at(e), performance.now()); setChainUsed(true); }
    else if (grip.current === 'turn') film.current?.letGo();
    grip.current = null; wake.current();
  };
  const pointer = {
    onPointerDown: (e: React.PointerEvent) => {
      if (!turnable || !film.current) return;
      grip.current = live.current && stage.current?.down(...at(e), performance.now()) ? 'chain' : 'turn'; lastX.current = e.clientX; e.currentTarget.setPointerCapture(e.pointerId); wake.current();
    },
    onPointerMove: (e: React.PointerEvent) => {
      if (grip.current === 'chain') stage.current?.move(...at(e));
      else if (grip.current === 'turn') { film.current?.drag(e.clientX - lastX.current); lastX.current = e.clientX; }
      else { if (e.pointerType === 'mouse' && live.current) (e.currentTarget as HTMLElement).style.cursor = stage.current?.over(...at(e)) ? 'pointer' : ''; return; }
      wake.current();
    },
    onPointerUp: release,
    onPointerCancel: release,
  };
  const view = (angle: number) => () => { film.current?.turnTo(angle); wake.current(); };
  const act = (what: (s: Stage) => void) => () => { if (stage.current) what(stage.current); wake.current(); };
  const link = 'h-11 px-3 text-sm font-semibold underline-offset-4 hover:underline';

  return (
    <section ref={section} id="story" aria-label="Embroidered Edition" className={`relative ${still ? '' : 'h-[850svh] motion-reduce:h-[100svh]'}`}>
      <div className="story-bg sticky top-0 h-[100svh] min-h-[560px] flat:min-h-[340px] overflow-hidden">
        <div ref={holder} {...pointer} className={`absolute inset-0 touch-pan-y select-none ${turnable ? 'cursor-grab active:cursor-grabbing' : ''}`}>
          {still && (
            <picture>
              <source media="(orientation: portrait)" srcSet={`/velvet/tall-${selectedColor}.webp`} />
              <img src={`/velvet/wide-${selectedColor}.webp`} alt="" className="w-full h-full object-cover object-top" />
            </picture>
          )}
        </div>

        {/* 1. The landing */}
        <div data-on={!still && beat === 'land' && down} className="story-fade absolute inset-x-0 bottom-0 px-5 sm:px-10 lg:px-14 pb-7 sm:pb-10 pointer-events-none">
          <h1 className="display text-obsidian-950 text-[clamp(2.1rem,6.2vw,5.25rem)] tiny:text-[1.75rem] flat:text-[1.6rem] max-w-[13ch] flat:max-w-none">Embroidered oversized T-shirt</h1>
          <div className="mt-4 sm:mt-6 flex flex-wrap items-center gap-x-6 gap-y-4 pointer-events-auto">
            <a href="#choose" className="inline-flex items-center h-12 px-6 bg-obsidian-950 text-white font-semibold hover:bg-burgundy-700 transition-colors">
              Shop now, ₹{PRODUCT_PRICE.toLocaleString('en-IN')}
            </a>
            <span className="inline-flex items-center gap-2 text-base font-medium text-obsidian-950">
              <ArrowDown className="w-4 h-4 motion-safe:animate-bounce" aria-hidden /> Scroll to open the box
            </span>
          </div>
        </div>
        {progress < 1 && !still && (
          <div className="absolute left-0 bottom-0 h-1 bg-burgundy-700 transition-[width] duration-300" style={{ width: `${progress * 100}%` }} role="progressbar" aria-label="Loading the film" aria-valuenow={Math.round(progress * 100)} />
        )}

        {/* 2. The close-up */}
        <p data-on={!still && beat === 'thread'} className="story-fade display absolute left-5 sm:left-10 lg:left-14 bottom-10 sm:bottom-14 landscape:left-[58%] landscape:bottom-auto landscape:top-[30%] text-white text-[clamp(1.75rem,4.4vw,3.75rem)] landscape:text-[clamp(1.4rem,3.1vw,3.75rem)] max-w-[12ch] landscape:max-w-[9ch]">
          Flowers down both sleeves, in real thread
        </p>

        {/* 3. The room: turn it, dress it, buy it */}
        <div data-on={room} className="story-fade absolute inset-0 pointer-events-none flex flex-col justify-end beside:justify-center beside:items-end beside:pr-14 xl:beside:pr-24 flat:pr-5 flat:pt-12">
          <div ref={controls} className={`self-center beside:absolute beside:left-[36%] beside:-translate-x-1/2 beside:bottom-6 mb-2 beside:mb-0 short:mb-0 flat:bottom-0 flat:left-[30%] tiny:self-stretch tiny:bg-white tiny:!text-obsidian-950 tiny:border-b tiny:border-cream-300 text-center transition-opacity duration-300 ${turnable ? 'pointer-events-auto' : 'opacity-0'} text-white`}>
            <p className="text-sm font-medium inline-flex items-center gap-2 px-5 text-balance flat:hidden tiny:hidden" aria-live="polite">
              <MoveHorizontal className="w-5 h-5 shrink-0 hidden sm:block" aria-hidden />
              <span>Drag to turn or shake{chain && !chainUsed && <>. Tap a clasp to open it<span className="short:hidden">, or drag it to move the chain</span>.</>}</span>
            </p>
            <div className="flex items-center justify-center">
              {VIEWS.map((v) => <button key={v.label} type="button" onClick={view(v.angle)} className={link}>{v.label}</button>)}
              {canChain && <button type="button" onClick={act((s) => (s.hasChain ? s.removeChain() : s.wearChain()))} className={link}>{chain ? 'Take chain off' : 'Put chain on'}</button>}
            </div>
          </div>
          <div ref={panel} className="w-full beside:w-[380px] flat:w-[320px] pointer-events-auto">
            <BuyPanel stock={stock} />
          </div>
        </div>
      </div>
      <div id="choose" className={`absolute left-0 ${still ? 'top-0' : 'bottom-[118svh]'} scroll-mt-0`} style={{ scrollMarginTop: 0 }} aria-hidden />
    </section>
  );
}
