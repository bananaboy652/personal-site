// These are the same two profiles you see from the tent. Behind the
// haze, more joints in the stone, the drowned ends of the same strata
// as the stack and a few patches where the salt lets the grass take.
import { type BufferGeometry, type Group, Mesh, type Texture } from 'three';
import { Builder, type V3 } from '../../engine/builder';
import type { Detail } from '../../engine/detail';
import { type RGB, TAU, fbm, hash2, mixRGB, rng, scaleRGB, smooth } from '../../engine/math';
import { type Uniforms, psxMaterial } from '../../engine/shaders';
import type { Solid } from '../../engine/solid';
import type { Textures } from '../../engine/textures';
import { SEA } from './terrain';

function surface(base: BufferGeometry) {
  const b = new Builder(), p = base.getAttribute('position');
  const get = (i: number): V3 => [p.getX(i), p.getY(i), p.getZ(i)];
  const mid = (a: V3, c: V3): V3 => [(a[0] + c[0]) / 2, (a[1] + c[1]) / 2, (a[2] + c[2]) / 2];
  const uv = ([x, y, z]: V3): [number, number] => {
    const r = fbm(x * 0.084, z * 0.125, 37, 2);
    return [0.126 * x + 0.029 * z + r * 0.43, 0.151 * z - x * 0.019 + y * 0.079];
  };
  const shade = ([x, y, z]: V3): RGB => {
    const s = fbm(x * 0.083, z * 0.169, 673, 3);
    const pale = hash2(x, z, 39);
    const salt = 1 - smooth(SEA, SEA + 6, y);
    const color = mixRGB([0.796, 0.734, 0.639], [1.166, 1.237, 1.284], s);
    return scaleRGB(color, (0.35 + s * 0.84 + pale * 0.22) * (1 - 0.379 * salt));
  };
  const lay = (a: V3, c: V3, d: V3, depth: number) => {
    if (Math.max(a[1], c[1], d[1]) < SEA - 2.62) return;
    if (!depth) return void b.tri(a, c, d, uv(a), uv(c), uv(d), shade(a), shade(c), shade(d));
    const A = mid(a, c), B = mid(c, d), C = mid(d, a);
    lay(a, A, C, depth - 1);
    lay(A, c, B, depth - 1);
    lay(C, B, d, depth - 1);
    lay(A, B, C, depth - 1);
  };
  for (let i = 0; i < p.count; i += 3) lay(get(i), get(i + 1), get(i + 2), 2);
  return b.build();
}

interface Island {
  at: [number, number];
  keep: boolean;
  root: Group;
  solid: Solid;
  tex: Textures;
  slate: Texture;
  shared: Uniforms;
  detail: Detail;
}

