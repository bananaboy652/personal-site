// What the closed road and the airfield are both made with: the builders they
// write into, lamps that have a lamp to them, logs, posts and rope, and a
// sheet of snow that can be laid over the land and have tracks put on it.
import type { Group } from 'three';
import type { BakedLight, Builder, V3 } from '../../engine/builder';
import type { Engine } from '../../engine/engine';
import type { GlowBatch, Particles } from '../../engine/fx';
import type { RGB } from '../../engine/math';
import type { Solid } from '../../engine/solid';
import type { Textures } from '../../engine/textures';
import type { Hull, P3 } from './road';
import { at } from './terrain';
import type { LocalTextures } from './textures';

export interface FieldKit {
  /** walls with windows that glow, timber, stone, lying snow, painted things */
  lit: Builder;
  wood: Builder;
  stone: Builder;
  snow: Builder;
  bits: Builder;
  /** the road surfaces: the strip is one */
  road: Builder;
  hull: Hull;
  /** the land as it is drawn */
  ground(x: number, z: number): number;
  /** what it takes to make any of it move, shine or answer */
  engine: Engine;
  root: Group;
  tex: Textures;
  local: LocalTextures;
  glows: GlowBatch;
  puffs: Particles;
  solid: Solid;
  rand(): number;
}

/** A lamp as the level lights it: a glow hung at a place (see Afield.lamp). */
export interface FieldLamp {
  at: P3;
  color: RGB;
  size: number;
  flame: number;
}

export const SNOW: RGB = [1.02, 1.07, 1.18];
export const BANK: RGB = [0.8, 0.86, 1.0];
export const PACKED: RGB = [0.6, 0.65, 0.82];
export const TIMBER: RGB = [0.5, 0.36, 0.3];
export const BARK: RGB = [0.34, 0.25, 0.22];
export const IRON: RGB = [0.16, 0.16, 0.2];
export const WARM: RGB = [1.5, 0.9, 0.42];
/** where a pane of lit glass is in the house texture (the material lights it from inside) */
export const GLASS: [number, number, number, number] = [5.6 / 32, 12.2 / 32, 7.4 / 32, 14.8 / 32];

/** A flat face that is seen from the side `nx, ny, nz` points to, whichever way round its corners were given. */
export function faceQuad(b: Builder, pa: V3, pb: V3, pc: V3, pd: V3, toward: V3, uv: [number, number, number, number], ca: RGB, cb: RGB = ca, cc: RGB = ca, cd: RGB = ca) {
  const [ux, uy, uz] = [pc[0] - pb[0], pc[1] - pb[1], pc[2] - pb[2]];
  const [vx, vy, vz] = [pa[0] - pb[0], pa[1] - pb[1], pa[2] - pb[2]];
  const dot = (uy * vz - uz * vy) * toward[0] + (uz * vx - ux * vz) * toward[1] + (ux * vy - uy * vx) * toward[2];
  if (dot >= 0) b.quad(pa, pb, pc, pd, uv, ca, cb, cc, cd);
  else b.quad(pa, pd, pc, pb, uv, ca, cd, cc, cb);
}

/** A triangle that is seen from the side `toward` points to, whichever way round its corners were given. */
export function faceTri(b: Builder, pa: V3, pb: V3, pc: V3, toward: V3, ua: [number, number], ub: [number, number], uc: [number, number], ca: RGB, cb: RGB = ca, cc: RGB = ca) {
  const [ux, uy, uz] = [pc[0] - pb[0], pc[1] - pb[1], pc[2] - pb[2]];
  const [vx, vy, vz] = [pa[0] - pb[0], pa[1] - pb[1], pa[2] - pb[2]];
  const dot = (uy * vz - uz * vy) * toward[0] + (uz * vx - ux * vz) * toward[1] + (ux * vy - uy * vx) * toward[2];
  if (dot >= 0) b.tri(pa, pb, pc, ua, ub, uc, ca, cb, cc);
  else b.tri(pa, pc, pb, ua, uc, ub, ca, cc, cb);
}

