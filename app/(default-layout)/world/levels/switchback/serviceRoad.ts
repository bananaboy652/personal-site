// A single track from the penultimate bend to the foot of the
// ropeway. The last pitch is too steep to come at head on. Follow
// the contour out past the line and turn back above the valley.
import { CatmullRomCurve3, Vector3 } from 'three';
import type { Builder, V3 } from '../../engine/builder';
import { PASS_LINE } from '../../engine/cable';
import { type RGB, lerp, scaleRGB, smooth } from '../../engine/math';
import { BANK, PACKED, SNOW, bar } from './fieldkit';
import { type Hull, type P3, across, banks, nearest } from './road';
import { at } from './terrain';

export const FORK: [number, number] = [76.84, 461.1];
const HALF = 2.25;
const GRADE = 0.125;
type Height = (x: number, z: number) => number;

export function servicePath(floor: Height, road: P3[]): P3[] {
  const plan: [number, number][] = [
    FORK, [94, 471], [116, 472], [153, 459], [195, 449], [230, 429],
    [268, 426], [290, 414], [340, 410], [381, 398], [397, 375],
    [388, 349], [369, 338], [345, 332],
  ];
  const points = plan.map(([t, n]) => {
    const [x, z] = at(t, n);
    return new Vector3(x, 0, z);
  });
  for (const s of [-6, 5, 10]) {
    const [x, , z] = PASS_LINE.point(13, 0, s);
    points.push(new Vector3(x, 0, z));
  }
  const line = new CatmullRomCurve3(points);
  const way = line.getSpacedPoints(Math.ceil(line.getLength() / 3.33));
  // Set the formation just above the higher wheel, save at the fork
  // where it runs into the old road and at the landing where it runs out
  // into the snow. Work back downhill to find the start of the fill.
  const last = way.length - 1;
  way.forEach((p, i) => {
    const [a, b] = across(way, i);
    // The cut at the station has a sharp fold through the middle
    // of the lane. Take levels across it, not just at its edges.
    const width = last - i <= 13 ? [-HALF, -1.5, -1, -0.5, 0, 0.5, 1, 1.5, HALF] : [-HALF, 0, HALF];
    const high = Math.max(...width.map(w => floor(p.x + a * w, p.z + b * w)));
    p.y = high + (i === last ? -0.044 : lerp(0.067, 0.32, smooth(1, 9, last - i)));
    if (i < 7) {
      const n = nearest(road, p.x, p.z);
      p.y = lerp(n.y - lerp(0.186, 0.08, smooth(3, 9, n.d)), p.y, smooth(4, 23, n.d));
    }
  });
  const raise = (a: P3, b: P3) => {
    a.y = Math.max(a.y, b.y - GRADE * Math.hypot(a.x - b.x, a.z - b.z));
  };
  for (let i = last; i > 0; i--) raise(way[i - 1], way[i]);
  for (let i = 1; i <= last; i++) raise(way[i], way[i - 1]);
  return way;
}

export function serviceRoad(road: P3[], floor: Height, hull: Hull, snow: Builder, rail: Builder) {
  const way = servicePath(floor, road);
  const last = way.length - 1;
  const point = (i: number, w: number, dy = 0): V3 => {
    const p = way[i], [ax, az] = across(way, i);
    return [p.x + ax * w, p.y + dy, p.z + az * w];
  };
  // Two deep narrow ruts, discontinuous as the wind fills them in.
  const strip = [-HALF, -1.12, -0.92, -0.57, -0.41, 0.41, 0.57, 0.92, 1.12, HALF];
  hull.add(snow, () => {
    snow.reset();
    let prev: { p: V3; shade: RGB }[] = [];
    for (let i = 0; i <= last; i++) {
      const blown = smooth(-0.24, 1.5, Math.sin(i * 0.49) + Math.cos(i * 0.128));
      const row = strip.map(w => {
        const rut = Math.abs(w) >= 0.57 && Math.abs(w) < 1;
        const shade = rut ? scaleRGB(PACKED, lerp(0.69, 1.23, blown)) : Math.abs(w) === HALF ? BANK : scaleRGB(BANK, 0.91 + blown * 0.14);
        return { p: point(i, w, rut ? -0.023 : 0), shade };
      });
      for (let j = 1; prev.length && j < strip.length; j++) {
        const a = prev[j - 1], b = prev[j], c = row[j], d = row[j - 1];
        snow.quad(a.p, b.p, c.p, d.p, [strip[j - 1] / 4, (i - 1) * 0.8, strip[j] / 4, i * 0.8],
          a.shade, b.shade, c.shade, d.shade);
      }
      prev = row;
    }
    banks(snow, way, HALF * 2, BANK, floor, 2.48, (_, i) => 0.78 * smooth(1, 6, i) * smooth(4, 9, last - i));
  }, true, false);

  // Guard beam on the outside of the high bank. The red ends of
  // the snow stakes are visible above the drifts in headlights.
  const steel: RGB = [0.39, 0.46, 0.57];
  const beams = new Map<number, V3>();
  for (let i = 3; i < last - 3; i++) {
    const p = way[i];
    for (const d of [-1, 1]) {
      const [x, , z] = point(i, (HALF + 2) * d);
      const high = p.y - floor(x, z) > 1.47;
      const head = point(i, (HALF + 0.37) * d, 0.77);
      const foot = point(i, (HALF + 0.37) * d, -0.66);
      const previous = beams.get(d);
      if (high) hull.add(rail, () => {
        bar(rail, foot, head, 0.12, steel);
        if (previous) bar(rail, previous, head, 0.21, steel, SNOW);
      });
      if (high) beams.set(d, head);
      else beams.delete(d);
    }
    if ((i - 3) % 9) continue;
    for (const d of [-1, 1]) {
      const [x, y, z] = point(i, (HALF + 0.76) * d);
      rail.reset().translate(x, y - 0.53, z).box(0.071, 1.93, 0.071, BANK);
      rail.translate(0, 1.93, 0).box(0.079, 0.43, 0.079, [1.24, 0.24, 0.08], SNOW);
    }
  }
  rail.reset();
  return way;
}
