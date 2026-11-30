// What the low country is made with (the plan of the place itself is at the
// top of low.ts): the ground as it goes on past the end of the hill's own mesh,
// one material for each kind of stuff, a pool of glows that can be handed back,
// and a Site: one place being built, in its own frame, with its lamps' light
// worked out on it once (Builder.bake), so that any number of lamps can shine
// at once where the engine has only four moving lights to lend.
import { Group, Mesh, type ShaderMaterial, Vector3 } from 'three';
import { type BakedLight, Builder, type V3 } from '../../engine/builder';
import type { Engine, Interactable } from '../../engine/engine';
import { GlowBatch, Particles } from '../../engine/fx';
import { type RGB, clamp } from '../../engine/math';
import { type PsxOptions, psxMaterial } from '../../engine/shaders';
import type { Solid } from '../../engine/solid';
import type { Textures } from '../../engine/textures';
import { type Ground, type Land, cover, natural } from './land';
import { type LowTextures, lowTextures } from './lowtex';
import type { RelayTextures } from './textures';

/** the level of the plain the hill stands on */
export const PLAIN = -118;
/** how far apart the lines of the ground are drawn, past the end of the hill's own */
const TILE = 600;

export const SODIUM: RGB = [1.0, 0.56, 0.2];
export const TUBE: RGB = [0.7, 0.88, 1.0];
export const KIOSK: RGB = [0.85, 1.0, 0.9];
export const TUNGSTEN: RGB = [1.0, 0.72, 0.42];
/** the red of the lamps on the masts */
export const RED_LAMP: RGB = [2.1, 0.16, 0.11];

export type Mat = 'paint' | 'conc' | 'wood' | 'gravel' | 'felt' | 'grate' | 'sign' | 'brick' | 'ground' | 'glow' | 'tar' | 'road' | 'lattice';
/** what gets in the way and can be stood on */
const HARD: Mat[] = ['paint', 'conc', 'wood', 'gravel', 'grate', 'brick', 'tar', 'road'];

/** a lamp the engine's moving lights are lent to while it is among the nearest (index.ts: lowLamps) */
export interface DynLamp {
  p: V3;
  range: number;
  col: RGB;
  on: () => number;
}

/** a light seen as a glow: where, how bright just now (0 out, 1 lit), and the sprites that draw it */
export interface Glow {
  p: V3;
  k: number;
  s: { id: number; col: RGB }[];
}

/** a piece of wall that is only sometimes there (a barrier that lifts, a door that swings) */
export interface Seg {
  ax: number;
  az: number;
  bx: number;
  bz: number;
  y0: number;
  y1: number;
  on: boolean;
}

/** What the place knows, each frame, about whoever is in it. */
export interface Sense {
  time: number;
  /** the eye */
  eye: Vector3;
  /** which way it looks, on the level (a unit vector) */
  fx: number;
  fz: number;
  /** their feet (or the middle of what they are driving) */
  who: { x: number; y: number; z: number };
  /** seconds they have stood where they are */
  still: number;
  /** when the station's horn last sounded, on the same clock as `time` (long ago, if it has not) */
  horn: number;
  /** 0 above the cloud .. 1 under it */
  under: number;
  /** how far the grey lets anything be seen just now, metres */
  vis: number;
  /** Would a thing this big at this spot be in the picture? (Whether the grey hides it is another matter.) */
  seen(x: number, y: number, z: number, r?: number): boolean;
}

/** What the level lends. */
export interface LowCtx {
  engine: Engine;
  root: Group;
  rt: RelayTextures;
  tex: Textures;
  solid: Solid;
  land: Land;
  /** the level's own list of things that can be used: added to and taken from in place */
  things: Interactable[];
  /** the level's lamps under the cloud: the nearest few get the engine's moving lights */
  lamps: DynLamp[];
  /** take hold of a ladder at a height (index.ts: mount) */
  mount(l: LowLadder, y: number): void;
  /** where somebody who is fetched is set down, and which way they face */
  home: [number, number, number, number];
  /** they have been set down */
  arrived(): void;
  /** the far hills' own material, which cuts through haze more than it should from underneath */
  hills?: ShaderMaterial;
  /** the hill's own mesh, as it is drawn (see low.ts: underfoot) */
  terrain?: Mesh;
}

/** A ladder, as index.ts climbs them. */
export interface LowLadder {
  x: number;
  z: number;
  y0: number;
  y1: number;
  face: number;
  stops: { y: number; off: [number, number][] }[];
}

/** A fixed number of glows, any of which can be handed back and used again. */
export class GlowPool {
  readonly batch: GlowBatch;
  private free: number[] = [];

