// THE SWITCHBACK: WHAT THE TOWN, THE STATION AND THE TRAIN ARE MADE WITH
// A place to build in (a Frame: somewhere, turned some way), a set of materials
// (Mats), something that gathers what is built by material and hands it over as
// a few meshes with their lamp light worked in (Batch), and the small things
// every street has: a wall with doors and windows cut in it, lettering in the
// world's own type, a lantern, a lamp on a pole, somebody standing about.
//
// Nothing here is solid by being drawn. What can be stood on or walked into is
// said separately (Batch.col, Batch.fence), as plain undrawn shapes, so that a
// walker never snags on a moulding or a table leg.
import { finish } from '../../engine/approach';
import { type BufferGeometry, Mesh, type Object3D, type ShaderMaterial } from 'three';
import { type BakedLight, Builder } from '../../engine/builder';
import { CELL, COLS, ROWS, advance, cellXY, glyphSize, shift } from '../../engine/font';
import type { RGB } from '../../engine/math';
import { type Uniforms, psxMaterial } from '../../engine/shaders';
import type { Solid } from '../../engine/solid';
import type { Textures } from '../../engine/textures';
import type { P3 } from './road';
import type { LocalTextures } from './textures';

export type V = [number, number, number];

/** Somewhere to build: a spot in the world, turned about Y. Its own +x and +z are level. */
export class Frame {
  private c: number;
  private s: number;
  constructor(readonly x: number, readonly y: number, readonly z: number, readonly yaw: number) {
    this.c = Math.cos(yaw);
    this.s = Math.sin(yaw);
  }
  at(b: Builder) {
    return b.reset().translate(this.x, this.y, this.z).rotateY(this.yaw);
  }
  /** a point of it, in the world */
  pt(lx: number, ly: number, lz: number): P3 {
    return { x: this.x + lx * this.c + lz * this.s, y: this.y + ly, z: this.z - lx * this.s + lz * this.c };
  }
  /** a point of the world, in it: [x, z] */
  local(x: number, z: number): [number, number] {
    const dx = x - this.x;
    const dz = z - this.z;
    return [dx * this.c - dz * this.s, dx * this.s + dz * this.c];
  }
  /** the same, somewhere else */
  moved(dx: number, dy: number, dz: number) {
    return new Frame(this.x + dx, this.y + dy, this.z + dz, this.yaw);
  }
}

export const MATS = ['wood', 'enamel', 'siding', 'foot', 'boards', 'under', 'conc', 'snow', 'road', 'panel', 'mark', 'lacquer', 'cloth', 'house', 'paper', 'panes', 'shutter', 'glow', 'glass', 'text', 'vend'] as const;
export type MatName = (typeof MATS)[number];
export type Mats = Record<MatName, ShaderMaterial>;

/** One of each. `road` and `mark` are things laid on something else (a street on the snow, a line on a
 *  platform): they are drawn a hair nearer than they are, so that from a height or a long way off they
 *  do not flicker against what they lie on. */
