import type { GarmentColor } from '@stoncrops/types';
import plan from './moments.json';
import { Rail, SHOT, type View } from './rail';
import { Pool, Reel } from './reel';
import { Sway } from './sway';

/**
 * The filmed story (3d/src). The opening, from the owner's own video, plays by itself; after that every point of the scroll has
 * its picture, 560 of them, and two neighbours are blended, so the movement has no steps. The shirt rises out of the box, and
 * while it hangs in the air it becomes the shirt of the owner's video. A velvet curtain closes behind it (rail.ts), the scroll
 * turns the shirt once around, and at the end a hand can turn it.
 */
export const BEATS = { box: plan.moments[plan.moments.length - 1], closed: 0.735, velvet: 0.745, thread: [0.755, 0.825], turned: 0.93, room: 0.95 } as const;
const STEPS = 5, FROM = plan.from_ * STEPS, LAST = (plan.moments.length - 1) * STEPS, TURN = Math.PI * 2;
type Shape = 'wide' | 'tall';
const SHAPE = { wide: 16 / 9, tall: 9 / 16 };
/** Where the real shirt hangs in the last picture of the film (3d/velvet/join.py): its hook, and one pixel of its video, as shares of the picture. */
const OUT = { wide: { x: 0.5, y: 0.078, zoom: 9.6e-4 }, tall: { x: 0.5, y: 0.165, zoom: 5.32e-4 } };
const SIZE: Record<Shape, [number, number]> = { wide: [2560, 1440], tall: [1080, 1920] };
const soft = (a: number, b: number, v: number) => { const t = Math.max(0, Math.min(1, (v - a) / (b - a))); return t * t * (3 - 2 * t); };

/** Where the picture is cut at the top. Upright tablets keep more of the top instead of cutting evenly. */
const cutTop = (w: number, h: number, H: number, tall: boolean) => (tall && w >= 600 ? Math.min((H - h) / 2, Math.max(0, H * 0.1 - 72)) : (H - h) / 2);
/** The picture that belongs to a point of the scroll. */
function pictureAt(p: number): number {
  const m = plan.moments; if (p >= m[m.length - 1]) return LAST; let a = 0, b = m.length - 1; while (b - a > 1) { const c = (a + b) >> 1; if (m[c] <= p) a = c; else b = c; } return (a + (p - m[a]) / (m[b] - m[a])) * STEPS;
}

const VERT = `#version 300 es
in vec2 q; uniform vec4 box; uniform vec4 cut; out vec2 uv; out vec2 at; void main() { uv = q; at = mix(box.xy, box.zw, q); gl_Position = vec4(at.x * 2. - 1., 1. - at.y * 2., 0., 1.); }`;
const FRAG = `#version 300 es
precision highp float; in vec2 uv; in vec2 at; uniform sampler2D a, b, moves; uniform vec2 far; uniform float share, soft, wipe; out vec4 o;
void main() { vec2 d = share > 0. && share < 1. ? texture(moves, uv).rg * far : vec2(0.); vec3 c = mix(texture(a, uv - d * share).rgb, texture(b, uv + d * (1. - share)).rgb, share); // both pictures are moved onto each other before they are mixed
  vec2 e = min(uv, 1. - uv) / max(soft, 1e-5); float k = soft > 0. ? smoothstep(0., 1., min(1., min(e.x, e.y))) : 1.;
  if (wipe < 1.) k *= smoothstep(0., .16, wipe * 1.22 - at.y - .02 * sin(at.x * 9. + 1.) - .010 * sin(at.x * 31.)); o = vec4(c * k, k); }`;

/** Two pictures that are mixed: `lo` is the number of the first, `apart` how many pictures lie between them. */
type Pick = { a: WebGLTexture; b: WebGLTexture; share: number; at: number; lo: number; apart: number };

