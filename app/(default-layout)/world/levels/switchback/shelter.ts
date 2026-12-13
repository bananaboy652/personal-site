// One folded-steel shelter on the pass, another at the end of the line.
// Windscreens on both ends let you see along the road from the bench.
import { Vector3 } from 'three';
import type { Builder, V3 } from '../../engine/builder';
import type { Engine, Interactable } from '../../engine/engine';
import { type RGB, hash2 } from '../../engine/math';
import type { Roofs } from '../../engine/roofs';
import { Frame, write } from './make';
import { heightAt, polar } from './terrain';

const RIM: RGB = [0.27, 0.31, 0.37];
const STEEL: RGB = [0.51, 0.55, 0.59];
const STAIN: RGB = [0.23, 0.215, 0.22];
const BONE: RGB = [0.86, 0.86, 0.8];
const LIGHT: RGB = [1.03, 1.01, 0.91];
const SLATE: RGB = [0.29, 0.44, 0.51];
const SNOW: RGB = [1.03, 1.06, 1.19];
const RIME: RGB = [0.82, 0.86, 0.97];
const RED: RGB = [0.85, 0.255, 0.136];

export const PASS_STOP = polar(55.45, 20.67);
export function layBy() {
  const [x, z] = PASS_STOP;
  return new Frame(x, heightAt(x, z) - 0.05, z, Math.atan2(-x, -z) - 0.25);
}
export function forecourt(F: Frame) {
  const p = F.pt(-46, 0, 33.8);
  return new Frame(p.x, p.y, p.z, F.yaw + Math.PI);
}

export function waitAt(f: Frame, roofs: Roofs, e: Engine, id: string, sit: () => void): Interactable {
  const c = f.pt(0, 1.13, -0.12);
  roofs.add([c.x, c.y, c.z], [2.898, 2.46, 1.61], f.yaw);
  const p = f.pt(-0.48, 0.483, -0.383);
  return {
    id, label: 'Sit', center: new Vector3(p.x, p.y + 0.1, p.z), radius: 0.88, reach: 3,
    marker: false, walkOnly: true, hidden: () => e.down,
    onClick: () => {
      e.sit([p.x, p.y, p.z], (Math.PI - f.yaw) * 180 / Math.PI - (id === 'pass-bench' ? 23 : 0), -1.8);
      sit();
    },
  };
}