  constructor(engine: Engine, n: number) {
    this.batch = new GlowBatch(engine.shared, n);
    for (let i = 0; i < n; i++) {
      this.batch.add(0, -1e5, 0, 0.01, [0, 0, 0]);
      this.free.push(n - 1 - i);
    }
  }
  take(x: number, y: number, z: number, size: number): number {
    const i = this.free.pop();
    if (i === undefined) return -1;
    this.batch.setPos(i, x, y, z);
    this.batch.setSize(i, size);
    this.batch.setColor(i, 0, 0, 0);
    return i;
  }
  drop(i: number) {
    if (i < 0) return;
    this.batch.setColor(i, 0, 0, 0);
    this.batch.setPos(i, 0, -1e5, 0);
    this.free.push(i);
  }
  color(i: number, r: number, g: number, b: number) {
    if (i >= 0) this.batch.setColor(i, r, g, b);
  }
  pos(i: number, x: number, y: number, z: number) {
    if (i >= 0) this.batch.setPos(i, x, y, z);
  }
  size(i: number, s: number) {
    if (i >= 0) this.batch.setSize(i, s);
  }
}

export class Kit {
  readonly tx: LowTextures;
  readonly mats: Record<Mat, ShaderMaterial>;
  private recipes: Record<Mat, PsxOptions>;
  readonly glows: GlowPool;
  /** mist, steam, grit: pale soft points */
  readonly mist: Particles;
  readonly sense: Sense;
  /** Ask the grey to close for a breath (0..1 how hard). Whoever keeps the air (low.ts) answers: `closed` is how far in it is. */
  closing = 0;
  closed = 0;
  /** how hard the ground is shaking under whoever is there, 0..1: a place says so each frame it is */
  shake = 0;
  /** places that have already been made solid once (what is solid stays solid: see solid.ts) */
  readonly made = new Set<string>();
  private vcol = new Map<number, RGB>();

  constructor(readonly c: LowCtx, sense: Sense) {
    this.sense = sense;
    const e = c.engine;
    this.tx = lowTextures();
    const base = (map: PsxOptions['map'], o: Partial<PsxOptions> = {}): PsxOptions => ({ map, vertexColors: true, baked: true, texFade: [60, 200], ...o });
    this.recipes = {
      paint: base(c.rt.paint),
      conc: base(c.rt.concrete, { texFade: [70, 220] }),
      wood: base(c.tex.wood),
      gravel: base(c.rt.gravel, { texFade: [70, 240] }),
      felt: base(c.rt.felt),
      grate: { map: c.rt.grate, vertexColors: true, baked: true, cut: true, twoSided: true },
      sign: { map: this.tx.signs, vertexColors: true, baked: true, cut: true, twoSided: true },
      brick: base(this.tx.brick),
      ground: base(c.tex.ground, { texFade: [60, 240] }),
      glow: { map: c.tex.white, vertexColors: true, lit: false },
      tar: base(c.rt.tarmac, { texFade: [70, 220] }),
      road: base(this.tx.road, { texFade: [90, 260] }),
      lattice: { map: c.rt.latticeFar, vertexColors: true, baked: true, cut: true, twoSided: true },
    };
    this.mats = Object.fromEntries((Object.keys(this.recipes) as Mat[]).map((m) => [m, this.own(m)])) as Record<Mat, ShaderMaterial>;
    this.glows = new GlowPool(e, 220);
    this.glows.batch.mesh.renderOrder = 21;
    c.root.add(this.glows.batch.mesh);
    this.mist = new Particles(e.shared, 220, 'alpha', 18, 1);
    this.mist.points.renderOrder = 22;
    c.root.add(this.mist.points);
  }

  /** A material of its own for something whose light or colour changes by itself. Whoever asks for it disposes of it. */
  own(m: Mat): ShaderMaterial {
    const mat = psxMaterial(this.c.engine.shared, this.recipes[m]);
    if (m === 'ground') {
      // (a lit patch of ground is laid on ground that is already drawn: it is the one that shows)
      mat.polygonOffset = true;
      mat.polygonOffsetFactor = -2;
      mat.polygonOffsetUnits = -4;
    }
    return mat;
  }

  /* ---- the ground, on and on ------------------------------------------------
     The hill's mesh (land.ts) stops some three and a half kilometres out. Its lines are carried on past
     that at a fixed spacing; every crossing of them outside the mesh is at the level of the plain, and
     the crossings on its edge keep the height and colour the mesh has there. So the first band outside
     slopes from the edge of the mesh to the plain, and nothing shows where one ends and the other starts. */