export function makeMats(shared: Uniforms, tex: Textures, local: LocalTextures): Mats {
  const lit = (map: Textures['white'], o: Partial<Parameters<typeof psxMaterial>[1]> = {}) => psxMaterial(shared, { map, vertexColors: true, baked: true, ...o });
  const laid = (m: ShaderMaterial, units: number, factor = -1) => {
    m.polygonOffset = true;
    m.polygonOffsetFactor = factor;
    m.polygonOffsetUnits = units;
    return m;
  };
  return {
    wood: lit(tex.wood, { twoSided: true }),
    enamel: lit(local.enamel, { texFade: [40, 130] }),
    siding: lit(local.siding, { twoSided: true, texFade: [55, 160] }),
    foot: laid(psxMaterial(shared, { map: local.foot, lit: false, blend: 'alpha', alpha: 0.62, twoSided: true }), -8),
    // (boards laid on something: a floor on its slab. And boards that lie under something: a roof's, under its snow.)
    boards: laid(lit(tex.wood, { twoSided: true }), -6),
    under: laid(lit(tex.wood, { twoSided: true }), 6, 1),
    conc: lit(local.concrete, { texFade: [140, 420] }),
    snow: lit(local.snow, { texFade: [60, 240] }),
    road: laid(lit(local.snow, { roadShade: true, texFade: [80, 300] }), -6),
    panel: lit(local.panel),
    mark: laid(lit(local.panel), -10),
    lacquer: lit(local.lacquer),
    cloth: lit(local.cloth),
    house: lit(local.house, { emissive: [1.2, 0.8, 0.4] }),
    paper: lit(local.shoji, { emissive: [0.71, 0.63, 0.48] }),
    panes: lit(local.panes, { emissive: [0.68, 0.62, 0.51] }),
    shutter: lit(local.shutter),
    glow: psxMaterial(shared, { map: tex.white, lit: false, vertexColors: true }),
    glass: psxMaterial(shared, { map: tex.white, lit: false, vertexColors: true, blend: 'alpha', alpha: 0.2, twoSided: true }),
    text: laid(lit(local.font, { cut: true, twoSided: true }), -14),
    vend: psxMaterial(shared, { map: local.vending, lit: false }),
  };
}

/** Turn a set of materials' lamps up or down together: what they glow with, and the lamp light worked into them. */
export function dim(mats: Mats, k: number) {
  for (const name of MATS) {
    const u = mats[name].uniforms;
    if (name === 'glow' || name === 'vend') u.uTint.value.setScalar(k);
    else u.uBaked.value = k;
  }
  mats.paper.uniforms.uEmissive.value.set(0.71 * k, 0.63 * k, 0.48 * k);
  mats.panes.uniforms.uEmissive.value.set(0.68 * k, 0.62 * k, 0.51 * k);
}

/** What is being built, kept by what it is made of. */
export class Batch {
  private b = new Map<MatName, Builder>();
  /** floors and walls that nobody sees; and walls only (a fence, the side of a seat, a rail) */
  readonly col = new Builder();
  readonly fence = new Builder();
  /** the lamps that light it */
  readonly lights: BakedLight[] = [];

  constructor(private mats: Mats) {}

  on(name: MatName) {
    let b = this.b.get(name);
    if (!b) this.b.set(name, (b = new Builder()));
    return b;
  }

  light(p: P3, color: RGB, range: number) {
    this.lights.push({ pos: [p.x, p.y, p.z], color, range });
  }

  /** Make the meshes (their lamp light worked in) and hang them on `parent`; hand what is solid to
   *  `solid`. `place` puts each where it belongs, for things built in a space of their own. */
  finish(parent: Object3D, solid?: Solid | null, place?: (m: Mesh) => void): Mesh[] {
    return finish(this.layers(parent, solid, place));
  }

  *layers(parent: Object3D, solid?: Solid | null, place?: (m: Mesh) => void) {
    const out: Mesh[] = [];
    for (const [name, b] of this.b) {
      if (!b.triangles) continue;
      yield;
      const mat = this.mats[name];
      if (mat.defines && 'BAKED' in mat.defines) b.bake(this.lights);
      const m = new Mesh(b.build(), mat);
      if (name === 'glass') m.renderOrder = 12;
      place?.(m);
      parent.add(m);
      out.push(m);
    }
    if (solid) this.solidify(solid, place);
    return out;
  }

  /** The shapes alone, by what they are made of (lamp light worked in): for something drawn many times over. */
  shapes(): [MatName, BufferGeometry][] {
    const out: [MatName, BufferGeometry][] = [];
    this.b.forEach((b, name) => {
      if (!b.triangles) return;
      if (this.mats[name].defines && 'BAKED' in this.mats[name].defines) b.bake(this.lights);
      out.push([name, b.build()]);
    });
    return out;
  }

  material(name: MatName) {
    return this.mats[name];
  }

