// The open room above the baths. The outer boards are a place to sit,
// with a view across the water. Everything starts from the width of a mat.
import { type RGB, lerp } from '../../engine/math';
import type { Batch, Frame, V } from './make';
import { joinery, shadow } from './village';

const SOOT: RGB = [0.25, 0.23, 0.23];
const CEDAR: RGB = [0.51, 0.41, 0.34];
const GRAIN: RGB = [0.83, 0.71, 0.59];
const LEAD: RGB = [0.29, 0.33, 0.39];
const COPPER: RGB = [0.39, 0.48, 0.47];
const ICE: RGB = [0.79, 0.83, 0.89];
const SNOW: RGB = [1.13, 1.16, 1.2];

const MAT = 0.91;
const BAY = MAT * 2;
const EDGE = BAY * 3;
const BACK = -BAY * 1.5;
export const SILL = 0.59;

// One hip on each end of the lower roof, a short gable above it.
// The corner lifts gradually in the last couple of bays, only at
// the edge. The ridge and the ties that bear on the posts are level.
function irimoya(k: Batch, f: Frame) {
  const { beam, box, pos } = joinery(k, f);
  const y = 3.44;
  const ridge = y + 2.24;
  const stops = [-1, -0.84, -0.62, 0, 0.62, 0.84, 1];
  // A clockwise walk round an eave. Each row is [half width, half depth,
  // height at the middle of a face, lift at a corner].
  const section: [number, number, number, number][] = [
    [6.56, 4.13, y, 0.206],
    [5.61, 3.18, y + 0.284, 0.086],
    [4.63, 2.2, y + 0.68, 0.021],
  ];
  function at(i: number, side: number, t: number, lift: number): V {
    const [w, d, h, rise] = section[i];
    const up = lift + h + rise * t ** 6;
    switch (side) {
      case 0: return [w * t, up, d];
      case 1: return [w, up, -d * t];
      case 2: return [-w * t, up, -d];
      default: return [-w, up, d * t];
    }
  }
  const coat = 0.19;
  for (let side = 0; side < 4; side++) {
    for (let j = 0; j < stops.length - 1; j++) {
      const a = stops[j], b = stops[j + 1];
      for (const [bd, lift, c] of [[k.on('snow'), coat, SNOW], [k.col, coat, SNOW], [k.on('under'), -0.14, SOOT]] as const) {
        const u = (a + 1) * 2, v = (b + 1) * 2;
        f.at(bd);
        for (let i = 0; i < 2; i++) {
          bd.quad(at(i, side, a, lift), at(i, side, b, lift), at(i + 1, side, b, lift), at(i + 1, side, a, lift), [u, i, v, i + 1], c);
        }
        if (side % 2 === 0) {
          const s = side === 0 ? 1 : -1;
          bd.quad(at(2, side, a, lift), at(2, side, b, lift), [4.63 * s * b, ridge + lift, 0], [4.63 * s * a, ridge + lift, 0], [u, 0, v, 1], c);
        }
      }
      // A doubled fascia with the snow hanging a little way over it.
      f.at(k.on('snow')).quad(at(0, side, a, -0.01), at(0, side, b, -0.01), at(0, side, b, coat), at(0, side, a, coat), [0, 0, 1, 0.15], ICE, ICE, SNOW, SNOW);
      for (const [h, w, c] of [[-0.068, 0.168, CEDAR], [-0.17, 0.103, SOOT]] as const) beam(at(0, side, a, h), at(0, side, b, h), w, c);
    }
    beam(at(0, side, -1, -0.16), at(2, side, -1, -0.13), 0.208, CEDAR);
  }
  for (const s of [-1, 1]) {
    const a = 4.53 * s;
    f.at(k.on('siding')).tri([a, y + 0.61, 2.2], [a, y + 0.61, -2.2], [a, ridge, 0], [0, 0], [0.98, 0], [0.49, 0.5], CEDAR);
    box('wood', a, y + 0.68, 0, 0.17, 1.33, 0.16, SOOT);
    for (const sign of [-1, 1]) {
      beam([4.63 * s, y + 0.57, sign * 2.34], [4.63 * s, ridge - 0.065, 0], 0.21, GRAIN);
      beam([4.63 * s, y + 0.8, sign * 2.29], [4.63 * s, ridge + 0.103, 0], 0.23, ICE, 'snow');
    }
    pos('panel', 4.98 * s, ridge, 0).rotateZ(-s * Math.PI / 2)
      .prism(0.18, 0.215, 0.1, 9, { color: LEAD, capTop: true });
  }
  box('enamel', 0, ridge - 0.09, 0, 10.04, 0.36, 0.34, LEAD);
  box('snow', 0, ridge + 0.23, 0, 10.01, 0.096, 0.32, SNOW);
}