  /** which of a list of lines (carried on both ways) a value lies just past */
  cell(list: number[], v: number): number {
    const n = list.length;
    if (v < list[0]) return Math.floor((v - list[0]) / TILE);
    if (v >= list[n - 1]) return n - 1 + Math.floor((v - list[n - 1]) / TILE);
    let lo = 0;
    let hi = n - 2;
    while (lo < hi) {
      const mid = (lo + hi + 1) >> 1;
      if (list[mid] <= v) lo = mid;
      else hi = mid - 1;
    }
    return lo;
  }
  /** where line i of a list is */
  line(list: number[], i: number): number {
    const n = list.length;
    return i < 0 ? list[0] + i * TILE : i >= n ? list[n - 1] + (i - n + 1) * TILE : list[i];
  }
  /** is crossing (i, j) one of the hill's own */
  private own2(i: number, j: number) {
    const { xs, zs } = this.c.land;
    return i >= 0 && i < xs.length && j >= 0 && j < zs.length;
  }
  /** the height at a crossing */
  vh(i: number, j: number): number {
    const { xs, zs } = this.c.land;
    return this.own2(i, j) ? this.c.land.ground(xs[i], zs[j]) : PLAIN;
  }
  /** the colour at a crossing: the hill's own sum (land.ts: geometry) where it is the hill's, plain cover past it */
  vc(i: number, j: number): RGB {
    const key = (i + 4096) * 16384 + (j + 4096);
    const hit = this.vcol.get(key);
    if (hit) return hit;
    const { xs, zs } = this.c.land;
    const x = this.line(xs, i), z = this.line(zs, j);
    let c: RGB;
    if (this.own2(i, j)) {
      const il = Math.max(0, i - 1), ir = Math.min(xs.length - 1, i + 1), jd = Math.max(0, j - 1), ju = Math.min(zs.length - 1, j + 1);
      const sx = (this.vh(ir, j) - this.vh(il, j)) / (xs[ir] - xs[il]);
      const sz = (this.vh(i, ju) - this.vh(i, jd)) / (zs[ju] - zs[jd]);
      const k = cover(x, z, Math.hypot(sx, sz));
      const lit = 0.86 + 0.28 * clamp((this.vh(i, j) - natural(x + 7, z + 7) * 0.5 - natural(x - 7, z - 7) * 0.5) * 0.25 + 0.5);
      c = [k[0] * lit, k[1] * lit, k[2] * lit];
    } else c = cover(x, z, 0);
    if (this.vcol.size > 8000) this.vcol.clear();
    this.vcol.set(key, c);
    return c;
  }

  /** Height of the ground at (x, z): the hill's mesh where there is one, the plain everywhere else. */
  ground(x: number, z: number): number {
    const { xs, zs } = this.c.land;
    if (x >= xs[0] && x <= xs[xs.length - 1] && z >= zs[0] && z <= zs[zs.length - 1]) return this.c.land.ground(x, z);
    const i = this.cell(xs, x), j = this.cell(zs, z);
    const x0 = this.line(xs, i), z0 = this.line(zs, j);
    const u = (x - x0) / (this.line(xs, i + 1) - x0), v = (z - z0) / (this.line(zs, j + 1) - z0);
    const a = this.vh(i, j), b = this.vh(i + 1, j), cc = this.vh(i + 1, j + 1), d = this.vh(i, j + 1);
    return u >= v ? a + (b - a) * u + (cc - b) * v : a + (cc - d) * u + (d - a) * v;
  }

  /** The colour the ground is drawn at (x, z), so that something laid on it can be the same. */
  tint(x: number, z: number): RGB {
    const { xs, zs } = this.c.land;
    const i = this.cell(xs, x), j = this.cell(zs, z);
    const x0 = this.line(xs, i), z0 = this.line(zs, j);
    const u = clamp((x - x0) / (this.line(xs, i + 1) - x0)), v = clamp((z - z0) / (this.line(zs, j + 1) - z0));
    const a = this.vc(i, j), b = this.vc(i + 1, j), cc = this.vc(i + 1, j + 1), d = this.vc(i, j + 1);
    const at = (n: number) => (u >= v ? a[n] + (b[n] - a[n]) * u + (cc[n] - b[n]) * v : a[n] + (cc[n] - d[n]) * u + (d[n] - a[n]) * v);
    return [at(0), at(1), at(2)];
  }

  dispose() {
    for (const m of Object.values(this.mats)) m.dispose();
    for (const t of Object.values(this.tx)) t.dispose();
    this.glows.batch.mesh.geometry.dispose();
    (this.glows.batch.mesh.material as ShaderMaterial).dispose();
    this.mist.points.geometry.dispose();
    (this.mist.points.material as ShaderMaterial).dispose();
  }
}

