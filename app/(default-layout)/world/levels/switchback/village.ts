// Construction along the river. The gable, the little eaves over the shop
// fronts and the wire line are visible from the pass. Leave the joinery,
// downpipes and service connections until somebody comes down the road.
import type { Builder } from '../../engine/builder';
import { type RGB, rng } from '../../engine/math';
import { bar, rope } from './fieldkit';
import { type Batch, Frame, type MatName, type V } from './make';
import { D, FLOOR, at } from './terrain';
import type { P3 } from './road';

const POST: RGB = [0.36, 0.32, 0.29];
const INK: RGB = [0.12, 0.12, 0.15];
const SEAM: RGB = [0.35, 0.36, 0.4];
const ZINC: RGB = [0.58, 0.57, 0.57];
const IVORY: RGB = [0.96, 0.92, 0.82];
const SILL: RGB = [0.79, 0.71, 0.6];
const SNOW: RGB = [0.99, 1.05, 1.12];
const GREY: RGB = [0.48, 0.48, 0.53];
const ICE: RGB = [0.67, 0.76, 0.87];
const toV = (p: P3): V => [p.x, p.y, p.z];
const yaw = Math.atan2(-D[1], D[0]);

export type Front = 'house' | 'no3' | 'bakery' | 'post' | 'bath' | 'shut' | 'north' | 'eat';
export interface House {
  x: number;
  y: number;
  z: number;
  yaw: number;
  w: number;
  d: number;
  h: number;
  kind: Front | 'outlying';
}
export function shadow(k: Batch, f: Frame, x: number, y: number, z: number, w: number, d: number) {
  f.at(k.on('foot')).translate(x, y, z).quad([-w / 2, 0, d / 2], [w / 2, 0, d / 2], [w / 2, 0, -d / 2], [-w / 2, 0, -d / 2]);
}

/** A local section of a building. A bar joins any two points in it. */
export function joinery(k: Batch, f: Frame) {
  const pos = (m: MatName, x: number, y: number, z: number) => f.at(k.on(m)).translate(x, y, z);
  const point = (v: V) => toV(f.pt(...v));
  const beam = (a: V, b: V, w: number, c: RGB, m: MatName = 'wood') => bar(k.on(m), point(a), point(b), w, c);
  const box = (m: MatName, x: number, y: number, z: number, w: number, h: number, d: number, c: RGB, hi = c) =>
    pos(m, x, y, z).box(w, h, d, c, hi);
  return { box, pos, beam, point };
}

/** The snow projects over the fascia. Closing the ends makes the roofs
 *  thick enough to read edge on from the train. */
export function trimRoof(k: Batch, f: Frame, ix: number, iz: number, rise: number, drop: number) {
  const { box, beam } = joinery(k, f);
  for (const s of [-1, 1]) {
    box('wood', 0, drop - 0.2, s * (iz - 0.07), ix * 2, 0.21, 0.15, POST);
    box('snow', 0, drop - 0.04, s * (iz - 0.04), ix * 2 + 0.08, 0.14, 0.19, ICE, SNOW);
    for (const e of [-1, 1]) {
      const x = s * ix;
      beam([x, drop - 0.13, e * iz], [x, rise - 0.13, 0], 0.19, POST);
      beam([x, drop, e * (iz + 0.04)], [x, rise, 0], 0.155, ICE, 'snow');
    }
  }
  box('snow', 0, rise - 0.07, 0, ix * 2 + 0.22, 0.24, 0.33, ICE, SNOW);
}

/** The lower, lean-to roof that runs along the street. */
function pent(k: Batch, f: Frame, w: number, h: number, d: number) {
  const { pos, box } = joinery(k, f);
  const len = Math.hypot(0.42, d);
  for (const [m, dy, t, col] of [['under', -0.17, 0.18, POST], ['snow', 0.006, 0.14, SNOW]] as [MatName, number, number, RGB][]) {
    pos(m, 0, h + dy, -0.04).rotateX(Math.atan2(0.42, d)).translate(0, 0, len / 2).box(w, t, len, col);
  }
  box('panel', 0, h - 0.65, d - 0.04, w + 0.08, 0.21, 0.16, SEAM, ZINC);
  f.at(k.col).translate(0, h - 0.22, d / 2).box(w, 0.32, d);
}

