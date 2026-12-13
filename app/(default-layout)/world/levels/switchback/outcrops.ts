// The road winds around the ends of five beds of slate. Follow any
// one of them back from its nose and it runs into the open hillside.
// The bed has been cut on one side. The wind piles snow on the other.
import type { Vector3 } from 'three';
import { Detail } from '../../engine/detail';
import type { Builder, V3 } from '../../engine/builder';
import { type RGB, TAU, lerp, noise2, rng, scaleRGB } from '../../engine/math';
import { Forest } from '../../engine/forest';
import { type Ledge, ledge } from '../../engine/strata';
import { Batch, type Mats } from './make';
import type { Ctx } from './afield';
import { type P3, nearest } from './road';
import { type Tree, at } from './terrain';

// Along the hill, down it, half the width of the outcrop and how far
// it stands above the snow. The road takes the lower side at the cut.
type Section = [number, number, number, number];
const BEDS: Section[][] = [
  [[18, 263, 1, 0], [24, 262, 5.4, 3.8], [35, 261, 10.8, 7.7], [56, 258, 18, 6.4], [75, 251, 19, 3.9], [93, 254, 20, 5.6], [119, 244, 27, 2.8], [156, 253, 28, 0]],
  [[-109, 353, 24, 0], [-75, 307, 36, 6.5], [-36, 309, 21, 3.1], [0, 303, 17, 3.4], [28, 300, 11, 6.4], [43, 298, 7.6, 4.1], [51, 298, 4.1, 3.6], [59, 298, 0.8, 0]],
  [[3, 344, 0.6, 0], [11, 344, 5.3, 2.7], [22, 343, 9.7, 4.7], [35, 345, 14.9, 3.1], [64, 347, 21, 5.2], [87, 347, 27, 2.8], [143, 356, 33, 1.65], [163, 349, 27, 0]],
  [[-94, 411, 18, 0], [-68, 391, 28, 4.6], [-30, 390, 22, 6.1], [-12, 388, 17, 4.3], [10, 380, 16, 8.1], [32, 381, 9.1, 7], [41, 382, 6, 5.8], [48, 382, 1.3, 0]],
  [[13, 417, 0.75, 0], [27, 416, 6.4, 1.6], [38, 417, 9.8, 3.4], [58, 412, 15, 4.8], [83, 415, 19, 3.3], [115, 413, 9, 0]],
];

// Across the bed, height, value in shade. A fault in the lower third
// is dark even in moonlight. Snow on the lip catches the road lights.
const CUT = [
  [-1, 0, 0.74], [-0.66, 0.51, 0.88], [-0.19, 1.01, 1.06], [0.33, 1, 1],
  [0.46, 0.94, 1.14], [0.49, 0.877, 0.93], [0.52, 0.44, 0.71],
  [0.55, 0.416, 0.35], [0.562, 0.373, 0.42], [0.595, 0.35, 0.96],
  [0.621, 0.11, 0.61], [0.755, 0.094, 0.89], [1, 0, 0.79],
];
const BLUE: RGB = [0.82, 0.93, 1.07];
const FROST: RGB = [0.94, 1.01, 1.12];

