// Floor of the unattended telephone exchange. Cable pairs arrive
// overhead, run in two trays and fan out into ranks of selector racks.
// Behind them the air rises through two stacks at different speeds.
import { Group, Mesh } from 'three';
import { type BakedLight, Builder, type V3 } from '../../engine/builder';
import type { Engine } from '../../engine/engine';
import { type RGB, TAU, rng } from '../../engine/math';
import { psxMaterial } from '../../engine/shaders';
import type { Solid } from '../../engine/solid';
import type { Textures } from '../../engine/textures';
import { END, MID, X, Y, Z, shafts } from './exchangePlan';

const cement: RGB = [0.71, 0.73, 0.7];
const white: RGB = [0.99, 1, 0.95];
const lead: RGB = [0.23, 0.26, 0.28];
const black: RGB = [0.057, 0.067, 0.074];
const enamel: RGB = [0.23, 0.49, 0.46];
const ochre: RGB = [0.91, 0.59, 0.18];
const olive: RGB = [0.47, 0.54, 0.42];
const blue: RGB = [0.55, 0.83, 1.13];
const green: RGB = [0.71, 1.14, 0.97];
const signal: RGB = [1.71, 0.24, 0.096];
const honey: RGB = [1.27, 0.8, 0.4];

const box = (b: Builder, x: number, y: number, z: number, w: number, h: number, d: number, c: RGB, top = c) =>
  b.reset().translate(x, y, z).box(w, h, d, c, top, 0.32);

class Room {
  stone = new Builder();
  metal = new Builder();
  details = new Builder();
  lamps = new Builder();
  glass = new Builder();
  lights: BakedLight[] = [];

  fitting(x: number, y: number, z: number, col: RGB, range: number, cross = false) {
    box(this.details, x, y, z, cross ? 2.64 : 0.42, 0.19, cross ? 0.42 : 2.64, lead);
    box(this.lamps, x, y - 0.087, z, cross ? 2.3 : 0.25, 0.1, cross ? 0.25 : 2.3, col);
    this.lights.push({ pos: [x, y - 0.43, z], color: col, range });
  }

  finish(e: Engine, tex: Textures, solid: Solid, root: Group) {
    const { stone, metal, details, glass, lamps } = this;
    for (const [b, map] of [[stone, tex.concrete], [metal, tex.metal], [details, tex.metal], [lamps, tex.white], [glass, tex.white]] as const) {
      if (!b.triangles) continue;
      const lit = b !== lamps && b !== glass;
      if (lit) b.bake(this.lights);
      const m = new Mesh(b.build(), psxMaterial(e.shared, {
        map, vertexColors: true, baked: lit, lit, texFade: [32, 128],
        ...(b === glass ? { blend: 'alpha' as const, alpha: 0.19, twoSided: true } : {}),
      }));
      root.add(m);
      if (b === stone || b === metal || b === glass) solid.add(m);
    }
  }
}

