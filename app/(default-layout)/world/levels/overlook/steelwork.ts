import type { Builder, V3 } from '../../engine/builder';
import type { RGB } from '../../engine/math';

export const line = (b: Builder, a: V3, d: V3, w: number, tone: RGB) => {
  const x = d[0] - a[0], y = d[1] - a[1], z = d[2] - a[2];
  const span = Math.hypot(x, y, z);
  return b.reset().translate(...a).rotateY(-Math.atan2(z, x)).rotateZ(Math.atan2(y, Math.hypot(x, z)))
    .translate(span / 2, -w / 2, 0).box(span, w, w, tone, tone, 0.53);
};
export const box = (b: Builder, x: number, y: number, z: number, w: number, h: number, d: number, c: RGB, t = c) =>
  b.reset().translate(x, y, z).box(w, h, d, c, t, 0.26);