export function shelter(f: Frame, panel: Builder, wood: Builder, snow: Builder, glass: Builder, text: Builder, high: boolean, tube = panel) {
  const at = (x: number, y: number, z: number, b = panel) => f.at(b).translate(x, y, z);
  // A slightly raised slab, the bottom of the panelling kept out of meltwater.
  at(0, -0.26, -0.16).box(2.83, 0.336, 1.48, STAIN, [0.49, 0.51, 0.54]);
  at(0, 0.127, -0.789).box(2.61, 2.035, 0.061, SLATE, BONE, 1.1);
  for (let i = -8; i <= 8; i++) {
    at(i * 0.155, 0.151, -0.789).box(0.019, 1.938, 0.094, SLATE, BONE);
  }
  for (const side of [-1, 1]) {
    for (const z of [-0.763, 0.406]) {
      const x = side * 1.315;
      at(x, 0.074, z).box(0.094, 2.152, 0.093, STAIN, STEEL);
      at(x, 0.073, z).box(0.137, 0.17, 0.133, RIM, STEEL);
      for (const y of [0.275, 0.913, 1.926]) at(x, y, z + 0.046).box(0.037, 0.039, 0.021, STEEL, BONE);
      at(x, 0.56, z).box(0.1, 0.161, 0.1, RED);
    }
    const x = 1.31 * side;
    at(x, 0.127, -0.176).box(0.055, 0.841, 1.124, RIM, SLATE, 0.94);
    for (let i = 0; i < 7; i++) at(x, 0.162, -0.64 + i * 0.151).box(0.079, 0.766, 0.016, RIM, SLATE);
    at(x, 1.845, -0.17).box(0.053, 0.312, 1.17, SLATE, STEEL);
    for (const y of [0.139, 0.915, 1.832, 2.063]) at(x, y, -0.177).box(0.106, 0.073, 1.152, RIM, STEEL);
    at(x, 0.952, -0.233).box(0.079, 0.925, 0.051, RIM, STEEL);
    at(x, 0.987, -0.183, snow).box(0.143, 0.036, 1.119, RIME, SNOW);
    f.at(glass).quad([x, 0.96, -0.74], [x, 0.96, 0.39], [x, 1.85, 0.39], [x, 1.85, -0.74], [0, 0, 1, 1],
      [0.52, 0.59, 0.67], [0.52, 0.59, 0.67], [0.239, 0.294, 0.371], [0.239, 0.294, 0.371]);
    for (let i = 0; i < 9; i++) {
      const z = -0.712 + 0.113 * i;
      f.at(glass).tri([x, 0.996, z], [x, 0.996, z + 0.12], [x, 1.07 + hash2(i, side, 9) * 0.173, z + 0.087],
        [0, 0], [1, 0], [0, 1], RIME, RIME, STEEL);
    }
    at(x, 1.74, 0.39).rotateZ(0.771 * side).box(0.068, 0.545, 0.074, RIM, STEEL);
    at(side * 0.999, 0.073, -0.48).box(0.068, 0.32, 0.29, STAIN, STEEL);
    at(side * 0.999, 0.378, -0.46).box(0.061, 0.044, 0.41, RIM, STEEL);
  }
  // The slats are a little lighter where people sit.
  for (let j = 0; j < 4; j++) {
    const z = -0.618 + j * 0.101;
    at(0, 0.414, z, wood).box(2.35, 0.068, 0.093, [0.56, 0.48, 0.41], [1, 0.89, 0.76], 1.8);
    for (const x of [-0.998, 0.998]) at(x, 0.482, z).box(0.018, 0.006, 0.018, STEEL);
  }
  for (let j = 0; j < 2; j++) at(0, 0.651 + j * 0.142, -0.668, wood).rotateX(-0.12).box(2.344, 0.126, 0.044, [0.67, 0.54, 0.46], [0.92, 0.76, 0.59], 1.7);
  // The canopy pitches away from the bench toward the gutter.
  const roof = (b: Builder, h: number) => at(0, h, -0.12, b).rotateX(-0.067);
  at(0, 2.083, 0.11).box(2.724, 0.103, 0.101, RIM, STEEL);
  roof(panel, 2.152).box(2.969, 0.107, 1.698, RIM, STEEL);
  at(0, 2.139, 0.706).box(3.023, 0.188, 0.095, SLATE, STEEL);
  at(0, 2.067, -0.99).box(2.951, 0.091, 0.116, STAIN, RIM);
  at(1.273, -0.04, -0.99).prism(0.041, 0.041, 2.18, 6, { color: RIM, colorTop: STEEL });
  for (const y of [0.52, 1.28, 1.84]) at(1.272, y, -0.898).box(0.068, 0.037, 0.18, RIM, STEEL);
  // The two faces of the drift meet at an uneven lip.
  const edge = (i: number, z: number, top: boolean): V3 => {
    const d = hash2(i, z, 8);
    return [-1.49 + 2.98 * i / 9, (top ? 0.15 + 0.066 * d - 0.027 * z : 0), z * (0.829 + d * 0.076)];
  };
  roof(snow, 2.257);
  for (let i = 0; i < 9; i++) {
    const a = edge(i, -1, true), b = edge(i + 1, -1, true), c = edge(i + 1, 1, true), d = edge(i, 1, true);
    snow.quad(d, c, b, a, [i / 5, 0, (i + 1) / 5, 1], SNOW);
    snow.quad(edge(i, 1, false), edge(i + 1, 1, false), c, d, [0, 0, 1, 0.2], RIME, RIME, SNOW, SNOW);
    snow.quad(edge(i + 1, -1, false), edge(i, -1, false), a, b, [0, 0, 1, 0.2], RIME, RIME, SNOW, SNOW);
  }
  for (const s of [-1, 1]) {
    const i = s === 1 ? 9 : 0;
    snow.quad(edge(i, s, false), edge(i, -s, false), edge(i, -s, true), edge(i, s, true), [0, 0, 1, 1], RIME, RIME, SNOW, SNOW);
  }
  // A single tube under the eave. The incoming wire terminates in
  // a service head above it, with a run of conduit down to the box.
  at(0, 2.047, 0.113).box(1.042, 0.045, 0.162, STEEL, BONE);
  at(0, 2.013, 0.113, tube).box(0.944, 0.043, 0.091, [1.47, 1.54, 1.57]);
  if (high) {
    at(0, 2.103, 0).prism(0.038, 0.027, 0.473, 6, { color: RIM, colorTop: STEEL });
    at(0, 2.52, 0).box(0.121, 0.072, 0.132, RIM, STEEL);
    at(0.968, 2.052, -0.358).box(0.033, 0.031, 0.843, RIM);
    at(0.968, 1.13, -0.725).box(0.032, 0.926, 0.031, STEEL);
    at(0.968, 1.014, -0.694).box(0.264, 0.387, 0.126, RIM, STEEL);
    at(0.958, 1.195, -0.622).box(0.129, 0.049, 0.024, STAIN);
  }
  // Stove-enamel name board, a route strip and two columns of times
  // behind a sprung clip. Only the red printing has survived the sun.
  at(0, 1.83, -0.72).box(2.366, 0.269, 0.054, RIM, STEEL);
  at(0, 1.842, -0.682).box(2.324, 0.24, 0.031, LIGHT);
  at(-0.978, 1.843, -0.662).box(0.362, 0.238, 0.017, RED);
  write(at(-0.978, 1.889, -0.646, text), '07', 0.141, LIGHT);
  write(at(0.191, 1.895, -0.656, text), high ? 'PASS' : 'STATION', 0.14, [0.116, 0.15, 0.179]);
  at(-0.839, 1.004, -0.713).box(0.536, 0.748, 0.043, RIM, STEEL);
  at(-0.839, 1.024, -0.684).box(0.473, 0.695, 0.021, BONE, LIGHT);
  at(-0.839, 1.598, -0.668).box(0.469, 0.088, 0.012, RED);
  at(-0.839, 1.661, -0.648).box(0.14, 0.078, 0.026, RIM, STEEL);
  for (let i = 0; i < 9; i++) {
    for (const u of [-1, 1]) {
      const w = 0.11 + hash2(u, i, 356) * 0.067;
      at(-0.929 + u * 0.104 + w / 2, 1.093 + i * 0.054, -0.662).box(w, 0.016, 0.014, i % 4 === 3 ? RED : STEEL);
    }
  }
  at(0.066, 1.393, -0.723).box(1.04, 0.233, 0.028, BONE);
  at(0.063, 1.491, -0.703).box(0.827, 0.035, 0.015, SLATE);
  for (let j = -2; j <= 2; j++) at(0.063 + j * 0.193, 1.461, -0.69).box(0.072, 0.091, 0.02, j === (high ? 2 : -2) ? RED : RIM);
}