function building(h: Room) {
  const { stone: b, metal: paint, details: d, lamps: on } = h;
  // The channels across the floor line up at the leaf doors.
  for (let i = 0; i < 12; i++) for (let j = 0; j < 10; j++) {
    const x = (i - 5.5) * 4.5, z = (j - 4.5) * 4.4;
    box(b, x, -0.5, z, 4.5, 0.5, 4.4, cement);
    if (i === 6 || i === 5 || j === 5) box(d, x, 0.006, z - 2.2, 4.49, 0.009, 0.08, lead);
  }
  for (const side of [-1, 1]) {
    const x = side * 27.3;
    box(b, x, -6.2, 0, 0.6, 6.2, 44.65, lead, cement);
    for (const sign of [-1, 1]) {
      box(b, x, 0, sign * 12.25, 0.6, 12.6, 19.5, cement);
      box(d, x - side * 0.32, 1.39, sign * 12.25, 0.06, 0.21, 19.43, enamel);
      box(b, sign * 15.92, -6.3, side * 22.24, 22.6, 6.3, 0.52, lead, cement);
    }
    box(b, x, 4.15, 0, 0.6, 8.45, 5, cement);
    box(d, x - side * 0.63, 3.75, 0, 0.68, 0.68, 2.94, lead);
    box(on, x - side, 3.94, 0, 0.09, 0.16, 2.52, side < 0 ? green : honey);

    // Two access lobbies. You can see one from the other.
    box(b, side * 23.64, 0, 22.28, 7.28, 12.5, 0.56, cement);
    box(b, side * 16.56, 5.7, 22.28, 6.96, 6.8, 0.56, cement);
    box(b, side * 16.57, -1.35, 26.42, 7.94, 1.35, 8.84, cement);
    box(b, side * 20.25, -2.22, 26.61, 0.5, 8.52, 8.65, cement);
    box(b, side * 16.56, 0, 30.75, 7.36, 6.2, 0.51, cement);
    box(b, side * 16.56, 5.76, 26.42, 7.4, 0.5, 8.84, cement);
    h.fitting(side * 16.45, 5.45, 26.4, green, 9.5);

    // The water conduit enters through the middle of the north wall.
    box(b, side * 16.1, 0, -22.32, 22.2, 12.65, 0.64, cement);
    // Outer roof. The unbroken length stops on either side of the stacks.
    for (const [cx, w] of [[5.8, 11.6], [24.7, 4.6]]) {
      box(b, side * cx, 11.6, 10, w, 0.86, 10.8, cement);
    }
    for (let i = -2; i < 3; i++) {
      const px = side * (i * 4.1 + 13.5);
      box(d, px, 10.4, -8, 0.28, 1.2, 27, lead);
      box(d, px, 10.36, -8, 0.63, 0.16, 27, olive);
    }
  }
  box(b, 0, 0, 22.27, 26.1, 12.4, 0.54, cement);
  box(b, 0, -4.7, 22.27, 10, 4.7, 0.54, cement);
  box(b, 0, 6.7, -22.32, 10, 6, 0.64, cement);
  box(b, 0, -5, -22.32, 10, 5, 0.64, cement);
  box(b, 0, 11.6, -8.7, 54.07, 0.86, 26.6, cement);
  box(b, 0, 11.6, 18.7, 54.07, 0.86, 6.6, cement);

  // The west steps meet the moor just past the lamp on the
  // freestanding door. Its jambs still frame the way back.
  for (let i = 0; i < 23; i++) box(b, -27.82 - i * 0.51, -5.56, 0, 0.51, 5.55 - i * 0.182, 5.72, cement, white);
  for (const sign of [-1, 1]) {
    box(b, -27.9, -1.25, sign * 3.3, 1.28, 7.1, 1, lead, cement);
  }
  box(b, -27.83, 4.67, 0, 2.06, 0.61, 7.6, cement);
  for (const k of [-2, -1, 1, 2]) {
    const u = k * 8.6;
    box(b, -27.9, -4.9, u, 1, 17.72, 0.72, lead, cement);
    box(d, -28.42, 7.56, u, 0.12, 3.74, 0.82, enamel);
  }
  h.fitting(-28.36, 4.24, 0, blue, 12);
  for (const s of [-1, 1]) {
    // Landing lights, fall-arrest rail and the copper pair that climbs
    // from the drain to the porcelain supports above the doorway.
    for (let i = 0; i < 6; i++) {
      const x = -27.82 - 1.98 * i;
      box(d, x, -0.75 * i - 0.52, s * 2.68, 0.074, 1.52, 0.074, olive);
      if (i < 5) d.reset().translate(x, 0.97 - i * 0.75, s * 2.68).rotateZ(0.36).translate(-1.06, 0, 0).box(2.15, 0.076, 0.076, cement);
      if (i % 2 === 0) box(on, x, 1.03 - 0.75 * i, s * 2.68, 0.13, 0.12, 0.13, honey);
    }
    box(d, -27.79, 10.74, 11.72 * s, 0.57, 0.28, 20.48, lead);
    for (let k = 0; k < 4; k++) {
      const z = s * (5.5 + 4.3 * k);
      box(d, -27.71, 6.24, z, 0.36, 2.85, 3.19, lead);
      for (let j = 0; j < 5; j++) {
        box(d, -27.94, 6.33 + j * 0.552, z, 0.19, 0.46, 2.93, black);
        if ((k * 7 + j * 3) % 4 === 1) box(on, -28.048, 6.43 + j * 0.552, z, 0.046, 0.144, 2.67, [0.26, 0.39, 0.39]);
      }
    }
    for (const dx of [0, 0.28]) {
      box(d, -28.15 - dx, -4.1, 7.9 * s, 0.172, 14.6, 0.18, olive);
      box(d, -28.15 - dx, 10.35, 14.9 * s, 0.19, 0.21, 14.13, olive);
    }
    // Access to the two stacks from the roof, with a knee rail.
    {
      const z = s * 20.72;
      box(d, 0, 13.4, z, 52.3, 0.09, 0.093, cement);
      box(d, 0, 12.97, z, 52.3, 0.06, 0.068, olive);
      for (let i = -6; i <= 6; i++) box(d, i * 4.23, 12.4, z, 0.081, 1.06, 0.083, olive);
    }
    box(d, 26 * s, 13.4, 0, 0.097, 0.092, 41.47, cement);
    for (let i = -5; i <= 5; i++) box(d, 26 * s, 12.4, 4.12 * i, 0.087, 1.06, 0.096, olive);
  }
  for (const i of [-1, 1]) {
    const x = i * 8.71;
    for (const z of [-17, -5.6, 5.6, 17]) {
      box(b, x, 0, z, 0.8, 11.75, 0.8, lead, cement);
      box(d, x, 0.9, z, 0.872, 0.19, 0.872, ochre);
      box(d, x, 1.2, z, 0.872, 0.082, 0.872, ochre);
      box(d, x, 9.78, z, 1.78, 0.72, 1.21, olive);
    }
    for (const z of [-17, -5.6, 5.6, 17]) {
      h.fitting(i * 3.3, 7.32, z, z < 0 ? blue : green, 14.1);
      box(d, i * 3.3, 7.48, z, 0.08, 4.14, 0.25, lead);
    }
  }
  // Twin overhead cable trays with a narrow walkway between them.
  for (const s of [-1, 1]) {
    const z = s * 3.55;
    for (let j = -2; j < 3; j++) box(d, 0, 5.1, z + j * 0.22, 53.84, 0.19, 0.19, j === -2 ? ochre : lead);
    for (let k = -4; k <= 4; k++) {
      const x = k * 5.8;
      box(d, x, 5, z, 0.1, 0.103, 1.55, cement);
      box(d, x, 5.1, z + s * 0.72, 0.085, 6.53, 0.085, cement);
    }
  }
  for (let j = -5; j <= 5; j++) {
    box(paint, 4.9 * j, 4.84, 0, 4.9, 0.24, 1.79, lead, olive);
    if ((j & 1) === 0) h.fitting(j * 4.9, 4.47, 0, j === 0 ? honey : green, 9, true);
    for (const s of [-1, 1]) {
      box(d, j * 4.9, 5.06, s * 0.81, 0.06, 1.08, 0.06, ochre);
      box(d, j * 4.9, 6.11, s * 0.81, 4.9, 0.07, 0.066, ochre);
    }
  }
  // Keep the upper aisle reachable on foot as well as by line.
  for (let i = 0; i < 28; i++) box(paint, 24.62, 5.08 - (i + 1) * (5.08 / 28) - 0.16, -1.02 - i * 0.36, 1.94, 0.16, 0.36, lead, olive);
}

