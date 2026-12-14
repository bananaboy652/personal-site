// Things that are not on the way to anywhere: the truck that did not make the
// bend. (The shrine up the mountain behind the road, which the fox knows the
// way to, is shrine.ts; the village's bath, which was once a spring under the
// trees here, is bath.ts.) It cannot be seen from the bend as it is framed.
import { Matrix4, Vector3 } from 'three';
import type { Builder } from '../../engine/builder';
import { type RGB } from '../../engine/math';
import { EMBER } from './props';
import type { Hull, P3 } from './road';
import { D, N, at } from './terrain';

export interface FindKit {
  wood: Builder;
  stone: Builder;
  snow: Builder;
  bits: Builder;
  hull: Hull;
  /** Never drawn, and floor only: what the feet find where what is drawn is a flight of steps. Every
   *  flight is walked on one even slope from the edge of each step to the edge of the next, so that
   *  the eye of whoever goes up or down it does not climb or drop a step at a time. */
  ghost: Builder;
  /** the land as it is drawn */
  ground(x: number, z: number): number;
}

const YAW_T = Math.atan2(D[0], D[1]);
const SNOW: RGB = [1.02, 1.07, 1.18];
const STONE_A: RGB = [0.5, 0.53, 0.62];
const STONE_B: RGB = [0.78, 0.82, 0.92];
const TIMBER: RGB = [0.62, 0.5, 0.42];

/* ---- the truck that did not make the bend ---------------------------------------- */

/** below the rail, in the drift at the foot of the cliff */
export const WRECK: [number, number] = [7.2, 29.8];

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
