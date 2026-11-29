// Things that are not on the way to anywhere: a hot spring under the trees
// with somebody in it, and the truck that did not make the bend. (The shrine
// up the mountain behind the road, which the fox knows the way to, is in
// shrine.ts.) None of them can be seen from the bend as it is framed; all of
// them are only drawn for somebody walking about.
import { Matrix4, Vector3 } from 'three';
import type { BakedLight } from '../../engine/builder';
import type { Builder } from '../../engine/builder';
import { type RGB, rng } from '../../engine/math';
import { EMBER, buildSnowman } from './props';
import type { Hull, P3 } from './road';
import { D, N, at } from './terrain';

export interface FindKit {
  wood: Builder;
  stone: Builder;
  snow: Builder;
  bits: Builder;
  hull: Hull;
  /** the land as it is drawn */
  ground(x: number, z: number): number;
}

const YAW_T = Math.atan2(D[0], D[1]);
const SNOW: RGB = [1.02, 1.07, 1.18];
const ROCK_A: RGB = [0.34, 0.36, 0.44];
const ROCK_B: RGB = [0.95, 1.0, 1.12];
const STONE_A: RGB = [0.5, 0.53, 0.62];
const STONE_B: RGB = [0.78, 0.82, 0.92];
const TIMBER: RGB = [0.62, 0.5, 0.42];

/* ---- the hot spring ----------------------------------------------------------- */

/** where it is, in road coordinates: under the pines, a stone's throw off the bench road */
export const SPRING: [number, number] = [27, 53];

export interface Spring {
  pool: P3;
  radius: number;
  /** the one who got here first */
  bather: P3;
  lamp: P3;
  light: BakedLight;
}

/** `water` gets the pool's surface on its own, since it is lit from below. */
export function buildSpring(kit: FindKit, water: Builder): Spring {
  const { wood, stone, snow, bits, hull, ground } = kit;
  const [cx, cz] = at(SPRING[0], SPRING[1]);
  const g = ground(cx, cz);
  const R = 2.7;
  const r = rng(303);
  // a ring of boulders with snow on their heads
  for (let i = 0; i < 11; i++) {
    const a = (i / 11) * Math.PI * 2 + r() * 0.2;
    const d = R + 0.35 + r() * 0.3;
    const size = 0.5 + r() * 0.4;
    const x = cx + Math.sin(a) * d;
    const z = cz + Math.cos(a) * d;
    hull.add(stone, () => stone.reset().translate(x, ground(x, z) + size * 0.12, z).rotateY(r() * 6).blob(size, { seed: 40 + i, jitter: 0.2, detail: 0, squash: [1.15, 0.75, 1], color: ROCK_A, colorTop: ROCK_B, uvScale: 1.4 }));
  }
  // the water: a flat eight-sided sheet a hand above the ground
  const wy = g + 0.34;
  for (let i = 0; i < 8; i++) {
    const a0 = (i / 8) * Math.PI * 2;
    const a1 = ((i + 1) / 8) * Math.PI * 2;
    water.tri([cx, wy, cz], [cx + Math.sin(a0) * (R + 0.15), wy, cz + Math.cos(a0) * (R + 0.15)], [cx + Math.sin(a1) * (R + 0.15), wy, cz + Math.cos(a1) * (R + 0.15)], [0.5, 0.5], [0.5 + Math.sin(a0) * 0.5, 0.5 + Math.cos(a0) * 0.5], [0.5 + Math.sin(a1) * 0.5, 0.5 + Math.cos(a1) * 0.5]);
  }
  // somebody is in already, up to the middle, facing the way you come
  const bx = cx - D[0] * 0.7;
  const bz = cz - D[1] * 0.7;
  buildSnowman(snow, bits, YAW_T, bx, g - 0.6, bz, 0.9, [0.95, 0.94, 0.9]);
  // a lantern on a post, a bucket, a stool with a folded towel
  const lx = cx + D[0] * (R + 1.1) + N[0] * 1.6;
  const lz = cz + D[1] * (R + 1.1) + N[1] * 1.6;
  const ly = ground(lx, lz);
  hull.add(wood, () => wood.reset().translate(lx, ly - 0.3, lz).box(0.11, 2.0, 0.11, TIMBER), false);
  wood.reset().translate(lx, ly + 1.62, lz).rotateY(0.4).translate(0, 0, 0.22).box(0.06, 0.06, 0.5, TIMBER);
  bits.reset().translate(lx + Math.sin(0.4) * 0.42, ly + 1.2, lz + Math.cos(0.4) * 0.42).box(0.26, 0.36, 0.26, [1.5, 1.0, 0.55]);
  const lamp = { x: lx + Math.sin(0.4) * 0.42, y: ly + 1.38, z: lz + Math.cos(0.4) * 0.42 };
  const sx = cx + D[0] * (R + 1.0) - N[0] * 1.2;
  const sz = cz + D[1] * (R + 1.0) - N[1] * 1.2;
  const sy = ground(sx, sz);
  wood.reset().translate(sx, sy - 0.05, sz).prism(0.2, 0.24, 0.34, 7, { color: TIMBER, colorTop: [0.8, 0.68, 0.56] });
  hull.add(wood, () => wood.reset().translate(sx + N[0] * 0.8, sy - 0.05, sz + N[1] * 0.8).box(0.5, 0.42, 0.4, TIMBER, [0.8, 0.68, 0.56]));
  snow.reset().translate(sx + N[0] * 0.8, sy + 0.37, sz + N[1] * 0.8).box(0.4, 0.09, 0.3, [1.1, 1.1, 1.12]);
  // stepping stones in from the road
  for (let i = 0; i < 8; i++) {
    const [x, z] = at(SPRING[0] + R + 2.2 + i * 1.75, SPRING[1] - 0.6 + Math.sin(i * 1.7) * 0.5);
    stone.reset().translate(x, ground(x, z) - 0.02, z).rotateY(r() * 3).box(0.95, 0.12, 0.65, STONE_A, STONE_B, 0.6);
  }
  return { pool: { x: cx, y: wy, z: cz }, radius: R, bather: { x: bx, y: g + 1.0, z: bz }, lamp, light: { pos: [lamp.x, lamp.y, lamp.z], color: [2.1, 1.25, 0.55], range: 10 } };
}

