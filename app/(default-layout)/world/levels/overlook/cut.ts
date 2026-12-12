// The pass road before the first snow. The lamps match those on the
// mountain side; the missing length of road is somewhere inside the dark.
import { Mesh } from 'three';
import { Builder, type V3 } from '../../engine/builder';
import { type RGB, rng, smooth } from '../../engine/math';
import { psxMaterial } from '../../engine/shaders';
import { AMBER, BRASS, ICE, INK, IRON, MILK, type Works, beam } from '../../engine/works';
import { heightAt } from './terrain';
import { laid, layWay } from './ways';

const X = 7, FACE = 82, LENGTH = 62;
const STONE: RGB = [0.79, 0.81, 0.85];

export function pass(w: Works, fire: [number, number]) {
  const ground = (x: number, z: number) => w.solid.floor(x, z, heightAt(x, z) + 0.38);
  const lamp = (x: number, y: number, z: number, cold: boolean) => {
    w.trim.reset().translate(x, y, z).box(0.9, 0.19, 0.62, IRON);
    w.glass.reset().translate(x, y - 0.055, z).box(0.67, 0.075, 0.44, cold ? ICE : AMBER);
    const p: V3 = [x, y - 0.13, z];
    w.lamp(p, 1.4, cold ? [0.4, 0.71, 0.9] : [1.2, 0.58, 0.2], 10);
  };
  const road = new Builder(), crag = new Builder();
  layWay(road, [[4.8, 55], [6.9, 61], [7, 73], [X, FACE + LENGTH + 8]], { fire, ground, half: 2.83, wear: 1, margin: 1, fadeIn: 5, fadeOut: 8, seed: 728 });
  const random = rng(729);
  for (const sign of [-1, 1]) {
    for (let i = 0; i < 30; i++) {
      const z = FACE - 6 + random() * (LENGTH + 14);
      const mouth = smooth(FACE - 7, FACE + 10, z) * smooth(FACE + LENGTH + 9, FACE + LENGTH - 10, z);
      const width = 2 + 8 * random();
      const high = 1.2 + 11 * mouth * random();
      const x = X + sign * (6 + width * 1.28 + random() * 5);
      crag.reset().translate(x, heightAt(x, z) - 0.7, z).blob(1, {
        squash: [width, high, width * 1.13], seed: 820 + i, detail: 1, jitter: 0.29,
        color: [0.48, 0.49, 0.56], colorTop: STONE, uvScale: 0.44,
      });
    }
    for (const z of [62, 67, 72, 77, 81]) {
      const x = X + sign * 3.65, y = ground(x, z);
      w.timber.reset().translate(x, y - 0.18, z).box(0.16, 1.14, 0.16, STONE, MILK);
      w.glass.reset().translate(x, y + 0.67, z - 0.09).box(0.1, 0.1, 0.018, sign > 0 ? AMBER : ICE);
    }
  }
  // The grass gives way to sealed road. Leave its verges open, including beyond the tunnel.
  const y = (z: number) => (z - 6) * 0.05;
  for (let i = 0; i <= LENGTH; i += 2) {
    const z = FACE + i;
    const k = 1 - 0.8 * smooth(8, 31, i);
    const walls: RGB = [0.78 * k, 0.8 * k, 0.88 * k];
    for (const s of [-1, 1]) {
      const x = X + s * 4;
      w.steel.reset().translate(x, y(z) - 0.5, z).box(0.67, 4.8, 2.04, walls);
      beam(w.steel, [x, y(z) + 4, z], [X + s * 2.4, y(z) + 5.75, z], 0.56, walls, 2.04);
      if (i % 6 === 0) {
        w.steel.reset().translate(x - s * 0.36, y(z) - 0.5, z).box(0.34, 4.74, 0.46, IRON);
        w.trim.reset().translate(x - s * 0.52, y(z) + 0.46, z).box(0.09, 0.87, 0.47, i < 16 ? BRASS : IRON);
        w.glass.reset().translate(x - s * 0.56, y(z) + 1.23, z).box(0.04, 0.09, 0.48, s > 0 ? AMBER : ICE);
      }
    }
    w.steel.reset().translate(X, y(z) + 5.52, z).box(5.2, 0.58, 2.04, walls);
    if (i <= 18 && i % 6 === 0) lamp(X, y(z) + 5.3, z, i === 18);
    if (i < 24 || i > 45) w.trim.reset().translate(X, y(z) + 5.92, z).box(9, 0.68, 2.04, STONE);
  }
  for (const s of [-1, 1]) {
    const x = X + s * 5.6;
    w.steel.reset().translate(x, y(FACE) - 1.2, FACE).box(3.3, 8.68, 3.4, STONE);
    w.steel.reset().translate(x, y(FACE) + 7.46, FACE).box(3.68, 0.19, 3.84, MILK);
    beam(w.steel, [X + s * 4.2, y(FACE) + 1, FACE], [X + s * 6.1, y(FACE) - 1, FACE - 6], 0.38, STONE, 1.73);
    for (let j = 0; j < 3; j++) w.trim.reset().translate(x - s * 0.9, y(FACE) + 0.63 + j * 0.49, FACE - 1.74).rotateZ(s * 0.42).box(0.97, 0.19, 0.08, BRASS);
  }
  w.steel.reset().translate(X, y(FACE) + 5.68, FACE).box(8.5, 1.8, 3.4, STONE, MILK);
  w.steel.reset().translate(X, y(FACE) + 7.44, FACE).box(15.43, 0.25, 3.8, STONE, MILK);
  // The three tiny summits repeated on a road plate.
  w.trim.reset().translate(X, y(FACE) + 5.87, FACE - 1.75).box(3.2, 1.42, 0.09, INK);
  for (let i = 0; i < 3; i++) for (const s of [-1, 1]) {
    const x = X + i * 0.87 - 0.87, h = y(FACE) + 6.31, z = FACE - 1.817;
    beam(w.glass, [x + 0.46 * s, h, z], [x, h + (i === 1 ? 0.69 : 0.42), z], 0.083, ICE);
  }
  lamp(X, y(FACE) + 7.37, FACE - 2.12, true);
  w.batch(crag, w.tex.rock, true);
  laid(w.batch(road, w.tex.ground).material, 2.5);
  const mist = new Builder();
  for (const z of [102, 109, 122, 134]) {
    mist.reset().translate(X, y(z) - 0.4, z).quad([4, 0, 0], [-4, 0, 0], [-4, 6, 0], [4, 6, 0]);
  }
  const fog = new Mesh(mist.build(), psxMaterial(w.e.shared, { map: w.tex.fogNoise, lit: false, blend: 'alpha',
    twoSided: true, tint: [0.07, 0.14, 0.24], uv: [1, 1, 0.021, 0.001], alpha: 0.78 }));
  w.root.add(fog);
}
