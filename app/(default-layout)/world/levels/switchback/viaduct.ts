// The old road passes under the newer grade twice. A continuous box
// girder takes the curve. The caps sit between the two runs of traffic.
import type { Builder, V3 } from '../../engine/builder';
import type { RGB } from '../../engine/math';
import { VIADUCT, marks, way } from './alignment';
import { bar } from './fieldkit';
import { type Hull, type P3, across, levelAt } from './road';

const concrete: RGB = [0.61, 0.66, 0.74];
const soffit: RGB = [0.32, 0.36, 0.46];
const steel: RGB = [0.32, 0.5, 0.54];
const ice: RGB = [0.96, 1.02, 1.15];
const amber: RGB = [1.64, 0.84, 0.28];

export function viaduct(road: P3[], hull: Hull, stone: Builder, trim: Builder, ground: (x: number, z: number) => number) {
  const { begin, end } = VIADUCT;
  const point = (i: number, w: number, h: number): V3 => {
    const p = road[i], [u, v] = across(road, i);
    return [p.x + u * w, levelAt(p, w) + h, p.z + v * w];
  };
  const set = (b: Builder, i: number, w: number, h: number) => {
    const [u, v] = across(road, i);
    return b.reset().translate(...point(i, w, h)).rotateY(Math.atan2(-v, u));
  };
  const lamps: P3[] = [];
  for (let i = begin; i < end; i++) {
    const beam = (a: number, b: number, h: number, k: number, col: RGB, top = col) => {
      stone.reset().quad(point(i, a, h), point(i + 1, a, h), point(i + 1, b, k), point(i, b, k),
        [way[i].s / 3, 0, way[i + 1].s / 3, Math.hypot(a - b, h - k) / 3], col, col, top, top);
    };
    beam(-2.2, 2.2, -2.05, -2.05, soffit);
    for (const sign of [-1, 1]) {
      const rail = 4.46 * sign;
      beam(2.2 * sign, 2.84 * sign, -2.05, -0.5, steel, soffit);
      beam(2.84 * sign, 4.71 * sign, -0.5, -0.38, soffit);
      beam(4.71 * sign, 4.71 * sign, -0.38, 0.16, concrete, ice);
      hull.add(stone, () => {
        beam(4.71 * sign, 4.2 * sign, 0.16, 0.16, ice);
        beam(4.2 * sign, 3.8 * sign, 0, 0, concrete);
        beam(4.2 * sign, 4.2 * sign, 0, 0.16, concrete);
        beam(rail, rail, 0.48, 0.76, steel, concrete);
      });
      set(trim, i, rail, 0.1).box(0.13, 0.88, 0.12, steel);
      bar(trim, point(i, rail, 0.94), point(i + 1, rail, 0.94), 0.105, ice);
      if ((i - begin) % 4 === 0) {
        set(trim, i, rail, 0.99).box(0.15, 0.11, 0.12, sign < 0 ? ice : amber);
        if (sign > 0) {
          const [x, y, z] = point(i, rail, 1.06);
          lamps.push({ x, y, z });
        }
        // Downpipe and fascia stiffener.
        bar(trim, point(i, rail, -0.34), point(i, 2.41 * sign, -1.72), 0.136, steel);
      }
    }
  }

  for (const i of [begin, marks[5] - 15, marks[5] - 5, marks[5] + 5, marks[5] + 15,
    marks[6] - 6, marks[6] + 5, marks[6] + 15, end]) {
    const p = road[i];
    const height = p.y - ground(p.x, p.z);
    const abutment = i === begin || i === end;
    hull.add(stone, () => {
      if (abutment) {
        set(stone, i, 0, -height - 2).box(9.3, height + 1.77, 1.3, soffit, concrete, 0.24);
        return;
      }
      set(stone, i, 0, -height - 0.83).box(2.6, height - 2.55, 1.76, concrete, soffit, 0.23);
      set(stone, i, 0, -height - 0.95).box(3.6, 1.5, 2.85, soffit, concrete, 0.31);
      set(stone, i, 0, -3.49).box(5.8, 1.02, 2.12, concrete, soffit, 0.27);
      for (const s of [-1, 1]) {
        set(stone, i, 1.47 * s, -2.48).box(0.83, 0.58, 1.4, steel);
        bar(trim, point(i, 0.9 * s, -5.5), point(i, 2.39 * s, -3.23), 0.8, concrete);
      }
    });
  }
  return lamps;
}
