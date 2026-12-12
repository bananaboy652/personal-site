// The same old utility fittings turn up on both sides of the cloud.
import { Group, Mesh, type Texture } from 'three';
import { type BakedLight, Builder, type V3 } from './builder';
import type { Engine } from './engine';
import { GlowBatch } from './fx';
import type { RGB } from './math';
import { psxMaterial } from './shaders';
import type { Solid } from './solid';
import type { Textures } from './textures';

export const IRON: RGB = [0.38, 0.43, 0.51];
export const INK: RGB = [0.14, 0.18, 0.23];
export const MILK: RGB = [1.18, 1.26, 1.24];
export const BRASS: RGB = [1.72, 0.97, 0.31];
export const AMBER: RGB = [1, 0.69, 0.33];
export const ICE: RGB = [0.43, 0.9, 1];

export function beam(b: Builder, a: V3, c: V3, w: number, colour: RGB, depth = w) {
  const x = c[0] - a[0], y = c[1] - a[1], z = c[2] - a[2];
  b.reset().translate(...a).rotateY(Math.atan2(x, z)).rotateX(Math.atan2(Math.hypot(x, z), y))
    .box(w, Math.hypot(x, y, z), depth, colour);
}

/** One batch per finish. Keep small fittings out of collision and light them along with their supports. */
export class Works {
  readonly root = new Group();
  readonly steel = new Builder();
  readonly timber = new Builder();
  readonly trim = new Builder();
  readonly glass = new Builder();
  readonly lights: BakedLight[] = [];
  readonly glow: GlowBatch;

  constructor(readonly e: Engine, parent: Group, readonly solid: Solid, readonly tex: Textures, lamps = 32) {
    this.glow = new GlowBatch(e.shared, lamps);
    parent.add(this.root);
    this.root.add(this.glow.mesh);
  }

  lamp(pos: V3, size: number, colour: RGB = AMBER, reach = 0) {
    if (reach) this.lights.push({ pos, range: reach, color: [colour[0] * 2, colour[1] * 2, colour[2] * 2] });
    return this.glow.add(...pos, size, colour);
  }

  batch(b: Builder, map: Texture, solid = false, lit = true) {
    const shape = lit ? b.bake(this.lights) : b;
    const mesh = new Mesh(shape.build(), psxMaterial(this.e.shared, {
      map, vertexColors: true, lit, baked: lit, twoSided: true, texFade: [50, 210],
    }));
    this.root.add(mesh);
    if (solid) this.solid.add(mesh);
    return mesh;
  }

  finish() {
    if (this.steel.triangles) this.batch(this.steel, this.tex.metal, true);
    if (this.timber.triangles) this.batch(this.timber, this.tex.wood, true);
    if (this.trim.triangles) this.batch(this.trim, this.tex.ground);
    if (this.glass.triangles) this.batch(this.glass, this.tex.white, false, false);
    this.glow.commit();
  }
}
