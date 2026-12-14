// The pasture below the grid. Short-cropped ground by the passing place
// and again by the long bend where the stone runs out.
import { ROAD } from './land';

export const PASTURE = [
  // road distance, metres off centre, heading relative to the verge, size
  [645, 5.47, 0.618, 0.95],
  [651, 7.4, -0.957, 0.86],
  [663.54, 4.16, -0.389, 1.02],
  [721, 5.24, 1.232, 1],
  [853.22, -6.44, -1.271, 0.91],
  [857.54, -5.72, -0.846, 0.974],
  [988, 4.56, 0.375, 1.04],
].map(([s, w, a, size]) => {
  const p = ROAD.find(o => o.s >= s)!;
  const x = p.x + p.dz * w + p.dx * (s - p.s), z = p.z - p.dx * w + p.dz * (s - p.s);
  const yaw = Math.atan2(-w * p.dz, w * p.dx) + a;
  return { s, x, z, yaw, size };
});