function* frames(h: Room) {
  const r = rng(335);
  const { metal: main, details: b, lamps } = h;
  for (const side of [-1, 1]) for (let i = 0; i < 3; i++) {
    yield;
    const x = side * (7.4 + i * 6.6);
    h.fitting(x + side * 2.1, 4.86, -11.2, i === 1 ? honey : blue, 11);
    for (const z of [-16, -8]) {
      box(main, x, 0, z, 1.54, 3.63, 5.9, lead, olive);
      box(b, x, 3.62, z, 1.72, 0.17, 6.1, enamel);
      box(b, x, 3.7, z, 0.58, 1.4, 0.62, lead);
      for (const s of [-1, 1]) {
        const panel = x + s * 0.785;
        for (let k = -2; k <= 2; k++) {
          const t = z + 1.16 * k;
          box(b, panel, 0.16, t, 0.11, 3.31, 1.092, i % 2 ? enamel : olive);
          box(b, panel + 0.064 * s, 0.5, t, 0.04, 2.53, 0.91, black);
          for (let j = 0; j < 8; j++) {
            box(b, panel + 0.097 * s, 0.57 + j * 0.302, t, 0.092, 0.102, 0.83, lead);
            if (r() > 0.7) box(lamps, panel + 0.151 * s, 0.69 + j * 0.302, t + (r() - 0.5) * 0.67, 0.036, 0.04, 0.052, r() < 0.7 ? honey : signal);
          }
          box(b, panel + 0.067 * s, 3.12, t, 0.05, 0.14, 0.54, white);
        }
      }
    }
    box(main, x, 5.08, -12, 0.88, 0.37, 17, lead);
  }
}

