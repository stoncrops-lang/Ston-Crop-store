import type { GarmentColor } from '@stoncrops/types';
import type { Sway } from './sway';

/**
 * The shirt on the gold rail: the owner's own videos, one for each colour (3d/velvet). What is on screen is the video itself,
 * with its real curtain and shadow; only beside it the curtain goes on. Every picture of the turn is kept on the graphics chip, so
 * turning the shirt never waits for anything. When a hand shakes the shirt, it swings on its hook in one piece, and only
 * then its outline is used to keep the curtain still. Nothing ever bends or stretches the filmed cloth.
 */
/** Places in the video: the hook on the rail, the piece that holds the shirt, and metres per pixel. */
export const SHOT = { hook: [362, 214], x: 20, y: 196, w: 700, h: 920, metre: 0.00125, top: 190, hem: 1096, half: 330 } as const;
const ROOM = { full: { w: 2897, left: -820 }, small: { w: 1520, left: -398 } } as const; // the curtain, in the same pixels
const TURN = Math.PI * 2;
/** Where the video lies on the screen: the hook in CSS pixels, and how large one pixel of the video is. */
export type View = { x: number; y: number; zoom: number };
type Head = { n: number; w: number; h: number; lift: number; yaw: number[]; order: number[]; sizes: number[] };

const HEAD = `#version 300 es
precision highp float;`;
const FULL = `${HEAD} in vec2 q; void main() { gl_Position = vec4(q * 2. - 1., 0., 1.); }`;
// a picture arrives as one image: colour above, outline and shadow below. It is stored in half the memory: brightness in full size, the rest in half size
const KEEP_Y = `${HEAD} uniform sampler2D s; out vec4 o; void main() { o = vec4(dot(texelFetch(s, ivec2(gl_FragCoord.xy), 0).rgb, vec3(.299, .587, .114))); }`;
const KEEP_C = `${HEAD} uniform sampler2D s; uniform ivec2 size; out vec4 o; void main() { ivec2 p = ivec2(gl_FragCoord.xy); vec3 c = vec3(0.); for (int i = 0; i < 4; i++) c += texelFetch(s, p * 2 + ivec2(i & 1, i >> 1), 0).rgb * .25;
  float y = dot(c, vec3(.299, .587, .114)); o = vec4((c.b - y) * .564 + .5, (c.r - y) * .713 + .5, texelFetch(s, ivec2(p.x, size.y + p.y), 0).g, texelFetch(s, ivec2(size.x / 2 + p.x, size.y + p.y), 0).g); }`;
const WIPE = 'float wiped(vec2 at) { return wipe >= 1. ? 1. : smoothstep(0., .16, wipe * 1.22 - at.y - .02 * sin(at.x * 9. + 1.) - .010 * sin(at.x * 31.)); }';
const WALL_V = `${HEAD} in vec2 q; out vec2 at; void main() { at = q; gl_Position = vec4(q.x * 2. - 1., 1. - q.y * 2., 0., 1.); }`;
// the curtain and its rail close from both sides and meet behind the hook of the hanger
const WALL_F = `${HEAD} in vec2 at; uniform sampler2D s; uniform vec4 part; uniform float shut, mid; out vec4 o; void main() {
  if (shut >= 1.) { vec2 p = 1. - abs(1. - abs(part.xy + at * part.zw)); o = vec4(pow(texture(s, p).rgb, vec3(1.6667)), 1.); return; }
  float open = 1. - shut, side = at.x < mid ? 1. : -1., wave = open * (.010 * sin(at.y * 5. + side) + .004 * sin(at.y * 17.)), edge = mid - side * open * (side > 0. ? mid : 1. - mid) * 1.06 + side * wave - side * open * .012;
  float in_ = (edge - at.x) * side; // how far inside the cloth, in widths of the screen
  vec2 uv = part.xy + vec2(at.x + (mid - edge), at.y) * part.zw, p = 1. - abs(1. - abs(uv)); // beyond its edges the curtain goes on, mirrored
  float k = smoothstep(-.0012, .0012, in_), fold = 1. - open * .75 * exp(-max(in_, 0.) * 46.), ahead = min(1., open * 8.) * .42 * exp(min(in_, 0.) * 30.);
  o = vec4(pow(texture(s, p).rgb, vec3(1.6667)) * fold * k, max(k, ahead * step(.0001, shut))); }`;