/** Part of a place that keeps its own light or colour (a lamp that goes out, and what it lit) or that
 *  turns (a door). Given a pivot, it is something that turns: its shape is then described round that
 *  point, in the place's own directions. */
export class Part {
  readonly group = new Group();
  /** lamps that light it and nothing else of the place (none: the place's own) */
  readonly lights: BakedLight[] = [];
  private b: Partial<Record<Mat, Builder>> = {};
  private mats: ShaderMaterial[] = [];
  private shiny: ShaderMaterial | null = null;

  constructor(private site: Site, private pivot: V3 | null) {
    if (pivot) {
      const w = site.p(pivot[0], pivot[1], pivot[2]);
      this.group.position.set(w[0], w[1], w[2]);
      this.group.rotation.y = site.yaw;
    }
    site.group.add(this.group);
  }

  at(m: Mat, lx = 0, ly = 0, lz = 0, rot = 0): Builder {
    const b = (this.b[m] ??= new Builder());
    return this.pivot ? b.reset().translate(lx, ly, lz).rotateY(rot) : this.site.frame(b, lx, ly, lz, rot);
  }
  /** a builder with nothing done to it: for shapes given in the world's own space */
  raw(m: Mat): Builder {
    return (this.b[m] ??= new Builder()).reset();
  }
  /** how much of its lamps' light is on it: 0 out .. 1 lit */
  set baked(k: number) {
    for (const m of this.mats) m.uniforms.uBaked.value = k;
  }
  /** the colour of whatever of it shines by itself */
  shine(r: number, g: number, b: number) {
    this.shiny?.uniforms.uTint.value.set(r, g, b);
  }
  /** turned this far (radians) from how it was built */
  turn(a: number) {
    this.group.rotation.y = this.site.yaw + a;
  }

  finish(first: boolean) {
    const kit = this.site.kit;
    let lights = this.lights.length ? this.lights : this.site.lights;
    if (this.pivot) {
      // (its shape is in its own space: bring the lamps into that)
      const cs = Math.cos(this.site.yaw), sn = Math.sin(this.site.yaw);
      const o = this.group.position;
      lights = lights.map((l) => {
        const dx = l.pos[0] - o.x, dz = l.pos[2] - o.z;
        return { ...l, pos: [dx * cs - dz * sn, l.pos[1] - o.y, dx * sn + dz * cs] as V3 };
      });
    }
    for (const m of Object.keys(this.b) as Mat[]) {
      const b = this.b[m]!;
      if (!b.triangles) continue;
      if (m !== 'glow') b.bake(lights);
      const mat = kit.own(m);
      this.site.owned.push(mat);
      if (m === 'glow') this.shiny = mat;
      else this.mats.push(mat);
      const mesh = new Mesh(b.build(), mat);
      this.group.add(mesh);
      if (first && !this.pivot && HARD.includes(m)) kit.c.solid.add(mesh);
    }
  }
}

/** One place, being built and then kept: a frame to build in (its own x to the right, y up, z toward
 *  whoever it faces), its lamps, its glows, what can be used there, and what it does each frame. */
export class Site {
  readonly group = new Group();
  private b: Partial<Record<Mat, Builder>> = {};
  /** not drawn: tall faces that stop a walker where a rail or a thin thing would not */
  private block = new Builder();
  readonly lights: BakedLight[] = [];
  readonly glows: Glow[] = [];
  readonly lamps: DynLamp[] = [];
  readonly things: Interactable[] = [];
  readonly segs: Seg[] = [];
  readonly parts: Part[] = [];
  readonly owned: { dispose(): void }[] = [];
  /** every frame while it is there */
  tick: ((dt: number, s: Sense) => void) | null = null;
  /** when it is put away */
  gone: (() => void) | null = null;
  /** how far from its middle any of it reaches */
  r = 12;
  /** what feet sound like within `r` metres of a spot of it, at about its own height */
  floors: { x: number; z: number; r: number; kind: Ground; y0: number; y1: number }[] = [];
  private cs: number;
  private sn: number;

  constructor(readonly kit: Kit, readonly key: string, readonly kind: string, readonly x: number, readonly y: number, readonly z: number, readonly yaw: number) {
    this.cs = Math.cos(yaw);
    this.sn = Math.sin(yaw);
  }