  /** Only what is solid in it (for a second copy of something that stands in two places). */
  solidify(solid: Solid, place?: (m: Mesh) => void) {
    for (const [b, o] of [[this.col, {}], [this.fence, { floor: false }]] as const) {
      if (!b.triangles) continue;
      const m = new Mesh(b.build());
      place?.(m);
      solid.add(m, o);
    }
  }
}

/* ---- walls ---- */

export interface Face {
  b: Builder;
  c: RGB;
  top?: RGB;
  /** texture repeats per metre */
  uv?: number;
}

/** A wall with holes in it, standing where the builders have been put: it runs along x from x0 to x1,
 *  from y0 up to y1, `thick` through, its outside toward +z. `holes` are [x0, x1, y0, y1], none
 *  overlapping. `out` and `inn` are its two faces; the reveals of the holes are the inside's. */
export function wall(place: (b: Builder) => Builder, x0: number, x1: number, y0: number, y1: number, thick: number, holes: [number, number, number, number][], out: Face, inn: Face) {
  const hs = holes.slice().sort((a, b) => a[0] - b[0]);
  const z = thick / 2;
  const piece = (ax: number, bx: number, ay: number, by: number) => {
    if (bx - ax < 1e-4 || by - ay < 1e-4) return;
    const fo = out.uv ?? 0.5;
    const fi = inn.uv ?? 0.5;
    const tone = (f: Face, y: number): RGB => {
      const t = f.top ?? f.c;
      const k = (y - y0) / (y1 - y0);
      return [f.c[0] + (t[0] - f.c[0]) * k, f.c[1] + (t[1] - f.c[1]) * k, f.c[2] + (t[2] - f.c[2]) * k];
    };
    place(out.b).quad([ax, ay, z], [bx, ay, z], [bx, by, z], [ax, by, z], [ax * fo, ay * fo, bx * fo, by * fo], tone(out, ay), tone(out, ay), tone(out, by), tone(out, by));
    place(inn.b).quad([bx, ay, -z], [ax, ay, -z], [ax, by, -z], [bx, by, -z], [bx * fi, ay * fi, ax * fi, by * fi], tone(inn, ay), tone(inn, ay), tone(inn, by), tone(inn, by));
  };
  let x = x0;
  for (const [hx0, hx1, hy0, hy1] of hs) {
    piece(x, hx0, y0, y1);
    piece(hx0, hx1, y0, hy0);
    piece(hx0, hx1, hy1, y1);
    // the reveals: sides, sill (if it has one) and head
    const b = place(inn.b);
    const c = inn.c;
    b.quad([hx0, hy0, z], [hx0, hy0, -z], [hx0, hy1, -z], [hx0, hy1, z], [0, 0, 0.2, 1], c);
    b.quad([hx1, hy0, -z], [hx1, hy0, z], [hx1, hy1, z], [hx1, hy1, -z], [0, 0, 0.2, 1], c);
    b.quad([hx0, hy1, z], [hx0, hy1, -z], [hx1, hy1, -z], [hx1, hy1, z], [0, 0, 1, 0.2], c);
    if (hy0 > y0 + 1e-3) b.quad([hx0, hy0, -z], [hx0, hy0, z], [hx1, hy0, z], [hx1, hy0, -z], [0, 0, 1, 0.2], c);
    x = hx1;
  }
  piece(x, x1, y0, y1);
}

/** What of such a wall is in a walker's way: everything but the holes that reach its foot (the doors).
 *  `place` puts the builder that holds what is solid (a Batch's `fence`) where the wall stands. */
export function wallSolid(place: () => Builder, x0: number, x1: number, y0: number, thick: number, holes: [number, number, number, number][], high = 2.3) {
  let x = x0;
  const run = (ax: number, bx: number) => {
    if (bx - ax > 0.02) place().translate((ax + bx) / 2, y0, 0).box(bx - ax, high, thick);
  };
  for (const [hx0, hx1, hy0] of holes.slice().sort((a, b) => a[0] - b[0])) {
    if (hy0 > y0 + 0.05) continue;
    run(x, hx0);
    x = hx1;
  }
  run(x, x1);
}

