// A cable gallery with an offset access at each end. Only a few
// metres of either view around the corner are visible from the other.
// The centre section uses its own lights and coordinates in both maps.
import { type Group, Mesh } from 'three';
import { type BakedLight, Builder } from './builder';
import type { Survey } from './cable';
import type { Engine } from './engine';
import type { RGB } from './math';
import { psxMaterial } from './shaders';
import type { Solid } from './solid';
import type { Textures } from './textures';
import { Link } from './through';

const salt: RGB = [0.87, 0.9, 0.88];
const damp: RGB = [0.5, 0.54, 0.56];
const zinc: RGB = [0.34, 0.38, 0.42];
const enamel: RGB = [0.14, 0.36, 0.4];
const yellow: RGB = [0.9, 0.58, 0.21];

export const galleryLink = (line: Survey, pass: boolean) =>
  new Link('gallery', pass ? 'relay' : 'switchback', line, pass ? 1 : -1, 2.81, -0.27, 4.15);

export function gallery(engine: Engine, root: Group, tex: Textures, solid: Solid, line: Survey, pass: boolean) {
  const block = new Builder(), steel = new Builder(), strip = new Builder();
  const lights: BakedLight[] = [];
  const box = (b: Builder, x: number, y: number, z: number, w: number, h: number, d: number, tone: RGB) =>
    b.reset().translate(x, y, z).box(w, h, d, tone, tone, 0.35);
  for (let i = -10; i < 10; i++) {
    const z = i * 2.5 + 1.25;
    // Divide long faces at joints so the overhead lights can fall
    // away between pools on the floor, just like the surface road.
    for (const x of [-1.4, 1.4]) {
      box(block, x, -0.42, z, 2.8, 0.42, 2.5, damp);
      box(block, x, 4.15, z, 2.8, 0.41, 2.5, salt);
    }
    for (const s of [-1, 1]) {
      if (s < 0 && Math.abs(z) > 15 && Math.abs(z) < 20) continue;
      const x = s * 3.04;
      box(block, x, -0.41, z, 0.48, 1.69, 2.5, damp);
      box(block, x, 1.28, z, 0.48, 3.28, 2.5, salt);
      box(steel, s * 2.784, 1.23, z, 0.044, 0.15, 2.49, enamel);
      box(steel, s * 2.77, 0.01, z, 0.1, 0.2, 2.5, zinc);
    }
    if (i % 2 === 0) {
      // Strut, clips and suspended cable trays.
      const k = z - 1.25;
      box(steel, 0, 3.72, k, 5.57, 0.137, 0.16, zinc);
      for (const x of [-2.57, -1.87, 1.87, 2.57]) box(steel, x, 3.34, k, 0.044, 0.39, 0.046, zinc);
      for (const s of [-1, 1]) box(steel, 2.22 * s, 3.32, k, 0.99, 0.074, 0.09, zinc);
      for (const s of [-1, 1]) box(steel, 1.65 * s, 0.007, k, 0.054, 0.013, 1.2, yellow);
    }
  }
  for (const s of [-1, 1]) {
    const z = s * 17.5;
    box(block, 0, -0.42, s * 25.32, 6.56, 4.98, 0.64, damp);
    box(block, -5.4, -0.38, z, 5.2, 0.38, 5, damp);
    box(block, -5.4, 4.15, z, 5.2, 0.41, 5, salt);
    for (const k of [-1, 1]) {
      box(block, -5.64, -0.4, z + k * 2.7, 4.72, 4.96, 0.4, salt);
      box(steel, -5.4, 1.23, z + k * 2.48, 5.2, 0.15, 0.05, enamel);
    }
    if (s === (pass ? 1 : -1)) box(block, -7.89, -0.42, z, 0.24, 4.7, 5, zinc);
    // Transfer cabinet with a bank of louvres and a carrier lamp.
    box(block, 2.41, 0, z, 0.78, 2.6, 3.81, enamel);
    for (let i = -1; i <= 1; i++) {
      box(steel, 2, 0.11, z + i * 1.22, 0.08, 2.35, 1.15, zinc);
      for (let j = 0; j < 5; j++) box(steel, 1.94, 0.3 + j * 0.088, z + i * 1.22, 0.08, 0.036, 0.74, damp);
      box(strip, 1.946, 1.72, z + i * 1.22, 0.056, 0.069, 0.107, i === 1 ? [1.32, 0.49, 0.19] : [0.18, 1.19, 0.86]);
    }
    for (let i = 0; i < 4; i++) box(steel, s * (1.96 + i * 0.17), 3.4, 0, 0.13, 0.148, 50, i === 3 ? yellow : zinc);
    // The carrier lamps are visible as soon as the recess comes into view.
    for (const dz of [-1, 1]) {
      const centre = z + dz * 0.24;
      strip.reset().translate(1.896, 1.25, centre).rotateX(-dz * 0.85).box(0.06, 0.43, 0.094, [0.7, 0.99, 0.86]);
    }
    lights.push({ pos: [-4.6, 3, z], color: [0.6, 1.15, 1.08], range: 6.8 });
    box(strip, -5.3, 3.94, z, 0.25, 0.21, 2.4, [0.65, 1.14, 1.18]);
  }
  for (let i = -3; i <= 3; i++) {
    const z = i * 7.5;
    const c: RGB = i === -2 ? [1.26, 0.65, 0.27] : [0.69, 0.96, 1.03];
    box(steel, 0, 3.52, z, 2.6, 0.26, 0.44, zinc);
    for (const v of [-1, 1]) box(strip, 0, 3.43, z + v * 0.118, 2.41, 0.1, 0.14, c);
    lights.push({ pos: [0, 3.17, z], color: c, range: 6.7 });
  }

  for (const [b, name, map] of [[block, 'gallery', tex.concrete], [steel, 'tray', tex.metal], [strip, 'tubes', tex.white]] as const) {
    if (b !== strip) b.bake(lights);
    const mesh = new Mesh(b.build(), psxMaterial(engine.shared, {
      map, vertexColors: true, lit: b !== strip, baked: b !== strip, texFade: [25, 67],
    }));
    mesh.position.set(line.x, line.y, line.z);
    mesh.rotation.y = line.yaw;
    mesh.name = 'crossing/' + name;
    root.add(mesh);
    if (b === block) solid.add(mesh);
  }
}
