// Looking out from the gallery, the same installation repeats to the horizon.
// Fold the far rows into the fog dome, keeping their angular sizes and spacing.
import { BufferGeometry, Float32BufferAttribute, LineBasicMaterial, LineSegments, type ShaderMaterial } from 'three';
import type { V3 } from '../../engine/builder';
import { GlowBatch } from '../../engine/fx';
import { type RGB, smooth } from '../../engine/math';
import { RED_LAMP, type Sense, type Site } from './lowkit';

export function copies(s: Site, gallery: number, base: number) {
  const root = s.kit.c.root;
  const N = 14, gap = 44;
  const field = new GlowBatch(s.kit.c.engine.shared, 2 * (2 * N + 1) ** 2);
  field.mesh.renderOrder = 21;
  field.mesh.visible = false;
  root.add(field.mesh);
  const points: number[] = [];
  const colours: number[] = [];
  const far: { id: number; d: number; scale: number }[] = [];
  const dark: RGB = [0.012, 0.019, 0.04], steel: RGB = [0.077, 0.102, 0.14];
  const line = (a: V3, b: V3, colour = dark) => {
    const visibility = (p: V3) => smooth(0, 25, p[1] - s.y) * smooth(185, 24, Math.hypot(p[0] - s.x, p[2] - s.z));
    points.push(...a, ...b);
    colours.push(...colour, visibility(a), ...colour, visibility(b));
  };
  const point = (x: number, y: number, z: number) => {
    const d = Math.hypot(x, z);
    const k = d <= 114 ? 1 : (114 + 99 * (1 - Math.exp(-(d - 114) / 180))) / d;
    return s.p(x * k, gallery + (y - gallery) * k, z * k);
  };
  for (let i = -N; i <= N; i++) for (let j = -N; j <= N; j++) {
    if (i === 0 && j === 0) continue;
    const x = i * gap, z = j * gap, d = Math.hypot(x, z);
    if (d > N * gap) continue;
    const p = (dx: number, h: number, dz: number) => point(x + dx, base + h, z + dz);
    for (const [y, scale] of [[31.2, 1], [15.15, 0.47]]) {
      const pos = p(0, y, 0);
      far.push({ id: field.add(...pos, Math.max(0.16, (scale + 0.08) * Math.min(1, 95 / d)), [0, 0, 0]), d, scale });
    }
    if (d > 182) continue;
    const dx = z * 1.15 / d, dz = -x * 1.15 / d;
    line(p(2.8 * dx, 30, 2.8 * dz), p(-2.8 * dx, 30, -2.8 * dz), steel);
    for (const side of [-1, 1]) {
      line(p(dx * side, 0, dz * side), p(dx * side, 45, dz * side));
      line(p(dx * side, 45, dz * side), p(0, 51, 0));
    }
    for (let h = 0; h < 43; h += 4) {
      const side = h % 8 ? 1 : -1;
      line(p(dx * side, h, dz * side), p(-dx * side, h + 4, -dz * side));
      if (d < 91) line(p(dx, h, dz), p(-dx, h, -dz), steel);
    }
    for (const [di, dj] of [[0, 1], [1, 0]]) {
      if (i + di === 0 && j + dj === 0) continue;
      let prev = p(0, 37, 0);
      for (let k = 1; k <= 7; k++) {
        const t = k / 7;
        const next = p(di * t * gap, 37 - 19 * t * (1 - t), dj * t * gap);
        line(prev, next);
        prev = next;
      }
    }
  }
  const geo = new BufferGeometry();
  geo.setAttribute('position', new Float32BufferAttribute(points, 3));
  geo.setAttribute('color', new Float32BufferAttribute(colours, 4));
  const steelwork = new LineSegments(geo, new LineBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false }));
  steelwork.visible = false;
  root.add(steelwork);
  s.owned.push({
    dispose() {
      field.mesh.removeFromParent();
      field.mesh.geometry.dispose();
      (field.mesh.material as ShaderMaterial).dispose();
      steelwork.removeFromParent();
      geo.dispose();
      steelwork.material.dispose();
    },
  });
  let previous = -1;
  return (se: Sense) => {
    const d = Math.hypot(se.eye.x - s.x, se.eye.z - s.z);
    const up = smooth(24, 6, d) * smooth(14, 27, se.eye.y - s.y) * se.under;
    field.mesh.visible = steelwork.visible = up > 0;
    steelwork.material.opacity = 0.83 * up;
    const since = se.time - se.horn;
    if (up === previous && since > 13) return;
    previous = up;
    if (up === 0) return;
    for (const f of far) {
      const pulse = Math.max(0, 1 - Math.abs(since - (1 + f.d / 64)) / 0.53);
      const k = up * f.scale * Math.exp(-f.d / 380) * (1.2 + pulse * 2.4);
      field.setColor(f.id, RED_LAMP[0] * k, RED_LAMP[1] * k, RED_LAMP[2] * k);
    }
    field.commit();
  };
}
