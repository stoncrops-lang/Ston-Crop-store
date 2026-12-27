import * as THREE from 'three';

/** The shapes of the chain. They are built with Sculta from 3d/chain/link.sculta and clasp.sculta, in real size. */
export type Shapes = { link: THREE.BufferGeometry; clasp: THREE.BufferGeometry };
export async function loadShapes(): Promise<Shapes> {
  const get = async (name: string) => {
    const r = await fetch(`/chain/${name}.glb`); if (!r.ok) throw new Error(`chain ${r.status}`); const b = await r.arrayBuffer(), n = new DataView(b).getUint32(12, true), j = JSON.parse(new TextDecoder().decode(new Uint8Array(b, 20, n))), bin = 28 + n, part = j.meshes[0].primitives[0];
    const at = (i: number) => { const a = j.accessors[i]; return { from: bin + (j.bufferViews[a.bufferView].byteOffset ?? 0) + (a.byteOffset ?? 0), n: a.count as number, wide: a.componentType === 5125 }; };
    const three = (i: number) => { const a = at(i), v = new Float32Array(b.slice(a.from, a.from + a.n * 12)); for (let k = 0; k < v.length; k += 3) { const y = v[k + 1]; v[k + 1] = -v[k + 2]; v[k + 2] = y; } return new THREE.BufferAttribute(v, 3); }; // back to the axes of the drawing
    const g = new THREE.BufferGeometry(), x = at(part.indices), raw = b.slice(x.from, x.from + x.n * (x.wide ? 4 : 2)); g.setAttribute('position', three(part.attributes.POSITION)); g.setAttribute('normal', three(part.attributes.NORMAL)); g.setIndex(new THREE.BufferAttribute(x.wide ? new Uint32Array(raw) : new Uint16Array(raw), 1)); return g;
  };
  const [link, clasp] = await Promise.all([get('link'), get('clasp')]); return { link, clasp };
}

/**
 * The aluminium chain. Every oval link is a separate body in a position-based
 * solver: links cannot stretch, they have weight and momentum, they swing, slide on
 * the cotton with friction and pile up on the floor.
 *
 * Real values, measured from the photo: 49 links of 11 x 7.5 mm in 1.7 mm wire,
 * about 37 cm long. Aluminium weighs 2.7 g per cm3, so the whole chain is only about 8 g.
 */
const LINKS = 49;
const PITCH = 0.0076; // distance between the centres of two linked ovals
const GRAVITY = -9.81;
const STEPS = 8; // physics steps per drawn frame
const ROUNDS = 26; // times the links are straightened out per step
const RUB_CLOTH = 0.34; // metal on cotton
const RUB_FLOOR = 0.5;
const RADIUS = 0.0040;
/** How far apart the two clasps can be: the chain has to follow the cloth, so a little less than its full length. */
export const REACH = LINKS * PITCH * 0.93;

/** What the chain can touch. All positions are in world space. */
export interface ChainWorld {
  /** Pushes a point out of the shirt. Returns the outward direction when it touched, or null. */
  push(p: THREE.Vector3, radius: number): THREE.Vector3 | null;
  /** Where a point fixed on the shirt is right now. */
  place(anchor: THREE.Vector3, out: THREE.Vector3): THREE.Vector3;
  floor: number;
}

type End = { anchor: THREE.Vector3 | null; hold: THREE.Vector3 | null };

