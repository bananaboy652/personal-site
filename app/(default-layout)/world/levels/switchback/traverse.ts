// The maintenance walk to the winding house, in road coordinates.
// Cross the wash on a girder bridge, turn up the shoulder in short
// flights and finally approach the steps square on, along their axis.
import { clamp, lerp, smooth } from '../../engine/math';

export const TRACE: [number, number, number][] = [
  [71.12, 2.17, -1.718],
  [77.35, 22.2, -1.54],
  [84.53, 30.43, 2.22],
  [86.9, 40.7, 5.96],
  [92.43, 48, 9.79],
  [93.6, 59.48, 13.91],
  [99.51, 64.7, 16.74],
  [101.65, 75.9, 20.96],
  [109.64, 81.09, 24.61],
  [114.37, 89.6, 27.11],
  [125.2, 93.28, 27.42],
  [141.77, 98.5, 27.23],
  [146.47, 104.86, 26.88],
  [139.37, 112.25, 26.46],
];

export function onTrace(t: number, n: number, w: number, y?: number) {
  if (t < 68 || t > 153 || n < 0 || n > 116) return false;
  for (let i = 1; i < TRACE.length; i++) {
    const [x, z, h] = TRACE[i - 1];
    const [a, b, c] = TRACE[i];
    const dx = a - x, dz = b - z;
    const u = clamp(((t - x) * dx + (n - z) * dz) / (dx * dx + dz * dz));
    if (Math.abs(t - x - dx * u) > w || Math.abs(n - z - dz * u) > w) continue;
    if (y === undefined || Math.abs(y - lerp(h, c, u)) < 0.59) return true;
  }
  return false;
}

/** Dress the shoulder below the stairs. The ravine under the first
 * span stays open and the ploughed road stays exactly where it is. */
export function shoulder(t: number, n: number, y: number) {
  if (n < 9 || n > 101 || t < 55 || t > 151) return y;
  for (let i = 2; i < TRACE.length; i++) {
    const [a, b, h] = TRACE[i - 1], [c, d, v] = TRACE[i];
    if (n > d) continue;
    const u = (n - b) / (d - b);
    const dt = t - lerp(a, c, u);
    const cut = lerp(h, v, u) - 2.24 + 0.113 * dt;
    const apron = smooth(9, 25, n) * smooth(98, 77, n);
    return lerp(y, cut, apron * smooth(17, 4, Math.abs(dt)));
  }
  return y;
}
