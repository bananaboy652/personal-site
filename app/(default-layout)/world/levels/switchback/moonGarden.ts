// The garden behind the room. When seated by the maple you see the
// tower right through the opening, with the moon near the top of it.
import { Vector3 } from 'three';
import type { Builder } from '../../engine/builder';
import type { Interactable } from '../../engine/engine';
import { type RGB, TAU, rng } from '../../engine/math';
import { ledge } from '../../engine/strata';
import type { Ctx } from './afield';
import { type Batch, Frame, type V } from './make';
import { pine } from './niwaki';
import { waves } from './powder';
import { FROST, STONE, WET, WHITE, place, snowRock } from './stones';
import { joinery, shadow } from './village';

const court = place(5.36, 111.54, -0.17);
const seat = 4.16;
const PLASTER: RGB = [1.01, 0.96, 0.87];
const OCHRE: RGB = [0.79, 0.69, 0.53];
const CEDAR: RGB = [0.43, 0.32, 0.22];
const SAWN: RGB = [0.74, 0.63, 0.51];
const TILE: RGB = [0.34, 0.4, 0.43];

function opening(k: Batch) {
  const { pos, box, beam } = joinery(k, court);
  const h = 1.59, radius = 1.71, top = 3.48;
  const bottom = -0.3;
  const half = (top - bottom) / 2;
  const sections = 40;
  const clay = court.at(k.on('conc'));
  const jamb = court.at(k.on('wood'));
  const stone = (i: number, inner: number, z: number): V => {
    const t = TAU * i / sections;
    const x = Math.cos(t), y = Math.sin(t);
    const r = inner || half / Math.max(Math.abs(x), Math.abs(y));
    return [x * r, h + y * r, z];
  };
  for (let i = 0; i < sections; ++i) {
    for (const sign of [1, -1]) {
      const strip = (b: Builder, d: number, inside: number, outside: number, color: RGB, light: RGB) => {
        const a = i + (sign < 0 ? 1 : 0), e = a + sign;
        b.quad(stone(a, inside, sign * d), stone(a, outside, sign * d),
          stone(e, outside, sign * d), stone(e, inside, sign * d), [0, 0, 0.37, 0.29], color, light, light, color);
      };
      strip(clay, 0.135, radius, 0, OCHRE, PLASTER);
      strip(jamb, 0.167, radius - 0.098, radius + 0.048, SAWN, CEDAR);
    }
    const p = (a: number, z: number) => stone(a, radius - 0.098, z * 0.168);
    jamb.quad(p(i, -1), p(i, 1), p(i + 1, 1), p(i + 1, -1), [0, 0, 0.64, 0.33], CEDAR, SAWN);
  }
  // The straight part stands on laid slabs, turning to slats at the
  // ends to keep the valley in view, even on the way round the wall.
  for (const s of [-1, 1]) {
    const x = s * 3.17;
    for (let j = 0; j < 5; j++) for (let i = 0; i < 4; i++) {
      const u = x + (i - 1.5) * 0.64;
      box('conc', u, 0.39 + (top - 0.39) * j / 5, 0, 0.64, (top - 0.39) / 5, 0.27, PLASTER, PLASTER);
    }
    for (const y of [0.33, 2.87, 3.41])
      box('wood', x, y, 0, 2.62, 0.084, 0.334, CEDAR);
    for (const u of [1.916, 4.48, 5.94]) {
      box('wood', s * u, 0.22, 0, 0.182, 3.32, 0.38, CEDAR, SAWN);
    }
    for (let j = 0; j < 8; ++j) {
      box('wood', s * (4.675 + j * 0.151), 0.49, 0, 0.073, 2.94, 0.112, CEDAR, SAWN);
    }
    for (let j = 0; j < 5; j++) {
      const u = s * (1.84 + j * 0.91);
      box('conc', u, -0.09, 0, 0.899, 0.53, 0.5, WET, STONE);
      for (const z of [-0.2, 0.2]) box('snow', u, 0.44, z, 0.9, 0.061, 0.135, FROST, WHITE);
    }
    court.at(k.col).translate(s * 3.77, -0.03, 0).box(4.44, 3.978, 0.41);
    // The curve of the sill matters walking through off-centre.
    for (let i = 1; i <= 10; i++) {
      const a = (i - 1) * TAU / sections, d = i * TAU / sections;
      const x = s * Math.cos(a) * 1.612, u = s * Math.cos(d) * 1.612;
      const y = h - Math.sin(a) * 1.612, v = h - Math.sin(d) * 1.612;
      court.at(k.col).quad([u, v, s * 0.165], [x, y, s * 0.165], [x, y, -s * 0.165], [u, v, -s * 0.165]);
    }
    for (const y of [0.5, 3.33]) box('wood', s * 5.21, y, 0, 1.43, 0.143, 0.156, CEDAR, SAWN);
    // The pair of low lamps rake the plaster from the foot of the
    // jamb. Subdivide the wide bay so there is light between the posts.
    const u = s * 2.17;
    box('wood', u, 0.42, 0.295, 0.347, 0.286, 0.33, CEDAR, SAWN);
    box('glow', u, 0.704, 0.295, 0.247, 0.32, 0.218, [0.63, 0.43, 0.31], [1.01, 0.84, 0.63]);
    box('panel', u, 1.028, 0.286, 0.424, 0.057, 0.41, TILE, STONE);
    box('snow', u, 1.084, 0.286, 0.441, 0.093, 0.444, FROST, WHITE);
    for (const q of [-1, 0, 1])
      box('wood', u + q * 0.119, 0.68, 0.414, 0.021, 0.36, 0.045, CEDAR, SAWN);
    k.light(court.pt(u, 0.925, 0.57), [1.07, 0.72, 0.51], 2.55);
    k.light(court.pt(s * 2.29, 2.65, 1.01), [0.41, 0.44, 0.53], 4.22);
  }
  for (let i = -10; i < 10; ++i) {
    const u = (i + 0.5) * 0.64;
    const y = 3.426 + Math.pow(u / 6.4, 4) * 0.28;
    const angle = 0.174 * Math.pow(u / 6.4, 3);
    for (const s of [-1, 1]) {
      const z = s * 0.309;
      pos('wood', u, y + 0.032, z).rotateZ(angle).rotateX(s * 0.34).box(0.65, 0.13, 0.661, CEDAR);
      pos('panel', u, y + 0.16, z).rotateZ(angle).rotateX(s * 0.34).box(0.65, 0.092, 0.706, TILE);
      pos('snow', u, y + 0.249, z).rotateZ(angle).rotateX(s * 0.34).box(0.654, 0.113, 0.73, FROST, WHITE);
      beam([u, y + 0.29, 0], [u, y + 0.055, s * 0.66], 0.144, TILE, 'panel');
    }
    pos('panel', u, y + 0.32, 0).rotateZ(angle).box(0.662, 0.212, 0.235, TILE, STONE);
    pos('snow', u, y + 0.53, 0).rotateZ(angle).box(0.658, 0.141, 0.259, FROST, WHITE);
  }
  court.at(k.col).translate(0, 3.265, 0).box(12.81, 0.74, 1.28);
}