export function frontFrame(b: House) {
  return new Frame(b.x + Math.sin(b.yaw) * b.d / 2, b.y, b.z + Math.cos(b.yaw) * b.d / 2, b.yaw);
}

function depth(b: House) {
  return b.kind === 'bath' ? 2.05 : b.kind === 'post' ? 1.67 : 1.17;
}

export function streetHouse(k: Batch, b: House, dark?: Builder) {
  const { x, y, z, w, d, h, kind } = b;
  const f = new Frame(x, y, z, b.yaw);
  const { box, pos } = joinery(k, f);
  shadow(k, f, 0, 0.028, 0, w + 5, d + 5);
  // A board wall with projecting corner posts on a concrete plinth.
  box('conc', 0, -0.25, 0, w + 0.12, 0.84, d + 0.12, SEAM, ZINC);
  for (const s of [-1, 1]) for (const e of [-1, 1]) {
    box('wood', s * (w / 2 - 0.045), 0.55, e * (d / 2 - 0.045), 0.2, h - 0.53, 0.2, POST, SILL);
  }
  if (kind === 'outlying') {
    // The same window is a single dot from the pass.
    const tall = h >= 5.6;
    const y = tall ? h - 1.87 : 1.05;
    const front = d / 2 + 0.08;
    box('wood', 0, y, front, 2.65, 1.39, 0.19, POST);
    box('panes', 0, y + 0.1, front + 0.11, 2.43, 1.15, 0.075, GREY);
    box('wood', 0, y + 0.05, front + 0.21, 0.1, 1.27, 0.11, POST);
    box('snow', 0, y, front + 0.15, 2.78, 0.08, 0.3, ICE);
    for (const s of [-1, 1]) {
      const u = s * (w / 2 + 0.03);
      box('panel', u, 1.31, -d * 0.21, 0.07, 1.12, 1.96, INK, SEAM);
      box('wood', u + s * 0.04, 1.3, -d * 0.21, 0.07, 1.14, 0.077, POST);
      box('wood', u, h + 0.26, 0, 0.19, 0.45, 0.76, INK);
    }
    if (tall) {
      box('shutter', -w * 0.3, 0, front, w * 0.31, 2.57, 0.04, ZINC);
      box('wood', 0, 2.76, front + 0.19, w - 0.61, 0.16, 0.64, SILL);
      box('snow', 0, 2.92, front + 0.19, w - 0.53, 0.085, 0.68, SNOW);
    }
    return;
  }
  const front = frontFrame(b);
  const a = joinery(k, front);
  const height = kind === 'post' ? 3.71 : 3.25;
  const lip = depth(b);
  pent(k, front, w + 0.24, height, lip);
  const blind = kind === 'shut' || kind === 'north' || kind === 'eat';
  for (const s of [-1, 1]) {
    const side = s * (w / 2 - 0.25);
    const wood = kind === 'post' ? GREY : SILL;
    a.box('wood', side, 0, lip - 0.29, 0.145, height - 0.5, 0.145, POST, wood);
    a.box('conc', side, -0.06, lip - 0.29, 0.24, 0.38, 0.24, SEAM, GREY);
    front.at(k.fence).translate(side, 0, lip - 0.29).box(0.15, height - 0.4, 0.15);
    // Roof vent high in each gable.
    box('panel', s * (w / 2 + 0.02), h + 0.27, 0, 0.09, 0.6, 1.32, INK);
    box('wood', s * (w / 2 + 0.08), h + 0.84, 0, 0.34, 0.08, 1.51, POST);
    const n = (kind === 'north' && s === 1) || (kind === 'eat' && s === -1) ? 0 : d > 12 ? 4 : 2;
    for (let i = 0; i < n; i++) {
      const mid = d / n * (i + 0.5) - d / 2;
      // One or two side rooms are still occupied.
      const lit = s === 1 && i === 0 && (kind === 'bath' || kind === 'eat');
      box('wood', s * (w / 2 + 0.034), 1.02, mid, 0.12, 1.39, 1.94, POST);
      box(lit ? 'panes' : 'panel', s * (w / 2 + 0.098), 1.11, mid, 0.034, 1.2, 1.76, INK, GREY);
      box('snow', s * (w / 2 + 0.16), 1.02, mid, 0.27, 0.073, 2.04, ICE);
      box('wood', s * (w / 2 + 0.156), 1.11, mid, 0.08, 1.2, 0.064, POST);
    }
    if (blind || (kind === 'post' && s > 0)) continue;
    const mid = (kind === 'bath' ? 3.45 : kind === 'post' ? 3.3 : s < 0 ? 2.97 : 1.68) * s;
    const wide = kind === 'bath' ? 3.03 : s > 0 ? 2.3 : 0.89;
    const backlit = (kind === 'bath' && s < 0) || kind === 'post';
    a.box('wood', mid, 0.8, 0.06, wide + 0.26, 1.45, 0.14, POST);
    if (dark) {
      // The light here is driven by the knock at this particular door.
      const r = wide / 2;
      front.at(dark).translate(mid, 0.9, 0.145).quad([-r, 0, 0], [r, 0, 0], [r, 1.25, 0], [-r, 1.25, 0], [0.17, 0.36, 0.23, 0.42]);
    } else a.box(backlit ? 'paper' : 'panel', mid, 0.9, 0.15, wide, 1.25, 0.035, INK, GREY);
    a.box('wood', mid, 0.76, 0.18, wide + 0.38, 0.13, 0.33, SILL);
    for (let j = -1; j <= 1; j++) a.box('wood', mid + j * wide / 4, 0.89, 0.2, 0.045, 1.29, 0.045, POST);
    a.box('wood', mid, 1.55, 0.2, wide, 0.045, 0.045, POST);
  }
  if (h > 4.9) {
    const count = w >= 10 ? 4 : 3;
    for (let i = 0; i < count; i++) {
      const x = (i - (count - 1) / 2) * 2.05;
      a.box('panel', x, h - 1.54, 0.038, 1.88, 0.86, 0.074, INK, SEAM);
      a.box('wood', x, h - 1.54, 0.09, 0.08, 0.86, 0.11, POST);
      a.box('wood', x, h - 1.57, 0.12, 2.05, 0.09, 0.21, SILL);
    }
  }
  // A flue enters the roof over one end of the house.
  if (kind === 'house' || kind === 'no3' || kind === 'bakery') {
    const stack = () => pos('panel', w * 0.26, h + 1.58, 0.6);
    stack().prism(0.125, 0.125, 2.36, 7, { color: SEAM });
    stack().translate(0, 2.35, 0).prism(0.23, 0.09, 0.14, 7, { color: ZINC });
    stack().translate(0, 2.45, 0).prism(0.18, 0.03, 0.08, 7, { color: SNOW });
  }
}

