// The snowbreaks and the power line. The road goes the long way down,
// doubling across the same three wires all the way to the village.
import type { Group } from 'three';
import type { V3 } from '../../engine/builder';
import type { Detail } from '../../engine/detail';
import { type RGB, TAU, lerp, rng } from '../../engine/math';
import { bar } from './fieldkit';
import { Batch, Frame, type Mats } from './make';
import { type Ground, type P3, nearest, ribbon } from './road';
import { type Tree, at, heightAt } from './terrain';

const LINE = [
  [112, 255], [76, 361], [44, 467], [44, 573], [44, 679], [76, 785],
  [76, 891], [76, 997], [76, 1103], [112, 1209], [136, 1315],
  [180, 1421], [136, 1527], [112, 1633], [180, 1739], [211, 1845],
  [271, 1951], [298, 2057], [298, 2163],
];
const STEEL: RGB = [0.45, 0.5, 0.6];
const OXIDE: RGB = [0.68, 0.22, 0.14];
const CABLE: RGB = [0.2, 0.21, 0.26];
const IVORY: RGB = [1.05, 1.1, 1.17];

export interface PowerCtx {
  road: P3[];
  ground: Ground;
  mats: Mats;
  root: Group;
  grove(trees: Tree[]): Group;
}

export function powerLine(c: PowerCtx, detail: Detail) {
  const land = (x: number, z: number) => {
    const y = c.ground.surface(x, z);
    return y > -1e8 ? y : heightAt(x, z);
  };
  const frames = LINE.map(([t, n], i) => {
    const [x, z] = at(t, n);
    const [a, b] = LINE[Math.max(0, i - 1)], [d, e] = LINE[Math.min(LINE.length - 1, i + 1)];
    const [dx, dz] = at(d - a, e - b);
    return new Frame(x, land(x, z), z, Math.atan2(-dx, -dz));
  });
  for (let i = 0; i < frames.length; i += 4) {
    const mid = frames[Math.min(frames.length - 1, i + 2)];
    detail.add({ at: [mid.x, mid.y, mid.z], within: 680, build: () => {
      const k = new Batch(c.mats);
      for (let j = i; j < Math.min(i + 4, frames.length); j++) {
        const f = frames[j];
        const high = j % 3 === 0;
        const h = high ? 19 : 15;
        const m = k.on('panel');
        for (const x of [-2, 2]) {
          f.at(m).translate(x, -2, 0).box(1.24, 3.46, 1.24, STEEL, IVORY);
          f.at(m).translate(x, 1.46, 0).box(0.42, h - 1.46, 0.56, CABLE, high ? OXIDE : STEEL);
          f.at(k.col).translate(x, -2, 0).box(0.56, h + 2, 0.56);
          if (high) for (const y of [4, 8, 12]) f.at(m).translate(x, y, 0).box(0.46, 1.25, 0.61, IVORY);
          f.at(m).translate(x, h - 4, 0).rotateZ(-Math.sign(x) * 0.57).box(0.29, 4.5, 0.27, STEEL);
          for (const y of [2.76, h - 8.1]) f.at(m).translate(x, y, 0).rotateZ(Math.sign(x) * 0.62).box(0.17, 6.77, 0.23, STEEL);
        }
        f.at(m).translate(0, h, 0).box(10.07, 0.61, 0.78, STEEL);
        f.at(m).translate(0, h + 0.61, 0).box(10.12, 0.21, 0.86, IVORY);
        f.at(k.col).translate(0, h, 0).box(10.07, 0.82, 0.78);
        for (const x of [-4.35, 0, 4.35]) {
          f.at(m).translate(x, h - 0.83, 0).prism(0.24, 0.21, 0.83, 5, { color: [0.34, 0.62, 0.68], capBottom: true });
          if (j === 0) continue;
          const a = frames[j - 1].pt(x, (j % 3 === 1 ? 19 : 15) - 0.81, 0);
          const b = f.pt(x, h - 0.81, 0);
          const p = (u: number): V3 => [lerp(a.x, b.x, u), lerp(a.y, b.y, u) - 16 * u * (1 - u), lerp(a.z, b.z, u)];
          for (let j = 0; j < 6; j++) bar(m, p(j / 6), p((j + 1) / 6), 0.087, CABLE);
        }
        if (high) f.at(k.on('glow')).translate(0, h + 0.82, 0).box(0.28, 0.32, 0.32, [1.44, 0.31, 0.13]);
        if (j === 15 || j === frames.length - 1) substation(k, f, c, land);
      }
      return k.finish(c.root, c.ground);
    } });
  }

  // Fingers of trees running out onto the flats. The drifts the plough
  // makes on the outside of each bend have clear land beyond their lips.
  const groups = [
    [[29, 292], [59, 341], [41, 447], [119, 482]],
    [[10, 523], [20, 598], [87, 636], [27, 674]],
    [[143, 811], [85, 884], [12, 902], [61, 968]],
    [[5, 1055], [103, 1057], [156, 1097], [171, 1195]],
    [[224, 1258], [295, 1340], [199, 1343], [254, 1444]],
    [[137, 1516], [187, 1558], [102, 1598], [167, 1670]],
    [[124, 1770], [200, 1750], [147, 1871], [194, 1935]],
    [[280, 1972], [233, 2063], [320, 2060], [347, 2140]],
  ];
  groups.forEach((bunch, i) => {
    const [cx, cz] = at(bunch[1][0], bunch[1][1]);
    detail.add({ at: [cx, land(cx, cz), cz], within: 415, build: () => {
      const r = rng(604 + i);
      const trees: Tree[] = [];
      for (const [t, n] of bunch) {
        const size = 8 + r() * 9;
        for (let j = 0; j < 18; j++) {
          const [x, z] = at(t + (r() + r() - 1) * 31, n + (r() + r() - 1) * 38);
          if (nearest(c.road, x, z).d < 17 || frames.some((f) => Math.hypot(f.x - x, f.z - z) < 9)) continue;
          if (trees.some((p) => Math.hypot(x - p.x, z - p.z) < 4.6)) continue;
          const tint = 0.75 + r() * 0.36;
          trees.push({ x, y: land(x, z) - 0.35, z, h: size * (0.58 + r() * 0.61), w: 0.8 + r() * 0.36, rot: r() * TAU, tint: [tint, tint, tint * 1.06] });
        }
      }
      for (const t of trees) c.ground.circle(t.x, t.z, Math.max(0.25, t.h * t.w * 0.034), t.y - 0.2, t.y + t.h * 0.55);
      return c.grove(trees);
    } });
  });
}