function chimney(h: Room, i: number) {
  const sign = i ? 1 : -1;
  const x = 17 * sign, z = 10, up = shafts[i].lip;
  const { stone, metal, details, lamps } = h;
  for (const s of [-1, 1]) {
    // At ground level one can walk through. From the service landing
    // up, the stack is open at the top and the outlet faces the moor.
    const u = x + s * 5.1;
    const k = z + s * 5.1;
    box(stone, u, s === sign ? 0 : 5, z, 0.6, s === sign ? up : up - 5, 10.8, lead, cement);
    box(stone, x, s > 0 ? 0 : 5, k, 9.6, s > 0 ? up : up - 5, 0.6, lead, cement);
    for (const q of [-1, 1]) {
      box(stone, u, 0, z + q * 5.1, 0.7, 6, 0.7, lead, cement);
      box(stone, u + s * 0.4, 12, z + q * 4.6, 0.6, up - 11.6, 1.2, lead, cement);
      box(details, u, up - 1.5, z + q * 5.51, 0.78, 1.58, 0.38, ochre);
    }
    for (let y = 8; y < up; y += 6) {
      box(details, x, y, k - s * 0.35, 9.87, 0.36, 0.18, olive);
      box(details, u - s * 0.35, y, z, 0.18, 0.36, 9.87, olive);
      box(lamps, x, y + 0.18, k - s * 0.57, 1.22, 0.106, 0.23, i ? green : honey);
    }
    box(metal, u, up - 0.6, z, 1.04, 0.74, 11.28, olive);
    box(metal, x, up - 0.6, k, 10.57, 0.74, 1, olive);
    // A red obstruction light above each downpipe. Multiple rings
    // of adjustable louvres keep rain out of the relief openings.
    for (let k = 0; k < 2; k++) {
      const high = up - 2.96 - k * 1.6;
      box(details, u + s * 0.32, high, z, 0.06, 1.46, 7.16, black);
      box(details, x, high, z + s * 5.42, 7.16, 1.46, 0.065, black);
      for (let t = 0; t < 5; t++) {
        const height = high + t * 0.29 + 0.1;
        box(details, u + s * 0.46, height, z, 0.28, 0.085, 7.05, cement);
        box(details, x, height, z + s * 5.57, 7.08, 0.088, 0.31, cement);
      }
    }
    for (const edge of [-1, 1]) box(details, u + s * 0.43, 12, z + edge * 3.65, 0.2, up - 12, 0.28, olive);
    box(lamps, u, up + 0.17, z + s * 5.13, 0.23, 0.32, 0.23, signal);
  }
  // The fan is behind a grille with an unbroken tread.
  box(metal, x, -0.11, z, 8.91, 0.19, 8.91, black);
  for (let k = -17; k <= 17; k++) {
    box(details, x, 0.302, z + k * 0.253, 8.88, 0.077, 0.042, cement);
    if (k % 4 === 0) box(details, x + k * 0.253, 0.268, z, 0.071, 0.075, 8.88, olive);
  }
  for (let k = 0; k < 32; k++) {
    details.reset().translate(x, 0.077, z).rotateY(k * TAU / 32).translate(0, 0, 4.19)
      .box(0.836, 0.24, 0.29, k % 2 === 0 ? ochre : lead);
  }
  // Backlight the grilles, so moving blades and the bits of paper
  // being drawn up the stack can be read from across the hall.
  for (const s of [-1, 1]) {
    const stripe = i ? green : honey;
    box(lamps, x + s * 4.12, 0.16, z, 0.11, 0.06, 7.94, stripe);
    box(lamps, x, 0.16, z + s * 4.12, 7.98, 0.06, 0.11, stripe);
    if (s > 0) box(details, x, 2.83, z + 4.52, 4.07, 0.32, 0.45, lead);
    box(lamps, x + s * 0.91, 2.76, z + 4.27, 1.6, 0.14, 0.088, stripe);
    h.lights.push({ pos: [x + 2.5 * s, 2.31, z], color: stripe, range: 9.5 });
    // The grating is only a step up.
    box(metal, x + 4.431 * s, 0, z, 0.09, 0.372, 8.86, lead);
    box(metal, x, 0, z + 4.431 * s, 8.86, 0.372, 0.09, lead);
  }
  h.lights.push({ pos: [x, 2.75, z], color: i ? green : honey, range: 11 });
}

