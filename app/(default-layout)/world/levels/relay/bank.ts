// The cuts expose beds of gritstone in steps. The high side swaps
// three times on the way down. Leave the low side of the verge open.
import { Builder } from '../../engine/builder';
import { type RGB, noise2, rng, scaleRGB, smooth } from '../../engine/math';
import type { Shade } from '../../engine/shade';
import { ledge } from '../../engine/strata';
import { poleRoute } from './feeders';
import { vergeAt } from './hillRoad';
import { GRID, HUT, LAYBY, MAST, ROAD, type RoadPoint, nearRoad, turnout } from './land';
import { PASTURE } from './pasture';
import type { GroundAt } from './stays';

// Chainage of a cut, height above the bench, distance the face
// stands back from the carriageway, number of beds.
const SCARS = [
  [74, 117, 4.7, 3.7, 2],
  [171, 202, 6.2, 4, 3],
  [245, 268, 3.6, 5.2, 1],
  [312, 351, 6.3, 3.1, 3],
  [401, 430, 2.76, 5.64, 1],
  [571, 624, 4.8, 4.17, 2],
  [685, 706, 3.7, 4, 2],
  [751, 792, 7.42, 3.6, 3],
  [864, 897, 4.81, 2.87, 2],
  [943, 997, 6.87, 3.42, 2],
  [1098, 1117, 3.7, 5.2, 1],
  [1168, 1197, 6.25, 5.87, 3],
];

export function scarps(ground: GroundAt, shade: Shade) {
  const b = new Builder(), r = rng(719);
  const route = poleRoute(ground);
  for (const p of route) shade.press(p.x, p.z, 1.61, 1.48, 0.54);
  shade.press(HUT.x, HUT.z, HUT.hw * 1.82, HUT.hd * 1.8, 0.69);
  shade.press(MAST[0], MAST[1], 5.7, 6.6, 0.48);
  for (const [lo, hi, height, back, beds] of SCARS) {
    const centre = ROAD.find(o => o.s > 0.5 * (lo + hi))!;

    const [ax, , az] = vergeAt(centre, -10);
    const [bx, , bz] = vergeAt(centre, 10);
    const side = ground(ax, az) > ground(bx, bz) ? -1 : 1;
    const dip = 0.063 + (r() - 0.5) * 0.132;
    for (let i = 0; i < beds; i++) {
      for (let s = lo + r() * 2; s < hi; s += 3.15 + r() * 2.73) {
        const p = ROAD.find(o => o.s > s)!;
        const u = (s - lo) / (hi - lo);
        const whole = smooth(0, 0.28, u) * smooth(1, 0.69, u);
        const reach = Math.max(5.625, back + 2.11 + i * 2.14 + r() * 1.55);
        const [x, , z] = vergeAt(p, side * reach);
        const yaw = Math.atan2(-side * p.dz, side * p.dx) + 0.5 * (r() - 0.5);
        const w = 2.3 + r() * 2.26, d = 1.19 + r() * 0.691;
        // Don't bury an insulator pole where the bench was blasted in.
        if (route.some(o => Math.hypot(o.x - x, o.z - z) < d + 1.23)) continue;
        const h = height * (0.19 + whole * (0.69 + 0.28 * r())) * ((i + 1) / beds);
        const y = Math.max(ground(x, z) + 0.3, p.y + h);
        ledge(b, null, { at: [x, y, z], yaw, w, d, h: y - p.y + 2.4, dip, lean: 0.047,
          color: scaleRGB([0.889, 0.872, 0.91], 0.82 + r() * 0.27) }, Math.floor(s * 83));
        shade.press(x, z, w * 1.8, d * 2.8, 0.57, yaw);
      }
    }
    // Fragments on the slope at the foot of the cut.
    for (let j = lo; j < hi; j += 1.06 + r() * 1.4) {
      const p = ROAD.find(o => o.s > j)!;
      const [x, , z] = vergeAt(p, side * (3.85 + r() * 2.83), 0, r());
      const y = ground(x, z);
      const scale = 0.21 + r() ** 2 * 0.89;
      b.reset().translate(x, y + scale * 0.16, z).rotateY(Math.atan2(p.dx, p.dz))
        .blob(scale, { detail: 0, jitter: 0.31, squash: [0.83, 0.57, 1.4], seed: Math.floor(j), color: [0.49, 0.47, 0.48], colorTop: [0.79, 0.78, 0.74] });
      shade.press(x, z, scale * 2, scale * 2.1, 0.47);
    }
  }
  return b;
}

export const LENGTH = 27;

export function coverByRoad(start: number, ground: GroundAt) {
  const g = new Builder();
  const r = rng(9153 + start * 37);
  function patch(o: RoadPoint, side: number, u: number, s: number) {
    const [x, , z] = vergeAt(o, u * side, 0, s);
    const y = ground(x, z);
    if (o.s > 625 && PASTURE.some(p => Math.abs(p.s - o.s) < 4 && (p.x - x) ** 2 + (p.z - z) ** 2 < 0.91)) return;
    const heath = noise2(x / 12, z / 8.3, 1551);
    if (heath < 0.29 || (heath < 0.52 && r() > 0.43)) return;
    if (Math.abs(o.s - LAYBY.s) < 21 && side > 0 || Math.abs(o.s - GRID.s) < 3.5) return;
    if (u > 7.8 && nearRoad(x, z).d < 4.9) return;
    const h = (0.47 + r() * 0.54) * (u > 6 ? 1.24 : 0.94);
    // Tough grass at the road edge. A lower, greyer heather as
    // the peat gets wetter toward the cloud.
    const flowers = heath > 0.641 && r() < 0.74;
    const wet = smooth(397, 905, o.s);
    const tint: RGB = flowers ? [0.89 - wet * 0.22, 0.82, 0.977] : [0.741, 0.735, 0.586 + wet * 0.14];
    const col = scaleRGB(tint, 0.82 + r() * 0.46);
    for (let j = 0; j < 2; j++) {
      const w = h * (0.58 + r() * 0.59);
      const a = (Number(flowers) * 2 + Number(r() < 0.48)) * 0.25;
      g.reset().translate(x, y - 0.082, z).rotateY(r() + j * Math.PI / 2);
      g.quad([-w, 0, 0], [w, 0, 0], [w + 0.106, h, 0], [0.106 - w, h, 0], [a, 0, a + 0.25, 1], col);
    }
  }
  for (const p of ROAD.slice(start, start + LENGTH)) {
    if (p.s < 62 || p.s > ROAD[ROAD.length - 1].s - 19) continue;
    for (const dir of [-1, 1]) {
      const space = dir < 0 ? turnout(p.s) : 0;
      // Lines of growth beside the ditch, broad swathes further back.
      for (let j = 0; j < 5; j++) patch(p, dir, space + 2.94 + r() ** 2 * 2.39, r() * 2.63);
      for (let j = 0; j < 6; j++) patch(p, dir, space + 4.49 + r() ** 2 * 12.98, r() * 2.63);
    }
  }
  return g;
}
