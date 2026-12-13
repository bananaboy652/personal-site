// The short diesel at the head of the sleeper. The engine room is behind a
// sloping cab. A low skirt and a split plough leave the coupling clear.
import type { Builder } from '../../engine/builder';
import type { RGB } from '../../engine/math';
import { type Batch, Frame, type V, write } from './make';
import { joinery } from './village';

const NAVY: RGB = [0.135, 0.215, 0.29];
const BLUE: RGB = [0.235, 0.37, 0.46];
const OIL: RGB = [0.083, 0.091, 0.112];
const RUBBER: RGB = [0.043, 0.052, 0.058];
const STEEL: RGB = [0.37, 0.38, 0.43];
const STEEL_HI: RGB = [0.68, 0.7, 0.73];
const PLATE: RGB = [0.57, 0.59, 0.57];
const BONE: RGB = [1.15, 1.11, 0.94];
const FADED: RGB = [0.92, 0.88, 0.73];
const OCHRE: RGB = [0.96, 0.54, 0.18];
const SNOW: RGB = [1.02, 1.04, 1.1];
const WINTER: RGB = [0.16, 0.23, 0.32];
const TRAIN = new Frame(0, 0, 0, 0);
export const HEADLIGHTS: V[] = [[0.064, 1.66, 1.009], [0.064, 1.66, -1.009]];
export const RAKE = 0.255;
export const SLOPE = 2.04;
export const BROW = 3.62;
export const FRONT = -RAKE * (BROW - SLOPE);
export const SNOUT = FRONT - 0.21;