/* ---- lettering ---- */

const AW = COLS * CELL;
const AH = ROWS * CELL;

/** Lettering in the world's own type, where the builder has been put: in its XY plane, facing +z, its
 *  foot on y = 0, `height` tall. `align`: 0 centred on x = 0, -1 beginning there, 1 ending there. Returns its width. */
export function write(b: Builder, text: string, height: number, color: RGB, align = 0) {
  const px = height / 7;
  const str = text.toUpperCase();
  let w = 0;
  for (const ch of str) w += advance(ch);
  w = (w - 1) * px;
  let x = align === 0 ? -w / 2 : align > 0 ? -w : 0;
  for (const ch of str) {
    if (ch !== ' ') {
      const [gx, gy] = cellXY(ch);
      const [gw, gh] = glyphSize(ch);
      const a = x - shift(ch) * px;
      b.quad([a, 0, 0], [a + gw * px, 0, 0], [a + gw * px, gh * px, 0], [a, gh * px, 0], [gx / AW, (gy + gh) / AH, (gx + gw) / AW, gy / AH], color);
    }
    x += advance(ch) * px;
  }
  return w;
}

/* ---- lamps ---- */

export const IRON: RGB = [0.24, 0.25, 0.3];
export const BRASS: RGB = [1.25, 0.95, 0.45];
export const WARM: RGB = [1.5, 0.9, 0.42];

/** A lantern: four lit panes in an iron frame under a cap. Built where `place` puts it (its foot),
 *  `s` high. The light is the panes themselves: whoever hangs it says what it throws. */
export function lantern(k: Batch, place: (b: Builder) => Builder, s = 0.42, c: RGB = [2.1, 1.5, 0.8]) {
  const dimmer: RGB = [c[0] * 0.72, c[1] * 0.72, c[2] * 0.72];
  place(k.on('panel')).prism(s * 0.22, s * 0.3, s * 0.14, 4, { color: IRON, twist: 0.5, capBottom: true });
  place(k.on('glow')).translate(0, s * 0.14, 0).prism(s * 0.3, s * 0.36, s * 0.56, 4, { color: dimmer, colorTop: c, twist: 0.5 });
  place(k.on('panel')).translate(0, s * 0.7, 0).prism(s * 0.52, s * 0.1, s * 0.3, 4, { color: IRON, colorTop: [0.4, 0.42, 0.5], twist: 0.5, capBottom: true });
}

/** A lamp that hangs: a cord, an enamelled shade, and the bulb showing under it. Built where `place`
 *  puts it: the origin is where the cord is fixed, and it hangs `drop` below that. */
export function pendant(k: Batch, place: (b: Builder) => Builder, drop = 0.6, shade: RGB = [0.2, 0.34, 0.3], c: RGB = [2.2, 1.7, 1.0], r = 0.26) {
  place(k.on('panel')).translate(0, -drop, 0).box(0.02, drop, 0.02, IRON);
  place(k.on('panel')).translate(0, -drop - 0.16, 0).prism(r, 0.05, 0.16, 8, { color: shade, colorTop: [shade[0] * 1.5, shade[1] * 1.5, shade[2] * 1.5] });
  // (the white inside of the shade, which is what is seen from below, and the bulb)
  place(k.on('glow')).translate(0, -drop - 0.15, 0).prism(r * 0.94, r * 0.94, 0.01, 8, { color: [c[0] * 0.55, c[1] * 0.55, c[2] * 0.55], capBottom: true });
  place(k.on('glow')).translate(0, -drop - 0.215, 0).prism(0.045, 0.06, 0.07, 5, { color: c, capBottom: true });
}

/** A wooden pole with the wires on it and a lantern on a bracket: a street lamp. `yaw` is the way the
 *  bracket points. Returns where the light is, and the top of the pole for the wires. */