export class Chain {
  readonly group = new THREE.Group();
  readonly n = LINKS + 1;
  private p = Array.from({ length: LINKS + 1 }, () => new THREE.Vector3());
  private q = Array.from({ length: LINKS + 1 }, () => new THREE.Vector3());
  private links: THREE.InstancedMesh;
  private clasps: THREE.Group[] = [];
  private dark: THREE.Mesh[] = [];
  private pick: THREE.InstancedMesh;
  /** The shadow the chain throws on the cloth: the same links once more, flat and dark, a little lower. */
  readonly shade = new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.4, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2600 });
  private under: THREE.InstancedMesh;
  ends: [End, End] = [{ anchor: null, hold: null }, { anchor: null, hold: null }];
  private grab: { i: number; to: THREE.Vector3 } | null = null;
  private energy = 1;
  private a = new THREE.Vector3(); private b = new THREE.Vector3(); private c = new THREE.Vector3();
  private m = new THREE.Matrix4(); private side = new THREE.Vector3(1, 0, 0); private o = new THREE.Object3D();

  constructor(metal: THREE.Material, { link, clasp }: Shapes) {
    this.links = new THREE.InstancedMesh(link, metal, LINKS);
    this.links.frustumCulled = false; this.under = new THREE.InstancedMesh(link, this.shade, LINKS); this.under.instanceMatrix = this.links.instanceMatrix; this.under.position.set(0.0032, -0.005, -0.002); this.under.frustumCulled = false; this.under.renderOrder = -1;
    // an invisible, thicker chain that is easy to hit with a finger
    this.pick = new THREE.InstancedMesh(new THREE.SphereGeometry(0.014, 6, 5), new THREE.MeshBasicMaterial({ visible: false }), LINKS + 1);
    this.pick.frustumCulled = false;
    this.group.add(this.under, this.links, this.pick);
    for (let i = 0; i < 2; i++) { const g = new THREE.Group(), dark = new THREE.Mesh(clasp, this.shade); dark.renderOrder = -1; g.add(new THREE.Mesh(clasp, metal)); this.clasps.push(g); this.dark.push(dark); this.group.add(g, dark); }
  }

  /** Clips both ends on and lets the chain fall into place from just above. */
  wear(a: THREE.Vector3, b: THREE.Vector3, world: ChainWorld) {
    this.ends = [{ anchor: a.clone(), hold: null }, { anchor: b.clone(), hold: null }];
    this.grab = null;
    const A = world.place(a, new THREE.Vector3()), B = world.place(b, new THREE.Vector3());
    const out = world.place(this.a.copy(a).setZ(a.z + 0.1), new THREE.Vector3()).sub(A).setY(0).normalize(); // away from the chest, however the shirt is turned
    for (let i = 0; i < this.n; i++) {
      const t = i / LINKS;
      this.p[i].lerpVectors(A, B, t); this.p[i].addScaledVector(out, 0.05 + 0.05 * Math.sin(t * Math.PI)); this.p[i].y += 0.10 * Math.sin(t * Math.PI) + 0.012 * Math.sin(i * 1.7);
      this.q[i].copy(this.p[i]);
    }
    this.group.visible = true; this.energy = 1;
  }

  /** Opens both clasps: the chain drops to the floor. */
  release() { for (const e of this.ends) { e.anchor = null; e.hold = null; } for (const p of this.q) p.z -= 0.0006; this.energy = 1; }
  get worn() { return this.ends.some((e) => e.anchor || e.hold); }

  /** Which part of the chain is under the pointer: 0 or `n - 1` are the clasps. */
  hit(ray: THREE.Raycaster): { i: number; point: THREE.Vector3 } | null {
    if (!this.group.visible) return null;
    this.pick.computeBoundingSphere();
    const h = ray.intersectObject(this.pick, false)[0];
    if (!h || h.instanceId === undefined) return null;
    let i = h.instanceId; if (i < 5) i = 0; if (i > this.n - 6) i = this.n - 1;
    return { i, point: this.p[i].clone() };
  }
  /** True when neither clasp is clipped to the shirt. */
  get loose() { return !this.ends[0].anchor && !this.ends[1].anchor; }
  /** Moves the held part towards a point. Holding a clasp unclips it; pulling the middle hard opens the clasp that is stretched. */
  hold(i: number, to: THREE.Vector3) {
    const e = i === 0 ? this.ends[0] : i === this.n - 1 ? this.ends[1] : null;
    if (e) {
      e.anchor = null; (e.hold ??= new THREE.Vector3()).copy(to);
      const j = i === 0 ? LINKS : 0, d = to.distanceTo(this.p[j]); if (this.ends[j ? 1 : 0].anchor && d > REACH) e.hold.lerpVectors(this.p[j], to, REACH / d); // metal does not stretch
    } else {
      this.grab ??= { i, to: new THREE.Vector3() }; this.grab.to.copy(to);
      if (this.ends[0].anchor && to.distanceTo(this.p[0]) > i * PITCH + 0.03) this.ends[0].anchor = null;
      if (this.ends[1].anchor && to.distanceTo(this.p[LINKS]) > (LINKS - i) * PITCH + 0.03) this.ends[1].anchor = null;
    }
    this.energy = 1;
  }
  /** Lets go of a chain that was carried by its middle: both clasps clip on where they are given. */
  clip(a: THREE.Vector3, b: THREE.Vector3) { this.grab = null; this.ends = [{ anchor: a.clone(), hold: null }, { anchor: b.clone(), hold: null }]; this.energy = 1; }
  /** Lets go. A clasp let go over the shirt clips on there. */
  drop(i: number, anchor: THREE.Vector3 | null) {
    const e = i === 0 ? this.ends[0] : i === this.n - 1 ? this.ends[1] : null;
    if (e) { e.hold = null; e.anchor = anchor ? anchor.clone() : null; }
    this.grab = null; this.energy = 1;
  }

  /** Advances the physics. Returns true while anything still moves. */
  step(dt: number, world: ChainWorld): boolean {
    if (!this.group.visible) return false;
    const h = Math.min(dt, 1 / 30) / STEPS, { a, b, p, q } = this; let moved = 0;
    const fixed = (i: number) => (i === 0 ? this.ends[0].anchor || this.ends[0].hold : i === LINKS ? this.ends[1].anchor || this.ends[1].hold : null) !== null;
    const pin = () => {
      for (const [e, i] of [[this.ends[0], 0], [this.ends[1], LINKS]] as [End, number][]) if (e.anchor) world.place(e.anchor, p[i]); else if (e.hold) p[i].lerp(e.hold, 0.35);
      if (this.grab) p[this.grab.i].lerp(this.grab.to, 0.25);
    };
    if (h > 0) for (let s = 0; s < STEPS; s++) {
      for (let i = 0; i <= LINKS; i++) {
        a.copy(p[i]).sub(q[i]); const v = a.length(); if (v > 0.03) a.multiplyScalar(0.03 / v); // air slows it very slightly
        q[i].copy(p[i]); p[i].addScaledVector(a, 0.9985); p[i].y += GRAVITY * h * h; moved = Math.max(moved, v / h);
      }
      for (let k = 0; k < ROUNDS; k++) {
        pin();
        for (let j = 0; j < LINKS; j++) {
          const i = k & 1 ? LINKS - 1 - j : j;
          a.copy(p[i + 1]).sub(p[i]); const d = a.length() || 1e-6; const err = (d - PITCH) / d; if (d < PITCH && d > PITCH * 0.72) continue; // links have play: they fold, but never stretch
          const fi = fixed(i) ? 0 : 1, fj = fixed(i + 1) ? 0 : 1, w = fi + fj; if (!w) continue;
          a.multiplyScalar(err / w); if (fi) p[i].add(a); if (fj) p[i + 1].sub(a);
        }
      }
      for (let i = 0; i <= LINKS; i++) {
        const n = world.push(p[i], RADIUS);
        if (n) { a.copy(p[i]).sub(q[i]); const out = a.dot(n); b.copy(n).multiplyScalar(out); a.sub(b); q[i].addScaledVector(a, RUB_CLOTH * 0.5); if (out < 0) q[i].add(b); }
        if (p[i].y < world.floor + RADIUS) { p[i].y = world.floor + RADIUS; a.copy(p[i]).sub(q[i]); q[i].x += a.x * RUB_FLOOR; q[i].z += a.z * RUB_FLOOR; q[i].y = p[i].y + a.y * 0.18; }
      }
      // links lying on each other cannot pass through
      if (!this.ends[0].anchor && !this.ends[1].anchor) for (let i = 0; i < LINKS; i += 1) for (let j = i + 3; j <= LINKS; j += 1) { a.copy(p[j]).sub(p[i]); const d = a.lengthSq(); if (d < 3.6e-5 && d > 1e-10) { const l = Math.sqrt(d); a.multiplyScalar((0.0060 - l) / l * 0.3); p[i].sub(a); p[j].add(a); } }
      pin();
    }
    this.energy = moved > 0.012 ? 1 : this.energy - dt * 1.6;
    this.draw(); return this.energy > 0;
  }

  private draw() {
    const { a, b, c, p, m, side } = this; side.set(0.31, 0.12, 0.94);
    for (let i = 0; i < LINKS; i++) {
      a.copy(p[i + 1]).sub(p[i]).normalize(); side.addScaledVector(a, -side.dot(a)); if (side.lengthSq() < 1e-6) side.set(a.y, -a.x, 0.1); side.normalize();
      c.crossVectors(a, side); b.copy(side); if (i & 1) { b.copy(c); c.copy(side).negate(); } // every second link is turned a quarter
      m.makeBasis(a, c, b); m.setPosition((p[i].x + p[i + 1].x) / 2, (p[i].y + p[i + 1].y) / 2, (p[i].z + p[i + 1].z) / 2); this.links.setMatrixAt(i, m);
    }
    this.links.instanceMatrix.needsUpdate = true;
    for (let i = 0; i <= LINKS; i++) { m.makeTranslation(p[i].x, p[i].y, p[i].z); this.pick.setMatrixAt(i, m); } this.pick.instanceMatrix.needsUpdate = true;
    for (let e = 0; e < 2; e++) {
      const i = e ? LINKS : 0, k = e ? LINKS - 3 : 3, g = this.clasps[e], on = this.ends[e].anchor || this.ends[e].hold; a.copy(p[i]).sub(p[k]).normalize(); if (on) { a.y += 1.1; a.normalize(); }
      b.set(0, 0, 1).addScaledVector(a, -a.z); if (b.lengthSq() < 1e-4) b.set(1, 0, 0); b.normalize(); c.crossVectors(a, b); m.makeBasis(c, a, b); g.quaternion.setFromRotationMatrix(m); g.position.copy(p[i]); const d = this.dark[e]; d.quaternion.copy(g.quaternion); d.position.copy(p[i]).add(this.under.position);
    }
  }
}