const PLAIN_F = `${HEAD} in vec2 uv; in vec2 at; uniform sampler2D s; uniform float wipe; out vec4 o; ${WIPE} void main() { o = texture(s, uv) * wiped(at); }`;
const SHIRT_V = `${HEAD} in vec2 q; uniform vec4 view; uniform vec2 screen; out vec2 uv; out vec2 at; void main() { uv = q; at = (view.xy + (vec2(${SHOT.x}., ${SHOT.y}.) + q * vec2(${SHOT.w}., ${SHOT.h}.) - vec2(${SHOT.hook[0]}., ${SHOT.hook[1]}.)) * view.z) / screen; gl_Position = vec4(at.x * 2. - 1., 1. - at.y * 2., 0., 1.); }`;
const SHIRT_F = `${HEAD} in vec2 uv; in vec2 at; uniform sampler2D ya, ca, yb, cb, moves; uniform vec2 far; uniform float share, wipe, lift, shade, roll, fade; out vec4 o; ${WIPE}
vec4 one(sampler2D ty, sampler2D tc, vec2 p) { return vec4(texture(ty, p).r, texture(tc, p).rgb); } // brightness, colour, outline
void main() {
  // a swinging shirt is the same picture turned around the hook
  vec2 size = vec2(${SHOT.w}., ${SHOT.h}.), hook = vec2(${SHOT.hook[0] - SHOT.x}., ${SHOT.hook[1] - SHOT.y}.), r = uv * size - hook; float c0 = cos(roll), s0 = sin(roll); vec2 at0 = (hook + vec2(c0 * r.x - s0 * r.y, s0 * r.x + c0 * r.y)) / size;
  vec4 A = one(ya, ca, at0); float sun = texture(ca, uv).a;
  if (share > 0.) { // between two pictures both shirts are moved onto each other; the curtain stands still
    vec2 d = texture(moves, at0).rg * far, p = at0 - d * share, q = at0 + d * (1. - share); vec4 a = one(ya, ca, p), b = one(yb, cb, q), B = one(yb, cb, at0); float fa = (1. - A.w) * (1. - share) + .001 * (1. - share), fb = (1. - B.w) * share + .001 * share; vec4 still = mix(A, B, fb / (fa + fb)); // curtain is taken from the picture that shows curtain here
    float on = mix(a.w, b.w, share); A = vec4(mix(still, mix(a, b, share), smoothstep(.12, .6, on)).xyz, on); sun = mix(sun, texture(cb, uv).a, share);
  }
  vec2 b = A.yz - .5; vec3 rgb = pow(clamp(vec3(A.x + 1.402 * b.y, A.x - .344 * b.x - .714 * b.y, A.x + 1.772 * b.x), 0., 1.), vec3(lift));
  float swing = smoothstep(.0004, .006, abs(roll)), k = wiped(at) * fade; vec2 e = min(uv, 1. - uv) * size; float rim = smoothstep(0., 26., e.x) * smoothstep(0., 8., uv.y * size.y) * smoothstep(0., 30., (1. - uv.y) * size.y);
  float alpha = mix(rim, A.w * step(0., at0.x) * step(at0.x, 1.) * step(at0.y, 1.), swing), dark = mix(1., mix(1., sun, swing), shade);
  o = vec4(rgb * alpha * k, (1. - dark * (1. - alpha)) * k); }`;