// A chamfered nose. Each strip includes both returns, right up to the
// first door. The slope is also used by the glass, the wipers and the floor
// somebody meets if they slide down the cab from the roof.
function nose(k: Batch) {
  const edge = (y: number, side: number, bevel: boolean): V => [
    -Math.max(0, y - SLOPE) * RAKE - (bevel ? 0.21 : 0), y, side * (bevel ? 1.45 : 1.24),
  ];
  const strip = (y: number, h: number, c: RGB, top = c) => {
    const panel = k.on('enamel').reset();
    const b = (t: number): V[] => [[SNOUT, t, 1.45], edge(t, 1, true), edge(t, 1, false), edge(t, -1, false), edge(t, -1, true), [SNOUT, t, -1.45]];
    const a = b(y);
    const d = b(y + h);
    for (let i = 0; i < a.length - 1; i++) panel.quad(a[i], a[i + 1], d[i + 1], d[i], [0, y / 2, i === 2 ? 1.6 : 0.25, (y + h) / 2], c, c, top, top);
  };
  strip(0.88, 0.39, NAVY, BLUE);
  strip(1.27, 0.105, FADED);
  strip(1.375, 0.61, BLUE);
  strip(1.985, 0.065, OCHRE);
  strip(2.05, BROW - 2.05, FADED, BONE);
  const { pos, box, beam } = joinery(k, TRAIN);
  const face = (z: number, y: number, offset: number): V => [offset - (y - SLOPE) * RAKE, y, z];
  // A clipped corner and a thick rubber reveal around each windscreen.
  const pane = (s: number, inset: number, front: number, low: RGB, high: RGB) => {
    const l = s * 0.624 - 0.564 + inset;
    const r = s * 0.624 + 0.564 - inset;
    const bot = 2.13 + inset;
    const top = 3.306 - inset;
    const bevel = 0.079;
    const outline = [[r - bevel, bot], [l + bevel, bot], [l, bot + bevel], [l, top - bevel], [l + bevel, top], [r - bevel, top], [r, top - bevel], [r, bot + bevel]];
    const bd = k.on(inset > 0 ? 'glow' : 'panel').reset();
    const pv = (i: number) => face(outline[i][0], outline[i][1], front);
    const tone = (i: number) => i >= 3 && i <= 6 ? high : low;
    for (let j = 1; j < 7; j++) bd.tri(pv(0), pv(j), pv(j + 1), [1, 0], [0, 0], [0, 1], low, tone(j), tone(j + 1));
  };
  for (const s of [-1, 1]) {
    pane(s, 0, 0.013, RUBBER, RUBBER);
    pane(s, 0.055, 0.022, [0.023, 0.037, 0.061], [0.126, 0.166, 0.211]);
    // Light from the dash along the sill and the edge of a sun visor.
    beam(face(s * 0.18, 2.24, 0.034), face(s * 1.07, 2.24, 0.034), 0.022, WINTER, 'glow');
    beam(face(s * 0.12, 3.22, 0.041), face(s * 1.12, 3.22, 0.041), 0.055, NAVY, 'panel');
    beam(face(s * 0.32, 2.09, 0.081), face(s * 0.87, 2.58, 0.074), 0.036, OIL, 'panel');
    beam(face(s * 0.94, 2.23, 0.061), face(s * 0.76, 2.97, 0.061), 0.033, RUBBER, 'panel');
    // Corner grabs, sockets, tail markers and hand-painted running number.
    for (const z of [0.185, 0.79]) box('panel', 0.048, 1.89, s * z, 0.098, 0.026, 0.026, STEEL_HI);
    box('panel', 0.098, 1.89, s * 0.485, 0.032, 0.03, 0.648, BONE);
    for (const [y, r, c] of [[1.24, 0.088, OIL], [1.22, 0.064, [0.6, 0.11, 0.095]]] as [number, number, RGB][]) {
      pos('panel', y === 1.24 ? 0.0 : 0.06, y, s * 0.95).rotateZ(-Math.PI / 2).prism(r, r, 0.064, 10, { color: c, capTop: true });
    }
    box('panel', 0.023, 0.93, s * 0.68, 0.097, 0.22, 0.18, STEEL);
    box('panel', 0.14, 1.02, s * 0.68, 0.19, 0.045, 0.07, OIL);
    beam([0.15, 1.03, s * 0.64], [0.22, 0.66, s * 0.54], 0.061, OIL, 'panel');
    beam([0.22, 0.66, s * 0.54], [0.23, 0.64, s * 0.42], 0.075, STEEL, 'panel');
    // A pressed-steel plough, dirty on its leading edge.
    const blade = () => pos('panel', 0.23, 0.1, s * 0.79).rotateY(-s * 0.415).rotateZ(0.18);
    blade().box(0.078, 0.578, 1.614, STEEL, PLATE);
    blade().translate(0.04, 0.038, 0).box(0.04, 0.085, 1.64, OIL);
    blade().translate(0, 0.544, 0).box(0.114, 0.055, 1.61, STEEL_HI);
    for (const d of [-0.58, -0.23, 0.19, 0.57]) blade().translate(0.06, 0.076, d).box(0.033, 0.032, 0.032, STEEL_HI);
  }
  // The steel headstock and automatic coupler.
  box('panel', -0.11, 0.71, 0, 0.348, 0.286, 2.71, OIL, STEEL);
  box('panel', 0.22, 0.782, 0, 0.65, 0.185, 0.228, OIL);
  box('panel', 0.543, 0.754, 0, 0.168, 0.274, 0.38, STEEL);
  box('panel', 0.642, 0.808, -0.084, 0.134, 0.2, 0.14, OIL);
  box('panel', 0.022, 1.506, 0, 0.06, 0.257, 0.918, OIL);
  write(pos('text', 0.057, 1.57, 0).rotateY(Math.PI / 2), 'D  09', 0.135, BONE);
  box('panel', -0.34, BROW - 0.075, 0, 0.49, 0.135, 2.72, PLATE, BONE);
  box('snow', -0.32, BROW + 0.058, 0, 0.5, 0.073, 2.71, SNOW);
  box('panel', -0.35, 3.475, 0, 0.25, 0.173, 1.37, NAVY);
  for (const [hx, hy, hz] of HEADLIGHTS) {
    const lamp = (x: number) => pos('panel', x, hy, hz).rotateZ(-Math.PI / 2);
    lamp(-0.014).prism(0.207, 0.196, 0.06, 12, { color: OIL, capTop: true });
    lamp(0.042).prism(0.175, 0.167, 0.035, 12, { color: BONE, capTop: true });
    pos('glow', 0.078, hy, hz).rotateZ(-Math.PI / 2).prism(0.131, 0.123, 0.025, 12, { color: [1.51, 1.45, 1.3], capTop: true });
    k.lights.push({ pos: [hx + 0.59, hy + 0.06, hz], color: [0.41, 0.38, 0.33], range: 1.62 });
  }
}

