// The snow shed is open on its downhill side. One bay leads across
// the ditch and into the cable gallery under the old right of way.
import type { BakedLight, Builder, V3 } from '../../engine/builder';
import { Survey } from '../../engine/cable';
import { gallery } from '../../engine/gallery';
import type { RGB } from '../../engine/math';
import type { Ctx } from './afield';
import { SHED } from './alignment';
import { bar } from './fieldkit';
import { type Hull, type P3, across } from './road';
import { D, at } from './terrain';

const [east, south] = at(8, 424);
export const PASS_GALLERY = new Survey(east, -52.56, south, ...D);
const grey: RGB = [0.57, 0.62, 0.71];
const white: RGB = [0.96, 1.01, 1.17];
const shadow: RGB = [0.26, 0.3, 0.39];
const amber: RGB = [1.71, 0.69, 0.22];
const blue: RGB = [0.21, 0.45, 0.52];

export function avalanche(c: Ctx, road: P3[], hull: Hull, stone: Builder, trim: Builder, snow: Builder, lights: BakedLight[]) {
  const { begin, end, entrance } = SHED;
  const point = (i: number, w: number, h: number): V3 => {
    const p = road[i], [u, v] = across(road, i);
    return [p.x + u * w, p.y + h, p.z + v * w];
  };
  const set = (b: Builder, i: number, w: number, h: number) => {
    const [u, v] = across(road, i);
    return b.reset().translate(...point(i, w, h)).rotateY(Math.atan2(-v, u));
  };
  const lamps: P3[] = [];
  for (let i = begin; i < end; i++) {
    // Deeper at the high side. Project well past the outer edge so
    // the snow displaced by the cutting goes clear of the columns.
    const rib = (w: number, h: number, u: number, y: number, tint: RGB, b = stone) =>
      b.reset().quad(point(i, w, h), point(i, u, y), point(i + 1, u, y), point(i + 1, w, h),
        [0, i * 0.63, Math.hypot(w - u, h - y) * 0.29, (i + 1) * 0.63], tint);
    hull.add(stone, () => {
      rib(5.3, -2.79, 5.3, 5.1, grey);
      rib(5.3, 5.1, 4.23, 6, grey);
      rib(4.23, 6, -6.94, 5.5, shadow);
      rib(-6.94, 5.5, -6.94, 6.28, grey);
      rib(6.26, 7.69, 6.26, -3.1, shadow);
    });
    hull.add(snow, () => rib(-6.95, 6.29, 6.31, 7.7, white, snow));
    // The drift against the wall is the other way up onto the roof.
    hull.add(snow, () => rib(6.31, 7.7, 17.6, -1.78, white, snow));
    rib(5.27, 0.75, 5.27, 1.22, blue);
    if ((i - begin) % 3 === 0 || i === end - 1) {
      const j = i === end - 1 ? end : i;
      // Leave space for the mouth of the passage and its apron.
      if (Math.abs(j - entrance) > 1) {
        hull.add(stone, () => set(stone, j, -5.23, -2.66).box(0.74, 8.29, 0.62, shadow, grey, 0.25));
        bar(trim, point(j, -5.24, 4.04), point(j, -3.76, 5.45), 0.45, grey);
        set(trim, j, -4.84, 0.82).box(0.08, 0.096, 0.65, amber);
      }
      bar(trim, point(j, -6.87, 5.34), point(j, 5.16, 5.87), 0.42, grey);
      if ((j - begin) % 6 === 0) {
        const [x, y, z] = point(j, 2.98, 5.37);
        set(trim, j, 2.98, 5.31).box(1.71, 0.25, 0.39, amber);
        lights.push({ pos: [x, y - 0.86, z], color: [1.3, 0.77, 0.46], range: 11 });
        lamps.push({ x, y, z });
      }
    }
  }
  for (const i of [begin, end]) {
    const [a, b, d, f] = [point(i, -6.94, 5.5), point(i, -6.94, 6.28), point(i, 6.26, 7.69), point(i, 6.26, 6.09)];
    stone.reset().quad(a, b, d, f, [0, 0, 3.2, 0.36], grey);
    for (let k = -4; k <= 4; k++) set(trim, i, 0.69 * k, 5.91 + k * 0.034).rotateZ(-0.43).box(0.34, 0.46, 0.18, k % 2 ? amber : shadow);
  }
  for (let i = begin; i < end; i += 9) {
    const j = Math.min(end, i + 9), k = Math.round((i + j) / 2);
    const a = road[i], b = road[j];
    c.roofs.add(point(k, -0.75, 2.6), [12.1, 6.28, Math.hypot(b.x - a.x, b.z - a.z) + 3.5], Math.atan2(b.x - a.x, b.z - a.z));
  }

  const line = PASS_GALLERY;
  const place = (b: Builder, w: number, h: number, s: number) => b.reset().translate(...line.point(w, h, s)).rotateY(line.yaw);
  // A continuous apron across the bank. Concrete sills painted
  // with the same blue as the waist of the shed.
  hull.add(stone, () => {
    place(stone, -10.38, -2.62, -17.5).box(4.77, 2.59, 5.42, grey);
    for (const z of [-20.25, -14.75]) place(stone, -9.25, -2.62, z).box(2.51, 7.19, 0.46, blue);
    place(stone, -9.25, 4.15, -17.5).box(2.51, 0.42, 5.1, grey);
    // Retaining walls meet the snow on all four sides of the cable duct.
    place(stone, 0, -6, 0).box(6.59, 5.56, 51.3, shadow, grey, 0.29);
    place(stone, -5.6, -5, -17.5).box(4.7, 4.59, 5.78, shadow, grey, 0.32);
  });
  const lamp = line.point(-10.59, 3.95, -17.5);
  lights.push({ pos: lamp, range: 8, color: [0.37, 1.28, 1.26] });
  place(trim, -10.53, 3.9, -17.5).box(0.1, 0.16, 2.3, [0.35, 1.39, 1.44]);
  // The snowdrift slopes down over each end casting.
  hull.add(snow, () => {
    place(snow, 0, 4.56, 0).box(6.98, 0.32, 51.62, white);
    place(snow, -5.66, 4.56, -17.5).box(10.03, 0.32, 6.21, white);
  });
  c.roofs.add(line.point(0, 1.9, 0), [6.4, 5, 51.3], line.yaw);
  c.roofs.add(line.point(-6.87, 1.9, -17.5), [8.36, 5, 5.4], line.yaw);
  gallery(c.engine, c.root, c.tex, c.ground, line, true);
  return lamps;
}