/* ---- the truck that did not make the bend ---------------------------------------- */

/** below the rail, in the drift at the foot of the cliff */
export const WRECK: [number, number] = [13, 26];

export interface Wreck {
  /** the cab door */
  cab: P3;
  /** one indicator that has never quite given up */
  blinker: P3;
}

export function buildWreck(kit: FindKit): Wreck {
  const { snow, bits, hull, ground } = kit;
  const [cx, cz] = at(WRECK[0], WRECK[1]);
  const g = ground(cx, cz);
  const yaw = 2.3;
  const pitch = 0.52;
  const roll = 0.2;
  const sink = 0.05;
  const place = (b: Builder) => b.reset().translate(cx, g - sink, cz).rotateY(yaw).rotateX(pitch).rotateZ(roll);
  const white: RGB = [0.66, 0.68, 0.74];
  const whiteTop: RGB = [0.82, 0.84, 0.9];
  const dark: RGB = [0.12, 0.13, 0.16];
  // the same little truck, in the same colours (+z is its nose, which is in the snow)
  hull.add(bits, () => place(bits).translate(0, 0.3, -0.02).box(1.3, 0.2, 3.26, dark), false);
  place(bits).translate(0, 0.58, -0.67).box(1.46, 0.09, 2.04, [0.36, 0.38, 0.44]);
  for (const s of [-0.71, 0.71]) place(bits).translate(s, 0.66, -0.67).box(0.045, 0.3, 2.04, white, whiteTop);
  place(bits).translate(0, 0.66, 0.33).box(1.46, 0.5, 0.045, white, whiteTop);
  hull.add(bits, () => place(bits).translate(0, 0.42, 0.995).box(1.46, 0.72, 1.28, white, whiteTop), false);
  hull.add(bits, () => place(bits).translate(0, 1.14, 0.9).box(1.36, 0.64, 0.98, [0.1, 0.12, 0.18], white), false);
  for (const s of [-0.736, 0.736]) place(bits).translate(s, 0.76, -0.67).box(0.012, 0.1, 1.96, EMBER);
  for (const s of [-0.736, 0.736]) place(bits).translate(s, 0.6, 1.0).box(0.012, 0.1, 1.2, EMBER);
  for (const [x, z] of [[-0.63, -1.08], [0.63, -1.08]]) place(bits).translate(x, 0.27, z).rotateZ(Math.PI / 2).translate(0, -0.1, 0).prism(0.27, 0.27, 0.2, 7, { color: [0.08, 0.08, 0.1], capTop: true, capBottom: true });
  // the tailgate hangs open
  place(bits).translate(0, 0.62, -1.7).rotateX(-1.2).box(1.46, 0.3, 0.045, white, whiteTop);
  // snow has had years to settle on it
  snow.reset().translate(cx + Math.sin(yaw) * 2.1, g - 0.45, cz + Math.cos(yaw) * 2.1).blob(1.35, { seed: 71, jitter: 0.12, detail: 1, squash: [1.25, 0.55, 1.1], color: [0.92, 0.97, 1.08], colorTop: SNOW, uvScale: 0.8 });
  place(snow).translate(0, 0.66, -0.9).box(1.3, 0.1, 1.5, [0.92, 0.97, 1.08], SNOW);
  place(snow).translate(0, 1.78, 0.9).box(1.26, 0.12, 0.9, SNOW);
  const m = new Matrix4().makeTranslation(cx, g - sink, cz).multiply(new Matrix4().makeRotationY(yaw)).multiply(new Matrix4().makeRotationX(pitch)).multiply(new Matrix4().makeRotationZ(roll));
  const w = (x: number, y: number, z: number) => {
    const v = new Vector3(x, y, z).applyMatrix4(m);
    return { x: v.x, y: v.y, z: v.z };
  };
  return { cab: w(-0.8, 1.2, 0.9), blinker: w(-0.78, 0.75, -1.6) };
}