export function buildDiesel(k: Batch, tail: number) {
  const { box, pos, beam } = joinery(k, TRAIN);
  const length = SNOUT - tail;
  const x = (tail + SNOUT) / 2;
  box('enamel', x, 0.88, 0, length, 1.105, 2.9, NAVY, BLUE);
  box('enamel', x, 1.985, 0, length, 0.065, 2.9, OCHRE);
  box('enamel', x, 2.05, 0, length, BROW - 2.05, 2.9, FADED, BONE);
  nose(k);
  for (const s of [-1, 1]) {
    const outside = (u: number, y: number, dz: number, w: number, h: number, thick: number, c: RGB) =>
      box('panel', u, y, s * (1.45 + dz), w, h, thick, c);
    outside(x, 1.27, 0.01, length, 0.105, 0.026, FADED);
    outside(x, 3.58, 0.025, length, 0.087, 0.083, STEEL);
    outside(x, 0.85, 0.03, length, 0.106, 0.075, STEEL);
    // Two side lights per cab, the inset cab door and its two steps.
    for (const u of [-1.22, -2.56, tail + 1.2]) {
      const door = u === -2.56;
      const w = door ? 0.68 : 0.98;
      if (door) {
        outside(u, 1.03, 0.022, 0.87, 2.37, 0.04, OIL);
        outside(u, 1.067, 0.045, 0.796, 2.28, 0.04, FADED);
        for (const off of [-0.52, 0.52]) outside(u + off, 1.19, 0.074, 0.035, 0.84, 0.056, PLATE);
        for (const y of [0.54, 0.762]) outside(u, y, -0.052, 0.84, 0.067, 0.28, STEEL);
      }
      outside(u, 2.13, 0.071, w + 0.1, 1.14, 0.027, OIL);
      box('glow', u, 2.186, s * 1.544, w, 1.02, 0.02, [0.021, 0.034, 0.049], [0.1, 0.135, 0.16]);
      outside(u, 2.18, 0.11, 0.04, 1.04, 0.02, STEEL);
      outside(u, 2.12, 0.092, w + 0.12, 0.05, 0.115, BONE);
    }
    // Intake screens ahead of the radiator group. Narrow pitched louvres.
    for (const u of [-10.96, -9.37, -7.78, -5.22]) {
      outside(u, 2.17, 0.022, 1.36, 1.11, 0.036, OIL);
      for (let j = 0; j < 9; j++) outside(u, 2.23 + j * 0.115, 0.05, 1.31, 0.045, 0.06, j % 3 ? STEEL : PLATE);
      outside(u, 2.19, 0.079, 0.055, 1.09, 0.04, FADED);
      outside(u, 1.1, 0.03, 1.44, 0.023, 0.02, STEEL);
      for (const d of [-0.65, 0.65]) outside(u + d, 1.132, 0.031, 0.054, 0.094, 0.03, STEEL_HI);
    }
    write(pos('text', -4.14, 1.58, s * 1.48).rotateY(s > 0 ? 0 : Math.PI), 'D 09', 0.135, BONE);
    // A sun visor over the cab side light, with a small mirror below.
    outside(-1.22, 3.28, 0.057, 1.21, 0.046, 0.156, STEEL);
    beam([-0.76, 3.03, s * 1.45], [-0.61, 2.82, s * 1.64], 0.025, STEEL_HI, 'panel');
    box('panel', -0.62, 2.614, s * 1.644, 0.08, 0.22, 0.13, OIL);
  }
  box('panel', -9.4, 3.97, 0, 4.84, 0.173, 1.67, STEEL_HI);
  for (const u of [-10.85, -9.41, -7.97]) {
    pos('panel', u, 4.14, 0).prism(0.611, 0.55, 0.081, 12, { color: STEEL, colorTop: OIL, capTop: true });
    for (let j = -5; j <= 5; j++) box('panel', u, 4.212, j * 0.094, 2 * Math.sqrt(0.31 - j * j * 0.0089), 0.036, 0.019, PLATE);
  }
  box('panel', -5.61, 3.99, 0, 0.94, 0.31, 0.79, STEEL);
  pos('panel', -5.61, 4.25, 0).prism(0.24, 0.21, 0.145, 8, { color: OIL, capTop: true });
  box('panel', -2.06, 3.96, 0, 1.18, 0.24, 1.39, STEEL);
  box('snow', -2.06, 4.19, 0, 1.22, 0.073, 1.43, SNOW);
  for (const s of [-1, 1]) pos('panel', -1.48, 4.09, s * 0.43).rotateZ(-Math.PI / 2).prism(0.064, 0.11, 0.39, 7, { color: PLATE, colorTop: OIL, capTop: true });
}