export function veranda(k: Batch, f: Frame) {
  const { box } = joinery(k, f);
  shadow(k, f, 0, 0.026, 0, 16.4, 10.4);
  const solid = (x: number, y: number, z: number, w: number, h: number, d: number) =>
    f.at(k.col).translate(x, y, z).box(w, h, d);
  const foot = (x: number, z: number, full: boolean) => {
    box('conc', x, -0.16, z, 0.44, 0.36, 0.48, LEAD, ICE);
    box('wood', x, 0.2, z, 0.182, full ? 3.35 : 0.32, 0.182, SOOT, GRAIN);
    if (!full) return;
    f.at(k.fence).translate(x, SILL, z).box(0.17, 2.86, 0.17);
    box('wood', x, 3.14, z, 0.31, 0.123, 0.35, CEDAR);
    box('wood', x, 3.254, z, 0.37, 0.124, 0.52, SOOT, GRAIN);
  };
  const depth = -2 * BACK + 0.3;
  solid(0, 0, 0, 2 * EDGE + 0.29, SILL, depth);
  box('wood', 0, SILL - 0.127, 0, 2 * EDGE + 0.29, 0.116, depth, CEDAR, GRAIN);
  for (let i = -3; i <= 3; i++) {
    const x = i * BAY;
    foot(x, BACK, true);
    foot(x, -BACK, i !== -2 && i !== 0 && i !== 2);
    box('wood', x, 0.274, 0, 0.23, 0.21, depth, SOOT, CEDAR);
    box('wood', x, 3.32, 0, 0.16, 0.24, depth + 0.92, CEDAR, GRAIN);
  }
  for (const s of [-1, 1]) {
    box('wood', 0, 0.32, BACK * s, 2 * EDGE + 0.33, 0.17, 0.16, SOOT, CEDAR);
    box('wood', 0, 3.26, BACK * s, 2 * EDGE + 1.38, 0.224, 0.235, SOOT, GRAIN);
    box('wood', 0, 3.52, BACK * s, 2 * EDGE + 0.85, 0.106, 0.18, SOOT, GRAIN);
    box('wood', s * EDGE, 3.24, 0, 0.21, 0.31, 6.4, SOOT, GRAIN);
    // Ceiling, lip and successive steps of the open porch.
    box('boards', 0, 3.54, s * 1.46, 2 * EDGE, 0.06, 2.96, SOOT);
  }
  for (let i = 0; i < 3; i++) {
    const y = (i + 1) * SILL / 4;
    const z = 3.79 - i * 0.365;
    box('wood', -3.34, 0, z, 2.32, y, 0.398, SOOT, CEDAR);
    box('boards', -3.34, y - 0.04, z, 2.39, 0.046, 0.43, CEDAR, GRAIN);
    solid(-3.34, 0, z, 2.35, y, 0.39);
  }
  // The eaves shelter the paper. On the far side the centre pair
  // of screens has been slid apart, leaving a view through to town.
  for (let i = -3; i < 3; i++) {
    const m = (i + 0.5) * BAY;
    if (i === -2 || i === -1) continue;
    const lit = i === 0 || i === 1;
    box(lit ? 'paper' : 'shutter', m, SILL + 0.3, BACK, BAY, 2.06, 0.095, CEDAR, GRAIN);
    box('wood', m, SILL, BACK, BAY, 0.31, 0.123, SOOT, CEDAR);
    box('siding', m, SILL + 2.35, BACK, BAY, 0.35, 0.152, CEDAR);
    solid(m, SILL, BACK, BAY, 2.67, 0.1);
    if (lit) k.light(f.pt(m, 1.52, BACK + 0.19), [0.55, 0.43, 0.31], 5.02);
  }
  for (const s of [-1, 1]) {
    const x = s * EDGE;
    box('siding', x, SILL, -BAY / 2, 0.138, 2.72, BAY * 2, CEDAR, GRAIN);
    solid(x, SILL, -BAY / 2, 0.14, 2.75, BAY * 2);
    for (const z of [-MAT, MAT]) foot(x, z, true);
    for (const h of [1.26, 2.59, 2.99]) box('wood', x, h, -BAY / 2, 0.19, 0.093, BAY * 2, SOOT);
  }
  // A single screen is still drawn on the windward side.
  box('paper', 2 * BAY, SILL + 0.32, -BACK - 0.07, 1.83, 2.13, 0.081, GRAIN);
  box('wood', 2 * BAY, SILL, -BACK - 0.07, 1.83, 0.34, 0.11, SOOT);
  for (const x of [2 * BAY - MAT, 2 * BAY, 2 * BAY + MAT])
    box('wood', x, SILL, -BACK - 0.07, 0.082, 2.64, 0.12, SOOT, CEDAR);
  solid(2 * BAY, SILL, -BACK - 0.07, 1.83, 2.59, 0.11);
  k.light(f.pt(2 * BAY, 1.9, -BACK + 0.38), [0.47, 0.38, 0.27], 4.4);
  irimoya(k, f);
}

