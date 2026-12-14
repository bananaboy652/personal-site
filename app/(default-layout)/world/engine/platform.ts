// The railway uses the same canopy in both valleys. Units are metres from
// the rail head. Repeating seven metre bays let it end at any post.
import type { Builder } from './builder';
import type { RGB } from './math';

export const BAY = 7;
const PAINT: RGB = [0.64, 0.67, 0.66];
const SOOT: RGB = [0.16, 0.17, 0.2];
const STEEL: RGB = [0.41, 0.44, 0.46];
const RUST: RGB = [0.46, 0.27, 0.21];
const TUBE: RGB = [0.88, 0.92, 0.9];

export interface Canopy {
  panel: Builder;
  dark: Builder;
  white: Builder;
  lamp: Builder;
  at(b: Builder, x: number, y: number, z: number): Builder;
}

/** Back post and cantilever truss of one bay. Lift is the platform height. */
export function platformTruss({ panel, dark, white, at }: Canopy, x: number, lift: number) {
  const b = (y: number, z: number) => at(panel, x, lift + y, z);
  b(0, 5.6).box(0.36, 0.16, 0.39, STEEL, PAINT);
  b(0.16, 5.6).box(0.17, 3.09, 0.17, STEEL, PAINT);
  for (const y of [0.21, 2.43, 2.95]) b(y, 5.6).box(0.213, 0.086, 0.215, RUST);
  b(2.89, 4.52).box(0.118, 0.12, 6.44, PAINT);
  b(3.04, 5.6).box(0.236, 0.23, 0.48, STEEL);
  for (const s of [-1, 1]) b(2.17, 5.6).rotateX(s * 0.89).box(0.087, 1.27, 0.091, STEEL, PAINT);
  const truss = (u: number, v: number, w: number, h: number, side = 0.067) => {
    b(v, u).rotateX(Math.atan2(w - u, h - v)).box(side, Math.hypot(w - u, h - v), side, PAINT, STEEL);
  };
  truss(1.24, 3.03, 5, 3.58, 0.12);
  truss(5, 3.58, 7.68, 3.22, 0.12);
  for (let j = 1; j <= 8; j++) {
    const u = 1.21 + j * 0.72;
    const v = 3.58 - Math.abs(5 - u) * 0.14;
    truss(u, v, u - 0.36, 2.95);
    truss(u, v, u + 0.36, 2.95);
  }
  // A conduit fixed to the column, and its junction box.
  at(dark, x + 0.115, lift + 1.46, 5.6).box(0.041, 1.46, 0.048, SOOT);
  at(panel, x + 0.104, lift + 1.39, 5.6).box(0.119, 0.238, 0.181, PAINT);
  at(white, x + 0.167, lift + 1.55, 5.6).box(0.012, 0.046, 0.116, [0.96, 0.92, 0.74]);
}

/** A suspended double fluorescent fitting, with the flex continuing to the tray. */
export function platformLight({ panel, dark, lamp, at }: Canopy, x: number, lift: number, alive: boolean) {
  const y = lift + 2.84;
  for (const d of [-0.56, 0.56]) at(dark, x + d, y, 4.2).box(0.03, 0.64, 0.03, SOOT);
  at(panel, x, y, 4.2).box(1.67, 0.12, 0.33, STEEL, PAINT);
  for (const d of [-0.07, 0.07]) at(alive ? lamp : panel, x, y - 0.056, 4.2 + d).box(1.55, 0.054, 0.043, alive ? TUBE : STEEL);
  for (const d of [-0.789, 0.789]) at(panel, x + d, y - 0.065, 4.2).box(0.048, 0.078, 0.24, PAINT);
}
