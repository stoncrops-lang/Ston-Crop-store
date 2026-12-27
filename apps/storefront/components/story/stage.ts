import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import type { GarmentColor } from '@stoncrops/types';
import { Chain, REACH, loadShapes, type ChainWorld, type Shapes } from './chain';
import { SHOT, type View } from './rail';
import type { Sway } from './sway';

/**
 * The live part at the end of the story: the chain. The shirt itself is film (rail.ts). An invisible shirt of the same size
 * and shape turns and swings along with it: the chain lies on it and disappears behind it.
 * Metres from the place where the hook touches the rail; x to the right, y up, z out of the chest.
 */
const M = SHOT.metre, X = (px: number) => (px - SHOT.hook[0]) * M, Y = (px: number) => (SHOT.hook[1] - px) * M;
const FAR = 1883 * M, EYE = Y(560); // the camera of the video: its distance from the shirt, and its height
const GRID = { x0: -0.45, y0: -1.08, w: 181, h: 201, s: 0.005 };
/** The outline of the hanging shirt, from the video: height, outer edge of the left and right sleeve, edges of the body, half the depth of the body. */
const SHAPE = [[334, 262, 460, 262, 460, 10], [348, 240, 486, 240, 486, 20], [365, 205, 520, 205, 520, 30], [384, 175, 550, 175, 550, 40], [420, 144, 575, 168, 556, 52], [470, 130, 588, 174, 552, 62], [540, 118, 601, 178, 548, 66], [640, 102, 616, 178, 548, 66], [760, 85, 634, 178, 548, 66], [880, 72, 648, 178, 548, 68], [960, 66, 656, 178, 548, 70], [1015, 63, 660, 178, 548, 70], [1032, 178, 548, 178, 548, 68]];

export class Stage implements ChainWorld {
  floor = Y(1330);
  onChain?: (worn: boolean) => void;
  private renderer: THREE.WebGLRenderer;
  private scene = new THREE.Scene();
  private camera = new THREE.PerspectiveCamera(30, 1, 0.1, 30);
  private shirt = new THREE.Group();
  private skins: THREE.Mesh[] = [];
  private chain!: Chain;
  private metal!: THREE.MeshStandardMaterial;
  private yaw = 0; // of the shirt on screen
  private front = new Float32Array(GRID.w * GRID.h).fill(NaN);
  private rear = new Float32Array(GRID.w * GRID.h).fill(NaN);
  private seats: [THREE.Vector3, THREE.Vector3] = [new THREE.Vector3(), new THREE.Vector3()];
  private ray = new THREE.Raycaster();
  private lean = 0;
  private ahead = true;
  private held: { i: number; plane: THREE.Plane; x: number; y: number; t: number; moved: boolean; near?: boolean } | null = null;
  private size = { w: 1, h: 1, x: 0, W: 1, dpr: 1 };
  private seen = '';
  private slow = 0;
  private tilt = new THREE.Matrix4();
  private dead = false;
  private v1 = new THREE.Vector3(); private v2 = new THREE.Vector3(); private v3 = new THREE.Vector3(); private v4 = new THREE.Vector3();
  ready = false;