export const mixc = (a: RGB, b: RGB, k: number): RGB => [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k];
export const mulc = (a: RGB, k: number): RGB => [a[0] * k, a[1] * k, a[2] * k];
export const sm = (a: number, b: number, v: number) => {
  const k = Math.min(Math.max((v - a) / (b - a), 0), 1);
  return k * k * (3 - 2 * k);
};

/** A point of the land, in road coordinates. */
export const onLand = (kit: FieldKit, t: number, n: number): P3 => {
  const [x, z] = at(t, n);
  return { x, y: kit.ground(x, z), z };
};

/** A quad that is seen from above, whichever way round its corners were given. */
export function upQuad(b: Builder, pa: V3, pb: V3, pc: V3, pd: V3, uv: [number, number, number, number], ca: RGB, cb: RGB = ca, cc: RGB = ca, cd: RGB = ca) {
  const ny = (pc[2] - pb[2]) * (pa[0] - pb[0]) - (pc[0] - pb[0]) * (pa[2] - pb[2]);
  if (ny >= 0) b.quad(pa, pb, pc, pd, uv, ca, cb, cc, cd);
  else b.quad(pa, pd, pc, pb, uv, ca, cd, cc, cb);
}

/** A box-section bar from one point to another: a rail, an arm, a length of rope. */
export function bar(b: Builder, p0: V3, p1: V3, w: number, color: RGB, colorTop: RGB = color) {
  const [dx, dy, dz] = [p1[0] - p0[0], p1[1] - p0[1], p1[2] - p0[2]];
  const len = Math.hypot(dx, dy, dz);
  if (len < 1e-4) return;
  b.reset().translate(p0[0], p0[1], p0[2]).rotateY(Math.atan2(dx, dz)).rotateX(Math.acos(Math.min(1, Math.max(-1, dy / len)))).box(w, len, w, color, colorTop);
}

/** A round timber from one point to another, r0 thick at the first and r1 at the second. */
export function log(b: Builder, p0: V3, p1: V3, r0: number, r1 = r0, color: RGB = BARK, colorEnd: RGB = [0.78, 0.66, 0.52], sides = 6) {
  const [dx, dy, dz] = [p1[0] - p0[0], p1[1] - p0[1], p1[2] - p0[2]];
  const len = Math.hypot(dx, dy, dz);
  if (len < 1e-4) return;
  b.reset().translate(p0[0], p0[1], p0[2]).rotateY(Math.atan2(dx, dz)).rotateX(Math.acos(Math.min(1, Math.max(-1, dy / len))));
  b.prism(r0, r1, len, sides, { color, colorTop: color, uRepeat: 1, vRepeat: Math.max(1, Math.round(len)) });
  // (sawn ends are pale)
  for (let i = 0; i < sides; i++) {
    const a0 = (i / sides) * Math.PI * 2, a1 = ((i + 1) / sides) * Math.PI * 2;
    b.tri([0, len, 0], [Math.cos(a1) * r1, len, Math.sin(a1) * r1], [Math.cos(a0) * r1, len, Math.sin(a0) * r1], [0.5, 0.5], [1, 0.5], [0.5, 1], colorEnd);
    b.tri([0, 0, 0], [Math.cos(a0) * r0, 0, Math.sin(a0) * r0], [Math.cos(a1) * r0, 0, Math.sin(a1) * r0], [0.5, 0.5], [1, 0.5], [0.5, 1], colorEnd);
  }
}

/** A rope hung between two points, sagging: a few straight lengths of it. */
export function rope(b: Builder, p0: V3, p1: V3, sag: number, w = 0.035, color: RGB = [0.5, 0.42, 0.32], parts = 4) {
  let prev = p0;
  for (let i = 1; i <= parts; i++) {
    const k = i / parts;
    const p: V3 = [p0[0] + (p1[0] - p0[0]) * k, p0[1] + (p1[1] - p0[1]) * k - sag * 4 * k * (1 - k), p0[2] + (p1[2] - p0[2]) * k];
    bar(b, prev, p, w, color);
    prev = p;
  }
}

/** A lantern: a little roof, four panes with a flame behind them, a foot. Its foot stands (or its ring
 *  hangs) at x, y, z; it is `s` times the usual size (about a hand and a half tall). The panes are lit
 *  glass, so it shines whatever the weather; a glow and the light it throws go with it. */