/** One colour of the shirt, all the way around. */
class Shirt {
  head: Head | null = null; readonly ya: (WebGLTexture | null)[] = []; readonly ca: (WebGLTexture | null)[] = [];
  private bytes = new Uint8Array(0); private at: number[] = []; private got = 0; private open = new Set<number>(); private waiting: { i: number; b: ImageBitmap }[] = []; done = 0;
  /** This colour is on screen, or about to be. */
  urgent = false;
  loading: Promise<void> | null = null; moves: { w: number; h: number; top: Float32Array; d: Int8Array } | null = null;
  constructor(private rail: Rail, readonly name: GarmentColor) {}
  load(progress?: (s: number) => void) { return (this.loading ??= Promise.all([this.fetch(progress), this.learn().catch(() => {})]).then(() => {}).catch((e) => { this.loading = null; throw e; })); }
  /** How everything moves from one picture to the next. */
  private async learn() {
    if (!('DecompressionStream' in window)) return; const q = await fetch(`/velvet/${this.name}-moves.bin`); if (!q.ok || !q.body) return; const b = await new Response(q.body.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer();
    const [w, h, n] = new Float32Array(b, 0, 3); this.moves = { w, h, top: new Float32Array(b, 12, n), d: new Int8Array(b, 12 + n * 4) };
  }
  private async fetch(progress?: (s: number) => void) {
    const r = await fetch(`/velvet/${this.name}.pics`); if (!r.ok || !r.body) throw new Error(`shirt ${r.status}`); const total = Number(r.headers.get('content-length')) || 0, read = r.body.getReader(); let buf = new Uint8Array(Math.max(total, 1 << 20)); let got = 0;
    for (;;) {
      const { done, value } = await read.read(); if (this.rail.dead) { void read.cancel(); return; } if (done) break;
      if (got + value.length > buf.length) { const more = new Uint8Array(Math.max(buf.length * 2, got + value.length)); more.set(buf); buf = more; } buf.set(value, got); got += value.length; this.bytes = buf; this.got = got;
      if (!this.head && got > 4) { const n = new DataView(buf.buffer).getUint32(0, true); if (got >= 4 + n) { const h = JSON.parse(new TextDecoder().decode(buf.subarray(4, 4 + n))) as Head; let p = 4 + n; h.sizes.forEach((s) => { this.at.push(p); p += s; }); for (let i = 0; i < h.n; i++) this.ya.push(null), this.ca.push(null); this.head = h; } }
      this.pump(); if (total) progress?.(got / total);
    }
    progress?.(1); this.pump();
  }
  private next = 0;
  /** Unpacks the next pictures, a few at a time and beside the page, never in its way. */
  pump() {
    const h = this.head; if (!h || (this.rail.hold && !(this.urgent && !this.turns))) return;
    while (this.next < h.n && this.open.size + this.waiting.length < 3 && this.at[this.next] + h.sizes[this.next] <= this.got) {
      const k = this.next++, i = h.order[k]; this.open.add(i);
      createImageBitmap(new Blob([this.bytes.subarray(this.at[k], this.at[k] + h.sizes[k]) as BlobPart], { type: 'image/webp' }), { colorSpaceConversion: 'none', premultiplyAlpha: 'none' }).then((b) => { this.open.delete(i); if (this.rail.dead) return b.close(); this.waiting.push({ i, b }); this.rail.wake(); }, () => { this.open.delete(i); });
    }
  }
  /** Puts at most one unpacked picture on the graphics chip. */
  take(): boolean { const w = this.waiting.shift(); if (!w) return false; const [y, c] = this.rail.keep(w.b, this.head!); w.b.close(); this.ya[w.i] = y; this.ca[w.i] = c; this.done++; if (this.done === this.head!.n) this.bytes = new Uint8Array(0); this.pump(); return true; }
  get busy() { return this.waiting.length > 0 || this.open.size > 0; }
  get full() { return Boolean(this.head && this.done === this.head.n); }
  /** Enough pictures to turn: every fourth. */
  get turns() { return Boolean(this.head && this.done >= Math.ceil(this.head.n / 4)); }
}

export class Rail {
  dead = false;
  private shirts: Record<GarmentColor, Shirt>;
  private quad!: WebGLVertexArrayObject;
  private p = {} as Record<'y' | 'c' | 'wall' | 'shirt' | 'cut', { p: WebGLProgram; u: Record<string, WebGLUniformLocation | null> }>;
  private room: { tex: WebGLTexture; small: boolean } | null = null;
  /** The real shirts from the front, cut out: they hang in the open air until the curtain is closed. */
  private cuts = new Map<string, WebGLTexture>(); private asked = new Map<string, Promise<void>>(); private temp: WebGLTexture | null = null; private fbo: WebGLFramebuffer | null = null;
  private way: WebGLTexture | null = null; private wayAt = '';
  constructor(private gl: WebGL2RenderingContext, readonly wake: () => void) {
    this.shirts = { black: new Shirt(this, 'black'), white: new Shirt(this, 'white') };
    const sh = (type: number, src: string) => { const s = gl.createShader(type)!; gl.shaderSource(s, src); gl.compileShader(s); return s; };
    for (const [k, v, f] of [['y', FULL, KEEP_Y], ['c', FULL, KEEP_C], ['wall', WALL_V, WALL_F], ['shirt', SHIRT_V, SHIRT_F], ['cut', SHIRT_V, PLAIN_F]] as const) {
      const p = gl.createProgram()!; gl.attachShader(p, sh(gl.VERTEX_SHADER, v)); gl.attachShader(p, sh(gl.FRAGMENT_SHADER, f)); gl.bindAttribLocation(p, 0, 'q'); gl.linkProgram(p); if (!gl.getProgramParameter(p, gl.LINK_STATUS)) console.warn('[rail]', k, gl.getProgramInfoLog(p));
      const u: Record<string, WebGLUniformLocation | null> = {}; for (let i = 0, n = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS); i < n; i++) { const a = gl.getActiveUniform(p, i)!.name; u[a] = gl.getUniformLocation(p, a); } this.p[k] = { p, u };
    }
    const s = this.p.shirt; gl.useProgram(s.p); ['ya', 'ca', 'yb', 'cb', 'moves'].forEach((n, i) => gl.uniform1i(s.u[n], i));
    const make = (d: number[]) => { const o = gl.createVertexArray()!; gl.bindVertexArray(o); gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(d), gl.STATIC_DRAW); gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0); return o; };
    this.quad = make([0, 0, 1, 0, 0, 1, 1, 1]); gl.bindVertexArray(null);
  }
  private tex(w: number, h: number, format: number): WebGLTexture { const gl = this.gl, t = gl.createTexture()!; gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, t); for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, k, v); gl.texStorage2D(gl.TEXTURE_2D, 1, format, w, h); return t; }

  // ---------------------------------------------------------------- loading
  /** Curtain, movement and one colour. */
  async load(c: GarmentColor, small: boolean, shape: string, progress?: (s: number) => void) { await Promise.all([this.wall(small), this.picture(`/velvet/cut-${c}.webp`), this.picture(`/film/${shape}-air.webp`), this.shirts[c].load(progress)]); }
  private picture(url: string) {
    let p = this.asked.get(url); if (!p) this.asked.set(url, (p = (async () => { const r = await fetch(url); if (!r.ok) throw new Error(`${url} ${r.status}`); const b = await createImageBitmap(await r.blob(), { colorSpaceConversion: 'none', premultiplyAlpha: 'premultiply' }); if (this.dead) return b.close(); const gl = this.gl, t = this.tex(b.width, b.height, gl.RGBA8); gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, gl.RGBA, gl.UNSIGNED_BYTE, b); b.close(); this.cuts.set(url, t); this.wake(); })().catch((e) => { this.asked.delete(url); throw e; }))); return p;
  }
  /** The box and the sky without the shirt. */
  air(shape: string) { return this.cuts.get(`/film/${shape}-air.webp`) ?? null; }
  private walling: Promise<void> | null = null;
  private wall(small: boolean) {
    if (this.walling && !(this.room?.small && !small)) return this.walling;
    return (this.walling = (async () => { const r = await fetch(`/velvet/room${small ? '-small' : ''}.webp`); if (!r.ok) throw new Error(`room ${r.status}`); const b = await createImageBitmap(await r.blob(), { colorSpaceConversion: 'none' }); if (this.dead) return b.close(); const gl = this.gl, t = this.tex(b.width, b.height, gl.RGBA8); gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, gl.RGBA, gl.UNSIGNED_BYTE, b); b.close(); if (this.room) gl.deleteTexture(this.room.tex); this.room = { tex: t, small }; this.wake(); })().catch((e) => { this.walling = null; throw e; }));
  }
  /** Stores a picture in a compact form on the graphics chip. */
  keep(b: ImageBitmap, h: Head): [WebGLTexture, WebGLTexture] {
    const gl = this.gl; this.temp ??= this.tex(h.w, h.h * 1.5, gl.RGBA8); this.fbo ??= gl.createFramebuffer(); gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, this.temp); gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, gl.RGBA, gl.UNSIGNED_BYTE, b);
    const y = this.tex(h.w, h.h, gl.R8), c = this.tex(h.w / 2, h.h / 2, gl.RGBA8), vp = gl.getParameter(gl.VIEWPORT) as Int32Array; gl.bindFramebuffer(gl.FRAMEBUFFER, this.fbo); gl.disable(gl.BLEND); gl.bindVertexArray(this.quad);
    for (const [k, t, w, hh] of [['y', y, h.w, h.h], ['c', c, h.w / 2, h.h / 2]] as const) { gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, t, 0); gl.viewport(0, 0, w, hh); gl.useProgram(this.p[k].p); if (k === 'c') gl.uniform2i(this.p.c.u.size, h.w, h.h); gl.bindTexture(gl.TEXTURE_2D, this.temp); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4); }
    gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.enable(gl.BLEND); gl.viewport(vp[0], vp[1], vp[2], vp[3]); return [y, c];
  }
  /** While something moves on screen, no pictures are unpacked: that work would make the movement stumble. */
  hold = false;
  /** Moves unpacked pictures on to the graphics chip, one per drawn frame. `moving`: something moves on screen; `soon`: the shirt is about to be needed. Returns true while there is more to do. */
  settle(first: GarmentColor, moving: boolean, soon: boolean): boolean {
    const a = this.shirts[first], b = this.shirts[first === 'black' ? 'white' : 'black']; a.urgent = soon; b.urgent = false; this.hold = moving; a.pump(); if (!moving) b.pump();
    if (moving && (!soon || a.turns)) return false; return a.take() || (!moving && b.take()) || a.busy || b.busy;
  }
  ready(c: GarmentColor, shape: string) { return Boolean(this.room && this.shirts[c].turns && this.cuts.has(`/velvet/cut-${c}.webp`) && this.air(shape)); }
  full(c: GarmentColor) { return this.shirts[c].full; }

  // ---------------------------------------------------------------- picture
  /** The angle nearest to `yaw` that was really filmed: at rest the shirt stands there, so that nothing on screen is calculated. */
  filmed(yaw: number, c: GarmentColor): number { const h = this.shirts[c].head; if (!h) return yaw; const t = ((yaw % TURN) + TURN) % TURN; let best = 0, d = 9; for (const y of [...h.yaw, TURN]) if (Math.abs(y - t) < d) { d = Math.abs(y - t); best = y; } return yaw - t + best; }
  /** `shut` from 0, open, to 1, closed. */
  curtain(v: View, w: number, h: number, shut: number) {
    const r = this.room; if (!r || shut <= 0) return; const gl = this.gl, { p, u } = this.p.wall, m = r.small ? ROOM.small : ROOM.full, x = v.x + (m.left - SHOT.hook[0]) * v.zoom, y = v.y - SHOT.hook[1] * v.zoom; gl.useProgram(p); gl.bindVertexArray(this.quad); gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, r.tex);
    gl.uniform4f(u.part, -x / (m.w * v.zoom), -y / (1280 * v.zoom), w / (m.w * v.zoom), h / (1280 * v.zoom)); gl.uniform1f(u.shut, shut); gl.uniform1f(u.mid, v.x / w); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
  }
  /** The real shirt from the front, cut out of its video. */
  cutout(c: GarmentColor, v: View, w: number, h: number, wipe: number) {
    const t = this.cuts.get(`/velvet/cut-${c}.webp`); if (!t) return; const gl = this.gl, { p, u } = this.p.cut; gl.useProgram(p); gl.bindVertexArray(this.quad); gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, t); gl.uniform1f(u.wipe, wipe); gl.uniform4f(u.view, v.x, v.y, v.zoom, 0); gl.uniform2f(u.screen, w, h); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
  }
  /** Draws the shirt turned by `yaw`. `shade` is how much of its shadow falls on the curtain. */
  shirt(c: GarmentColor, yaw: number, sway: Sway, v: View, w: number, h: number, wipe: number, shade: number, fade = 1) {
    const s = this.shirts[c], hd = s.head; if (!hd || !s.done) return; const gl = this.gl, { p, u } = this.p.shirt, n = hd.n, t = ((yaw % TURN) + TURN) % TURN; let i = n - 1; while (i > 0 && hd.yaw[i] > t) i--;
    const j = (i + 1) % n, end = j ? hd.yaw[j] : TURN; let a = i, b = j, share = (t - hd.yaw[i]) / (end - hd.yaw[i]);
    if (!s.ya[a] || !s.ya[b]) { let best = -1, d = 99; for (let k = 0; k < n; k++) if (s.ya[k]) { const e = Math.abs(hd.yaw[k] - t), f = Math.min(e, TURN - e); if (f < d) { d = f; best = k; } } a = b = best; share = 0; } // not everything is here yet: the nearest one
    if (share < 0.004) share = 0; else if (share > 0.996) { a = b; share = 0; }
    gl.useProgram(p); gl.bindVertexArray(this.quad); [s.ya[a], s.ca[a], s.ya[b], s.ca[b]].forEach((x, k) => { gl.activeTexture(gl.TEXTURE0 + k); gl.bindTexture(gl.TEXTURE_2D, x); });
    const m = s.moves; let far = 0; if (m && !this.way) { gl.activeTexture(gl.TEXTURE4); this.way = this.tex(m.w, m.h, gl.RG8_SNORM); gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, s.ya[a]); } gl.activeTexture(gl.TEXTURE4); gl.bindTexture(gl.TEXTURE_2D, this.way);
    if (m && share) { const id = c + a; if (this.wayAt !== id) { const z = m.w * m.h * 2; gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1); gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, m.w, m.h, gl.RG, gl.BYTE, m.d.subarray(a * z, (a + 1) * z)); gl.pixelStorei(gl.UNPACK_ALIGNMENT, 4); this.wayAt = id; } far = m.top[a]; }
    gl.uniform2f(u.far, far, far); gl.uniform1f(u.share, share); gl.uniform1f(u.wipe, wipe); gl.uniform1f(u.lift, hd.lift); gl.uniform1f(u.shade, shade); gl.uniform1f(u.roll, sway.roll); gl.uniform1f(u.fade, fade); gl.uniform4f(u.view, v.x, v.y, v.zoom, 0); gl.uniform2f(u.screen, w, h);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4); gl.activeTexture(gl.TEXTURE0);
  }
  dispose() { this.dead = true; }
}