export function outcrops(rock: Builder, snow: Builder, ground: (x: number, z: number) => number) {
  const slabs: (Ledge & { seed: number })[] = [];
  rock.reset();
  snow.reset();
  BEDS.forEach((bed, i) => {
    const wind = i === 1 || i === 4 ? -1 : 1;
    const r0 = rng(7300 + i);
    let last: V3[] = [];
    let u = 0;
    for (let j = 1; j < bed.length; j++) {
      const a = bed[j - 1], b = bed[j];
      const count = Math.ceil((b[0] - a[0]) / (Math.abs(a[0] - 33) > 54 ? 6.25 : 2.79));
      for (let k = j === 1 ? 0 : 1; k <= count; k++) {
        const r = k / count;
        const t = lerp(a[0], b[0], r), n = lerp(a[1], b[1], r);
        const w = lerp(a[2], b[2], r), h = lerp(a[3], b[3], r);
        const br = noise2(t * 0.41, i, 531) - 0.5;
        const lean = br * w * 0.079;
        const seam = 1 + Math.sin(t * 0.23 + i) * 0.21 + (r0() - 0.5) * 0.13;
        const splinter = 0.77 + 0.37 * r0();
        const pts = CUT.map(([offset, height], l): V3 => {
          const bank = offset * (0.85 + 0.15 * noise2(t * 0.197, n * 0.163 + offset, 413)) * (offset > 0.33 && l < 11 ? splinter : 1);
          const [x, z] = at(t + height * 0.64 * br, n + wind * (bank * w + height * lean));
          const rise = h * (0.698 + 0.49 * noise2(t * 0.186, i + l * 0.132, 785)) * (l >= 6 && l < 10 ? seam : 1);
          const base = !height || !h ? -0.46 : 0;
          return [x, ground(x, z) + height * rise + base, z];
        });
        for (let l = 0; last.length && l + 1 < pts.length; l++) {
          const exposed = l >= 5 && l < 10;
          const mat = exposed ? rock : snow;
          const p = wind > 0 ? l : l + 1, q = wind > 0 ? l + 1 : l;
          const tone = (v: number): RGB => scaleRGB(exposed ? BLUE : FROST, CUT[v][2] * (1 + br * (exposed ? 0.47 : 0.094)));
          const deep = Math.hypot((CUT[p][0] - CUT[q][0]) * w, (CUT[p][1] - CUT[q][1]) * h);
          const c = tone(p), d = tone(q);
          mat.quad(last[p], pts[p], pts[q], last[q], [u, 0, t * 0.29, deep * 0.29], c, c, d, d);
        }
        // Individual slabs survive the blasting in little groups.
        // Their outer faces break up the joint at eye level.
        if (h > 1.86 && w > 5.72 && (Math.sin(t * 0.193 + n * 0.237) > 0 || r0() > 0.42)) {
          const [x, y, z] = pts[6], d = Math.min(2.53, w * 0.167);
          slabs.push({
            seed: 1090 + j * 51 + k,
            at: [x, y + h * (0.063 + 0.287 * r0()), z],
            w: 1.19 + 2.01 * r0(), d, h: h * 1.27, lean: 0.062,
            yaw: (wind === 1 ? Math.PI : 0) - 0.27 + (r0() - 0.5) * 0.58,
            dip: -0.076, snow: 0.155 + r0() * 0.3,
          });
        }
        last = pts;
        u = t * 0.29;
      }
    }
  });
  return slabs;
}

// Keep the profile against the snow at any distance. Build the small
// broken pieces of slate only when rounding the first bend.
export function roadside(c: Ctx, road: P3[], mats: Mats) {
  const ridge = new Batch(mats);
  const slabs = outcrops(ridge.on('conc'), ridge.on('snow'), c.floor);
  for (const mesh of ridge.finish(c.root)) c.ground.add(mesh);
  const firs = roadFirs(c, road);
  const [x, z] = at(31, 345);
  const detail = new Detail().add({
    at: [x, c.floor(x, z), z], within: 246,
    build: () => {
      const loose = new Batch(mats);
      const rock = loose.on('conc'), snow = loose.on('snow');
      for (const slab of slabs) ledge(rock, snow, slab, slab.seed);
      const parts = loose.finish(c.root);
      for (const mesh of parts) c.ground.add(mesh);
      return parts;
    },
  });
  return (eye: Vector3) => {
    firs.update(eye);
    detail.update(eye);
  };
}

/** Sparse stands on the lee side, a few on the open ground below.
 *  Keep the line out from every plough heap clear for a jump. */
function roadFirs(c: Ctx, road: P3[]) {
  const r = rng(15081), trees: Tree[] = [];
  for (const [t, n, width, depth, count] of [
    [57, 253, 22, 9, 7], [26, 305, 16, 6, 4], [-45, 308, 47, 14, 15],
    [84, 342, 43, 11, 17], [64, 332, 16, 5, 5], [142, 282, 27, 34, 12],
    [-34, 397, 29, 9, 8], [8, 377, 11, 6, 5], [39, 422, 17, 7, 3],
    [148, 488, 46, 15, 14], [-12, 498, 35, 29, 19],
  ]) {
    for (let i = 0; i < count; i++) {
      const [x, z] = at(t + (2 * r() - 1) * width, n + (r() + r() - 1) * depth);
      if (nearest(road, x, z).d < 9.77 || trees.some(v => Math.hypot(v.x - x, v.z - z) < 3.13)) continue;
      const y = c.ground.floor(x, z);
      if (!Number.isFinite(y) || Math.abs(y - c.ground.floor(x + 0.5, z + 0.5)) > 0.64) continue;
      const h = 4.5 + 8.52 * r(), shade = 0.8 + 0.3 * r();
      trees.push({ x, y: y - 0.41, z, h, w: 0.73 + r() * 0.3, rot: r() * TAU, tint: [shade, shade, shade * 1.05] });
      c.ground.circle(x, z, Math.max(0.145, h * 0.02), y - 0.48, y + h * 0.46);
    }
  }
  return new Forest(c.root, c.engine.shared, c.tex, c.local, trees);
}
