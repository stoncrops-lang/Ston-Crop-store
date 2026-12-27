/**
 * How the shirt swings on the rail: in one piece around its hook, like a real hanger that was pushed. It is started only by a quick
 * movement of the hand and comes to rest again completely; turning it calmly does not move it at all.
 */
const lim = (v: number, m: number) => Math.max(-m, Math.min(m, v));

export class Sway {
  /** The tilt in radians: positive moves the hem to the right. */
  roll = 0;
  private v = 0; private push = 0; private hand = 0;

  /** A hand moves sideways by `dx`, in metres. */
  shake(dx: number) { this.push += dx; }

  /** Returns true while it swings. */
  step(dt: number): boolean {
    if (dt <= 0) return this.roll !== 0; const speed = lim(this.push / dt, 6); this.push = 0; const jerk = speed - this.hand; this.hand += (speed - this.hand) * (1 - Math.exp(-14 * dt));
    if (Math.abs(jerk) > 0.55) this.v += lim((jerk - Math.sign(jerk) * 0.55) * dt * 5.5, 0.09);
    const n = Math.max(1, Math.ceil(dt / 0.008)), h = dt / n; for (let k = 0; k < n; k++) { this.v += (-24 * this.roll - 1.7 * this.v) * h; this.roll += this.v * h; if (Math.abs(this.roll) > 0.095) { this.roll = lim(this.roll, 0.095); this.v *= 0.4; } }
    if (Math.abs(this.roll) < 5e-4 && Math.abs(this.v) < 4e-3) this.roll = this.v = 0; return this.roll !== 0;
  }
  /** Where a point of the resting shirt is now: metres from the hook, y up. */
  move(p: { x: number; y: number }) { const c = Math.cos(this.roll), s = Math.sin(this.roll), x = c * p.x - s * p.y; p.y = s * p.x + c * p.y; p.x = x; return p; }
}
