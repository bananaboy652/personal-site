// Pines in the garden. The lower limbs have been trained out, so they carry
// a lot of snow. In winter each load is taken back to the pole at the foot.
import { type RGB, TAU, rng } from '../../engine/math';
import { log, rope } from './fieldkit';
import type { Batch, Frame, V } from './make';
import { joinery, shadow } from './village';

const BARK: RGB = [0.43, 0.37, 0.32];
const OLD: RGB = [0.55, 0.48, 0.37];
const PINE: RGB = [0.23, 0.36, 0.35];
const TIP: RGB = [0.26, 0.39, 0.36];
const STRAW: RGB = [0.93, 0.79, 0.55];
const SNOW: RGB = [1.1, 1.15, 1.21];
const ICE: RGB = [0.71, 0.79, 0.89];

const trunk: V[] = [[0, -0.14, 0], [-0.25, 1.19, 0.05], [0.44, 2.33, 0.18], [1.16, 2.92, 0.16], [0.76, 4.11, -0.27], [1.48, 5.08, 0.1], [1.99, 5.41, 0.1], [1.86, 6.59, 0.18]];
// Knot on the trunk, elbow, extremity, breadth at the tip.
const limbs: [number, V, V, number][] = [
  [1, [-1.31, 1.8, 0.08], [-3.24, 2.14, 0.49], 1.36],
  [2, [1.95, 2.46, 0.69], [3.68, 2.95, 0.84], 1.28],
  [2, [0.61, 2.78, -1.03], [0.83, 2.66, -2.72], 1.32],
  [3, [-0.23, 3.52, -0.38], [-2.25, 3.65, -0.58], 1.38],
  [3, [1.52, 3.38, 1.05], [1.92, 3.41, 1.96], 1.15],
  [4, [2.12, 4.34, -0.4], [3.82, 4.26, -0.49], 1.37],
  [4, [0.32, 4.43, 0.05], [-0.67, 4.71, 1.32], 1.32],
  [5, [1.39, 5.17, -0.63], [-0.38, 5.73, -0.76], 1.41],
  [6, [2.61, 5.61, -0.08], [3.06, 5.73, 0.22], 1.09],
  [6, [1.34, 6.52, 0.28], [1.05, 6.85, 0.5], 1.46],
];

export function pine(k: Batch, f: Frame, scale: number, seed: number, tied = false) {
  const r = rng(seed);
  const { point, pos } = joinery(k, f);
  const loc = (v: V): V => [v[0] * scale, v[1] * scale, v[2] * scale];
  const p = (v: V) => point(loc(v));
  const branch = (a: V, b: V, w: number, end: number) =>
    log(k.on('wood'), p(a), p(b), w * scale, end * scale, BARK, OLD, w > 0.19 ? 8 : 5);
  // One low spreading pad, dark and ragged underneath and level on top.
  // The tips turn up past the snow at the edge.
  const pad = ([x, y, z]: V, w: number, sides = 11) => {
    const a = k.on('wood');
    const b = k.on('snow');
    const lower = p([x, y - 0.26 * w, z]);
    const top = p([x, y + 0.43 * w, z]);
    const edge: V[] = [], rim: V[] = [], cap: V[] = [];
    for (let i = 0; i < sides; i++) {
      const t = TAU * (i + r() * 0.29) / sides;
      const len = w * (0.82 + r() * 0.29);
      const u = len * Math.cos(t), v = len * Math.sin(t) * 0.76;
      edge.push(p([x + u, y + (r() - 0.75) * w * 0.34, z + v]));
      rim.push(p([x + u * 0.86, y + 0.18 * w, z + v * 0.86]));
      cap.push(p([x + u * 0.79, y + (0.25 + 0.16 * r()) * w, z + v * 0.79]));
    }
    a.reset();
    b.reset();
    for (let i = 0; i < sides; i++) {
      const j = (i + 1) % sides;
      a.tri(lower, edge[i], edge[j], [0, 0], [0, 1], [1, 1], PINE);
      a.quad(edge[i], rim[i], rim[j], edge[j], [0, 0, 1, 1], PINE, TIP, TIP, PINE);
      const q: V = [(edge[i][0] + edge[j][0]) / 2, edge[j][1] - scale * w * r() * 0.15, (edge[i][2] + edge[j][2]) / 2];
      a.tri(edge[i], q, edge[j], [0, 0], [0.5, 1], [1, 0], PINE);
      b.quad(rim[i], cap[i], cap[j], rim[j], [0, 0, 0.51, 0.34], ICE, SNOW, SNOW, ICE);
      b.tri(top, cap[j], cap[i], [0.5, 0.5], [1, 1], [0, 1], SNOW);
    }
  };
  shadow(k, f, 0, 0.04, 0, 5 * scale, 4 * scale);
  f.at(k.fence).translate(-0.08, 0, 0).box(0.62 * scale, 2.38 * scale, 0.65 * scale);
  for (let i = 1; i < trunk.length; i++) branch(trunk[i - 1], trunk[i], 0.43 - i * 0.042, 0.39 - i * 0.042);
  const pole: V = [0.68, 10.26, -0.62];
  for (const [i, elbow, tip, w] of limbs) {
    branch(trunk[i], elbow, 0.19 - i * 0.012, 0.101);
    branch(elbow, tip, 0.118, 0.052);
    const fork: V = [elbow[0] + (r() - 0.55) * 1.36, elbow[1] + 0.41, elbow[2] + (r() - 0.5) * 2.48];
    branch(elbow, fork, 0.074, 0.032);
    pad(tip, w);
    pad(fork, w * 0.73, 8);
    pad([tip[0] + 0.86 * (r() - 0.63), tip[1] - 0.051, tip[2] - 0.71 * w], w * 0.63, 7);
    if (!tied) continue;
    for (const v of [tip, fork]) {
      const knot: V = [v[0], v[1] - 0.095, v[2]];
      rope(k.on('panel'), p(pole), p(knot), 0.032, 0.035, STRAW, 2);
      log(k.on('wood'), p(knot), p([v[0], v[1] + 0.11, v[2]]), 0.102, 0.086, STRAW, OLD, 4);
    }
  }
  if (!tied) return;
  log(k.on('wood'), p([pole[0], 0, pole[2]]), p(pole), 0.094, 0.057, OLD, STRAW);
  for (let i = 0; i < 4; i++) pos('wood', ...loc([pole[0], 10.07 + i * 0.052, pole[2]]))
    .prism(0.126, 0.118, 0.041, 7, { color: STRAW });
  pos('snow', ...loc([pole[0], 10.31, pole[2]])).prism(0.13, 0.083, 0.11, 7, { color: SNOW, capTop: true });
}
