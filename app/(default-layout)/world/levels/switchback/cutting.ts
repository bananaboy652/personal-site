// Across the road from the bend. The slate runs out into a little
// watercourse, frozen over at the catchpit. Above it are ranks of
// snow bridges, their raking legs on the downhill side.
import type { V3 } from '../../engine/builder';
import { type RGB, lerp, noise2, rng, scaleRGB, smooth } from '../../engine/math';
import { psxMaterial } from '../../engine/shaders';
import type { Ctx } from './afield';
import { bar } from './fieldkit';
import { Batch, makeMats } from './make';
import { roadside } from './outcrops';
import type { P3 } from './road';
import { D, at, rillAt, shelfY } from './terrain';

const yaw = -Math.atan2(D[1], D[0]);
const frost: RGB = [0.94, 1.05, 1.16];
const steel: RGB = [0.25, 0.28, 0.38];
const white: RGB = [0.8, 0.85, 0.98];
const galvanised: RGB = [0.51, 0.56, 0.7];
const flare: RGB = [1.48, 0.34, 0.17];
const point = (t: number, n: number, y: number): V3 => {
  const [x, z] = at(t, n);
  return [x, y, z];
};

export function cutting(c: Ctx, road: P3[]) {
  const r = rng(1911);
  const mats = makeMats(c.engine.shared, c.tex, c.local);
  mats.conc = psxMaterial(c.engine.shared, { map: c.local.slate, vertexColors: true, texFade: [53, 211] });
  mats.mark = psxMaterial(c.engine.shared, { map: c.local.snow, vertexColors: true, twoSided: true });
  const y = (t: number, n: number) => c.floor(...at(t, n));

  // Both rock and packed snow are solid. Nothing projects into the
  // ploughed lane or the foot of the upper shrine stair.
  const rockery = new Batch(mats);
  const shale = rockery.on('conc'), caps = rockery.on('snow');
  // One cut face. Follow the dip through two narrow recesses where
  // the softer beds have weathered out between the harder ones.
  for (const [a, b] of [[-34, -4.6], [8, 21], [40.3, 58], [60, 89], [95, 119], [124, 153]]) {
    let prev: V3[] = [];
    const dip = r() * 1.5;
    for (let t = a; t < b; t += 0.41 + 1.61 * r()) {
      const k = smooth(0.1, 3.51, Math.min(t - a, b - t));
      const root = shelfY(t);
      const height = (y(t, -12.47) - root + 0.24 + 1.3 * noise2(t * 0.1, 3.45, 263)) * k;
      const lean = 0.48 + r() * 0.64;
      const brow = -9.16 + 0.78 * noise2(t * 0.257, 1.64, 139) - 1.7 * (1 - k);
      const first = 0.25 + 0.108 * Math.sin(t * 0.29 + dip);
      const second = 0.69 + 0.099 * Math.sin(t * 0.187 + dip);
      const courses = [
        [-0.26, 0, 0.41], [first - 0.04, 0.07, 0.81], [first + 0.018, -0.51, 0.43],
        [first + 0.049, 0.108, 0.45], [second - 0.073, 0.08, 1.03],
        [second - 0.035, -0.34, 0.45], [second + 0.01, -0.32, 0.36],
        [second + 0.018, 0.037, 0.56], [0.97, -0.18, 1.28], [1, -0.29, 0.74],
        [1.045, -0.71, 1.04], [1.11, -3.1, 1.12], [0.98, -5.38, 1.02],
      ];
      const col = courses.map(([h, out], i) => point(
        t + 0.16 * r() - h * (0.8 + 0.48 * r()),
        brow + out - h * lean + 0.27 * r(),
        root + height * h - (1 - k) * 0.69 + r() * (i > 7 ? 0.55 : 0.184),
      ));
      for (let i = 0; prev.length && i < courses.length - 1; i++) {
        const stone: RGB = i < 9 ? [0.88, 0.95, 1.09] : frost;
        const low = scaleRGB(stone, courses[i][2]), high = scaleRGB(stone, courses[i + 1][2]);
        const light = lerp(0.75, 1.16, r());
        const u = t * 0.238, v = col[i][1] * 0.27;
        (i < 9 ? shale : caps).quad(prev[i], prev[i + 1], col[i + 1], col[i],
          [u, v, u + (0.112 + col[i + 1][1] - col[i][1]) * 0.27, v + 0.38],
          low, high, scaleRGB(high, light), scaleRGB(low, light));
      }
      prev = col;
    }
  }
  const boulder = (t: number, n: number, h: number) => {
    const p = point(t, n, y(t, n) - h * 0.123);
    const spin = r() * Math.PI;
    const seed = Math.floor(r() * 9999);
    const width = 0.8 + r() * 0.72;
    shale.reset().translate(...p).rotateY(spin).blob(h, { seed, color: [0.5, 0.59, 0.72], jitter: 0.34, detail: 0, squash: [width, 0.83, 0.93] });
    caps.reset().translate(...p).rotateY(spin).translate(0, h * 0.45, 0).blob(h, {
      seed, color: [0.66, 0.76, 0.91], colorTop: frost, jitter: 0.22, detail: 0, squash: [width * 1.02, 0.52, 0.94],
    });
  };
  const near = new Batch(mats);
  const metal = near.on('panel'), ice = near.on('mark'), snow = near.on('snow');
  const dark: RGB = [0.079, 0.095, 0.136];
  // A snow plough operator can read the verge even with the channel
  // full. Bands are a foot apart. A small reflector faces each lane.
  for (const t of [-18.5, -4.43, 14.2, 42, 61.5, 82, 103, 123]) {
    const n = -7.87;
    const foot = shelfY(t);
    metal.reset().translate(...point(t, n, foot - 0.44)).rotateY(yaw);
    metal.prism(0.076, 0.06, 0.68, 6, { color: steel, capTop: true }).translate(0, 0.68, 0);
    for (let j = 0; j < 6; j++) {
      metal.prism(0.042, 0.042, 0.305, 6, { color: j % 2 ? flare : white });
      metal.translate(0, 0.305, 0);
    }
    metal.translate(0, -0.18, 0).box(0.069, 0.161, 0.142, steel);
    for (const d of [-1, 1]) near.on('glow').reset().translate(...point(t, n, foot + 1.927))
      .rotateY(yaw).translate(0.039 * d, 0, 0).box(0.01, 0.079, 0.083, d > 0 ? [0.51, 0.12, 0.04] : [0.59, 0.54, 0.3]);
    snow.reset().translate(...point(t, n, foot + 2.02)).blob(0.063, { seed: 23, color: frost, detail: 0, squash: [1, 0.54, 1.14] });
  }
  // Ploughed banks. Raise the dirty ice just enough to bury the
  // edge of the road without a hard lip in the wheel tracks.
  for (let t = -24; t < 139; t += 1.43 + r() * 1.8) {
    if (Math.abs(t - 1.8) < 1.5 || (t > 19.8 && t < 40)) continue;
    const k = 0.31 + 0.24 * r();
    snow.reset().translate(...point(t, -8.39, shelfY(t) - 0.083)).rotateY(yaw)
      .blob(1, { seed: Math.floor(t * 197), color: [0.48, 0.54, 0.73], colorTop: frost, detail: 0, squash: [2.4, k, 0.82 + r() * 0.45] });
  }

  const stream = (w: number, d: number): V3 => {
    const t = rillAt(w) + (0.49 + 0.051 * w + 0.37 * r()) * d, n = -7.6 - w;
    return point(t, n, y(t, n) + 0.057 + r() * 0.034);
  };
  const glaze: RGB = [0.28, 0.55, 0.707], glint: RGB = [0.71, 0.95, 1.264];
  let bank = [-1, 0, 1].map(d => stream(0.71, d));
  for (let w = 1.24; w <= 35; w += 0.55 + w * 0.077) {
    const edge = [-1, 0, 1].map(d => stream(w, d));
    for (let i = 0; i < 2; i++) {
      const c0 = r() < 0.3 ? glint : glaze;
      ice.quad(bank[i], edge[i], edge[i + 1], bank[i + 1], [0, 0, 0.52, 0.56], i ? glaze : glint, i ? c0 : glint, i ? glint : c0, i ? glint : glaze);
    }
    bank = edge;
    for (const side of [-1, 1]) {
      const n = -7.6 - w;
      const t = rillAt(w) + side * (1.43 + r() * 0.82 + 0.074 * w);
      const h = 0.21 + r() ** 2 * 0.87;
      if (w > 2.2 && r() > 0.22) {
        boulder(t, n, h);
        boulder(t - 0.65 * side, n + 0.39, h * 0.54);
      }
    }
  }

  // The plough has exposed pieces of the old centre stripe.
  const paint = near.on('lacquer');
  for (let t = -23.2; t < 144; t += 0.86) {
    const dust = noise2(t * 0.144, 3.15, 772);
    if (dust < 0.32) continue;
    const a = -4.178 + 0.02 * r(), b = a - 0.086 - r() * 0.039;
    const end = t + 0.84 + r() * 0.02;
    const lift = (t: number, n: number) => point(t, n, shelfY(t) + 0.018);
    const stripe: RGB = [0.71, 0.52 + (1 - dust) * 0.35, 0.223 + (1 - dust) * 0.55];
    paint.quad(lift(t, b), lift(end, b), lift(end, a), lift(t, a), [0, 0, 1, 0.21], stripe);
  }

  // Wing walls, tilted trash rack and the slab over the buried pipe.
  // The old snow gauges stand clear of the intake.
  const t0 = rillAt(1.55), y0 = shelfY(t0);
  const pit = (dh: number, n: number) => metal.reset().translate(...point(t0, n, y0 + dh)).rotateY(yaw);
  pit(-0.34, -8.19).box(1.63, 0.46, 0.65, steel, galvanised);
  pit(0.12, -8.19).box(1.78, 0.12, 0.71, galvanised, white);
  pit(-0.38, -8.55).box(1.31, 0.49, 0.045, dark);
  for (const s of [-1, 1]) {
    pit(-0.55, -9.21).translate(s * 1.05, 0, 0).rotateY(-s * 0.39).box(0.23, 0.751, 1.52, steel, white);
  }
  // A grated apron carries boots over the mouth. Make the bars
  // and the lid one continuous surface to a foot crossing at speed.
  const start = (t: number) => point(t0 + t, -9.84, y0 - 0.41);
  const end = (t: number) => point(t0 + t, -8.46, y0 + 0.242);
  const bars = near.on('enamel');
  for (let i = -6; i <= 6; i++) {
    const d = 0.113 * i;
    bar(bars, start(d), end(d), 0.046, galvanised);
  }
  ice.reset().quad(start(-0.75), start(0.75), end(0.75), end(-0.75), [0, 0, 1, 1], dark);
  for (const [t, n, bays] of [[-15, -18.1, 3], [10.1, -20.3, 3], [49.5, -15.7, 3], [58, -22.8, 4], [86.6, -15.74, 3]]) {
    // Horizontal snow-support beams bolted to inclined steel posts.
    // Each string steps with the contour. Feet land in pairs of pads.
    let left;
    for (let j = 0; j <= bays; j++) {
      const a = t + j * 3.09;
      const bottom = y(a, n), toe = y(a, n + 2.2);
      const pt = (h: number) => point(a, n + h * 0.3, bottom + h);
      const join = point(a, n + 2.2, toe + 0.18);
      for (const [b, f] of [[n, bottom], [n + 2.2, toe]]) {
        metal.reset().translate(...point(a, b, f - 0.54)).rotateY(yaw).box(0.54, 0.806, 0.55, steel, galvanised);
      }
      bar(metal, pt(0.16), pt(2.69), 0.126, steel, galvanised);
      bar(metal, join, pt(2.21), 0.131, steel, galvanised);
      bar(metal, pt(0.3), join, 0.07, steel);
      if (left) {
        for (let i = 0; i < 6; i++) {
          const h = 0.425 + i * 0.432;
          bar(metal, left(h), pt(h), 0.161, steel, galvanised);
        }
        bar(snow, left(2.694), pt(2.694), 0.13, frost);
      }
      left = pt;
    }
  }
  for (const m of rockery.finish(c.root)) c.ground.add(m);
  for (const m of near.finish(c.root)) {
    if (m.material === mats.panel || m.material === mats.snow || m.material === mats.mark) c.ground.add(m);
  }
  return roadside(c, road, mats);
}