// The same centres place the wheelsets and strike the joints in the rail.
export const bogies = (tail: number, nose: number) => [tail + 2.9, nose - 2.9];
export const AXLES = [-1.05, 1.05] as const;

/** Wheel hubs, axle boxes, suspension, cable troughs and battery boxes. */
export function runningGear(k: Batch, a: number, b: number) {
  const { box, pos } = joinery(k, TRAIN);
  for (const s of [-1, 1]) {
    box('panel', (a + b) / 2, 0.799, s * 1.26, b - a - 0.4, 0.211, 0.19, OIL);
    box('panel', (a + b) / 2, 0.29, s * 0.78, b - a - 8.9, 0.51, 0.68, OIL, STEEL);
    for (const u of bogies(a, b)) {
      box('panel', u, 0.35, s * 1.04, 2.85, 0.16, 0.17, STEEL);
      box('panel', u, 0.454, s * 1.12, 1.212, 0.23, 0.084, OIL, STEEL);
      for (const off of AXLES) {
        const hub = (d: number) => pos('panel', u + off, 0.43, s * d).rotateX(s * Math.PI / 2);
        hub(0.95).prism(0.217, 0.217, 0.24, 8, { color: STEEL, capTop: true });
        hub(1.17).prism(0.12, 0.12, 0.04, 8, { color: PLATE, capTop: true });
        for (let i = 0; i < 3; i++) pos('panel', u + off * 0.67, 0.54 + i * 0.09, s * 1.04).prism(0.116, 0.126, 0.055, 6, { color: STEEL });
      }
    }
  }
}

/** The rubber reveal and stainless sill of one carriage light. The bead
 *  crosses the glass around a third of the way from the top. */
export function windowFrame(place: (b: Builder) => Builder, k: Batch, a: number, b: number, sill: number, top: number) {
  const p = k.on('panel');
  const trim = (x: number, y: number, w: number, h: number, z: number, c: RGB) => place(p).translate(x, y, z).box(w, h, 0.045, c);
  const m = (a + b) / 2;
  for (const x of [a, b]) trim(x, sill - 0.036, 0.064, top - sill + 0.072, 0.064, RUBBER);
  for (const y of [sill, top]) trim(m, y - 0.037, b - a, 0.074, 0.064, RUBBER);
  trim(m, top - 0.35, b - a, 0.041, 0.051, PLATE);
  trim(m, sill - 0.076, b - a + 0.156, 0.034, 0.09, STEEL_HI);
}