export function islet({ at: [tx, tz], keep, root, solid, tex, slate, shared, detail }: Island) {
  const R = keep ? 160 : 64;
  const base = new Builder().translate(tx, SEA - (keep ? 10 : 3), tz).blob(R,
    { seed: keep ? 9 : 5, jitter: 0.2, detail: 2, squash: [1, 0.2, keep ? 0.8 : 0.75], color: [0.6, 0.58, 0.68], colorTop: [0.9, 0.9, 0.95], uvScale: 0.24 });
  const far = new Mesh(base.build(), psxMaterial(shared, { map: tex.rock, vertexColors: true, texFade: [150, 500] }));
  root.add(far);
  solid.add(far);
  const level = (x: number, z: number) => solid.floor(x, z, SEA + (keep ? 30 : 13));
  detail.add({ at: [tx, SEA + 9, tz], within: keep ? 501 : 288, far, build: () => {
    const dice = rng(keep ? 593 : 173);
    const beds = new Builder(), grass = new Builder();
    const scale = R / 160;
    const nx = -Math.sin(Math.PI / 8), nz = Math.cos(Math.PI / 8);
    const room = (x: number, z: number, radius: number) => {
      const a = x - tx, b = z - tz;
      if (keep) {
        const w = a * nz - b * nx, u = a * nx + b * nz;
        if (u > 0 && w < 11 + radius && w > -6 - radius) return false;
        if (u > 101 && Math.abs(w) < 17 + radius) return false;
      } else {
        if (x + radius > 127) return false; // east channel
        if (Math.abs(a) < 23 + radius && Math.abs(b) < 19 + radius) return false;
      }
      return Math.hypot(a, b) > (keep ? 32 : 14) + radius;
    };
    // There are steep scarps on the north and west headlands and
    // mostly flat, flaking rock at the mouth of the cove.
    const bed = (x: number, z: number, breadth: number, height: number, yaw: number, fray: number) => {
      if (!room(x, z, breadth * 1.12)) return;
      const at = level(x, z);
      if (at < SEA - 5 || at > SEA + 26) return;
      const wet = at < SEA + 1.84;
      const y = (wet ? Math.max(SEA - 0.56, at) : at) + height;
      // Fine splits parallel to the bedding. Erosion takes these
      // apart from the exposed side, leaving a fin with a broken,
      // sloping back. Bury the low edges right through the land.
      const count = breadth > 6 ? 5 : breadth > 2.7 ? 3 : 1;
      const dip = (dice() * 0.418 + 0.32) * (dice() < 0.28 ? -1 : 1);
      const depth = breadth * (0.34 + 0.27 * dice());
      const ink: RGB = wet ? [0.67, 0.716, 0.75] : [0.818, 0.843, 0.882];
      for (let j = 0; j < count; j++) {
        const off = (j + 0.5) / count * 2 - 1;
        const W = (0.61 + dice() * 0.398) * breadth;
        const D = depth * (1.312 + dice() * 0.44) / count;
        const k = 1 - Math.abs(off) * 0.734;
        const peak = y - height * (1 - k * (0.44 + 0.714 * dice()));
        const h = height * (k + 0.314) + breadth + 0.44;
        const offset = (dice() - 0.5) * breadth * 0.54;
        const pitch = dip * Math.min(1, (height + 0.134) * 1.96 / breadth);
        const exposed = scaleRGB(ink, 0.73 + 0.49 * dice());
        const face = scaleRGB(exposed, 0.82);
        const stain = scaleRGB(exposed, wet ? 0.27 : 0.47);
        const G = 0.237 + dice() * 0.304;
        const score = -(dice() * 1.38 - 0.61);
        const bottom = (u: number, v: number, d: number): V3 => [u * (1.148 + 0.116 * dice()), d - h, v + G * h];
        // Walk the fractured rim clockwise looking along the face.
        const rim: V3[] = [];
        const sole: V3[] = [];
        for (let i = 0; i < 7; i++) {
          const theta = (i + dice() * 0.6) * TAU / 7;
          const a = W * Math.sin(theta) * (0.802 + dice() * 0.24);
          const c = D * Math.cos(theta) * (0.784 + dice() * 0.531);
          const y = pitch * a - Math.max(0, a * pitch * 3.1 - height * 0.974) - c * score + (dice() - 0.84) * (height * 0.348);
          rim.push([a, y, c]);
          sole.push(bottom(a, c, y));
        }
        beds.reset().translate(x, peak, z).rotateY(yaw).translate(offset, 0, depth * off);
        const uv = ([x, y, z]: V3): [number, number] => [x * 0.26, z * 0.34 + y * 0.103];
        const apex: V3 = [W * 0.12, height * (0.12 + dice() * 0.294), -0.146 * D];
        for (let i = 0; i < rim.length; i++) {
          const next = (i + 1) % rim.length;
          const a = rim[i], c = rim[next];
          const q = sole[i], v = sole[next];
          const tint = (y: number) => mixRGB(stain, face, smooth(SEA + 0.11, SEA + 1.375, peak + y));
          beds.quad(q, v, c, a, [0, 0, Math.hypot(c[0] - a[0], c[2] - a[2]) * 0.29, h * 0.27],
            stain, stain, tint(c[1]), tint(a[1]));
          beds.tri(apex, a, c, uv(apex), uv(a), uv(c), exposed, tint(a[1]), tint(c[1]));
        }
      }
      for (let i = 0; i < fray; i++) {
        const d = breadth * (dice() * 2.7 - 1.35);
        const v = breadth * (0.24 + dice() * 0.58);
        bed(x + d * Math.cos(yaw) + v * Math.sin(yaw), z - d * Math.sin(yaw) + v * Math.cos(yaw),
          breadth * (0.096 + dice() * 0.256), height * (0.152 + dice() * 0.43), yaw + (dice() - 0.5) * 0.419, 0);
      }
    };
    const n = keep ? 40 : 23;
    for (let i = 0; i < n; i++) {
      const a = TAU * (i + dice() * 0.65) / n;
      const si = Math.sin(a), co = Math.cos(a);
      let edge = R * 0.5;
      while (edge < R * 1.15 && level(tx + si * edge, tz + co * edge) > SEA + 0.74) edge += 1.12;
      const w = (7.121 + 12.44 * dice()) * scale;
      const h = 1.19 + (0.16 + 0.62 * dice()) * w * (co > 0.6 ? 0.49 : 1);
      bed(tx + si * edge, tz + co * edge, w, h, a, 5);
      if (!(i % 2)) bed(tx + si * (edge - w * 1.6), tz + co * (edge - w * 1.6), w, h * 0.62, a - 0.2, 1);
    }
    for (let i = 0; i < n * 3; i++) {
      const x = tx + (dice() * 1.66 - 0.83) * R, z = tz + (dice() * 1.47 - 0.729) * R;
      const w = 0.94 + dice() * dice() * R * 0.067;
      bed(x, z, w, w * (0.115 + 0.39 * dice()), 0.02 + dice() * 0.33, 1);
    }
    if (keep) {
      for (const [w, u, h, size] of [[-15, 68, 3.1, 7.3], [21, 77, 1.98, 7.4], [-26, 96, 5.3, 11.2], [32, 109, 4.46, 12.69], [-16, 89, 1.32, 5.57], [22, 52, 1.55, 8.1], [-12, 42, 1.16, 4.19], [18, 97, 0.92, 4.504]]) {
        bed(tx + nx * u + nz * w, tz + nz * u - nx * w, size, h, -0.07, 3);
      }
    }
    // Scree beside the two flights. Keep the stair, the service
    // path and the track itself clear even at their narrowest.
    if (keep) {
      for (let i = 0; i < 147; i++) {
        const u = 29 + dice() * 88;
        const w = (dice() < 0.62 ? -1 : 1) * (2.76 + 7.45 * Math.pow(dice(), 2));
        const x = tx + nx * u + nz * w, z = tz + nz * u - nx * w;
        const r = 0.11 + 1.28 * Math.pow(dice(), 3);
        if (w > 0 && w > 4.17 - r || Math.abs(w) - r < 2.107) continue;
        if (u >= 46 && u < 59 && w > 0) continue;
        const y = level(x, z);
        if (y < SEA + 0.226) continue;
        beds.reset().translate(x, y - 0.06 * r, z).rotateY(-0.64 + 0.73 * dice()).rotateZ(-0.36 + 0.38 * dice())
          .blob(r, { seed: i + 7, jitter: 0.29, detail: 0, squash: [1, 0.31 + dice() * 0.712, 0.523], color: [0.282, 0.294, 0.37], colorTop: [0.93, 0.907, 0.858] });
      }
    }
    const rock = psxMaterial(shared, { map: slate, vertexColors: true, texFade: [97, 411] });
    const stone = new Mesh(beds.build(), rock);
    const close = new Mesh(surface(far.geometry), rock);
    root.add(close, stone);
    solid.add(stone);
    for (let i = 0; i < n * 8; i++) {
      const a = dice() * TAU, r = (0.25 + dice() * 0.64) * R;
      const x = tx + r * Math.cos(a), z = tz + r * Math.sin(a);
      if (!room(x, z, 0.5)) continue;
      for (let j = 0; j < 4; j++) {
        const X = x + dice() * 2.3, Z = z + dice() * 1.012;
        const y = level(X, Z);
        if (y < SEA + 1.211) continue;
        const d = 0.176 + 0.404 * dice();
        const green: RGB = [0.763, 0.687, 0.576];
        grass.reset().translate(X, y - 0.074, Z).rotateY(a + j * 1.25)
          .quad([-d, 0, 0], [d, 0, 0], [d * 1.43, d * 1.25, 0], [-d * 0.57, d * 1.25, 0], undefined, green, green, [1, 1, 0.79], [1, 1, 0.79]);
      }
    }
    const tuft = new Mesh(grass.build(), psxMaterial(shared, { map: tex.tuft, vertexColors: true, twoSided: true, cut: true, wind: [0.079, 1.9, 1], windUv: true }));
    root.add(tuft);
    return [close, stone, tuft];
  } });
}
