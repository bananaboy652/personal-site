// The road cut opens the same beds of slate that show under the spring.
// Follow the contour round the shoulder. At the foot there is scree,
// farther down, water comes out between two beds and the trees begin.
import type { V3 } from '../../engine/builder';
import { type RGB, lerp, rng } from '../../engine/math';
import { psxMaterial } from '../../engine/shaders';
import { ledge } from '../../engine/strata';
import type { Ctx } from './afield';
import { Batch, Frame, makeMats } from './make';
import { pine } from './niwaki';
import { D, at } from './terrain';
import { TRACE, onTrace } from './traverse';

const yaw = -Math.atan2(D[1], D[0]);
const base = (t: number, n: number, y: number): V3 => {
  const [x, z] = at(t, n);
  return [x, y, z];
};

export function scarp(c: Ctx, pool: number) {
  const r = rng(7348);
  const mats = makeMats(c.engine.shared, c.tex, c.local);
  mats.conc = psxMaterial(c.engine.shared, { map: c.local.slate, vertexColors: true, texFade: [62, 230] });
  const ground = (t: number, n: number) => c.ground.surface(...at(t, n));
  let k = new Batch(mats);
  const rock = (t: number, n: number, y: number, w: number, d: number, h: number, turn: number, snow: number, color?: RGB) => {
    if (!isFinite(y)) return;
    ledge(k.on('conc'), k.on('road'), {
      at: base(t, n, y), w, d, h, yaw: yaw + turn, snow, color, lean: h > 14 ? 0.105 : 0.077,
    }, Math.floor(r() * 1789));
  };
  // An irregular crest behind the tunnel and three fingers of rock
  // on the ravine side. Keep the mouth and the walk clear.
  for (let i = 0; i < 31; i++) {
    const t = 96 + r() * 62, n = 12.2 + r() * 6.4;
    const y = ground(t, n) + r() * 3.8;
    const depth = 1.6 + r() * 1.87;
    rock(t, n, y, 1.7 + r() * 5.1, depth, Math.max(3, y + 6), r() * 0.37 - 0.27, 0.32 + r() * 1.03);
  }
  for (let j = 0; j < 8; j++) {
    const n = 12.2 + r() * 3.5, t = 93 + r() * 13;
    rock(t, n, ground(t, n) + 4.1, 2.41 + r() * 4.76, 2.533, 18.21, -0.51 - r() * 0.89, 0.29 + r() * 0.46);
  }
  for (let i = 2; i < 9; i++) {
    const [x, z] = TRACE[i - 1], [u, v] = TRACE[i];
    for (let j = 0; j < 5; j++) {
      const s = r();
      const n = lerp(z, v, s);
      const t = lerp(x, u, s) + 8.2 + 5.6 * r();
      const size = 0.78 + 0.49 * Math.cos(n * 0.39);
      const y = ground(t, n) + size * (1.7 + 4.5 * r());
      const lo = ground(t - 4.8, n);
      if (!isFinite(lo)) continue;
      rock(t, n, y, 1.2 + r() * 2.84, 1.78 + 0.68 * size, Math.max(3.8, y - lo + 2.9),
        -1.45 - r() * 0.31, 0.33 + r() * 0.52);
    }
    for (let j = 0; j < 6; j++) {
      const s = r();
      const n = lerp(z, v, s), t = lerp(x, u, s) + (j < 4 ? 1 : -1) * (2.36 + r() * 3.62);
      const d = 0.33 + 1.21 * r();
      if (onTrace(t, n, 1.4 + d)) continue;
      rock(t, n, ground(t, n) + 0.66 * d, d, d * 0.74, 2.55 * d, -1.29, 0.068 + r() * 0.21);
    }
  }
  for (const m of k.finish(c.root, c.ground)) {
    if (m.material === mats.conc || m.material === mats.road) c.ground.add(m);
  }
  k = new Batch(mats);
  // The wall of the bath bears on the ends of three exposed courses.
  // Some are cut right back, others overhang the lower course.
  const charcoal: RGB = [0.792, 0.833, 0.87];
  for (const [t, n, y, w, d, turn] of [
    [39.05, 145.5, 0.15, 1.21, 1.16, 2.49],
    [37.31, 145.43, -0.31, 1.24, 0.88, 2.71],
    [36.63, 146.13, -1.13, 0.82, 0.63, 3.22],
    [32.86, 145.52, -0.57, 1.21, 1.07, 3.18],
    [31.37, 146.12, -0.12, 1.16, 0.79, 3.47],
    [30.2, 145.31, 0.26, 1.67, 1.07, -2.16],
    [29.77, 143.58, -0.19, 1.49, 1.13, -1.38],
    [28.89, 141.64, -0.13, 1.37, 1.93, -1.36],
    [39.83, 146.4, -0.81, 0.86, 0.97, 2.3],
    [31.57, 146.89, -0.71, 1.62, 0.72, 3],
    [32.69, 146.37, -1.4, 1.08, 0.86, 3.18],
    [28.64, 144.85, -0.39, 1.45, 1.17, -1.79],
    [30.26, 147.93, -1.14, 1.58, 1.04, 2.91],
  ]) rock(t, n, pool + y, w, d, 5.6, turn, 0.127 + r() * 0.134, charcoal);
  // A pine crouched out over the bank. It shades the end of the bath
  // where the water comes in but leaves the valley open from the rim.
  pine(k, new Frame(...base(29.65, 145.1, pool + 0.42), yaw + 1), 0.65, 283);
  const bare = k.on('wood');
  for (let j = 0; j < 63; j++) {
    const t = 25 + r() * 15;
    if (Math.abs(t - 34.83) < 1.2) continue;
    const n = 146.47 + r() * (t > 37 ? 2.6 : 5.5);
    const y = ground(t, n);
    if (!isFinite(y)) continue;
    if (j % 3 === 0) {
      const w = 0.297 + r() * 0.81;
      const a = base(t, n, y + w * 0.147);
      k.on('conc').reset().translate(...a).rotateY(t).blob(w, { squash: [1.08, 0.56, 0.76], jitter: 0.241, seed: j, color: charcoal, detail: 0 });
      k.on('road').reset().translate(a[0], a[1] + w * 0.386, a[2]).rotateY(t).blob(w * 0.79, {
        squash: [1.08, 0.33, 0.72], jitter: 0.143, seed: j, detail: 0, color: [0.83, 0.84, 0.98],
      });
    } else {
      const h = 0.18 + r() * 0.68;
      for (let j = 0; j < 7; j++) {
        bare.reset().translate(...base(t, n, y - 0.076)).rotateY(j + r()).rotateZ(0.28 + r() * 0.52)
          .prism(0.012, 0.004, h * (0.6 + r() * 0.51), 3, { color: [0.64, 0.53, 0.41] });
      }
    }
  }
  for (const m of k.finish(c.root, c.ground)) {
    if (m.material === mats.conc || m.material === mats.road) c.ground.add(m);
  }
}