/** A step down transformer at the post office supplies the street. Three
 *  phases on pin insulators above, low-voltage service below. */
export function wireStreet(k: Batch, street: number, houses: House[]) {
  const line: Frame[] = [];
  const cable: RGB = [0.11, 0.115, 0.14];
  const china: RGB = [0.81, 0.86, 0.84];
  const spans = [532, 569, 599, 629, 658, 687, 704, 786];
  const side = street + 6.54;
  spans.forEach((n, i) => {
    const [x, z] = at(side, n);
    const f = new Frame(x, FLOOR, z, yaw);
    const { box, pos, beam } = joinery(k, f);
    line.push(f);
    // The last span crosses the river in one go, from bank to bank.
    const base = -0.35;
    pos('conc', 0, base, 0).prism(0.187, 0.105, 10.46 - base, 8, { color: GREY, colorTop: IVORY, capTop: true });
    f.at(k.fence).translate(0, base, 0).box(0.36, 10 - base, 0.36);
    box('panel', 0, 9.49, 0, 2.54, 0.13, 0.14, ZINC);
    for (const s of [-1, 1]) beam([0, 8.7, 0], [s * 0.96, 9.58, 0], 0.055, SEAM, 'panel');
    for (const off of [-1.1, 0, 1.1]) {
      const y = off === 0 ? 10.46 : 9.59;
      pos('panel', off, y, 0).prism(0.082, 0.053, 0.24, 6, { color: china });
      box('panel', off, y + 0.14, 0, 0.19, 0.04, 0.19, china);
      if (i) rope(k.on('panel'), toV(line[i - 1].pt(off, y + 0.24, 0)), toV(f.pt(off, y + 0.24, 0)), 0.83, 0.026, cable, 8);
    }
    if (n <= 704) box('panel', 0, 6.49, 0, 0.81, 0.093, 0.13, SEAM);
    if (i && n <= 704) rope(k.on('panel'), toV(line[i - 1].pt(-0.3, 6.56, 0)), toV(f.pt(-0.3, 6.56, 0)), 1.03, 0.049, cable, 8);
    if (n === 599 || n === 687) {
      box('panel', 0, 7.14, 0, 1.37, 0.12, 0.39, SEAM);
      pos('panel', 0.48, 7.25, 0).prism(0.29, 0.29, 0.88, 12, { color: ZINC, colorTop: IVORY, capBottom: true, capTop: true });
      for (const y of [7.27, 7.8, 8.11]) pos('panel', 0.48, y, 0).prism(0.318, 0.318, 0.055, 12, { color: SEAM });
      for (const s of [0, 1]) {
        const u = 0.34 + 0.27 * s;
        box('panel', u, 8.13, 0, 0.078, 0.21, 0.086, china);
        beam([u, 8.28, 0], [0.99 * s, 9.81 + (1 - s) * 0.87, 0], 0.029, cable, 'panel');
      }
      beam([0.29, 7.32, 0], [-0.32, 6.54, 0], 0.033, cable, 'panel');
    }
    if (n < 692) {
      for (const y of [1.6, 1.86, 2.12]) pos('panel', 0, y, 0).prism(0.186, 0.185, 0.125, 8, { color: INK });
      box('panel', -0.19, 2.61, 0, 0.04, 0.33, 0.19, IVORY);
    }
  });
  for (const b of houses) {
    if (b.kind === 'outlying') continue;
    const f = frontFrame(b);
    const a = f.pt(b.w / 2 - 0.32, b.h - 0.16, 0.66);
    const j = line.slice(0, 6).reduce((l, p) => Math.hypot(a.x - l.x, a.z - l.z) < Math.hypot(a.x - p.x, a.z - p.z) ? l : p);
    rope(k.on('panel'), toV(j.pt(-0.3, 6.56, 0)), toV(a), 0.41, 0.027, cable, 5);
  }
}

