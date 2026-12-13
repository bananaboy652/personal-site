// The same pitch of ribs, lamps and cable trough on both sides of
// a join. Look back from the train and they keep their spacing.
import type { RGB } from '../../engine/math';
import type { Batch, Frame } from './make';
import { PORTAL } from './railway';

export function bore(k: Batch, f: Frame, centre: number, half: number) {
  const stone: RGB = [0.117, 0.148, 0.194];
  const steel: RGB = [0.27, 0.33, 0.4];
  const len = 2 * half;
  const lining = k.on('conc');
  const black = k.on('panel');
  const lit = k.on('glow');
  for (const s of [-1, 1]) {
    for (const b of [lining, k.fence]) f.at(b).translate(centre, -1, s * 3.21).box(len, PORTAL + 1, 0.42, stone, stone, 0.41);
    f.at(lining).translate(centre, -0.24, s * 2.7).box(len, 0.17, 0.65, steel);
    f.at(black).translate(centre, 0.18, s * 2.91).box(len, 0.125, 0.16, steel);
    f.at(lining).translate(centre, 5.57, s * 3.12).rotateX(s * 0.77).box(len, 1.55, 0.33, stone);
  }
  f.at(lining).translate(centre, PORTAL, 0).box(len, 0.39, 6.35, stone);
  // A separate strip keeps the shoulder level beside the ballast.
  for (const b of [lining, k.col]) f.at(b).translate(centre, -0.39, 0).box(len, 0.18, 6.1, steel);
  for (let i = -half + 4; i < half; i += 8) {
    const x = centre + i;
    f.at(black).translate(x, 6.49, 0).box(0.39, 0.21, 5.1, steel);
    for (const s of [-1, 1]) {
      f.at(black).translate(x, -0.05, s * 2.969).box(0.28, 5.98, 0.119, steel);
      f.at(lit).translate(x, 0.53, s * 2.9).box(0.13, 0.044, 0.04, [0.31, 0.38, 0.38]);
    }
    if ((i - 4) % 24) continue;
    f.at(black).translate(x, 3, 2.82).box(0.93, 0.27, 0.22, steel);
    f.at(lit).translate(x, 3.05, 2.69).box(0.81, 0.105, 0.093, [1.26, 1.09, 0.73]);
    const a: RGB = [0.148, 0.121, 0.103], b: RGB = [0.026, 0.034, 0.054];
    f.at(lit).quad([x + 1.27, 2.89, 2.972], [x - 1.27, 2.89, 2.972],
      [x - 2.14, 0.24, 2.972], [x + 2.14, 0.24, 2.972], [0, 0, 1, 1], a, a, b, b);
  }
}
