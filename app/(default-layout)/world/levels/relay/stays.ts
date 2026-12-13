// A short cut round the shoulder between the four anchor blocks. The
// turnbuckles, wire, marker balls and places to pluck it use the same span.
import { type Float32BufferAttribute } from 'three';
import { type V3 } from '../../engine/builder';
import { type RGB, TAU, lerp, rng } from '../../engine/math';
import { MAST, YARD, nearRoad } from './land';
import { type Builders, DARK, GALV, GUY_AT, MAST_HW, PLINTH, STEEL, hang, strut } from './station';

export type GroundAt = (x: number, z: number) => number;

const angle = (i: number) => TAU * (i / 4 + 0.125);
// A little further out on the south-west corner for clearance over the road.
const radius = (i: number) => i === 3 ? 45 : 41;
const PIECES = 20;

export function span(ground: GroundAt, i: number, n: number) {
  const a = angle(i), dx = Math.sin(a), dz = Math.cos(a);
  const x = MAST[0] + dx * radius(i), z = MAST[1] + dz * radius(i);
  const off = (n - 1) * 0.5;
  const start: V3 = [x + dx * off, ground(x, z) + 1.18, z + dz * off];
  const end: V3 = [MAST[0] + Math.sign(dx) * MAST_HW, YARD + PLINTH + GUY_AT[n], MAST[1] + Math.sign(dz) * MAST_HW];
  const sag = 0.35 + n * 0.25;
  const at = (t: number): V3 => [
    lerp(start[0], end[0], t), lerp(start[1], end[1], t) - sag * 4 * t * (1 - t), lerp(start[2], end[2], t),
  ];
  return { start, end, sag, at };
}

export class Stays {
  private strings: { index: number; point: V3; started: number }[] = [];
  private pos?: Float32BufferAttribute;
  private still?: Float32Array;

  point(i: number, n: number) {
    return this.strings[i * 3 + n].point;
  }

  build(b: Builders, ground: GroundAt, wires: number[]) {
    const p = b.paint;
    const oxide: RGB = [0.49, 0.28, 0.18];
    for (let i = 0; i < 4; i++) {
      const [x, top, z] = span(ground, i, 1).start;
      const y = top - 1.18;
      const base = () => p.reset().translate(x, y, z).rotateY(angle(i));
      b.conc.reset().translate(x, y - 1.35, z).rotateY(angle(i)).box(1.5, 2.12, 2.25, [0.57, 0.56, 0.58], [0.93, 0.91, 0.86], 0.62);
      base().translate(0, 0.77, 0).box(0.56, 0.07, 1.83, DARK, STEEL);
      for (const s of [-1, 1]) {
        base().translate(0.087 * s, 0.84, 0).box(0.06, 0.39, 1.58, DARK, STEEL);
        for (const a of [-0.78, -0.25, 0.25, 0.78])
          base().translate(s * 0.21, 0.83, a).prism(0.054, 0.054, 0.1, 6, { color: oxide, colorTop: GALV, capTop: true });
      }
      for (let n = 0; n < 3; n++) {
        const { start, end, sag, at } = span(ground, i, n);
        const index = wires.length / 3;
        hang(wires, start, end, sag, PIECES);
        const length = Math.hypot(end[0] - start[0], end[1] - start[1], end[2] - start[2]);
        this.strings.push({ index, point: at(0.98 / length), started: -1 });
        // Jaw and cross-pin, a pair of opposing threads and the sleeve.
        base().translate(0, 1.123, (1 - n) * 0.5).box(0.34, 0.096, 0.1, GALV);
        base().translate(0, 1.115, (1 - n) * 0.5).box(0.11, 0.12, 0.13, DARK);
        const rod = (u: number, v: number, d: number, col: RGB) => strut(p.reset(), at(u / length), at(v / length), d, col);
        rod(0, 1.55, 0.055, DARK);
        rod(0.3, 1.04, 0.107, STEEL);
        for (const u of [0.22, 0.33, 0.97, 1.09, 1.39]) rod(u, u + 0.058, 0.142, u === 0.97 ? oxide : GALV);
        rod(1.22, 1.63, 0.081, STEEL);
        rod(1.6, 2.3, 0.052, [0.94, 0.58, 0.18]);
        rod(2.3, 4.5, 0.031, STEEL);
        p.reset().translate(end[0], end[1] - 0.145, end[2]).box(0.32, 0.29, 0.32, DARK, GALV);
        if (n === 2) for (const t of [0.3, 0.5, 0.7])
          p.reset().translate(...at(t)).blob(0.34, { seed: i, detail: 0, jitter: 0, color: t === 0.5 ? [1.5, 1.5, 1.5] : [1.6, 0.6, 0.2] });
      }
    }
  }