/** Close to the street you can see where the snow was cleared, how the
 *  roof drains and how the electricity gets from the pole to the meter. */
export function fitStreet(k: Batch, houses: House[]) {
  for (const b of houses) {
    const { w, h, d, kind } = b;
    const f = frontFrame(b);
    const { box, pos, beam } = joinery(k, f);
    const gable = kind === 'outlying';
    const lip = gable ? 0.53 : depth(b);
    const high = gable ? h - 0.46 : kind === 'post' ? 3.71 : 3.25;
    const blind = ['north', 'eat', 'shut'].includes(kind);
    const r = rng(Math.round(Math.abs(b.x + b.z) * 41));
    const ix = w / 2 - 0.16;
    if (!gable) {
      const count = Math.ceil(w / 0.6);
      for (let j = 0; j <= count; j++) {
        const x = (j / count - 0.5) * w;
        beam([x, high - 0.18, 0], [x, high - 0.6, lip - 0.06], 0.084, SILL);
      }
      for (const s of [-1, 1]) {
        beam([s * (ix - 0.1), high - 1.16, lip - 0.29], [s * (ix - 0.74), high - 0.52, lip - 0.29], 0.096, POST);
        beam([s * ix, high - 1.11, lip - 0.29], [s * ix, high - 0.32, 0.02], 0.074, POST);
      }
      // Service head, conduit, meter box with porcelain cut-out.
      beam([ix - 0.16, h - 0.17, 0.68], [ix - 0.16, h - 0.56, 0.08], 0.047, SEAM, 'panel');
      box('panel', ix - 0.16, 1.42, 0.1, 0.045, h - 1.94, 0.05, ZINC);
      box('panel', ix - 0.16, 1.35, 0.17, 0.27, 0.43, 0.17, GREY, IVORY);
      box('panel', ix - 0.16, 1.56, 0.26, 0.18, 0.11, 0.013, INK);
      for (let i = 0; i < 4; i++) box('wood', -ix + 0.09, 1.04 + i * 0.34, 0.1, 0.053, 0.32, 0.135, SILL);
      if (kind === 'shut' || kind === 'north' || kind === 'post') {
        for (const x of kind === 'post' ? [1.77, 5.43] : [-4.8, -1.62, 1.58, 4.8]) {
          box('panel', x, 0.02, 0.15, 0.143, high - 0.37, 0.18, SEAM, GREY);
        }
        box('panel', kind === 'post' ? 3.6 : 0, high - 0.73, 0.13, kind === 'post' ? 3.72 : 9.72, 0.28, 0.27, SEAM, ZINC);
      }
      if (!blind) {
        const dx = kind === 'bath' || kind === 'post' ? 0 : -1.6;
        for (const s of [-1, 1]) box('wood', dx + s * 0.54, 0.14, 0.09, 0.105, 1.95, 0.11, SILL);
        box('panel', dx + 0.39, 0.87, 0.16, 0.038, 0.32, 0.06, ZINC);
        box('panel', dx, 1.17, 0.095, 0.79, 0.68, 0.023, INK, SEAM);
        for (const x of [-0.19, 0, 0.19]) box('wood', dx + x, 1.17, 0.12, 0.031, 0.68, 0.021, POST);
        if (kind === 'bath') {
          // Steam above a basin on the centre panel of the split curtain.
          for (let i = 0; i < 10; i++) {
            const t = (i + 0.5) * Math.PI / 10;
            box('cloth', Math.cos(t) * 0.136, 1.55 - Math.sin(t) * 0.061, 0.156, 0.041, 0.026, 0.008, IVORY);
          }
          for (const x of [-0.078, 0, 0.078]) {
            for (let j = 0; j < 7; j++) box('cloth', x + Math.sin(j) * 0.012, 1.555 + j * 0.022, 0.16, 0.021, 0.023, 0.008, IVORY);
          }
        }
        shadow(k, f, dx, 0.04, 2.7, 1.3, 3.5);
        for (let j = 0; j < 7; j++) {
          pos('road', dx + (j % 2 ? 0.11 : -0.11) + r() * 0.08, 0.051, 1.2 + j * 0.45).rotateY(r() * 0.5 - 0.25)
            .quad([-0.056, 0, 0.14], [0.056, 0, 0.12], [0.047, 0, -0.15], [-0.065, 0, -0.15], [0, 0, 1, 1], GREY);
        }
      }
    }
    // Downspout with a kick at the foot. Snow which slid off the eaves
    // piles up along the returns, particularly on the shaded side.
    const x = -w / 2 - 0.11;
    const height = h - 0.64;
    box('panel', x, 0.33, 0, 0.098, height - 0.33, 0.098, ZINC);
    beam([x, height, 0], [x, height + 0.11, 0.57], 0.1, ZINC, 'panel');
    beam([x, 0.39, 0], [x - 0.25, 0.2, 0], 0.098, ZINC, 'panel');
    for (const y of [0.48, 1.84, height - 0.26]) box('panel', x, y, 0, 0.19, 0.056, 0.135, SEAM);
    if (gable) continue;
    for (const s of [-1, 1]) {
      if ((kind === 'north' && s === 1) || (kind === 'eat' && s === -1)) continue;
      for (let j = 0; j < d; j += 1.65) {
        const size = 0.5 + r() * 0.47;
        pos('snow', (w / 2 + size * 0.38) * s, 0, -j).blob(size, { seed: r() * 50, detail: 0, jitter: 0.23, squash: [1, 0.59, 1.94], color: GREY, colorTop: SNOW });
      }
      for (let j = 0; j < 5; j++) box('panel', (w / 2 + 0.07) * s, h + 0.29 + j * 0.113, -d / 2, 0.068, 0.037, 1.31, SEAM);
    }
    if (kind !== 'eat' && kind !== 'bath' && kind !== 'post') continue;
    // Outdoor unit high on brackets, clear of deep snow.
    const side = kind === 'eat' ? -1 : 1;
    const p = (u: number, y: number, z: number, width: number, height: number, out: number, c: RGB) =>
      box('panel', (w / 2 + out / 2 + z) * side, y, -2 + u, out, height, width, c);
    p(0, 2.74, 0.08, 1.12, 0.67, 0.42, IVORY);
    p(0, 3.41, 0, 1.22, 0.09, 0.55, SNOW);
    p(-0.19, 2.81, 0.51, 0.56, 0.5, 0.024, INK);
    for (let i = 0; i < 8; i++) p(-0.19, 2.82 + i * 0.06, 0.54, 0.55, 0.024, 0.017, ZINC);
    for (const u of [-0.44, 0.44]) {
      p(u, 2.65, 0, 0.072, 0.09, 0.56, SEAM);
      beam([side * w / 2, 2.28, -2 + u], [side * (w / 2 + 0.49), 2.69, -2 + u], 0.055, GREY, 'panel');
    }
    p(0.59, 1.35, 0.05, 0.056, 1.63, 0.062, ZINC);
  }
}