export function poleLamp(k: Batch, x: number, y: number, z: number, yaw: number, height = 4.7, reach = 1.1): { lamp: P3; top: P3 } {
  const at = (b: Builder) => b.reset().translate(x, y, z).rotateY(yaw);
  const tall = height + 1.9;
  at(k.on('wood')).translate(0, -0.4, 0).prism(0.13, 0.09, tall + 0.4, 6, { color: [0.55, 0.5, 0.5], colorTop: [0.8, 0.75, 0.75], uRepeat: 1, vRepeat: 5 });
  at(k.on('wood')).translate(0, tall - 0.5, 0).box(1.5, 0.09, 0.09, [0.6, 0.55, 0.55]);
  for (const sx of [-0.62, 0.62]) at(k.on('panel')).translate(sx, tall - 0.41, 0).box(0.06, 0.12, 0.06, [0.9, 0.9, 0.95]);
  // the bracket: an arm, a stay under it, and the lantern hung from its end
  at(k.on('panel')).translate(0, height + 0.42, reach / 2).box(0.05, 0.05, reach, IRON);
  at(k.on('panel')).translate(0, height + 0.02, 0.06).rotateX(-0.82).box(0.035, 0.035, reach * 0.62, IRON);
  lantern(k, (b) => at(b).translate(0, height - 0.02, reach), 0.44);
  at(k.on('snow')).translate(0, height + 0.3, reach).box(0.3, 0.07, 0.3, [1.02, 1.07, 1.18]);
  const s = Math.sin(yaw);
  const c = Math.cos(yaw);
  return { lamp: { x: x + s * reach, y: y + height + 0.16, z: z + c * reach }, top: { x, y: y + tall - 0.35, z } };
}

/** Wires from pole top to pole top, hanging a little. */
export function wires(k: Batch, a: P3, b: P3) {
  const len = Math.hypot(b.x - a.x, b.z - a.z);
  if (len < 2 || len > 70) return;
  const yaw = Math.atan2(b.x - a.x, b.z - a.z);
  const sag = len * 0.035;
  const N = 4;
  for (const side of [-0.62, 0.62]) {
    for (let i = 0; i < N; i++) {
      const [k0, k1] = [i / N, (i + 1) / N];
      const y0 = a.y + (b.y - a.y) * k0 - sag * 4 * k0 * (1 - k0);
      const y1 = a.y + (b.y - a.y) * k1 - sag * 4 * k1 * (1 - k1);
      const seg = len / N;
      k.on('panel').reset().translate(a.x + (b.x - a.x) * k0, y0, a.z + (b.z - a.z) * k0).rotateY(yaw).translate(side, 0, 0).rotateX(-Math.atan2(y1 - y0, seg)).translate(0, 0, Math.hypot(seg, y1 - y0) / 2).box(0.025, 0.025, Math.hypot(seg, y1 - y0), [0.12, 0.13, 0.16]);
    }
  }
}

/* ---- people ---- */

export interface Garb {
  coat: RGB;
  legs: RGB;
  skin?: RGB;
  hair?: RGB;
  /** a cap, with a peak if it is a railwayman's; or a woollen hat */
  cap?: RGB;
  peak?: boolean;
  wool?: RGB;
  scarf?: RGB;
  /** buttons and a band round the cap */
  trim?: RGB;
  /** 1 is a grown man of middling height */
  size?: number;
}

/** Somebody standing about in a long winter coat, hands at their sides: where `place` puts them, feet
 *  on the origin, facing +z. Made of the same few tapered shapes as everything else here. */