  /** a point of it, in the world */
  p(lx: number, ly: number, lz: number): V3 {
    return [this.x + lx * this.cs + lz * this.sn, this.y + ly, this.z - lx * this.sn + lz * this.cs];
  }
  /** how high the ground is at a spot of it, measured from its own level */
  g(lx: number, lz: number): number {
    const w = this.p(lx, 0, lz);
    return this.kit.ground(w[0], w[2]) - this.y;
  }
  frame(b: Builder, lx = 0, ly = 0, lz = 0, rot = 0): Builder {
    return b.reset().translate(this.x, this.y, this.z).rotateY(this.yaw).translate(lx, ly, lz).rotateY(rot);
  }
  /** the builder for one kind of stuff, set down at a spot of the place */
  at(m: Mat, lx = 0, ly = 0, lz = 0, rot = 0): Builder {
    return this.frame((this.b[m] ??= new Builder()), lx, ly, lz, rot);
  }
  /** a builder with nothing done to it: for shapes given in the world's own space */
  raw(m: Mat): Builder {
    return (this.b[m] ??= new Builder()).reset();
  }
  /** a lamp that is always lit: its light is worked out on the place once */
  light(p: V3, range: number, col: RGB) {
    this.lights.push({ pos: p, color: col, range });
  }
  /** a lamp that changes: it is lent one of the engine's moving lights while it is near */
  lamp(p: V3, range: number, col: RGB, on: () => number): DynLamp {
    const l: DynLamp = { p, range, col, on };
    this.lamps.push(l);
    return l;
  }
  /** what a lamp looks like from a way off: a small bright disc, and (with `halo`) a wide faint one round it */
  glow(p: V3, size: number, col: RGB, halo = 0): Glow {
    const g: Glow = { p, k: 1, s: [{ id: this.kit.glows.take(p[0], p[1], p[2], size), col }] };
    if (halo) g.s.push({ id: this.kit.glows.take(p[0], p[1], p[2], halo), col: [col[0] * 0.09, col[1] * 0.09, col[2] * 0.09] });
    this.glows.push(g);
    return g;
  }
  thing(id: string, label: string | (() => string), p: V3, radius: number, onClick: () => void, reach = 3): Interactable {
    const t: Interactable = { id: `${this.key}:${id}`, label, center: new Vector3(p[0], p[1], p[2]), radius, reach, walkOnly: true, marker: false, onClick };
    this.things.push(t);
    return t;
  }
  part(pivot: V3 | null = null): Part {
    const part = new Part(this, pivot);
    this.parts.push(part);
    return part;
  }
  /** an upright face nobody sees, from one spot of the place to another, to stop a walker */
  wall(ax: number, az: number, bx: number, bz: number, y = 0, h = 1.5) {
    this.frame(this.block).quad([ax, y, az], [bx, y, bz], [bx, y + h, bz], [ax, y + h, az]);
  }
  /** a piece of wall that comes and goes */
  seg(ax: number, az: number, bx: number, bz: number, y = 0, h = 1.5, on = true): Seg {
    const a = this.p(ax, y, az), b = this.p(bx, y, bz);
    const s: Seg = { ax: a[0], az: a[2], bx: b[0], bz: b[2], y0: a[1], y1: a[1] + h, on };
    this.segs.push(s);
    return s;
  }

  /** Everything described: into meshes, and (the first time this place is made) into what is solid. */
  finish() {
    const kit = this.kit;
    const first = !kit.made.has(this.key);
    kit.made.add(this.key);
    for (const m of Object.keys(this.b) as Mat[]) {
      const b = this.b[m]!;
      if (!b.triangles) continue;
      if (m !== 'glow') b.bake(this.lights);
      const mesh = new Mesh(b.build(), kit.mats[m]);
      this.group.add(mesh);
      if (first && HARD.includes(m)) kit.c.solid.add(mesh);
    }
    for (const part of this.parts) part.finish(first);
    if (first && this.block.triangles) kit.c.solid.add(new Mesh(this.block.build()), { floor: false });
    kit.c.root.add(this.group);
    kit.c.things.push(...this.things);
    kit.c.lamps.push(...this.lamps);
  }

  dispose() {
    const kit = this.kit;
    this.gone?.();
    kit.c.root.remove(this.group);
    this.group.traverse((o) => (o as Mesh).geometry?.dispose());
    for (const o of this.owned) o.dispose();
    for (const g of this.glows) for (const s of g.s) kit.glows.drop(s.id);
    for (const t of this.things) {
      const i = kit.c.things.indexOf(t);
      if (i >= 0) kit.c.things.splice(i, 1);
    }
    for (const l of this.lamps) {
      const i = kit.c.lamps.indexOf(l);
      if (i >= 0) kit.c.lamps.splice(i, 1);
    }
  }
}