export class Film {
  /** Point of the scroll, 0 to 1. */
  scroll = 0;
  /** Called with the point of the story on screen. */
  onMove?: (p: number, landed: boolean) => void;
  /** Called when most of the picture has changed to a new colour. */
  onColor?: (c: GarmentColor) => void;
  shape: Shape = 'wide';
  /** Called when a picture of the room was drawn: where the video lies on the screen, and how the shirt is turned. */
  onRoom?: (v: View, yaw: number) => void;
  /** The movement of the shirt on its hanger. */
  sway = new Sway();
  readonly rail: Rail;
  /** The free part of the screen for the shirt in the room, in CSS pixels. */
  private place = { x: 0, top: 0, bottom: 1 };
  /** How far a hand has turned the shirt, on top of the turn of the scroll. */
  private hand = { now: 0, goal: 0, v: 0, held: false };

  private gl: WebGL2RenderingContext; private prog!: WebGLProgram; private u: Record<string, WebGLUniformLocation | null> = {};
  private reels = new Map<string, Reel>(); private loading = new Map<string, Promise<void>>();
  private color: GarmentColor = 'white'; private from: GarmentColor | null = null; private wipe = 1;
  private t = 0; private p = 0; private v = 0; private rest = 0; private way = 1; private lastPic = -1; private dead = false; private dirty = true;
  private css: [number, number] = [1, 1]; private pool: Pool; private speed = 0;