/** A transformer on skids under the line, and the little house standing beside it. */
function substation(k: Batch, f: Frame, c: PowerCtx, land: (x: number, z: number) => number) {
  const m = k.on('panel'), glow = k.on('glow');
  for (const b of [m, k.col]) f.at(b).translate(0, -2.1, 0).box(7.8, 2.72, 9.46, STEEL);
  for (const b of [m, k.col]) f.at(b).translate(0, 0.62, 2.12).box(4.56, 2.6, 2.78, [0.32, 0.52, 0.5]);
  for (let i = -6; i <= 6; i++) f.at(m).translate(i * 0.32, 0.84, 3.62).box(0.14, 1.95, 0.42, STEEL);
  for (const x of [-1.36, 0, 1.36]) {
    f.at(m).translate(x, 3.22, 2.12).prism(0.21, 0.15, 1.32, 6, { color: CABLE });
    for (let j = 0; j < 4; j++) f.at(m).translate(x, 3.32 + j * 0.24, 2.12).prism(0.32, 0.29, 0.12, 6, { color: STEEL, colorTop: IVORY, capTop: true });
  }
  for (const b of [k.on('wood'), k.col]) f.at(b).translate(0, 0.62, -2.78).box(6.34, 3.7, 2.98, [0.54, 0.4, 0.32]);
  f.at(m).translate(0, 4.32, -2.78).box(7.36, 0.35, 4.03, OXIDE);
  f.at(k.on('snow')).translate(0, 4.67, -2.78).box(7.33, 0.23, 4.06, IVORY);
  const way = nearest(c.road, f.x, f.z);
  const road = c.road[way.i];
  const side = Math.sign(f.local(road.x, road.z)[0]);
  const path: P3[] = [];
  const snow = k.on('snow');
  const start = f.pt(3.95 * side, 0, -1.86);
  for (let i = 0; i <= 16; i++) {
    const x = lerp(start.x, road.x, i / 16), z = lerp(start.z, road.z, i / 16);
    path.push({ x, y: land(x, z) + 0.035, z });
  }
  ribbon(k.on('road'), path, 1.86, [0.68, 0.75, 0.91]);
  const face = (b: typeof m) => f.at(b).translate(3.19 * side, 0.63, -1.98).rotateY(side * Math.PI / 2);
  face(m).box(1.15, 2.44, 0.23, CABLE, OXIDE);
  face(glow).translate(0, 1.6, 0.13).box(0.58, 0.5, 0.02, [1.64, 0.81, 0.29]);
  for (let i = 0; i < 3; i++) {
    for (const b of [m, k.col]) face(b).translate(0, -0.33 - i * 0.26, 0.45 + 0.46 * i).box(1.53, 0.29, 0.49, STEEL, IVORY);
  }
  for (const z of [1, -1]) {
    for (const d of [-4.62, 0.54, 3.54]) f.at(snow).translate(4.11 * z, -0.12, d).blob(0.94, { seed: 40 + z + Math.round(d), squash: [1.47, 0.83, 1.69], color: [0.65, 0.7, 0.82], colorTop: IVORY, uvScale: 0.5 });
    const middle = z === side ? -3.45 : -2.78;
    f.at(glow).translate(3.18 * z, 2.17, middle).box(0.07, 1.12, z === side ? 1.13 : 2.11, [1.38, 0.87, 0.34]);
    for (const d of [-0.36, 0.36]) f.at(m).translate(3.23 * z, 2.12, middle + d).box(0.13, 1.21, 0.12, CABLE);
    k.light(f.pt(3.58 * z, 2.71, -2.78), [1.62, 0.83, 0.31], 10);
  }
}