export function lantern(kit: FieldKit, lamps: FieldLamp[], lights: BakedLight[], x: number, y: number, z: number, o: { s?: number; glow?: number; range?: number; color?: RGB; light?: RGB; flame?: number; yaw?: number; snow?: boolean } = {}) {
  const { lit, bits, snow } = kit;
  const s = o.s ?? 1;
  const w = 0.075 * s;                                      // half the width of the glass
  const h = 0.2 * s;
  const base = (b: Builder) => b.reset().translate(x, y, z).rotateY(o.yaw ?? 0.4);
  base(bits).box(0.2 * s, 0.035 * s, 0.2 * s, IRON, [0.3, 0.3, 0.36]);
  // the glass: four panes, each a piece of lit window
  const y0 = 0.035 * s, y1 = y0 + h;
  const pane = (a: V3, b2: V3) => base(lit).quad(a, b2, [b2[0], y1, b2[2]], [a[0], y1, a[2]], GLASS);
  pane([-w, y0, w], [w, y0, w]);
  pane([w, y0, w], [w, y0, -w]);
  pane([w, y0, -w], [-w, y0, -w]);
  pane([-w, y0, -w], [-w, y0, w]);
  // its four corner bars, and the roof over it
  for (const [sx, sz] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) base(bits).translate(sx * w, y0, sz * w).box(0.022 * s, h, 0.022 * s, IRON);
  base(bits).translate(0, y1, 0).rotateY(Math.PI / 4).prism(0.16 * s, 0.03 * s, 0.085 * s, 4, { color: IRON, colorTop: [0.34, 0.34, 0.4] });
  base(bits).translate(0, y1 + 0.085 * s, 0).box(0.03 * s, 0.05 * s, 0.03 * s, IRON);
  if (o.snow !== false) base(snow).translate(0, y1 + 0.05 * s, 0).rotateY(Math.PI / 4).prism(0.1 * s, 0.03 * s, 0.05 * s, 4, { color: SNOW, capTop: true });
  const mid = y + y0 + h * 0.5;
  lamps.push({ at: { x, y: mid, z }, color: o.color ?? WARM, size: o.glow ?? 0.5, flame: o.flame ?? 0.3 });
  if (o.range !== 0) lights.push({ pos: [x, mid + 0.25, z], color: o.light ?? [1.3, 0.78, 0.36], range: o.range ?? 7 });
  return { x, y: mid, z };
}

/** A stake driven into the snow with an arm at the top and a lantern hung from it: the pilot's lamps.
 *  `p` is the ground at its foot, `toward` the way the arm points (radians about Y). */
export function lampStake(kit: FieldKit, lamps: FieldLamp[], lights: BakedLight[], p: P3, h: number, toward: number, o: { glow?: number; range?: number; s?: number } = {}) {
  const { wood, bits, snow } = kit;
  kit.hull.add(wood, () => wood.reset().translate(p.x, p.y - 0.45, p.z).prism(0.055, 0.04, h + 0.45, 5, { color: BARK, colorTop: TIMBER, vRepeat: 2 }), false);
  const [ax, az] = [Math.sin(toward), Math.cos(toward)];
  const top = p.y + h - 0.08;
  bar(wood, [p.x - ax * 0.06, top, p.z - az * 0.06], [p.x + ax * 0.34, top + 0.05, p.z + az * 0.34], 0.045, TIMBER);
  // a brace under the arm, a hook, and the lantern on it
  bar(wood, [p.x, top - 0.26, p.z], [p.x + ax * 0.24, top, p.z + az * 0.24], 0.03, TIMBER);
  const [lx, lz] = [p.x + ax * 0.3, p.z + az * 0.3];
  const s = o.s ?? 1;
  bar(bits, [lx, top - 0.02, lz], [lx, top - 0.02 - 0.09 * s, lz], 0.014, IRON);
  const ly = top - 0.11 * s - 0.37 * s;
  snow.reset().translate(p.x, p.y + h, p.z).prism(0.06, 0.03, 0.05, 5, { color: SNOW, capTop: true });
  return lantern(kit, lamps, lights, lx, ly, lz, { s, glow: o.glow ?? 0.45, range: o.range ?? 7.5, snow: false, yaw: toward });
}

