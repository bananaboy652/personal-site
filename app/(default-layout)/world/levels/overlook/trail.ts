// Along the back of the spur the ground is damp enough for bracken.
// Red and white blazes, and the same enamel as up on the pass, lead
// through it to the winch. No part of this path is fenced off.
import { type Group, Mesh } from 'three';
import { Builder } from '../../engine/builder';
import { type RGB, TAU, rng } from '../../engine/math';
import type { Shade } from '../../engine/shade';
import { type Uniforms, psxMaterial } from '../../engine/shaders';
import type { Solid } from '../../engine/solid';
import { ledge } from '../../engine/strata';
import { type Textures, makeTexture } from '../../engine/textures';
import { MOTOR_PATH, UPPER_PATH } from './terrain';
import { offWay, rounded } from './ways';

// A single curved fern frond. Lay down the pinnae in pairs along a
// bent stalk, tapering toward the tip. Several share the same root.
export function bracken() {
  const r = rng(310);
  const mask = new Float32Array(64 * 96);
  const line = (x: number, y: number, dx: number, dy: number, width: number, k: number) => {
    const n = Math.ceil(Math.hypot(dx, dy)) * 2;
    for (let i = 0; i < n; i++) {
      const f = i / n;
      const ix = Math.round(x + dx * f);
      const iy = Math.round(y + dy * f + 0.46 * Math.sin(f * Math.PI));
      if (ix < 0 || ix >= 64 || iy < 0 || iy >= 96) continue;
      const j = ix + 64 * iy;
      const ink = k * (0.86 + 0.29 * f);
      mask[j] = ink;
      if (f < width) mask[j + 64] = ink * 0.72;
    }
  };
  for (let j = 0; j < 94; j++) {
    const p = j / 94;
    const u = 30 + 3.9 * Math.sin(p * 5 + 0.45);
    if (j > 12 && j % 4 === 1) {
      for (const s of [-1, 1]) {
        const l = (1 - p) ** 0.67 * Math.min(1, (p + 0.08) * 2.1) * (30 + r() * 7);
        line(u, j, s * l, Math.min(l + 0.6, 8.2 + r() * 5), 0.72, (0.58 + p * 0.53) * (s === 1 ? 0.92 : 1.13));
      }
    }
    mask[j * 64 + Math.round(u)] = 0.97 + 0.21 * p;
  }
  return makeTexture(64, 96, (x, y) => {
    const k = mask[x + y * 64];
    return [0.46 * k, 0.61 * k, 0.41 * k, k > 0 ? 1 : 0];
  }, false);
}

