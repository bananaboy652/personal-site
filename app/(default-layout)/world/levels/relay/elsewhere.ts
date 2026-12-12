// The brick gives way while nobody is looking. This is the light on the
// other side of it, not an extra render of the coast.
import { Mesh } from 'three';
import { Builder } from '../../engine/builder';
import { hash2, hex, smooth } from '../../engine/math';
import { psxMaterial } from '../../engine/shaders';
import { makeTexture } from '../../engine/textures';
import type { Site } from './lowkit';

export function elsewhere(s: Site) {
  const tex = makeTexture(48, 64, (x, y) => {
    const n = hash2(x, y, 110);
    const d = Math.hypot((x - 28) * 0.72, y - 44);
    const bay = y < 27;
    const glint = bay && Math.abs(x - 28 - Math.sin(5 * y) * 2) < 3 + n * 7;
    const hill = Math.max(0, 19 - Math.min(x, 48 - x));
    const pine = y < 16 + hill * 0.6 + n * 3 || (x < 10 && Math.abs(x - 2) < (46 - y) * 0.33) || (x > 39 && Math.abs(x - 44) < (51 - y) * 0.28);
    const shaft = y >= 24 && y < 47 && Math.abs(x - 25) < 1.7;
    const collar = Math.abs(y - 37 - (x - 25) * 0.16) < 1 && Math.abs(x - 25) < 8;
    if (pine || shaft || collar) return [0.035, 0.065, 0.085];
    if (d < 6.4 || (glint && n > 0.28) || (y > 47 && x === 25)) return [1, 0.96, 0.78];
    if (bay) return [0.18 + 0.11 * n, 0.37 + 0.12 * n, 0.45 + 0.13 * n];
    if (n > 0.98) return [0.85, 0.97, 1];
    const q = smooth(59, 25, y) + 0.49 * smooth(14, 3, d);
    const aurora = (0.25 + hash2(x, 0, 41) * 0.46) * smooth(63, 53, y) * smooth(48, 51, y - Math.sin(x * 0.12) * 3);
    return [0.04 + q * 0.52, 0.095 + q * 0.63 + aurora, 0.22 + q * 0.49 + aurora * 0.58];
  }, false);
  const b = s.frame(new Builder());
  b.quad([-0.46, 0.11, 0], [0.46, 0.11, 0], [0.46, 2.19, 0], [-0.46, 2.19, 0]);
  const view = new Mesh(b.build(), psxMaterial(s.kit.c.engine.shared, { map: tex, lit: false, twoSided: true }));
  s.group.add(view);
  view.visible = false;
  s.owned.push(view.material, tex);
  const light = s.glow(s.p(0, 1.17, 0.08), 1.5, [0.16, 0.43, 0.41], 4);
  light.k = 0;
  s.lamp(s.p(0, 1.35, 0.32), 6, hex('#55cacc'), () => light.k);
  return (on: boolean) => {
    view.visible = on;
    light.k = on ? 1 : 0;
  };
}
