// Exposed beds of dark slate. The broken rim of a ledge continues up
// the face through a shadowed joint, a splintered top course and, on
// the pass, a lip of wind-packed snow.
import type { Builder, V3 } from './builder';
import { type RGB, TAU, hash2, hex, lerp, noise2, rng, scaleRGB } from './math';
import { makeTexture, ramp } from './textures';

export function slate() {
  const ink = ['#303441', '#3e424c', '#525860', '#595d69', '#6a6d77', '#7c7e84', '#929295'].map(hex);
  return makeTexture(96, 96, (x, y) => {
    // Skewed bedding and transverse cracks. Let the tile repeat with
    // no straight edge where two strata meet.
    const k = noise2(x / 16, y / 24, 887, 6, 4);
    const u = x / 96, v = y / 96;
    const j = hash2(x, y, 86);
    const seam = v * 6 + u + 0.34 * k;
    const d = seam - Math.floor(seam);
    const joint = 3 * u - 2 * v + k * 0.23 - j * 0.04;
    const shade = d < 0.056 ? -0.28 : d < 0.117 ? 0.142 : 0;
    const edge = joint - Math.floor(joint) < 0.039 ? -0.26 : 0;
    const salt = noise2(x / 2, y / 4, 861, 48, 24);
    return ramp(ink, 0.077 + k * 0.44 + j * 0.129 + salt * 0.249 + shade + edge, x, y);
  });
}

export interface Ledge {
  at: V3;                     // centre of the broken top
  w: number;                  // half lengths
  d: number;
  h: number;                  // depth down to the foot
  yaw: number;                // face normal, round from +z
  lean?: number;
  /** Dip across the exposed face, metres down per metre across. */
  dip?: number;
  /** The steepest cliffs continue down to a common stratum. */
  footY?: number;
  color?: RGB;
  snow?: number;
}

const SHALE: RGB = [0.852, 0.93, 1.04];
const ICE: RGB = [0.95, 1.01, 1.16];
const BLUE: RGB = [0.522, 0.62, 0.77];

export function ledge(b: Builder, cap: Builder | null, opts: Ledge, seed: number) {
  const { w, h, d, yaw, at, lean = 0.12, color = SHALE, snow = 0 } = opts;
  const r = rng(732 + seed * 13);
  const n = 6 + Math.floor(r() * 3);
  const skew = (r() - 0.5) * 0.19 + (opts.dip ?? 0);
  const fall = r() * 0.18 + 0.063;
  const joint = lerp(0.154, 0.473, r()) * h;
  const inset = Math.min(0.081 * h, 0.091);
  b.reset().translate(...at).rotateY(yaw);
  cap?.reset().translate(...at).rotateY(yaw);
  const edge: V3[][] = [];
  const pow = (v: number) => Math.sign(v) * Math.pow(Math.abs(v), 0.73);
  for (let j = 0; j < n; j++) {
    const a = (j + 0.58 * r()) / n * TAU;
    const x = pow(Math.sin(a)) * w * (0.84 + 0.21 * r());
    const z = pow(Math.cos(a)) * d * (0.87 + 0.23 * r());
    const y = skew * x - z * fall + (r() - 0.67) * Math.min(0.14 * h, 0.57);
    const below = (depth: number, k: number): V3 => [x * k + depth * 0.023, y - depth, z * k + depth * lean];
    const foot = below(h, 1.041 + 0.193 * r());
    const cut = below(joint + inset, 1.104 + 0.121 * r());
    cut[1] += (r() - 0.6) * Math.min(h * 0.09, 0.4);
    edge.push([foot, cut, below(joint, 0.932), below(joint - inset, 1.02), [x, y, z],
      [x * 1.014, y - 0.06 * snow, z * 1.014], [x * 0.964, y + snow * (0.49 + r() * 0.46), z * 0.964]]);
  }
  const tint = scaleRGB(color, 0.826 + 0.234 * r());
  const base = scaleRGB(tint, 0.43), mid = scaleRGB(tint, 0.861);
  const vein = scaleRGB(tint, 0.607);
  const pale = scaleRGB(tint, 1.21);
  const tones = [base, mid, vein, mid, pale, BLUE, ICE];
  const centre: V3 = [w * 0.1, Math.min(0.14 * h, 0.14), 0];
  for (let j = 0; j < n; j++) {
    const a = edge[j], f = edge[(j + 1) % n];
    let v = 0;
    for (let k = 1; k <= (snow ? 6 : 4); k++) {
      if (k === 5 || !cap && k > 4) continue;
      const u = Math.hypot(a[k][0] - f[k][0], a[k][2] - f[k][2]) * 0.39;
      const dy = Math.max(0.04, Math.abs(a[k - 1][1] - a[k][1]) * 0.29);
      const l = tones[k - 1], m = tones[k];
      (k === 6 && cap ? cap : b).quad(a[k - 1], f[k - 1], f[k], a[k], [0, v, u, v + dy], l, l, m, m);
      v += dy;
    }
    if (opts.footY !== undefined) {
      const y = opts.footY - at[1];
      if (y < a[0][1] || y < f[0][1]) {
        const foot = (v: V3): V3 => [v[0] * 1.046, Math.min(y, v[1]), v[2] * 1.046];
        b.quad(foot(a[0]), foot(f[0]), f[0], a[0], [0, 0, 1, (a[0][1] - y) * 0.27], vein, vein, base, base);
      }
    }
    const top = (face: Builder, p: V3, q: V3, lift: number, c: RGB) => {
      face.tri([centre[0], centre[1] + lift, 0], p, q, [0, 0], [p[0] * 0.4, p[2] * 0.4], [q[0] * 0.4, q[2] * 0.4], c);
    };
    if (cap && snow) top(cap, a[6], f[6], snow * 1.17, ICE);
    else top(b, a[4], f[4], 0, pale);
  }
}
