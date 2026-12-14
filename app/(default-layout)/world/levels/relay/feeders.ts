// The supply follows the access road over the moor. The three cores
// come up out of the ground below the last bend, end on the pole
// transformer at the top, and cross the yard in a buried duct.
import type { V3 } from '../../engine/builder';
import type { RGB } from '../../engine/math';
import { ROAD, YARD, HUT } from './land';
import type { GroundAt } from './stays';
import { type Builders, CABLE, DARK, GALV, STEEL, hang, run, strut } from './station';

export function poleRoute(ground: GroundAt) {
  const base: V3[] = [];
  for (let s = 14; s < ROAD[ROAD.length - 1].s - 8; s += 31) {
    const p = ROAD.find((o) => o.s >= s)!;
    const x = p.x + p.dz * 4.4, z = p.z - p.dx * 4.4;
    base.push([x, ground(x, z), z]);
  }
  return base.map(([x, y, z], i) => {
    // Split the change of direction here. Using the road's own
    // tangent crossed the wires above the three hairpins.
    const bearing = (a: V3, b: V3) => Math.atan2(b[0] - a[0], b[2] - a[2]);
    const prior = bearing(base[Math.max(i - 1, 0)], base[Math.max(i, 1)]);
    const next = bearing(base[Math.min(i, base.length - 2)], base[Math.min(i + 1, base.length - 1)]);
    const yaw = Math.atan2(Math.sin(prior) + Math.sin(next), Math.cos(prior) + Math.cos(next));
    const at = (u: number, h: number, v = 0): V3 =>
      [x + Math.cos(yaw) * u + Math.sin(yaw) * v, y + h, z - Math.sin(yaw) * u + Math.cos(yaw) * v];
    const wires = [at(-0.93, 7.47), at(0, 8.04), at(0.93, 7.47)];
    return { x, y, z, yaw, at, wires };
  });
}

export function powerLine(b: Builders, ground: GroundAt, lines: number[]) {
  const route = poleRoute(ground);
  const p = b.paint;
  const bottle: RGB = [0.44, 0.66, 0.66];
  const tin: RGB = [0.37, 0.44, 0.42];
  route.forEach(({ x, y, z, yaw, at, wires }, i) => {
    const post = () => p.reset().translate(x, y, z).rotateY(yaw);
    b.wood.reset().translate(x, y - 0.64, z).prism(0.14, 0.1, 8.4, 6, { color: [0.46, 0.41, 0.4], colorTop: [0.7, 0.66, 0.61], uRepeat: 2, vRepeat: 7 });
    b.wood.reset().translate(x, y + 7.11, z).rotateY(yaw).box(2.25, 0.12, 0.13, DARK, STEEL);
    for (const side of [-1, 1]) strut(post(), [0, 6.6, 0], [side * 0.73, 7.12, 0], 0.043, STEEL);
    wires.forEach((point, n) => {
      if (i > 0) hang(lines, route[i - 1].wires[n], point, 0.7);
      p.reset().translate(point[0], point[1] - 0.3, point[2]).prism(0.066, 0.048, 0.34, 5, { color: DARK, colorTop: bottle });
      p.translate(0, 0.17, 0).prism(0.125, 0.05, 0.08, 6, { color: bottle, colorTop: GALV });
    });
    if (i !== 0 && i !== route.length - 1) return;
    const first = i === 0;
    if (first) {
      // Transformer tank on a bracket with cooling fins below the lid.
      for (const u of [-0.33, 0.33]) {
        strut(post(), [0, 4, 0], [u, 4.75, -0.91], 0.089, STEEL);
        post().translate(u, 4.7, -0.48).box(0.11, 0.12, 1.22, STEEL);
      }
      post().translate(0, 4.82, -0.58).box(0.98, 0.99, 0.7, tin, GALV);
      post().translate(0, 5.81, -0.58).box(1.06, 0.063, 0.79, DARK, STEEL);
      for (let k = -5; k <= 5; k++) post().translate(k * 0.078, 4.9, -0.58).box(0.031, 0.75, 0.94, tin, STEEL);
      for (const u of [-0.35, 0.35]) post().translate(u, 5.84, -0.77).box(0.061, 0.13, 0.06, GALV);
    } else {
      post().translate(0, 4.82, -0.25).box(0.96, 0.37, 0.3, DARK, GALV);
    }
    const h = first ? 5.87 : 5.16, v = first ? -0.55 : -0.25;
    wires.forEach((point, n) => {
      const u = (n - 1) * 0.34;
      post().translate(u, h, v).prism(0.058, 0.054, 0.39, 6, { color: DARK });
      for (let j = 1; j <= 4; j++) post().translate(u, h + j * 0.07, v).prism(0.093, 0.05, 0.05, 6, { color: bottle });
      run(b.felt, [point, at(u * 2.8, 7.32, -0.31), at(u * 2.4, 6.7, v), at(u, h + 0.54, v), at(u, h + 0.38, v)], 0.036, CABLE);
    });
    run(b.felt, [at(-0.44, 5.05, v), at(-0.29, 4.57, -0.28), at(-0.16, 4.42), at(-0.16, 0)], 0.082, CABLE);
    post().translate(-0.16, -0.15, 0).box(0.15, 3.4, 0.15, STEEL);
    for (const h of [0.4, 2.92, 3.95]) post().translate(-0.08, h, 0).box(0.37, 0.06, 0.31, DARK);
  });
  // Mains incomer next to the generator, on the outside of the hut.
  const x = HUT.x + HUT.hw + 0.12, z = HUT.z - 1;
  p.reset().translate(x, YARD + 0.53, z).box(0.32, 0.94, 0.82, tin, GALV);
  for (const s of [-1, 1]) {
    p.reset().translate(x + 0.16, YARD + 0.61, z + s * 0.18).box(0.037, 0.78, 0.335, STEEL, GALV);
    p.reset().translate(x, YARD - 0.08, z + s * 0.14).prism(0.056, 0.056, 0.7, 6, { color: DARK });
  }
}
