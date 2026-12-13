// Timber flights hugging the cut, with a little landing at each turn.
// In the village frame t is along the pass and n runs down the fall line.
 
import { type RGB, lerp } from '../../engine/math';
import type { Ctx } from './afield';
import { bar } from './fieldkit';
import type { Batch, V } from './make';
import { GARDEN_Y, at, azOf, nOf, polar, tOf } from './terrain';

type Mark = [number, number, number];
const TREAD: RGB = [0.68, 0.61, 0.55];
const DARK: RGB = [0.26, 0.24, 0.23];
const LIGHT: RGB = [0.83, 0.78, 0.68];
const ICE: RGB = [0.88, 0.92, 1.02];
const WIDTH = 1.82;
const az = 30 + 2.5 * (2 / 21.55 * 180 / Math.PI);
export const stairGap = (x: number, z: number) => Math.hypot(x, z) > 20 && Math.abs(azOf(x, z) - az) < 0.88;

const [sx, sz] = polar(az, 21);
export const upperSteps: Mark[] = [
  [tOf(sx, sz), nOf(sx, sz), -0.005],
  [12.67, 27.23, -3.31],
  [10.19, 35.4, -6.92],
  [13.29, 43.42, -10.42],
  [10.52, 51.28, -14.01],
  [3.36, 61.31, GARDEN_Y + 0.13],
];

export function bathSteps(y: number): Mark[] {
  return [
    [18.65, 114.12, GARDEN_Y + 0.16],
    [24.25, 120.51, -18.26],
    [26.58, 127.14, -21.06],
    [28.83, 133.27, -23.48],
    [31.67, 138.84, y + 0.025],
  ];
}

// The treads are drawn individually, but feet and wheels run on a
// continuous surface. Keep the timber surface under a landing too.
export function onFlight(t: number, n: number, h: number, path: Mark[]) {
  for (let i = 1; i < path.length; i++) {
    const [u, v, y] = path[i - 1];
    const [a, b, z] = path[i];
    const d = ((t - u) * (a - u) + (n - v) * (b - v)) / ((a - u) ** 2 + (b - v) ** 2);
    if (d < 0 || d > 1 || Math.abs(h - lerp(y, z, d)) > 0.82) continue;
    if (Math.hypot(t - lerp(u, a, d), n - lerp(v, b, d)) <= WIDTH / 2 + 0.11) return true;
  }
  return false;
}

export function stairs(c: Ctx, k: Batch, path: Mark[]) {
  const timber = k.on('wood');
  const snow = k.on('snow');
  // Mitre the landings so both flights meet exactly.
  const edges = path.map(([t, n], i) => {
    const [u, v] = path[Math.max(i - 1, 0)];
    const [a, b] = path[Math.min(path.length - 1, i + 1)];
    const len = Math.hypot(a - u, b - v);
    return [(b - v) / len, (u - a) / len];
  });
  for (let i = 1; i < path.length; i++) {
    const [u, v, y] = path[i - 1];
    const [a, b, z] = path[i];
    const len = Math.hypot(a - u, b - v);
    const [p, q] = edges[i - 1], [r, s] = edges[i];
    const atStep = (d: number, side: number, h: number): V => {
      const [x, w] = at(lerp(u, a, d) + lerp(p, r, d) * side, lerp(v, b, d) + lerp(q, s, d) * side);
      return [x, h, w];
    };
    const w = WIDTH / 2;
    const rise = y - z;
    const n = Math.ceil(rise / 0.198);
    const landing = 0.71 / len;
    const fraction = (j: number) => landing + (1 - landing * 2) * j / n;
    const face = (lo: number, hi: number, h: number, drop: number, step: number) => {
      const a = atStep(lo, -w, h), b = atStep(lo, w, h);
      const c0 = atStep(hi, w, h), d = atStep(hi, -w, h);
      timber.reset().quad(a, b, c0, d, [0, 0, 2.1, (hi - lo) * len], TREAD, TREAD, LIGHT, LIGHT);
      if (drop) timber.quad(d, c0, atStep(hi, w, h - drop), atStep(hi, -w, h - drop), [0, 0, 2, 0.5], DARK, DARK, TREAD, TREAD);
      const drift = 0.07 + Math.sin(i * 13 + step) * 0.049;
      snow.reset().quad(atStep(lo, -w, h + 0.026), atStep(lo, -w + 0.17, h + 0.015), atStep(hi, -w + drift, h + 0.018), atStep(hi, -w, h + 0.046), [0, 0, 0.26, 0.41], ICE);
    };
    const base = (lo: number, hi: number, h0: number, h1: number) => {
      const p = (d: number, a: number, h: number) => atStep(d, a * w, h);
      k.col.reset().quad(p(lo, -1, h0), p(lo, 1, h0), p(hi, 1, h1), p(hi, -1, h1));
      timber.reset().quad(p(lo, -1, h0 - 0.16), p(lo, 1, h0 - 0.16), p(hi, 1, h1 - 0.16), p(hi, -1, h1 - 0.16), [0, 0, 2, 6], DARK);
      for (const side of [-1, 1]) {
        timber.quad(p(lo, side, h0 + 0.044), p(hi, side, h1 + 0.044), p(hi, side, h1 - 0.29), p(lo, side, h0 - 0.29), [0, 0, 6, 0.4], TREAD, TREAD, DARK, DARK);
        bar(timber, p(lo, side, h0 + 0.91), p(hi, side, h1 + 0.91), 0.078, TREAD);
        bar(snow, p(lo, side, h0 + 0.965), p(hi, side, h1 + 0.965), 0.052, ICE);
        bar(timber, p(lo, side, h0 + 0.38), p(hi, side, h1 + 0.38), 0.047, DARK);
        k.fence.reset().quad(p(lo, side, h0), p(lo, side, h0 + 0.96), p(hi, side, h1 + 0.96), p(hi, side, h1));
      }
    };
    face(0, landing, y, 0, -1);
    if (i === 1) {
      timber.reset().quad(atStep(0, -w, y), atStep(0, -w, y - 0.3), atStep(0, w, y - 0.3), atStep(0, w, y), [0, 0, 2, 0.6], TREAD);
    }
    face(1 - landing, 1, z, 0, n + 1);
    for (let j = 0; j < n; j++) face(fraction(j), fraction(j + 1), y - rise * j / n, rise / n, j);
    base(0, landing, y, y);
    base(landing, 1 - landing, y, z);
    base(1 - landing, 1, z, z);
    for (const side of [-1, 1]) {
      const count = Math.ceil(len / 2);
      for (let j = 0; j <= count; j++) {
        const t = j / count;
        const d = lerp(landing, 1 - landing, t);
        const h = lerp(y, z, t);
        const [x, , z0] = atStep(d, w * side, h);
        const low = c.ground.surface(x, z0);
        const floor = j % 2 ? h - 0.25 : Math.min(h - 0.25, Math.max(h - 19, low - 0.23));
        timber.reset().translate(x, floor, z0).box(0.133, h + 0.94 - floor, 0.133, DARK, LIGHT);
        if (h - floor > 2.3) {
          c.ground.circle(x, z0, 0.102, floor, h - 0.35);
          bar(timber, [x, h - 2.53, z0], atStep(d, -side * w, h - 0.31), 0.116, DARK);
        }
        if (side > 0 && !j && i % 2) {
          k.on('glow').reset().translate(x, h + 0.067, z0).box(0.146, 0.067, 0.146, [0.64, 0.56, 0.46]);
          k.light({ x, y: h + 0.14, z: z0 }, [0.69, 0.56, 0.38], 2.33);
        }
      }
    }
  }
}