  constructor(readonly canvas: HTMLCanvasElement, private sway: Sway) {
    const r = (this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: 'high-performance' }));
    r.setClearAlpha(0); r.toneMapping = THREE.NeutralToneMapping; r.toneMappingExposure = 0.9; canvas.style.width = canvas.style.left = 'auto'; canvas.style.right = 'auto';
  }

  async load(color: GarmentColor) {
    const pm = new THREE.PMREMGenerator(this.renderer), studio = new RoomEnvironment(); this.scene.environment = pm.fromScene(studio, 0.02).texture; studio.dispose(); pm.dispose(); // polished metal needs something bright to reflect
    const shapes = await loadShapes(); if (this.dead) return; this.build(shapes); this.setColor(color); await this.renderer.compileAsync(this.scene, this.camera); if (this.dead) return; this.ready = true;
  }

  private build(shapes: Shapes) {
    this.survey(); const s = this.scene, key = new THREE.DirectionalLight(0xfff1dc, 2.4); key.position.set(-1.2, 1.4, 2); s.add(key);
    // the invisible shirt only says how far away it is, so that it hides what is behind it
    const cover = new THREE.MeshBasicMaterial({ colorWrite: false, side: THREE.DoubleSide });
    for (const g of [this.front, this.rear]) { const o = new THREE.Mesh(this.skin(g), cover); o.frustumCulled = false; o.renderOrder = -2; this.skins.push(o); this.shirt.add(o); }
    s.add(this.shirt);
    const at = (px: number, py: number, out: THREE.Vector3) => { const x = X(px), y = Y(py), z = this.height(this.front, x, y); out.set(x, y, (Number.isNaN(z) ? 0.03 : z) + 0.004); };
    at(196, 412, this.seats[0]); at(270, 384, this.seats[1]); // shoulder seam and collar, as on the photo
    this.metal = new THREE.MeshStandardMaterial({ color: 0xc2c5ca, metalness: 1, roughness: 0.22, envMapIntensity: 0.95 }); this.chain = new Chain(this.metal, shapes); this.chain.group.visible = false; s.add(this.chain.group);
  }
  /** How far the cloth sticks out at every point, so the chain can lie on it: a rounded body and two round sleeves. */
  private survey() {
    const { x0, y0, w, h, s } = GRID; for (let j = 0; j < h; j++) {
      const y = y0 + j * s, py = SHOT.hook[1] - y / M; if (py < SHAPE[0][0] || py > SHAPE[SHAPE.length - 1][0]) continue; let k = 0; while (SHAPE[k + 1][0] < py) k++; const t = (py - SHAPE[k][0]) / (SHAPE[k + 1][0] - SHAPE[k][0]), v = SHAPE[k].map((a, i) => a + (SHAPE[k + 1][i] - a) * t);
      const [, l, r, bl, br] = v.map((a) => X(a)), d = v[5] * M; const round = (x: number, a: number, b: number, deep: number, p: number) => { const u = Math.abs((x - (a + b) / 2) / Math.max((b - a) / 2, 1e-4)); return u < 1 ? deep * Math.pow(1 - Math.pow(u, p), 1 / p) : 0; };
      for (let i = 0; i < w; i++) { const x = x0 + i * s; if (x < l || x > r) continue; const body = round(x, bl, br, d, 2.6), il = Math.max(l, bl) + 0.012, ir = Math.min(r, br) - 0.012, sl = round(x, l, il, Math.min(0.055, (il - l) / 2), 2), sr = round(x, ir, r, Math.min(0.055, (r - ir) / 2), 2), z = Math.max(body, sl, sr, 0.004); this.front[j * w + i] = z; this.rear[j * w + i] = -z; }
    }
  }
  private skin(g: Float32Array): THREE.BufferGeometry {
    const { x0, y0, w, h, s } = GRID, p = new Float32Array(w * h * 3), ix: number[] = []; for (let k = 0; k < w * h; k++) { p[k * 3] = x0 + (k % w) * s; p[k * 3 + 1] = y0 + Math.floor(k / w) * s; p[k * 3 + 2] = Number.isNaN(g[k]) ? 0 : g[k]; }
    for (let j = 0; j < h - 1; j++) for (let i = 0; i < w - 1; i++) { const a = j * w + i, q = [a, a + 1, a + w, a + w + 1]; if (q.every((n) => !Number.isNaN(g[n]))) ix.push(q[0], q[1], q[2], q[1], q[3], q[2]); }
    const o = new THREE.BufferGeometry(); o.setAttribute('position', new THREE.BufferAttribute(p, 3)); o.setIndex(ix); o.computeBoundingSphere(); return o;
  }
  private height(g: Float32Array, x: number, y: number): number {
    const { x0, y0, w, h, s } = GRID, fx = (x - x0) / s, fy = (y - y0) / s, i = Math.floor(fx), j = Math.floor(fy); if (i < 0 || j < 0 || i >= w - 1 || j >= h - 1) return NaN;
    const a = g[j * w + i], b = g[j * w + i + 1], c = g[(j + 1) * w + i], d = g[(j + 1) * w + i + 1], u = fx - i, v = fy - j, r = (a * (1 - u) + b * u) * (1 - v) + (c * (1 - u) + d * u) * v;
    if (!Number.isNaN(r)) return r; for (const e of [a, b, c, d]) if (!Number.isNaN(e)) return e; return NaN;
  }
  push(p: THREE.Vector3, r: number): THREE.Vector3 | null {
    const yaw = this.shirt.rotation.y, c = Math.cos(yaw), s = Math.sin(yaw), g0 = this.gone(p.x, p.y), px = p.x - g0.x, x = c * px - s * p.z, y = p.y - g0.y, z = s * px + c * p.z;
    const f = this.height(this.front, x, y), b = this.height(this.rear, x, y); if (Number.isNaN(f) || Number.isNaN(b) || z > f + r || z < b - r) return null;
    // the chain stays on one side of the shirt: the side most of it lies on
    this.lean += Math.sign(z - (f + b) / 2); const ahead = this.ahead, g = ahead ? this.front : this.rear, e = 0.006, h0 = ahead ? f : b, hx = this.height(g, x + e, y), hy = this.height(g, x, y + e), n = this.v3;
    n.set(-((Number.isNaN(hx) ? h0 : hx) - h0) / e, -((Number.isNaN(hy) ? h0 : hy) - h0) / e, 1); n.x = Math.max(-1.2, Math.min(1.2, n.x)); n.y = Math.max(-1.2, Math.min(1.2, n.y)); if (!ahead) n.negate(); n.normalize();
    const depth = Math.min(0.03, (ahead ? f + r - z : z - (b - r)) * Math.abs(n.z)), nx = c * n.x + s * n.z, nz = -s * n.x + c * n.z; n.x = nx; n.z = nz; p.addScaledVector(n, depth); return n;
  }
  /** The side of the shirt the clasps are clipped to: true for the front, null when they do not say. */
  private clipped(): boolean | null {
    let side: boolean | null = null;
    for (const { anchor: a } of this.chain.ends) {
      if (!a) continue; const m = (this.height(this.front, a.x, a.y) + this.height(this.rear, a.x, a.y)) / 2; if (Number.isNaN(m)) continue;
      if (side !== null && side !== a.z > m) return null; side = a.z > m;
    }
    return side;
  }
  place(a: THREE.Vector3, out: THREE.Vector3) { out.copy(a).applyEuler(this.shirt.rotation); this.sway.move(out); return out; }
  /** How far the cloth has moved away from its rest at this place of the room. */
  private gone(x: number, y: number): THREE.Vector3 { const v = this.v4.set(x, y, 0); this.sway.move(v); return v.set(v.x - x, v.y - y, 0); }
  /** From a place in the room to the same place on the resting shirt. */
  private local(p: THREE.Vector3): THREE.Vector3 { const g = this.gone(p.x, p.y), c = Math.cos(this.shirt.rotation.y), s = Math.sin(this.shirt.rotation.y), x = p.x - g.x; return new THREE.Vector3(c * x - s * p.z, p.y - g.y, s * x + c * p.z); }

  // ---------------------------------------------------------------- controls
  setColor(c: GarmentColor) { if (!this.chain) return; this.chain.shade.opacity = c === 'black' ? 0.5 : 0.2; this.metal.color.set(c === 'black' ? 0xc2c5ca : 0x8f8f91); this.metal.roughness = c === 'black' ? 0.22 : 0.3; } // on the white shirt the metal mirrors less light, otherwise it would vanish
  wearChain() { this.shirt.updateMatrixWorld(); this.ahead = true; this.chain.wear(this.seats[0], this.seats[1], this); this.onChain?.(true); }
  removeChain() { this.chain.release(); this.onChain?.(false); }
  get hasChain() { return this.chain?.group.visible && this.chain.worn; }
  /** The pointer in the canvas of the chain, which is narrower than the screen. */
  private aim(x: number, y: number) { this.ray.setFromCamera(new THREE.Vector2(((x - this.size.x) / this.size.W) * 2 - 1, 1 - (y / this.size.h) * 2), this.camera); return this.ray; }
  private onCloth(off = 0.006): THREE.Vector3 | null { const h = this.ray.intersectObjects(this.skins, false)[0]; return h ? h.point.clone().addScaledVector(this.ray.ray.direction, -off) : null; }
  /** Pointer pressed. Returns true when it took hold of the chain. */
  down(x: number, y: number, t: number): boolean {
    const h = this.chain?.hit(this.aim(x, y)); if (!h) return false; const cloth = this.ray.intersectObjects(this.skins, false)[0]; if (cloth && cloth.distance < h.point.distanceTo(this.camera.position) - 0.05) return false;
    this.held = { i: h.i, plane: new THREE.Plane().setFromNormalAndCoplanarPoint(this.camera.getWorldDirection(this.v1).negate().clone(), h.point), x, y, t, moved: false }; return true;
  }
  over(x: number, y: number) { return Boolean(this.chain?.hit(this.aim(x, y))); }
  move(x: number, y: number) {
    const h = this.held; if (!h) return; if (!h.moved && Math.hypot(x - h.x, y - h.y) < 7) return; h.moved = true;
    this.aim(x, y); const carried = this.chain.loose && h.i > 0 && h.i < this.chain.n - 1; if (carried && !h.near) { h.near = true; h.plane.constant -= 0.10; } // carried free: a hand's width in front of the shirt
    const p = this.onCloth(carried ? 0.035 : 0.006) ?? this.ray.ray.intersectPlane(h.plane, new THREE.Vector3()); if (p) this.chain.hold(h.i, p);
  }
  /** The nearest spot on the front (or back) of the cloth to a place on the shirt. */
  private spot(x: number, y: number): THREE.Vector3 | null { const h = this.height(this.ahead ? this.front : this.rear, x, y); return Number.isNaN(h) ? null : new THREE.Vector3(x, y, h + (this.ahead ? 0.004 : -0.004)); }
  /** A clasp let go further away than the chain is long clips on where the chain ends. */
  private nearer(to: THREE.Vector3, other: THREE.Vector3): THREE.Vector3 | null {
    const front = this.height(this.front, to.x, to.y), rear = this.height(this.rear, to.x, to.y), grid = Math.abs(to.z - rear) < Math.abs(to.z - front) ? this.rear : this.front, off = grid === this.front ? 0.004 : -0.004;
    for (let k = 1; k > 0.1; k -= 0.02) { const x = other.x + (to.x - other.x) * k, y = other.y + (to.y - other.y) * k, v = new THREE.Vector3(x, y, this.height(grid, x, y) + off); if (!Number.isNaN(v.z) && v.distanceTo(other) <= REACH) return v; }
    return null;
  }
  /** Pointer released: a tap on a clasp opens that side, a tap on the links takes the chain off, a drag clips it on where it was let go. */
  up(x: number, y: number, t: number) {
    const h = this.held; if (!h) return; this.held = null;
    if (!h.moved) { if (t - h.t < 450) { const end = h.i === 0 ? 0 : h.i === this.chain.n - 1 ? 1 : -1, e = this.chain.ends; if (end >= 0 && e[0].anchor && e[1].anchor) this.chain.drop(h.i, null); else if (this.chain.worn) this.removeChain(); else this.wearChain(); } return; }
    this.aim(x, y); const p = this.onCloth(), middle = h.i > 0 && h.i < this.chain.n - 1;
    if (p && middle && this.chain.loose) { // the whole chain was carried here: clip it on around this place
      const c = this.local(p); this.ahead = Math.cos(this.yaw) > 0; let a: THREE.Vector3 | null = null, b: THREE.Vector3 | null = null; for (let w = 0.09; w > 0.02 && (!a || !b); w -= 0.01) { a ??= this.spot(c.x - w, c.y + 0.05); b ??= this.spot(c.x + w, c.y + 0.05); }
      if (a && b) { this.chain.clip(a, b); this.onChain?.(true); return; }
    }
    let to = p && this.local(p); const other = middle ? null : this.chain.ends[h.i ? 0 : 1].anchor;
    if (to && other && to.distanceTo(other) > REACH) to = this.nearer(to, other);
    this.chain.drop(h.i, to); this.onChain?.(this.chain.worn);
  }
  /** Puts the camera of the video where the film shows the shirt. The canvas only covers the shirt and what falls from it. */
  private frame(v: View) {
    const { w, h } = this.size, k = `${v.x.toFixed(1)},${v.y.toFixed(1)},${v.zoom.toFixed(4)},${w},${h}`; if (k === this.seen) return; this.seen = k;
    const half = 430 * v.zoom, x = Math.max(0, Math.floor(v.x - half)), W = Math.min(w, Math.ceil(v.x + half)) - x, r = this.renderer; if (!this.slow) this.size.dpr = Math.min(Math.max(window.devicePixelRatio || 1, 1.6), 2, Math.sqrt(2e6 / (W * h))); // the links are small: draw them finely
    this.size.x = x; this.size.W = W; r.setPixelRatio(this.size.dpr); r.setSize(W, h, false); Object.assign(this.canvas.style, { left: `${x}px`, width: `${W}px`, height: `${h}px` });
    const n = 0.1, q = n / FAR, m = M / v.zoom, top = (v.y * m - EYE) * q, c = this.camera; c.position.set(0, EYE, FAR); c.updateMatrixWorld();
    c.projectionMatrix.makePerspective((x - v.x) * m * q, (x + W - v.x) * m * q, top, top - h * m * q, n, 30, c.coordinateSystem); c.projectionMatrixInverse.copy(c.projectionMatrix).invert();
  }
  resize(w: number, h: number) { this.size.w = w; this.size.h = h; this.seen = ''; }
  /** Draws the chain on the shirt that the film shows, turned by `yaw`. Returns true while something moves. */
  step(dt: number, v: View, yaw: number, real = dt): boolean {
    if (!this.ready) return false;
    if (real > 0.03 && real < 0.5) { if (++this.slow > 20 && this.size.dpr > 0.8) { this.slow = 1; this.size.dpr *= 0.82; this.seen = ''; } } else if (this.slow > 1) this.slow -= 0.5;
    this.frame(v); this.yaw = yaw; this.shirt.rotation.set(0, -yaw, 0); this.shirt.updateMatrix(); this.shirt.matrix.premultiply(this.tilt.makeRotationZ(this.sway.roll)); this.shirt.matrixAutoUpdate = false; this.shirt.updateMatrixWorld(true); this.lean = 0; const c = this.chain.step(dt, this);
    if (this.held && this.chain.loose) this.ahead = Math.cos(yaw) > 0; else this.ahead = this.clipped() ?? (this.lean ? this.lean > 0 : this.ahead);
    this.renderer.render(this.scene, this.camera); return c || Boolean(this.held);
  }
  dispose() {
    this.dead = true; this.scene.traverse((o) => { const m = o as THREE.Mesh; m.geometry?.dispose(); for (const x of ([] as THREE.Material[]).concat(m.material ?? [])) { for (const v of Object.values(x)) if (v instanceof THREE.Texture) v.dispose(); x.dispose(); } });
    this.scene.environment?.dispose(); this.renderer.dispose();
  }
}