  attach(pos: Float32BufferAttribute) {
    this.pos = pos;
    this.still = new Float32Array(pos.array);
  }

  pluck(i: number, n: number, time: number) {
    this.strings[3 * i + n].started = time;
  }

  update(time: number) {
    const { pos, still } = this;
    if (!pos || !still) return;
    for (let k = 0; k < this.strings.length; k++) {
      const wire = this.strings[k];
      if (wire.started < 0) continue;
      const t = time - wire.started;
      const done = t > 2.4 || t < 0;
      const a = angle(Math.floor(k / 3));
      const amplitude = done ? 0 : 0.058 * Math.exp(-1.8 * t) * Math.sin(t * (39 - (k % 3) * 4));
      for (let j = 2; j < PIECES; j++) {
        const v = wire.index + j * 2;
        const s = j / PIECES;
        const offset = amplitude * Math.sin(Math.PI * s) * Math.cos(s * 15.7 - 23 * t);
        // The marker balls stay where they are, at nodes on the top wire.
        const sway = k % 3 === 2 ? offset * Math.cos(s * 5 * Math.PI) : offset;
        const x = still[v * 3] + Math.cos(a) * sway;
        const z = still[v * 3 + 2] - Math.sin(a) * sway;
        pos.setXYZ(v, x, still[v * 3 + 1], z);
        pos.setXYZ(v - 1, x, still[v * 3 + 1], z);
      }
      if (done) wire.started = -1;
      pos.needsUpdate = true;
    }
  }
}

const rounds: [number, number][] = [
  [-25, -72], [-29, -69], [-34, -70], [-34, -76], [-30, -90], [-28, -104],
  [-31, -124], [-31, -133], [-24, -136], [-11, -135], [-6.2, -133],
  [7, -131], [17, -132], [26, -135], [31, -134], [31.5, -129], [29, -116],
  [30.5, -101], [32, -87], [31.4, -76], [27, -72.5], [17, -76], [9, -80.5], [-2, -85], [-11, -88],
];

/** Worn down to grit along the crown, and reclaimed where it's wet.
 *  Just a way for one person on foot. The tyre tracks go to the strip. */
export function inspectionPath(b: Builders, ground: GroundAt) {
  const r = rng(478);
  const g = b.gravel;
  const pale: RGB = [0.61, 0.58, 0.5];
  const dark: RGB = [0.31, 0.34, 0.3];
  let run = 0;
  let prev: V3[] | null = null;
  for (let i = 1; i < rounds.length; i++) {
    const [x0, z0] = rounds[i - 1], [x1, z1] = rounds[i];
    const len = Math.hypot(x1 - x0, z1 - z0);
    const steps = Math.ceil(len / 0.9);
    for (let j = i === 1 ? 0 : 1; j <= steps; j++) {
      const t = j / steps;
      const x = lerp(x0, x1, t), z = lerp(z0, z1, t);
      if (nearRoad(x, z).d < 2.8) {
        prev = null;
        continue;
      }
      const width = 0.39 + 0.095 * Math.sin(run * 0.55) + r() * 0.19;
      const section = [-1, -0.15, 1].map((side): V3 => {
        const off = -(side + (r() - 0.5) * 0.35) * width;
        const u = x + off * (z1 - z0) / len, w = z - off * (x1 - x0) / len;
        return [u, ground(u, w) + 0.039, w];
      });
      if (prev && r() > 0.026) {
        const uv: [number, number, number, number] = [0, run * 0.68, 0.5, (run + 1) * 0.68];
        g.reset().quad(prev[0], prev[1], section[1], section[0], uv, dark, pale, pale, dark);
        g.quad(prev[1], prev[2], section[2], section[1], uv, pale, dark, dark, pale);
      }
      run++;
      prev = section;
    }
  }
}