/** The steel stays, inspection ladder and smoke duct on the bath stack. */
export function stack(k: Batch, x: number, y: number, z: number) {
  const f = new Frame(x, y, z, yaw);
  const { box, pos, beam } = joinery(k, f);
  for (let i = 0; i < 6; i++) {
    const h = i * 2 + 3;
    const r = 0.884 - h * 0.024;
    pos('panel', 0, h, 0).prism(r, r, 0.11, 8, { color: SEAM });
    box('panel', 0, h, r, 0.55, 0.075, 0.49, SEAM);
  }
  for (const s of [-1, 1]) beam([s * 0.23, 2.18, 1.05], [s * 0.23, 14.84, 0.73], 0.044, ZINC, 'panel');
  for (let j = 0; j < 36; j++) box('panel', 0, 2.53 + j * 0.32, 1.04 - j * 0.008, 0.49, 0.045, 0.044, SEAM, ZINC);
  pos('panel', 0, 2.7, 0).rotateZ(Math.PI * 0.5).prism(0.42, 0.42, 3.45, 10, { color: SEAM });
  for (const x of [-1.08, -2.68]) pos('panel', x, 2.7, 0).rotateZ(Math.PI * 0.5).prism(0.45, 0.45, 0.13, 10, { color: ZINC });
  box('conc', 0, -0.14, 0, 2.91, 0.45, 2.91, GREY);
  shadow(k, f, 0, 0.04, 0, 5, 5);
}

