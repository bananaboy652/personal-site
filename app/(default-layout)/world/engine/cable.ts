// The two ends of the same reversible ropeway. Local x is across the
// line (+ on the platform side), z is horizontal chainage uphill. The
// lower platform is the datum. Both hills use this survey.
import { type V3 } from './builder';
import { clamp, lerp, smooth } from './math';

export const RUN = 284;
export const RISE = 63;
export const SADDLES = [0, 82, 192, 255, RUN];
const LEVEL = [0, 24.8, 52.2, 62.14, RISE];
const SAG = [1.23, 2.27, 0.78, 0.117];

/** Height of the cabin floor. The track rope hangs 5.36 m above it.
 * Each support takes a downward load, even with both spans unloaded. */
export function floorAt(s: number) {
  const i = s < SADDLES[1] ? 0 : s < SADDLES[2] ? 1 : s < SADDLES[3] ? 2 : 3;
  const t = clamp((s - SADDLES[i]) / (SADDLES[i + 1] - SADDLES[i]));
  return lerp(LEVEL[i], LEVEL[i + 1], t) - 4 * SAG[i] * t * (1 - t);
}

export class Survey {
  readonly dx: number;
  readonly dz: number;
  readonly yaw: number;

  constructor(readonly x: number, readonly y: number, readonly z: number, ax: number, az: number) {
    this.yaw = Math.atan2(ax, az);
    this.dx = Math.sin(this.yaw);
    this.dz = Math.cos(this.yaw);
  }

  point(across: number, up: number, along: number): V3 {
    return [this.x + across * this.dz + along * this.dx, this.y + up, this.z - across * this.dx + along * this.dz];
  }

  across(x: number, z: number) {
    return (x - this.x) * this.dz - (z - this.z) * this.dx;
  }

  along(x: number, z: number) {
    return (x - this.x) * this.dx + (z - this.z) * this.dz;
  }

  /** Clear a strip under the ropes and cut a level bench into the
   * hillside at both ends. Leave the hollows between trestles alone. */
  grading(x: number, z: number, height: number) {
    const s = this.along(x, z);
    if (s < -76 || s > RUN + 81) return height;
    const u = Math.abs(this.across(x, z) - 1);
    if (u > 65) return height;
    const top = s > 0.5 * RUN;
    const d = top ? RUN - s : s;
    const level = this.y + (top ? RISE : 0);
    const cut = level - 1.17 - (top ? 3.4 * smooth(8, 39, d) : 0);
    const bench = 1 - smooth(15, top ? 50 : 44, Math.max(u, Math.abs(d) * 0.8));
    let y = lerp(height, cut, bench);
    // The saddle has the same rocky bottom on both maps. The line
    // passes high enough over it to dive underneath the maintenance walk.
    const saddle = smooth(76, 25, Math.abs(s - RUN / 2)) * smooth(56, 18, u);
    if (saddle > 0) {
      const ridge = 0.62 * Math.sin(s * 0.207 + u * 0.164) + 1.24 * Math.sin(s * 0.079 - u * 0.197);
      y = lerp(y, this.y + floorAt(s) - 18.3 + ridge + 0.012 * u * u, saddle);
    }
    if (d < 0) return y;
    const clearance = this.y + floorAt(s) - 1.15 - 8 * smooth(6, 49, d);
    return lerp(Math.min(clearance, y), y, smooth(7, 28, u));
  }

  clear(x: number, z: number) {
    const s = this.along(x, z);
    if (s < -14 || s > RUN + 15) return false;
    const u = this.across(x, z);
    return Math.abs(u - 0.5) < (Math.min(s, RUN - s) < 15 ? 10 : 6.5 + 13.6 * smooth(63, 24, Math.abs(s - RUN / 2)));
  }
}

export const BAY_LINE = new Survey(-44, 6.6, 44, -0.57, 0.82);

// The head station is at t=133 n=118 on the shoulder above the pass.
// Keep this independent of terrain.ts: the land itself needs the cut.
const theta = Math.atan2(0.2419, 0.9703);
const axis = -theta + Math.atan2(-0.67, 0.74236);
const headX = 133 * Math.cos(theta) + 118 * Math.sin(theta);
const headZ = 133 * Math.sin(theta) - 118 * Math.cos(theta);
export const PASS_LINE = new Survey(headX - RUN * Math.sin(axis), 27.6 - RISE, headZ - RUN * Math.cos(axis), Math.sin(axis), Math.cos(axis));

/** Acceleration and braking are symmetrical. Stop the car at either
 * landing, or hold it on the line and release the brake again. */
export class Winding {
  s: number;
  v = 0;
  direction = 0;
  held = false;
  constructor(home: number) {
    this.s = home;
  }
  ring() {
    if (!this.direction) this.direction = this.s < RUN / 2 ? 1 : -1;
    else this.held = !this.held;
  }
  step(dt: number) {
    if (!this.direction || dt <= 0) return false;
    const left = this.direction > 0 ? RUN - this.s : this.s;
    const want = this.held ? 0 : Math.min(10.5, Math.sqrt(2 * 1.88 * left));
    const v = clamp(want, this.v - dt * 2.35, this.v + dt * 1.87);
    const ds = dt * (this.v + v) / 2;
    this.v = v;
    if (ds < left && left > 0.003) {
      this.s += ds * this.direction;
      return false;
    }
    this.s = this.direction > 0 ? RUN : 0;
    this.direction = 0;
    this.v = 0;
    this.held = false;
    return true;
  }
}