  constructor(private canvas: HTMLCanvasElement) {
    const gl = canvas.getContext('webgl2', { alpha: false, antialias: false, depth: false, powerPreference: 'high-performance', desynchronized: false }); if (!gl) throw new Error('no webgl'); this.gl = gl; this.pool = new Pool(gl);
    const sh = (type: number, src: string) => { const s = gl.createShader(type)!; gl.shaderSource(s, src); gl.compileShader(s); return s; };
    const p = (this.prog = gl.createProgram()!); gl.attachShader(p, sh(gl.VERTEX_SHADER, VERT)); gl.attachShader(p, sh(gl.FRAGMENT_SHADER, FRAG)); gl.linkProgram(p); gl.useProgram(p);
    for (const n of ['box', 'a', 'b', 'moves', 'far', 'share', 'soft', 'wipe']) this.u[n] = gl.getUniformLocation(p, n);
    this.quad = gl.createVertexArray()!; gl.bindVertexArray(this.quad); gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([0, 0, 1, 0, 0, 1, 1, 1]), gl.STATIC_DRAW); const q = gl.getAttribLocation(p, 'q'); gl.enableVertexAttribArray(q); gl.vertexAttribPointer(q, 2, gl.FLOAT, false, 0, 0);
    gl.uniform1i(this.u.a, 0); gl.uniform1i(this.u.b, 1); gl.uniform1i(this.u.moves, 3);
    gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA); this.rail = new Rail(gl, () => { this.dirty = true; });
  }

  // ---------------------------------------------------------------- strips
  private get part() { return { intro: `${this.shape}-intro`, open: `${this.shape}-open`, story: (c: string) => `${this.shape}-${c}` }; }
  private reel(name: string, progress?: (share: number) => void): Reel {
    let r = this.reels.get(name);
    if (!r) { const small = Math.min(...this.css) < 600; r = new Reel(this.gl, this.pool, `/film/${name}.reel`, small ? 11 : 13); r.onPicture = () => { this.dirty = true; }; this.reels.set(name, r); const l = r.load(progress); this.loading.set(name, l); l.catch(() => {}); }
    return r;
  }
  /** The opening first, then the rest in the order it is needed. Resolves when the first picture can be shown. */
  async load(progress: (share: number) => void) {
    void this.learn(this.shape).catch(() => {});
    if (this.scroll > BEATS.box) { await this.velvet(this.color, progress); void this.rest_(); return; }
    const first = this.scroll > 0.02 ? (this.scroll > 0.35 ? this.part.story(this.color) : this.part.open) : this.part.intro;
    // it starts as soon as the rest will arrive faster than it is played
    const from = performance.now(); let go = false;
    await new Promise<void>((ok, bad) => { this.reel(first, (s) => { const left = ((performance.now() - from) / 1000) * (1 - s) / Math.max(s, 0.01); go ||= s >= 0.12 && left < 3.2; progress(go ? 1 : Math.min(0.99, s * 1.4)); if (go) ok(); }); this.loading.get(first)!.then(ok, bad); });
    void this.rest_();
  }
  private velvet(c: GarmentColor, progress?: (s: number) => void) { return this.rail.load(c, Math.min(...this.css) < 600, this.shape, progress); }
  private async rest_() {
    try { if (this.p >= BEATS.box) await this.velvet(this.color); await Promise.all([...this.loading.values()]); for (const n of [this.part.open, this.part.story(this.color)]) { this.reel(n); await this.loading.get(n); if (this.dead) return; } await this.velvet(this.color); } catch (e) { console.warn('[film]', e); }
  }
  /** Gets the other colour ready, so that changing it is instant. */
  async other(c: GarmentColor) { try { await this.velvet(c); } catch (e) { console.warn('[film]', e); } }
  setColor(c: GarmentColor) {
    if (c === this.color) return; this.dirty = true;
    if (c === this.from && this.wipe === 0) { this.color = c; this.from = null; this.wipe = 1; return; } // changed back before anything was seen
    if (this.reels.size) { this.from = this.color; this.wipe = 0; } else this.onColor?.(c); this.color = c; if (this.reels.size) void this.rest_();
  }
  setShape(s: Shape) { if (s === this.shape) return; this.shape = s; this.dirty = true; if (this.reels.size) { void this.learn(s).catch(() => {}); for (const [n, r] of this.reels) { r.dispose(); this.reels.delete(n); this.loading.delete(n); } if (!this.landed) this.skipIntro(); void this.rest_(); } }
  /** `room` says where the shirt has space in the room: its middle, and the free height. */
  resize(w: number, h: number, room: { x: number; top: number; bottom: number }) {
    this.css = [w, h]; this.place = room; const [iw, ih] = SIZE[this.shape], k = Math.min(window.devicePixelRatio || 1, 2, Math.sqrt(4.2e6 / (w * h)), Math.max(iw / w, ih / h)); const W = Math.round(w * k), H = Math.round(h * k); if (this.canvas.width !== W || this.canvas.height !== H) { this.canvas.width = W; this.canvas.height = H; this.gl.viewport(0, 0, W, H); } this.dirty = true;
  }

  // ---------------------------------------------------------------- time
  private get introEnd() { return ((this.reels.get(this.part.intro)?.count || 262) - 1) / 60; }
  /** Seconds since the opening began. */
  get time() { return this.t; }
  private skip = false;
  skipIntro() { this.skip = true; this.t = this.introEnd; this.p = this.scroll; this.v = 0; }
  get landed() { return this.skip || this.t >= this.introEnd; }
  get point() { return this.p; }
  /** True when a hand can turn the shirt. */
  get turnReady() { return this.landed && this.p >= BEATS.room - 0.004 && this.rail.ready(this.color, this.shape); }

  // ---------------------------------------------------------------- the hand on the shirt
  /** `dx` in CSS pixels. The shirt follows the hand directly; a quick movement also makes it swing. */
  drag(dx: number) { const wide = 330 * this.view(1).zoom, near = this.css[0] < this.css[1] ? 0.6 : 1; this.hand.held = true; this.hand.goal -= (dx / wide) * 1.15; this.sway.shake((dx / this.css[0]) * 0.9 * near); }
  /** Let go: the shirt turns on a little and comes to rest on a filmed picture. */
  letGo() { const h = this.hand; h.held = false; h.goal = this.rail.filmed(h.goal + Math.max(-1.1, Math.min(1.1, h.v * 0.16)), this.color); }
  turnTo(to: number) { const h = this.hand, at = this.rail.filmed(to, this.color); h.held = false; h.goal = at + Math.round((h.now - at) / TURN) * TURN; }
  /** Draw again, although the shirt itself does not move: the chain does. */
  touch() { this.dirty = true; }
  /** The scroll turns the shirt once around, and slowly while the flowers on the sleeve face the viewer. */
  private calm = 0;
  private get byScroll() { const t = Math.max(0, Math.min(1, (this.p - BEATS.velvet) / (BEATS.turned - BEATS.velvet))); return TURN * (0.2 * soft(0, 0.44, t) + 0.8 * soft(0.3, 1, t)); }
  private turn(dt: number): boolean {
    const h = this.hand; if (this.scroll < BEATS.room - 0.01 && !h.held) h.goal = Math.round(h.now / TURN) * TURN; // scrolling back: the scroll turns it again
    const was = h.now; if (dt > 0) { if (h.held) { h.now += (h.goal - h.now) * (1 - Math.exp(-38 * dt)); h.v += ((h.now - was) / dt - h.v) * (1 - Math.exp(-20 * dt)); } else { const w = 7.5, e = Math.exp(-w * dt), d = h.now - h.goal, q = (h.v + w * d) * dt; h.now = h.goal + (d + q) * e; h.v = (h.v - w * q) * e; } }
    if (!h.held && Math.abs(h.now - h.goal) < 3e-4 && Math.abs(h.v) < 3e-3) { h.now = h.goal; h.v = 0; }
    return h.now !== was;
  }

  /** Moves on by `dt` seconds. Returns true while something still changes. */
  step(dt: number): boolean {
    if (!this.landed) { this.t = Math.min(this.introEnd, this.t + dt * (this.scroll > 0.02 ? 2.5 : 1)); this.dirty = true; if (this.landed) this.p = 0; }
    else {
      // a weight on a spring follows the scroll: it starts softly, never jerks and never overshoots
      const w = 14, e = Math.exp(-w * dt), d = this.p - this.scroll, q = (this.v + w * d) * dt; const was = this.p; this.p = this.scroll + (d + q) * e; this.v = (this.v - w * q) * e; if (Math.abs(this.p - this.scroll) < 1e-5 && Math.abs(this.v) < 1e-4) { this.p = this.scroll; this.v = 0; } if (this.p !== was) { this.way = this.p > was ? 1 : -1; this.dirty = true; }
    }
    if (this.wipe < 1 && this.canShow(this.color)) { const was = this.wipe; this.wipe = Math.min(1, was + dt / 1.1); if (was < 0.5 && this.wipe >= 0.5) this.onColor?.(this.color); this.dirty = true; if (this.wipe >= 1) { this.from = null; if (!this.hand.held && this.hand.now === this.hand.goal) this.hand.goal = this.rail.filmed(this.hand.goal, this.color); } }
    const f = pictureAt(this.p); this.speed = this.landed ? this.speed * 0.5 + Math.abs(f - this.lastPic) * 0.5 : 0; this.lastPic = f; const still = this.landed && this.p === this.scroll, want = still ? Math.round(f / STEPS) * STEPS - f : 0; if (Math.abs(want - this.rest) > 1e-3) { this.rest += (want - this.rest) * (1 - Math.exp(-7 * dt)); this.dirty = true; } else this.rest = want; // at rest exactly one filmed picture is shown, never a calculated one
    const moves = this.p !== this.scroll || this.hand.held || this.hand.now !== this.hand.goal || this.wipe < 1; this.calm = moves ? 0 : this.calm + dt; const more = this.rail.settle(this.color, this.calm < 0.2, this.p > BEATS.box - 0.14), inside = this.landed && this.p > BEATS.box; if (this.turn(dt)) this.dirty = true;
    if (inside && this.sway.step(dt)) this.dirty = true;
    const busy = this.dirty; if (this.dirty) { this.dirty = false; this.draw(f + this.rest); }
    this.onMove?.(this.landed ? this.p : 0, this.landed);
    return busy || more || this.calm < 0.25 || this.dirty || !this.landed || this.p !== this.scroll || this.wipe < 1;
  }
  /** Is the place on screen ready in this colour? Asking for it also gets it ready. */
  private canShow(c: GarmentColor): boolean {
    const f = pictureAt(this.p); if (!this.landed || f < FROM) return true; if (this.p > BEATS.box && !this.rail.ready(c, this.shape)) { void this.other(c); return false; } if (this.p >= BEATS.velvet) return true;
    const r = this.reels.get(this.part.story(c)); if (!r?.count) return false;
    const i = Math.min(r.count - 1, Math.round(f - FROM)); if (this.wipe === 0) r.aim(i, 1); const n = r.near(i); return Boolean(n && Math.abs(n.i - i) < 8);
  }

  // ---------------------------------------------------------------- picture
  private cover(): [number, number, number, number] { const [w, h] = this.css, a = SHAPE[this.shape], H = Math.max(h, w / a), W = H * a, x = (W - w) / 2, y = cutTop(w, h, H, this.shape === 'tall'); return [-x / w, -y / h, (W - x) / w, (H - y) / h]; }
  private put(box: [number, number, number, number], a: WebGLTexture, b: WebGLTexture, share: number, soft: number, wipe: number) { const gl = this.gl; gl.useProgram(this.prog); gl.bindVertexArray(this.quad); gl.uniform4f(this.u.box, ...box); gl.uniform1f(this.u.share, share); gl.uniform1f(this.u.soft, soft); gl.uniform1f(this.u.wipe, wipe); gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, b); gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, a); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4); }
  /** The two neighbouring pictures of a point of the strip, or the nearest one that is ready. */
  private pick(r: Reel, f: number, way: number): Pick | null {
    const n = r.count; if (!n) return null; const wrap = (k: number) => Math.max(0, Math.min(n - 1, k)); r.aim(wrap(way < 0 ? Math.ceil(f) : Math.floor(f)), way, this.speed); this.gl.activeTexture(this.gl.TEXTURE0);
    const st = r.stride, lo = Math.floor(f / st) * st, a = wrap(lo), b = wrap(lo + st); if (r.has(a) && (f === lo || r.has(b))) return { a: r.near(a)!.tex, b: r.near(f === lo ? a : b)!.tex, share: (f - lo) / st, at: f, lo, apart: st };
    this.dirty = true; const near = r.near(wrap(Math.round(f))); return near && { a: near.tex, b: near.tex, share: 0, at: near.i, lo: near.i, apart: 0 };
  }
  private quad!: WebGLVertexArrayObject;
  private strip(r: Reel, f: number, way: number, box: [number, number, number, number], soft: number, wipe: number, first = -1) { this.gl.useProgram(this.prog); const t = this.pick(r, f, way); if (!t) return; if (first >= 0) this.follow(Math.floor((t.lo + first) / STEPS), t.apart / STEPS); this.put(box, t.a, t.b, t.share, soft, wipe); this.follow(-1, 0); }
  // How everything moves from one filmed picture to the next (written by 3d/src/7_web.py moves).
  private ways = new Map<Shape, { w: number; h: number; top: Float32Array; d: Int8Array }>(); private wayTex: WebGLTexture | null = null; private wayAt = '';
  private async learn(s: Shape) {
    if (this.ways.has(s) || !('DecompressionStream' in window)) return; const q = await fetch(`/film/${s}-moves.bin`); if (!q.ok || !q.body) return; const b = await new Response(q.body.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer(); if (this.dead) return;
    const [w, h, n] = new Float32Array(b, 0, 3); this.ways.set(s, { w, h, top: new Float32Array(b, 12, n), d: new Int8Array(b, 12 + n * 4) }); this.dirty = true;
  }
  /** Gets the movement after filmed picture `k` ready for the next drawing; -1 for none. */
  private follow(k: number, share: number) {
    const gl = this.gl, m = this.ways.get(this.shape), n = m && k >= 0 ? Math.min(k, m.top.length - 1) : -1; if (!m || n < 0) { gl.uniform2f(this.u.far, 0, 0); return; }
    const id = `${this.shape}${n}`; gl.activeTexture(gl.TEXTURE3);
    if (id !== this.wayAt) {
      if (!this.wayTex) { this.wayTex = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, this.wayTex); for (const [p, v] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, p, v); }
      const size = m.w * m.h * 2; gl.bindTexture(gl.TEXTURE_2D, this.wayTex); gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RG8_SNORM, m.w, m.h, 0, gl.RG, gl.BYTE, m.d.subarray(n * size, (n + 1) * size)); gl.pixelStorei(gl.UNPACK_ALIGNMENT, 4); this.wayAt = id;
    }
    gl.activeTexture(gl.TEXTURE0); gl.uniform2f(this.u.far, m.top[n] * share, m.top[n] * share);
  }
  /** Where the video lies on the screen: `t` from 0, as the shirt left the box, to 1, its place in the room. */
  private view(t: number): View {
    const [w, h] = this.css, b = this.cover(), o = OUT[this.shape], H = (b[3] - b[1]) * h, W = (b[2] - b[0]) * w, [, hy] = SHOT.hook, z0 = o.zoom * H, x0 = b[0] * w + o.x * W, y0 = b[1] * h + o.y * H;
    const { x, top, bottom } = this.place, z1 = Math.min((bottom - top) / (SHOT.hem - SHOT.top), (w * 0.95) / 690, (Math.min(x, w - x) * 1.02) / 330), y1 = top + (hy - SHOT.top) * z1 + Math.max(0, (bottom - top - (SHOT.hem - SHOT.top) * z1) * 0.35);
    return { x: x0 + (x - x0) * t, y: y0 + (y1 - y0) * t, zoom: z0 * Math.pow(z1 / z0, t) };
  }
  private scene(c: GarmentColor, f: number, wipe: number, first: boolean) {
    const box = this.cover();
    if (!this.landed) { const r = this.reels.get(this.part.intro); if (r) this.strip(r, this.t * 60, 1, box, 0, wipe); const n = this.reels.get(this.part.open); if (n && this.t > this.introEnd - 0.4) n.aim(0, 1); return; }
    const inside = this.p > BEATS.box, ready = this.rail.ready(c, this.shape);
    if (!inside || !ready) {
      const late = f >= FROM, name = late ? this.part.story(c) : this.part.open, r = this.reels.get(name), g = late ? f - FROM : f;
      if (r) this.strip(r, g, this.way, box, 0, wipe, late ? FROM : 0); if (!r?.count || !r.near(0)) this.dirty = true;
      // get the neighbouring strip ready before it is needed
      const story = this.reels.get(this.part.story(c)), open = this.reels.get(this.part.open); if (!late && f > FROM - 24) story?.aim(0, 1); if (late && f < FROM + 24) open?.aim(FROM, -1); return;
    }
    // the box and the sky, the curtain closing in front of them, and before all of it the shirt, which never disappears
    const [w, h] = this.css, shut = soft(BEATS.box + 0.004, BEATS.closed, this.p), v = this.view(soft(BEATS.box, BEATS.closed, this.p)), yaw = this.byScroll + this.hand.now, real = Math.min(1, Math.max(0, (this.p - BEATS.closed) / (BEATS.velvet - BEATS.closed)));
    if (first && shut < 1) { const air = this.rail.air(this.shape)!; this.put(box, air, air, 0, 0, 1); this.reels.get(this.part.story(c))?.aim(LAST - FROM, -1); }
    if (first) this.rail.curtain(v, w, h, shut); if (real < 1) this.rail.cutout(c, v, w, h, wipe); if (real > 0) this.rail.shirt(c, yaw, this.sway, v, w, h, wipe, first ? 1 : 0, real);
    if (c === this.color || !this.from) this.onRoom?.(v, yaw);
  }
  private draw(f: number) {
    if (this.from && this.wipe < 1) { this.scene(this.from, f, 1, true); if (this.wipe > 0 || this.canShow(this.color)) this.scene(this.color, f, Math.max(this.wipe, 1e-4), false); }
    else this.scene(this.color, f, 1, true);
    // strips that are far away give their memory back
    const late = this.landed ? pictureAt(this.p) : -1; for (const [n, r] of this.reels) { const mine = n.endsWith(this.color) || (this.from && n.endsWith(this.from)); if ((n.endsWith('intro') && this.landed) || (n.endsWith('open') && late > FROM + 60) || (n === this.part.story(this.color) && late < FROM - 60 && this.landed) || (!n.endsWith('intro') && !n.endsWith('open') && !mine) || (this.p > BEATS.velvet + 0.05 && this.rail.ready(this.color, this.shape))) r.rest(); }
  }
  dispose() { this.dead = true; for (const r of this.reels.values()) r.dispose(); this.reels.clear(); this.rail.dispose(); this.gl.deleteTexture(this.wayTex); this.gl.getExtension('WEBGL_lose_context')?.loseContext(); }
}