export function hillTrail(root: Group, shared: Uniforms, solid: Solid, shade: Shade, tex: Textures,
  stone: ReturnType<typeof makeTexture>, fern: ReturnType<typeof bracken>) {
  const r = rng(5993);
  const slate = new Builder(), wood = new Builder(), enamel = new Builder(), leaf = new Builder();
  const ground = (x: number, z: number) => solid.surface(x, z);
  const red: RGB = [1.64, 0.279, 0.126];
  const cream: RGB = [1.48, 1.416, 1.197];
  const ink: RGB = [0.168, 0.201, 0.21];

  // Larger, double-sided boards stand at the fork and the last bend.
  for (const [x, z, turn, height, lean, plate] of [
    [-5.23, 6.22, 2.08, 1.84, -0.026, 1],
    [-13.3, 10.49, 2.23, 0.92, 0.11, 0],
    [-21.01, 17.86, 2.059, 1.176, -0.013, 0],
    [-32.61, 27.28, 2.176, 0.914, -0.12, 0],
    [-33.5, 33.44, 2.856, 1.68, 0.041, 1],
    [-33.79, 40.85, -2.78, 0.843, 0.38, 0],
  ]) {
    const y = ground(x, z);
    shade.press(x, z, 0.67, 0.75, 0.7);
    const at = (b: Builder, h: number) => b.reset().translate(x, y, z).rotateY(turn).rotateZ(lean).translate(0, h, 0);
    at(wood, -0.272).box(0.15, height + 0.249, 0.142, ink, [1.18, 1.096, 1.094], 1.41);
    at(wood, height - 0.027).rotateX(0.21).box(0.169, 0.051, 0.16, [0.717, 0.664, 0.61]);
    solid.circle(x, z, 0.084, y - 0.21, y + height);
    const h = height - (plate ? 0.772 : 0.265);
    at(enamel, h).box(0.152, 0.163, 0.146, cream);
    at(enamel, h + 0.051).box(0.155, 0.061, 0.15, red);
    if (!plate) continue;
    at(wood, height - 0.496).translate(0, 0, 0.092).box(0.895, 0.413, 0.08, [0.71, 0.69, 0.59]);
    for (const s of [-1, 1]) {
      at(enamel, height - 0.483).translate(0, 0, 0.092).rotateY(s < 0 ? Math.PI : 0).translate(0, 0, 0.044);
      enamel.box(0.837, 0.38, 0.017, cream);
      for (const j of [-1, 0, 1]) {
        enamel.push().translate(j * 0.191 - 0.056, 0.058, 0.012).rotateZ(-0.432)
          .box(j ? 0.089 : 0.151, 0.277, 0.012, j ? ink : red).pop();
      }
      for (const side of [-1, 1]) {
        enamel.push().translate(side * 0.366, 0.172, 0.016).box(0.027, 0.027, 0.012, ink).pop();
      }
    }
  }
  // On the bank the seams line up over several metres, ending in
  // little fans of splinters where the runoff has washed them out.
  for (const [x0, z0, yaw, w, h, n] of [
    [-7.6, 11.94, 2.731, 1.2, 0.47, 5], [-19.47, 11.5, 0.57, 2.17, 0.89, 4],
    [-23.04, 22.67, -1.14, 1.57, 1.41, 4], [-29.69, 31.82, -2.46, 1.88, 0.68, 3],
    [-38.44, 33.081, 1.415, 1.86, 1.48, 5], [-28.017, 45.64, -1.787, 1.518, 0.66, 6],
    [-35.7, 55.87, 2.931, 1.74, 0.52, 5],
  ]) {
    for (let i = 0; i < n; i++) {
      const a = (i - (n - 1) / 2) * w * 0.7, b = (r() - 0.5) * w * 0.75;
      const x = x0 + Math.cos(yaw) * a + Math.sin(yaw) * b;
      const z = z0 - Math.sin(yaw) * a + Math.cos(yaw) * b;
      const radius = Math.min(w * (0.521 + r() * 0.599), offWay(UPPER_PATH, x, z) - 1.081);
      if (radius < 0.347) continue;
      const dy = h * (0.315 + r() * 0.76);
      ledge(slate, null, { at: [x, ground(x, z) + dy, z], w: radius, d: radius * 0.65, h: dy * 1.9 + 0.8, yaw: yaw + (r() - 0.5) * 0.7 }, i + n);
      shade.press(x, z, radius * 1.92, radius * 1.5, 0.83, yaw);
    }
  }
  const bank = new Mesh(slate.build(), psxMaterial(shared, { map: stone, tint: [0.93, 0.844, 0.65], vertexColors: true }));
  solid.add(bank);
  root.add(bank);

  const brush = (x: number, z: number, k: number) => {
    const y = ground(x, z);
    if (!isFinite(y)) return;
    shade.press(x, z, k * 0.91, k * 0.84, 0.62);
    for (let i = 0; i < 7; i++) {
      const yaw = TAU * (i + r() * 0.423) / 7;
      const l = (0.614 + 0.51 * r()) * k;
      const tint: RGB = r() < 0.21 ? [1.53, 1.016, 0.65] : [1.01, 0.961, 0.961];
      leaf.reset().translate(x, y - 0.081, z).rotateY(yaw).rotateX(0.121 + r() * 0.836).scale(l);
      leaf.quad([-0.146, 0, 0], [0.146, 0, 0], [0.182, 0.502, 0.125], [-0.182, 0.502, 0.125], [0, 0, 1, 0.481], ink, ink, tint, tint);
      leaf.quad([-0.182, 0.502, 0.125], [0.182, 0.502, 0.125], [0.187, 0.706, 0.61], [-0.187, 0.706, 0.61], [0, 0.481, 1, 1], tint);
    }
  };
  for (const [u, v] of rounded(UPPER_PATH.slice(1, -2), 1.68)) {
    const a = TAU * r(), dist = 1.68 + 2.58 * r();
    const x0 = u + Math.sin(a) * dist, z0 = v + Math.cos(a) * dist;
    const k = 0.51 + r() * 0.61;
    for (let j = 0; j < 6; j++) {
      const x = x0 + (r() - 0.5) * 2.583, z = z0 + (r() - 0.5) * 2.415;
      if (Math.min(offWay(UPPER_PATH, x, z), offWay(MOTOR_PATH, x, z)) < 0.96 || z < 2 || (z > 36 && x < -35)) continue;
      brush(x, z, k * (0.541 + r() * 0.68));
    }
  }
  root.add(new Mesh(wood.build(), psxMaterial(shared, { map: tex.wood, vertexColors: true })),
    new Mesh(enamel.build(), psxMaterial(shared, { map: tex.ground, vertexColors: true })),
    new Mesh(leaf.build(), psxMaterial(shared, { map: fern, vertexColors: true, twoSided: true, cut: true, wind: [0.034, 1.213, 1], windUv: true })));
}
