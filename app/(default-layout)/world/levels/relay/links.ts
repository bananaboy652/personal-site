// The four trunks out of No. 7 and the paths between repeater sites.
// The identifiers here are the seeds in land.ts. The numbers painted on
// the cabinets retain the original order (by distance from the tor).
import type { V3 } from '../../engine/builder';
import { ISLANDS, MAST, MAST_H, YARD, islandHeight } from './land';

export const PLINTH = 0.45;
export const HUB = 0;

export interface End {
  site: number;
  other: number;
  /** Centre of the mounting plate and its height from the foot of the steel. */
  at: V3;
  y: number;
  /** Bearing clockwise from north and tilt above level. Both in radians. */
  az: number;
  el: number;
  r: number;
}

// From, to, height at each end and radius of the antenna at the first end.
// The repeats on either side of the ridge give each spur a return path.
// The high tower in the distance is a light, outside this network.
const SPANS: [number, number, number, number, number][] = [
  [HUB, 1, 30, 38, 1.3], [HUB, 4, 40.5, 32, 1.1],
  [HUB, 16, 47, 35, 1.2], [HUB, 19, 26, 41, 0.9],
  [1, 2, 32, 43, 0.64], [2, 5, 49, 50, 0.7], [5, 8, 55, 51, 0.7],
  [8, 11, 55, 64, 0.78], [11, 6, 59, 46, 0.84], [6, 16, 40, 30, 0.72],
  [4, 7, 27, 49, 0.78], [7, 10, 44, 55, 0.7], [10, 12, 60, 57, 0.8],
  [12, 8, 64, 62, 0.74], [7, 13, 54, 57, 0.83], [13, 15, 51, 54, 0.91],
  [15, 17, 48, 44, 0.86], [17, 4, 38, 22, 0.72],
  [19, 21, 47, 37, 0.67], [21, 20, 42, 52, 0.67],
  [20, 16, 46, 39, 0.76], [19, 17, 51, 33, 0.88],
];

const sites = new Map([[HUB, { x: MAST[0], z: MAST[1], base: YARD + PLINTH, h: MAST_H }]]);
for (const o of ISLANDS) {
  if (o.mast) sites.set(o.seed, { x: o.x, z: o.z, base: islandHeight(o, o.x, o.z), h: o.mast });
}

function span([a, b, y0, y1, radius]: typeof SPANS[number]) {
  const from = sites.get(a)!, to = sites.get(b)!;
  const dx = to.x - from.x, dz = to.z - from.z;
  const length = Math.hypot(dx, dz);
  // Offset both northern brackets away from their nearest guys.
  // Measure between the brackets themselves, including that offset.
  const side = a !== HUB ? 0 : b === 1 ? 0.94 : b === 4 ? -0.73 : 0;
  const out = a === HUB ? 2.12 : 1.28;
  const back = 1.28;
  const az = Math.atan2(dx, -dz) - Math.asin(side / length);
  const s = Math.sin(az), c = Math.cos(az);
  const el = Math.atan2(to.base + y1 - from.base - y0, Math.sqrt(length ** 2 - side ** 2) - out - back);
  const first: End = {
    site: a, other: b, az, el, r: radius, y: y0,
    at: [from.x + s * out + c * side, from.base + y0, from.z - c * out + s * side],
  };
  const second: End = {
    site: b, other: a, az: az + Math.PI, el: -el, r: Math.min(radius, 0.91), y: y1,
    at: [to.x - s * back, to.base + y1, to.z + c * back],
  };
  return { first, second, length };
}

export const LINKS = SPANS.map(span);
export const fittings = (site: number) => LINKS.flatMap(({ first, second }) =>
  first.site === site ? [first] : second.site === site ? [second] : []);
export const DISHES = fittings(HUB);

/** Which lamp picks up the call next. The pauses are the time allowed
 *  for a lamp and its reply, not the transit time of the radio signal. */
export function spread(source: number) {
  const remaining = new Set(sites.keys());
  const heard = new Map<number, number>([[source, 0]]);
  const sequence: number[] = [];
  while (remaining.size) {
    let next = -1, least = Infinity;
    for (const site of Array.from(remaining)) {
      const at = heard.get(site) ?? Infinity;
      if (at < least) {
        next = site;
        least = at;
      }
    }
    if (next < 0) break;
    remaining.delete(next);
    sequence.push(next);
    for (const { first, second, length } of LINKS) {
      if (first.site !== next && second.site !== next) continue;
      const dest = first.site === next ? second.site : first.site;
      const at = least + 1 + length / 4400;
      if (at < (heard.get(dest) ?? Infinity)) heard.set(dest, at);
    }
  }
  return sequence;
}