function islands(k: Batch) {
  const r = rng(548);
  for (const [x, z, w, h, d, turn] of [
    [-3.61, 3.16, 0.73, 1.84, 0.61, 0.2], [-2.57, 3.54, 0.61, 0.71, 0.54, 0.47],
    [-3.27, 4.02, 0.51, 0.418, 0.34, -0.16], [-4.26, 3.86, 0.43, 0.51, 0.39, -0.04],
    [3.78, 6.24, 1.16, 0.82, 0.51, -0.16], [2.77, 6.69, 0.66, 0.65, 0.59, -0.36],
    [4.6, 6.49, 0.29, 0.34, 0.38, 0.18],
  ]) {
    const p = court.pt(x, 0, z);
    const f = new Frame(p.x, p.y, p.z, court.yaw + turn);
    const opts = { at: [p.x, p.y + h, p.z] as V, w, d, h: h + 0.42, yaw: f.yaw,
      dip: -0.21, lean: 0.18, snow: 0.16, color: STONE };
    const seed = Math.floor(r() * 743);
    ledge(k.on('conc'), k.on('snow'), opts, seed);
    ledge(k.col, k.col, opts, seed);
    shadow(k, f, 0, 0.13, 0, w * 4.61, d * 4.26);
  }
  const { box } = joinery(k, court);
  for (const side of [-1, 1]) for (let i = 0; i < 10; ++i) {
    const x = side * 6.07, z = (i + 0.5) * 0.9;
    box('conc', x, -0.068, z, 0.22, 0.249, 0.894, WET, STONE);
    box('snow', x, 0.181, z, 0.232, 0.043 + r() * 0.043, 0.904, FROST, WHITE);
    box('conc', (i - 4.5) * 1.2, -0.034, side === 1 ? 9.11 : -0.09, 1.193, 0.173, 0.24, WET, STONE);
  }
  pine(k, place(-1.65, 113.36, -1.87), 0.64, 769, true);
  snowRock(k, place(-1.23, 112.6), 0.93, 1.11, 0.83, 71);
  snowRock(k, place(12.21, 112.98, -0.74), 1.63, 0.97, 0.77, 267);
}

export function moonGarden(c: Ctx, k: Batch): Interactable {
  opening(k);
  islands(k);
  waves(c, k, court);
  const { box, point } = joinery(k, court);
  for (const s of [-1, 1]) {
    box('conc', s * 1.06, 0.079, seat, 0.27, 0.317, 0.56, WET, STONE);
    box('boards', 0, 0.384, seat + 0.161 * s, 2.84, 0.119, 0.312, CEDAR, SAWN);
    box('snow', s * 1.34, 0.496, seat, 0.26, 0.071, 0.649, FROST, WHITE);
  }
  court.at(k.col).translate(0, 0.119, seat).box(2.84, 0.384, 0.63);
  shadow(k, court, 0, 0.127, seat, 4.48, 1.63);
  const at = point([0, 0.504, seat]);
  return {
    id: 'moon', label: 'Sit', walkOnly: true, marker: false, radius: 1.04,
    center: new Vector3(...at), hidden: () => c.engine.down,
    onClick: () => c.engine.sit(at, -court.yaw * 180 / Math.PI, 5.1),
  };
}