/** Rough ridges of grey ice on either side of the plough's blade, split
 *  where someone has shovelled a way through. */
export function verge(k: Batch, street: number) {
  const r = rng(1576);
  for (const s of [-1, 1]) {
    const openings = s < 0 ? [541, 550, 584, 608, 622, 644, 669, 690] : [541, 563, 602, 622, 640, 675, 690];
    const [x, z] = at(street + s * 4.15, 0);
    const f = new Frame(x, FLOOR, z, yaw);
    const b = f.at(k.on('snow'));
    let prev: V[] = [];
    for (let j = 539; j < 698; j += 0.72 + 0.35 * r()) {
      const dist = Math.min(...openings.map((v) => Math.abs(v - j)));
      const t = Math.min(1, Math.max(0, (dist - 1.42) / 1.94));
      const h = t * (0.22 + 0.39 * r()) - 0.067;
      const m = (r() - 0.5) * 0.21;
      const row: V[] = [[m - 0.63, -0.08, -j], [m - 0.19, h, -j], [m + 0.18, h * 0.94, -j - 0.11], [m + 0.73, -0.06, -j]];
      const colors = [SEAM, ICE, SNOW, GREY];
      if (prev.length && (prev[1][1] > 0 || h > 0)) {
        for (let i = 0; i < 3; i++) b.quad(prev[i], prev[i + 1], row[i + 1], row[i], [0, 0, 0.41, 0.53], colors[i], colors[i + 1], colors[i + 1], colors[i]);
      }
      prev = row;
    }
  }
}