export function closeJoinery(k: Batch, f: Frame) {
  const { beam, box, pos } = joinery(k, f);
  for (const s of [-1, 1]) {
    for (let i = -20; i <= 20; i++) {
      const x = i * 0.309;
      const lift = 0.18 * (i / 20) ** 6;
      beam([x * 0.82, 3.49, 2.63 * s], [x, 3.26 + lift, 4.04 * s], 0.078, CEDAR);
    }
    for (let i = -7; i <= 7; i++)
      beam([5.29 * s, 3.54, i * 0.32], [6.44 * s, 3.24, i * 0.37], 0.076, CEDAR);
    for (const x of [-EDGE, -BAY, BAY, EDGE]) {
      box('enamel', x, 0.2, s * BACK, 0.2, 0.105, 0.2, LEAD);
      box('wood', x, 3.084, s * BACK, 0.47, 0.072, 0.234, CEDAR, GRAIN);
    }
  }
  for (let i = -15; i <= 15; i++) {
    const z = i * 0.184;
    const tone: RGB = i % 3 === 0 ? [0.74, 0.63, 0.55] : GRAIN;
    box('boards', 0, SILL - 0.03, z, EDGE * 2 + 0.29, 0.032, 0.176, CEDAR, tone);
  }
  // Six mats. The seams never meet in a cross.
  const mat = (x: number, z: number, across: boolean) => {
    const b = () => pos('cloth', x * MAT, SILL + 0.005, z * MAT - 0.35).rotateY(across ? Math.PI / 2 : 0);
    b().box(MAT, 0.04, BAY, CEDAR, [0.91, 0.84, 0.67]);
    for (const s of [-1, 1]) b().translate(s * (MAT - 0.035) / 2, 0.04, 0).box(0.032, 0.006, BAY, [0.27, 0.29, 0.27]);
  };
  for (const s of [-1, 1]) {
    mat(s * 1.5, -s * 0.5, false);
    mat(s, s, true);
    mat(s * 0.5, -s * 0.5, false);
  }
  // A row of high thin slats behind a lintel.
  for (let i = 0; i < 23; i++) box('wood', 3.64 + (i - 11) * 0.077, 3.04, 2.69, 0.034, 0.23, 0.05, CEDAR);
  // The rain chain is a series of open copper cups.
  const x = -5.86, z = 4.04;
  box('panel', x, 0.37, z, 0.012, 3.21, 0.012, LEAD);
  for (let i = 0; i <= 10; i++) {
    const y = lerp(0.48, 3.29, i / 10);
    pos('panel', x, y, z).prism(0.027, 0.085, 0.122, 8, { color: LEAD, colorTop: COPPER });
    pos('enamel', x, y + 0.115, z).prism(0.091, 0.091, 0.014, 8, { color: COPPER });
  }
  pos('conc', x, -0.11, z).prism(0.41, 0.47, 0.45, 8, { color: LEAD, colorTop: ICE, capTop: true });
  pos('panel', x, 0.34, z).prism(0.34, 0.35, 0.007, 8, { color: LEAD, capTop: true });
}