export function person(k: Batch, place: (b: Builder) => Builder, g: Garb) {
  const s = g.size ?? 1;
  const at = (name: MatName) => place(k.on(name)).scale(s);
  const skin = g.skin ?? [1.25, 0.98, 0.82];
  const hair = g.hair ?? [0.22, 0.17, 0.15];
  const dark = (c: RGB, f = 0.7): RGB => [c[0] * f, c[1] * f, c[2] * f];
  for (const sx of [-0.095, 0.095]) {
    at('cloth').translate(sx, 0.08, 0).prism(0.075, 0.095, 0.5, 6, { color: dark(g.legs), colorTop: g.legs });
    at('panel').translate(sx, 0, 0.035).box(0.13, 0.1, 0.27, [0.12, 0.11, 0.12], [0.2, 0.19, 0.2]);
  }
  // the coat: its skirt, the chest, the shoulders; a row of buttons; arms in its sleeves
  at('cloth').translate(0, 0.46, 0).scale(1, 1, 0.74).prism(0.27, 0.215, 0.5, 8, { color: dark(g.coat), colorTop: g.coat });
  at('cloth').translate(0, 0.96, 0).scale(1, 1, 0.72).prism(0.215, 0.245, 0.4, 8, { color: g.coat, colorTop: g.coat });
  at('cloth').translate(0, 1.36, 0).scale(1, 1, 0.72).prism(0.245, 0.1, 0.09, 8, { color: g.coat, colorTop: dark(g.coat, 0.9), capTop: true });
  if (g.trim) for (let i = 0; i < 4; i++) at('glow').translate(0.035, 0.74 + i * 0.16, 0.185 - i * 0.004).box(0.028, 0.028, 0.012, dark(g.trim, 0.55));
  for (const sx of [-1, 1]) {
    at('cloth').translate(sx * 0.255, 1.38, 0).rotateZ(sx * 0.1).translate(0, -0.56, 0).prism(0.052, 0.07, 0.56, 6, { color: dark(g.coat, 0.85), colorTop: g.coat });
    at('panel').translate(sx * 0.31, 0.74, 0).box(0.07, 0.1, 0.085, dark(skin, 0.8), skin);
  }
  if (g.scarf) {
    at('cloth').translate(0, 1.4, 0).prism(0.115, 0.105, 0.1, 8, { color: g.scarf, colorTop: g.scarf });
    at('cloth').translate(0.08, 1.08, 0.165).box(0.085, 0.36, 0.03, dark(g.scarf, 0.85), g.scarf);
  } else at('panel').translate(0, 1.42, 0).prism(0.06, 0.055, 0.08, 6, { color: dark(skin, 0.8), colorTop: skin });
  // the head: a face, with eyes; hair behind it and over it; something on it
  at('panel').translate(0, 1.49, 0).prism(0.088, 0.108, 0.1, 8, { color: dark(skin, 0.86), colorTop: skin });
  at('panel').translate(0, 1.59, 0).prism(0.108, 0.1, 0.11, 8, { color: skin, colorTop: skin, capTop: true });
  for (const sx of [-0.042, 0.042]) at('glow').translate(sx, 1.6, 0.1).box(0.022, 0.03, 0.012, [0.03, 0.03, 0.04]);
  at('panel').translate(0, 1.55, -0.022).scale(1, 1, 0.9).prism(0.112, 0.116, 0.16, 8, { color: dark(hair), colorTop: hair, twist: 0.5 });
  if (g.cap) {
    at('cloth').translate(0, 1.69, 0).prism(0.118, 0.128, 0.075, 8, { color: dark(g.cap), colorTop: g.cap, capTop: true });
    if (g.trim) at('glow').translate(0, 1.692, 0).prism(0.121, 0.121, 0.02, 8, { color: dark(g.trim, 0.5) });
    if (g.peak) at('panel').translate(0, 1.69, 0.13).box(0.17, 0.014, 0.1, [0.08, 0.08, 0.1]);
  } else if (g.wool) {
    at('cloth').translate(0, 1.66, 0).prism(0.118, 0.07, 0.13, 8, { color: g.wool, colorTop: dark(g.wool, 1.2), capTop: true });
    at('cloth').translate(0, 1.79, 0).prism(0.035, 0.03, 0.04, 5, { color: [1.05, 1.05, 1.1], capTop: true });
  } else at('panel').translate(0, 1.69, 0).prism(0.112, 0.06, 0.05, 8, { color: hair, capTop: true });
}