// Bare trees along the edges of the snowfields. The trunk forks at a
// few knots. The last switches are crossed strips a few fingers wide.
export function pollard(k: Batch, f: Frame, h: number, seed: number) {
  const r = rng(seed);
  const b = k.on('wood');
  const branch = (a: V, end: V, w: number) => {
    const [x, y, z] = a;
    const [u, v, d] = end;
    const q = w * 0.4;
    f.at(b);
    b.quad([x - w, y, z], [x + w, y, z], [u + q, v, d], [u - q, v, d], [0, 0, 0.28, 1], POST);
    b.quad([x, y, z - w], [x, y, z + w], [u, v, d + q], [u, v, d - q], [0, 0, 0.28, 1], POST);
  };
  const knee: V = [r() * 0.4, h * 0.28, 0];
  const crown: V = [knee[0] - r() * 0.65, h * 0.65, r() * 0.34];
  const dark = (a: V, end: V, w: number) => {
    const [x, y, z] = a;
    const [u, v, d] = end;
    f.at(b).translate(x, y, z).rotateY(Math.atan2(u - x, d - z))
      .rotateX(Math.atan2(Math.hypot(u - x, d - z), v - y))
      .prism(w, w * 0.62, Math.hypot(u - x, v - y, d - z) + 0.06, 5, { color: INK, colorTop: POST });
  };
  dark([0, -0.18, 0], knee, 0.047 * h);
  dark(knee, crown, 0.03 * h);
  f.at(k.fence).translate(0.1, 0, 0).box(0.057 * h, h * 0.41, 0.061 * h);
  shadow(k, f, 0, 0.036, 0, 2, 2);
  for (let i = 0; i < 8; i++) {
    const a = i * 2.41;
    const limb: V = i < 5 ? knee : crown;
    const y = limb[1] + (0.11 + r() * 0.17) * h;
    const x = limb[0] + h * (0.08 + r() * 0.17) * Math.cos(a);
    const z = limb[2] + h * (0.07 + r() * 0.19) * Math.sin(a);
    branch(limb, [x, y, z], h * 0.018);
    for (const s of [-1, 0, 1]) {
      const t = a + s * 1.19;
      const u = x + h * (0.04 + 0.1 * r()) * Math.cos(t);
      const v = y + h * (0.092 + 0.17 * r());
      const d = z + h * 0.132 * Math.sin(t);
      branch([x, y, z], [u, v, d], 0.01 * h);
      if (i % 2) branch([u, v, d], [u + 0.58 * Math.cos(t + 1), v + h * 0.109, d + 0.41 * Math.sin(t)], 0.004 * h);
    }
  }
}

/** A boundary between two plots, half buried at one end by the plough. */
export function paddock(k: Batch, f: Frame, n: number) {
  const { box, pos } = joinery(k, f);
  const len = (n - 1) * 2.1;
  for (let i = 0; i < n; i++) {
    const x = i * 2.1 - len / 2;
    const h = 1.02 + 0.08 * Math.sin(x);
    box('wood', x, -0.11, 0, 0.12, h, 0.11, POST, SILL);
    box('snow', x, h - 0.11, 0, 0.14, 0.049, 0.17, SNOW);
  }
  for (const y of [0.32, 0.75]) box('wood', 0, y, 0.089, len + 0.42, 0.13, 0.05, POST, SILL);
  box('snow', 0, 0.88, 0.089, len + 0.4, 0.053, 0.11, SNOW);
  for (const s of [-1, 1]) pos('snow', s * len * 0.35, 0, -0.27)
    .blob(0.72, { detail: 0, seed: n + s, jitter: 0.24, squash: [3, 0.81, 1.8], color: ICE, colorTop: SNOW });
  f.at(k.fence).translate(0, 0, 0).box(len, 0.95, 0.17);
}