export function impeller() {
  const b = new Builder();
  b.prism(0.97, 0.75, 0.18, 16, { capTop: true, color: lead, colorTop: cement });
  for (let i = 0; i < 9; i++) {
    b.reset().rotateY(i * TAU / 9);
    b.quad([-0.33, 0.08, 0.62], [-0.12, 0.18, 3.96], [1.1, 0.02, 3.86], [0.33, 0.02, 0.62], [0, 0, 1, 1], olive, white, cement, lead);
  }
  return b.build();
}

function aisle(h: Room) {
  const { stone, metal, details, glass } = h;
  // A nearly continuous centre window. The lower plinth keeps feet
  // on one side of it even at the turn. All the spacing is periodic.
  for (let k = -4; k <= 4; k++) {
    const z = MID + k * 6;
    box(stone, 0, -0.45, z, 0.59, 1.16, 6, lead);
    box(stone, 0, 4.6, z, 0.59, 1.6, 6, lead);
    box(metal, 0, 0.66, z, 0.35, 4, 0.16, lead);
    const pane = (x: number, y: number): V3 => [0, y, z + x];
    glass.quad(pane(-3, 0.7), pane(-3, 4.64), pane(3, 4.64), pane(3, 0.7), [0, 0, 1, 1], [0.27, 0.45, 0.44]);
    for (const i of [-2, -1, 1, 2]) box(details, 0, 0.63, z + i * 1.2, 0.07, 4, 0.054, olive);
    for (const y of [0.73, 3.81, 4.51]) box(details, 0, y, z, 0.26, 0.065, 6, olive);
    for (const side of [-1, 1]) {
      for (const x of [3, 9]) {
        box(stone, x * side, -0.54, z, 6, 0.54, 6, cement);
        box(stone, x * side, 6, z, 6, 0.41, 6, white);
      }
      if (Math.abs(k) < 4) {
        box(stone, 12.46 * side, -3, z, 0.92, 9.41, 6, cement);
        box(details, 11.96 * side, 1.12, z, 0.09, 0.23, 6, enamel);
        box(metal, 10.87 * side, 0, z, 2.26, 2.4, 1.2, lead, olive);
        box(details, 10.91 * side, 2.43, z, 1.22, 0.24, 1.24, black);
        for (let i = -1; i <= 1; i++) box(metal, (10 + 0.42 * i) * side, 2.85, z, 0.38, 0.42, 6, olive);
      }
      box(details, 3.55 * side, 0.009, z, 0.087, 0.012, 5.97, ochre);
      box(metal, 6.1 * side, 5.49, z, 12, 0.53, 0.29, lead);
      box(metal, 8.3 * side, 0, z, 0.65, 5.5, 0.71, cement);
      h.fitting(5.5 * side, 5.21, z, k % 3 ? green : honey, 8.61, true);
    }
  }
  // Beyond the bend these short recesses line up with the lobbies.
  for (const s of [-1, 1]) {
    box(stone, s * 16.4, -2, END - 3, 8.8, 2, 6.2, cement);
    box(stone, s * 16.4, 5.76, END - 3, 8.8, 0.53, 6.2, cement);
    box(stone, s * 20.48, 0, END - 3, 0.64, 6.26, 6, cement);
    h.fitting(16.45 * s, 5.45, 2 * MID - 26.4, green, 9.5);
  }
  // Conceal the back of the foundations from the outside.
  for (const s of [-1, 1]) {
    box(stone, s * 12.46, -3, MID, 0.92, 3, 54, lead);
    box(stone, s * 16.4, -2, END - 6, 8.8, 8.22, 0.36, cement);
  }
  box(stone, 0, -3, END + 0.35, 41.6, 9.4, 0.7, cement);
}

export function* buildExchange(e: Engine, tex: Textures, solid: Solid, root: Group) {
  const site = new Group();
  root.add(site);
  site.position.set(X, Y, Z);
  const machine = new Room();
  building(machine);
  yield* frames(machine);
  yield;
  for (let i = 0; i < 2; i++) chimney(machine, i);
  yield;
  machine.finish(e, tex, solid, site);
  yield;
  const returnWay = new Room();
  aisle(returnWay);
  yield;
  returnWay.finish(e, tex, solid, site);
  return site;
}