/** A drum of fuel standing on its end, snow on its lid. */
export function drum(kit: FieldKit, x: number, y: number, z: number, col: RGB, solid = true) {
  const { bits, snow, hull } = kit;
  const make = () => {
    bits.reset().translate(x, y, z).prism(0.29, 0.29, 0.9, 8, { color: mulc(col, 0.6), colorTop: col, capTop: true });
    // (its two hoops)
    for (const hy of [0.28, 0.6]) bits.reset().translate(x, y + hy, z).prism(0.305, 0.305, 0.03, 8, { color: mulc(col, 0.5) });
  };
  if (solid) hull.add(bits, make, false);
  else make();
  snow.reset().translate(x, y + 0.9, z).prism(0.27, 0.2, 0.07, 6, { color: SNOW, capTop: true });
}

/** A sheet of snow laid on (or built up over) the land: a grid of points, drawn two triangles to the
 *  square. Tracks can be laid on it afterwards, since it can say how high it is anywhere. */
export class Sheet {
  constructor(readonly rows: number, readonly cols: number, readonly p: V3[]) {}

  static make(rows: number, cols: number, point: (r: number, c: number) => V3) {
    const p: V3[] = [];
    for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) p.push(point(r, c));
    return new Sheet(rows, cols, p);
  }

  get(r: number, c: number): V3 {
    return this.p[r * this.cols + c];
  }

  /** Where the drawn surface is at a place between its points (r and c need not be whole). */
  at(r: number, c: number): V3 {
    const i = Math.min(Math.max(Math.floor(r), 0), this.rows - 2);
    const j = Math.min(Math.max(Math.floor(c), 0), this.cols - 2);
    const fr = Math.min(Math.max(r - i, 0), 1);
    const fc = Math.min(Math.max(c - j, 0), 1);
    const a = this.get(i, j), b = this.get(i, j + 1), cc = this.get(i + 1, j + 1), d = this.get(i + 1, j);
    const out: V3 = [0, 0, 0];
    for (let k = 0; k < 3; k++) out[k] = fc >= fr ? a[k] + (b[k] - a[k]) * fc + (cc[k] - b[k]) * fr : a[k] + (d[k] - a[k]) * fr + (cc[k] - d[k]) * fc;
    return out;
  }

  /** `skip` leaves a square of it out (the one whose first corner is at r, c): for where something else lies in its place. */
  draw(b: Builder, color: (r: number, c: number) => RGB, uvScale = 0.25, skip?: (r: number, c: number) => boolean) {
    b.reset();
    for (let r = 0; r < this.rows - 1; r++) {
      for (let c = 0; c < this.cols - 1; c++) {
        if (skip?.(r, c)) continue;
        const pa = this.get(r, c), pb = this.get(r, c + 1), pc = this.get(r + 1, c + 1), pd = this.get(r + 1, c);
        upQuad(b, pa, pb, pc, pd, [c * uvScale, r * uvScale, (c + 1) * uvScale, (r + 1) * uvScale], color(r, c), color(r, c + 1), color(r + 1, c + 1), color(r + 1, c));
      }
    }
  }

  /** A mark lying on it: a quad a finger's breadth above, between two places on it, `w` wide. */
  mark(b: Builder, r0: number, c0: number, r1: number, c1: number, w: number, color: RGB, lift = 0.03) {
    const p = this.at(r0, c0), q = this.at(r1, c1);
    const len = Math.hypot(q[0] - p[0], q[2] - p[2]) || 1;
    const [sx, sz] = [(-(q[2] - p[2]) / len) * w * 0.5, ((q[0] - p[0]) / len) * w * 0.5];
    b.reset();
    upQuad(b, [p[0] - sx, p[1] + lift, p[2] - sz], [p[0] + sx, p[1] + lift, p[2] + sz], [q[0] + sx, q[1] + lift, q[2] + sz], [q[0] - sx, q[1] + lift, q[2] - sz], [0, 0, 0.2, len * 0.3], color);
  }
}
