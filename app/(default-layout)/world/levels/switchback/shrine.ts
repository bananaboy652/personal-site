// THE SWITCHBACK: THE UPPER SHRINE
// On the mountain behind the pass road, above the lay-by where the bus stops.
// It is the village's, and older than the road: the mountain is the fox's,
// and people from the town below have always come up to it on foot.
//
// How they reach it. The old path came straight up the slope. When the road
// authority cut the pass road across the mountainside the cutting took a bite
// out of it, so they built a stair in its place: three flights of timber up
// the face of the cutting from the road's edge, with a rail, landings and a
// lantern on each. The shrine's keepers put a notice at its foot. Where the
// stair comes ashore the old path goes on as it always did: under a red gate
// and up the slope on stepping stones, past snow poles that carry lanterns.
//
// What is at the top. The hillside has no level ground, so the village's
// carpenters made some: a stage of boards carried out from the slope on a
// lattice of posts and tie beams, the way the old temple stages are, with a
// low rail round it. The stones reach it where the slope comes level with its
// boards. On it are the little house with the offering box and the bell
// before it, two foxes in stone, a lantern, and along one side three stones
// far older than the rest, one to each place on the gate's way round. At the
// front a second red gate stands at the mouth of a bay with a bench in it,
// looking straight out over the loop bridge at the mountain's own gate (the
// lower shrine, at the foot of the bridge), the town and the tower.
//
// What it is for, besides the view. A stone opens the way to its place, and
// the gate on the stage takes whoever then walks through it: off the stage
// and across the valley into the gate it looks at (Passage, below; the taking
// itself is engine/warp.ts). Nobody is asked to do anything but walk.
//
// Like everything else off the road, none of it can be seen from the bend as
// it is framed: it is only drawn for somebody walking about.
import { type Group, Mesh, type ShaderMaterial, type Texture, Vector3 } from 'three';
import type { BakedLight, V3 } from '../../engine/builder';
import { Builder } from '../../engine/builder';
import type { Engine, Interactable } from '../../engine/engine';
import { G, runeRows } from '../../engine/font';
import { type GlowBatch, Particles } from '../../engine/fx';
import { EMBER as HUD_EMBER, type Hud, type RGBA } from '../../engine/hud';
import type { Gate } from '../../engine/kit';
import { type RGB, clamp, lerp, rad, smooth } from '../../engine/math';
import type { Player } from '../../engine/player';
import { psxMaterial } from '../../engine/shaders';
import { Warp } from '../../engine/warp';
import { WORLDS } from '../../engine/worlds';
import type { FindKit } from './finds';
import { EMBER } from './props';
import type { P3 } from './road';
import { D, N, at } from './terrain';

export interface ShrineKit extends FindKit {
  /** Never drawn and never stood on: what makes a rail or a post something that is walked into
   *  and not through. It is only ever as tall as the thing looks: a rail can be jumped. */
  fence: Builder;
}

/** A flame somewhere: where it is, its colour, how big its glow is, and how much it gutters. */
export interface Flame {
  at: P3;
  color: RGB;
  size: number;
  flame: number;
}

export interface Shrine {
  /** the way up, from the roadside to the stage: the fox takes it */
  way: P3[];
  /** where the fox sits when it gets there */
  seat: P3;
  seatYaw: number;
  /** the offering box, and the bell above it */
  box: P3;
  bell: P3;
  /** the little house at the back, whose doors glow when the bell rings */
  hearth: P3;
  /** three stones, one to each place on the way round: the middle of each one's sign */
  stones: P3[];
  /** a notice at the foot of the stair */
  notice: P3;
  /** The gate at the front of the stage: the middle of its foot, the way through it (out over the
   *  valley), and how wide and how high the opening is. */
  gate: { x: number; y: number; z: number; fx: number; fz: number; width: number; height: number };
  /** the bench beyond that gate: where somebody sits on it, and the way they are turned to look (degrees) */
  bench: { at: P3; yaw: number; pitch: number };
  /** every lantern's flame */
  lamps: Flame[];
  lights: BakedLight[];
  /** What is made of boards: a line down the middle of each stretch, and half its width. Whoever
   *  stands there is standing on wood. */
  boards: { line: P3[]; half: number }[];
}

const YAW_T = Math.atan2(D[0], D[1]);
const YAW_N = Math.atan2(N[0], N[1]);
const SNOW: RGB = [1.02, 1.07, 1.18];
/** snow that feet have packed down */
const TROD: RGB = [0.5, 0.56, 0.74];
const STONE_A: RGB = [0.5, 0.53, 0.62];
const STONE_B: RGB = [0.78, 0.82, 0.92];
const TIMBER: RGB = [0.62, 0.5, 0.42];
const BOARD: RGB = [0.86, 0.74, 0.62];
const DARK: RGB = [0.42, 0.34, 0.3];
/** the stage's own timber: old, and darker than the stair's */
const POST_A: RGB = [0.36, 0.29, 0.26];
const POST_B: RGB = [0.6, 0.49, 0.42];
const VERMILION: RGB = [1.0, 0.36, 0.2];
const IRON: RGB = [0.2, 0.19, 0.22];
const FLAME: RGB = [1.6, 1.05, 0.55];
const PAPER: RGB = [1.05, 1.05, 1.0];
/** what each place's stone burns with, and the gate when it is that place the way is open to */
export const SIGNS: RGB[] = [[1.5, 0.62, 0.25], [0.4, 1.0, 1.25], [0.85, 1.0, 1.5]];

/** A length of timber from one point to another: w across, d deep. */
function strut(b: Builder, p: V3, q: V3, w: number, d: number, c: RGB, c2: RGB = c) {
  const dx = q[0] - p[0], dy = q[1] - p[1], dz = q[2] - p[2];
  const len = Math.hypot(dx, dy, dz);
  if (len < 1e-4) return;
  b.reset().translate(p[0], p[1], p[2]).rotateY(Math.atan2(dx, dz)).rotateX(Math.acos(clamp(dy / len, -1, 1))).box(w, len, d, c, c2, 1);
}

/** A gate of two posts and two beams, vermilion, with snow along the top. Passed through along its own z. */
function torii(kit: FindKit, x: number, y: number, z: number, yaw: number, w: number, h: number) {
  const { wood, snow, hull } = kit;
  const deep: RGB = [0.7, 0.24, 0.14];
  for (const s of [-1, 1]) {
    hull.add(wood, () => wood.reset().translate(x, y - 0.4, z).rotateY(yaw).translate((s * w) / 2, 0, 0).prism(0.17, 0.14, h + 0.4, 6, { color: deep, colorTop: VERMILION, uRepeat: 1, vRepeat: 3 }), false);
  }
  wood.reset().translate(x, y + h - 0.82, z).rotateY(yaw).box(w + 0.5, 0.18, 0.16, deep, VERMILION);
  wood.reset().translate(x, y + h - 0.08, z).rotateY(yaw).box(w + 1.0, 0.16, 0.26, deep, VERMILION);
  wood.reset().translate(x, y + h + 0.08, z).rotateY(yaw).box(w + 1.5, 0.2, 0.36, [0.16, 0.14, 0.16], [0.3, 0.26, 0.28]);
  snow.reset().translate(x, y + h + 0.28, z).rotateY(yaw).box(w + 1.4, 0.13, 0.34, SNOW);
}

/** A fox in stone, sitting, with a bib in the company's colour. Faces +z. */
function statue(kit: FindKit, x: number, y: number, z: number, yaw: number) {
  const { stone, snow, bits, hull } = kit;
  const at0 = (b: Builder) => b.reset().translate(x, y, z).rotateY(yaw);
  hull.add(stone, () => at0(stone).box(0.6, 0.5, 0.7, STONE_A, STONE_B, 0.8), false);
  at0(stone).translate(0, 0.5, -0.06).blob(0.2, { seed: 4, jitter: 0.06, detail: 0, squash: [0.95, 0.9, 1.1], color: STONE_A, colorTop: STONE_B, uvScale: 3 });
  at0(stone).translate(0, 0.52, 0.08).rotateX(-0.2).prism(0.13, 0.09, 0.42, 6, { color: STONE_A, colorTop: STONE_B, capTop: true });
  at0(stone).translate(0, 1.02, 0.12).blob(0.12, { seed: 7, jitter: 0.05, detail: 0, squash: [1.05, 0.9, 1], color: STONE_B, colorTop: STONE_B, uvScale: 4 });
  at0(stone).translate(0, 0.99, 0.2).rotateX(Math.PI / 2).prism(0.06, 0.016, 0.15, 5, { color: STONE_B, colorTop: STONE_A });
  for (const s of [-1, 1]) at0(stone).translate(s * 0.07, 1.08, 0.1).rotateZ(-s * 0.2).prism(0.05, 0, 0.15, 3, { color: STONE_A, colorTop: STONE_B });
  at0(bits).translate(0, 0.74, 0.2).rotateX(-0.2).box(0.2, 0.16, 0.03, EMBER);
  at0(snow).translate(0, 1.12, 0.06).box(0.14, 0.05, 0.12, SNOW);
}

/** One of the worlds' signs, cut into the face of a stone. */
function carve(bits: Builder, rune: number, x: number, y: number, z: number, yaw: number, color: RGB) {
  const px = 0.068;
  runeRows(rune).forEach((row, ry) => {
    for (let c = 0; c < row.length; c++) {
      if (row[c] !== '#') continue;
      bits.reset().translate(x, y, z).rotateY(yaw).translate((c - 3) * px, (6 - ry) * px, 0).box(px, px, 0.03, color);
    }
  });
}

export function buildShrine(kit: ShrineKit): Shrine {
  const { wood, stone, snow, bits, hull, fence, ghost, ground } = kit;
  const gy = (t: number, n: number) => ground(...at(t, n));
  const p3 = (t: number, n: number, y: number): P3 => {
    const [x, z] = at(t, n);
    return { x, y, z };
  };
  const on = (t: number, n: number): P3 => p3(t, n, gy(t, n));
  const v = (p: P3, lift = 0): V3 => [p.x, p.y + lift, p.z];
  const lights: BakedLight[] = [];
  const lamps: Flame[] = [];
  const boards: Shrine['boards'] = [];

  /** Going in toward the mountain along a line of constant t: where the ground comes up to a
   *  height, between `out` (where it is lower) and `back` (where it is higher). */
  const reach = (t: number, y: number, out: number, back: number) => {
    let [lo, hi] = [back, out];
    for (let i = 0; i < 20; i++) {
      const mid = (lo + hi) / 2;
      if (gy(t, mid) > y) lo = mid;
      else hi = mid;
    }
    return (lo + hi) / 2;
  };
  /** Something level: from t to t and from n to n, its top at y, h thick. It is stood on ('floor':
   *  boards, a stone), or stood on and walked into as well ('beam'), or only looked at ('none'). */
  const slab = (b: Builder, t0: number, t1: number, n0: number, n1: number, y: number, h: number, c: RGB, cTop: RGB, solid: 'floor' | 'beam' | 'none' = 'floor', uv = 1) => {
    const [x, z] = at((t0 + t1) / 2, (n0 + n1) / 2);
    const make = () => b.reset().translate(x, y - h, z).rotateY(YAW_T).box(Math.abs(n1 - n0), h, Math.abs(t1 - t0), c, cTop, uv);
    if (solid === 'none') make();
    else hull.add(b, make, true, solid === 'beam');
  };
  /** A builder set down at a place in road coordinates and a height, squared up to the road. */
  const put = (b: Builder, t: number, n: number, y: number) => {
    const [x, z] = at(t, n);
    return b.reset().translate(x, y, z).rotateY(YAW_T);
  };
  /** Something upright that is drawn elsewhere, made solid: four walls round it (never drawn). */
  const column = (x: number, z: number, half: number, y0: number, y1: number) => {
    const c: V3[] = [[x - half, y0, z - half], [x + half, y0, z - half], [x + half, y0, z + half], [x - half, y0, z + half]];
    for (let i = 0; i < 4; i++) {
      const [a, b] = [c[i], c[(i + 1) % 4]];
      fence.reset().quad(a, b, [b[0], y1, b[2]], [a[0], y1, a[2]]);
    }
  };
  /** A square post from the ground up to a height (nothing, if the ground is nearly there already). */
  const leg = (t: number, n: number, y: number, w = 0.14) => {
    const g = gy(t, n) - 0.3;
    if (y - g < 0.6) return;
    const [x, z] = at(t, n);
    wood.reset().translate(x, g, z).rotateY(YAW_T).box(w, y - g, w, DARK, TIMBER, 0.7);
    column(x, z, w / 2 + 0.03, g, y);
  };
  /** A rail from one place on the boards to another: a bar at the hand and one or two below it, an
   *  upright every stride or so, and (never drawn) a wall exactly as tall as the rail, so that it
   *  stops whoever walks into it and nobody who means to jump it. */
  const rail = (a: P3, b: P3, o: { top?: number; bars?: number[]; lo?: RGB; hi?: RGB } = {}) => {
    const flat = Math.hypot(b.x - a.x, b.z - a.z);
    if (flat < 0.15) return;
    const top = o.top ?? 0.95;
    const lo = o.lo ?? TIMBER;
    const hi = o.hi ?? BOARD;
    strut(wood, v(a, top), v(b, top), 0.08, 0.07, lo, hi);
    for (const h of o.bars ?? [0.5]) strut(wood, v(a, h), v(b, h), 0.05, 0.05, DARK, lo);
    const ups = Math.max(1, Math.round(flat / 1.45));
    for (let k = 0; k <= ups; k++) {
      const u = k / ups;
      wood.reset().translate(lerp(a.x, b.x, u), lerp(a.y, b.y, u) - 0.1, lerp(a.z, b.z, u)).rotateY(YAW_T).box(0.08, top + 0.13, 0.08, lo, hi, 0.7);
    }
    fence.reset().quad([a.x, a.y - 0.3, a.z], [b.x, b.y - 0.3, b.z], [b.x, b.y + top, b.z], [a.x, a.y + top, a.z]);
  };
  /** A lantern on a short post, at the height of a rail: an iron cage with a cap, and a flame in it. */
  const lantern = (p: P3, range = 6.5) => {
    const { x, y, z } = p;
    wood.reset().translate(x, y - 0.1, z).rotateY(YAW_T).box(0.1, 1.08, 0.1, DARK, TIMBER, 0.7);
    const top = y + 0.98;
    bits.reset().translate(x, top, z).rotateY(YAW_T).box(0.2, 0.03, 0.2, IRON);
    for (const [cx, cz] of [[-0.08, -0.08], [0.08, -0.08], [-0.08, 0.08], [0.08, 0.08]]) bits.reset().translate(x, top + 0.03, z).rotateY(YAW_T).translate(cx, 0, cz).box(0.02, 0.24, 0.02, IRON);
    bits.reset().translate(x, top + 0.05, z).rotateY(YAW_T).box(0.1, 0.16, 0.1, FLAME);
    bits.reset().translate(x, top + 0.27, z).rotateY(YAW_T + Math.PI / 4).prism(0.19, 0.03, 0.11, 4, { color: IRON, colorTop: [0.5, 0.47, 0.48], capBottom: true });
    column(x, z, 0.07, y - 0.1, top + 0.3);
    lamps.push({ at: { x, y: top + 0.14, z }, color: [1.25, 0.72, 0.32], size: 0.5, flame: 0.3 });
    lights.push({ pos: [x, top + 0.3, z], color: [1.5, 0.85, 0.36], range });
  };
  /** Snow that feet have packed down: a strip laid on the land along a line of (t, n) points, a
   *  little darker than what lies round it and none too straight at the edges. It is only a mark
   *  on the ground; what is walked on is the ground. */
  const trail = (pts: [number, number][], width: number) => {
    const fine: [number, number][] = [];
    for (let i = 0; i < pts.length - 1; i++) {
      const [a, b] = [pts[i], pts[i + 1]];
      const parts = Math.max(1, Math.round(Math.hypot(b[0] - a[0], b[1] - a[1]) / 0.7));
      for (let k = i ? 1 : 0; k <= parts; k++) fine.push([lerp(a[0], b[0], k / parts), lerp(a[1], b[1], k / parts)]);
    }
    const edge = (i: number, s: number): V3 => {
      const a = fine[Math.max(0, i - 1)];
      const b = fine[Math.min(fine.length - 1, i + 1)];
      const len = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
      const h = (width / 2) * (0.82 + 0.36 * Math.abs(Math.sin(i * 2.3 + s * 1.1)));
      const [x, z] = at(fine[i][0] - ((b[1] - a[1]) / len) * h * s, fine[i][1] + ((b[0] - a[0]) / len) * h * s);
      return [x, ground(x, z) + 0.06, z];
    };
    snow.reset();
    for (let i = 0; i < fine.length - 1; i++) snow.quad(edge(i, 1), edge(i, -1), edge(i + 1, -1), edge(i + 1, 1), [0, i * 0.4, 1, (i + 1) * 0.4], TROD);
  };

  /* ---- the stair: timber, up the face of the cutting beside the road ---- */

  const RISE = 0.24;
  const RUN = 0.32;
  /** half the width of a flight, and how many treads there are to one */
  const HALF = 0.6;
  const STEPS = 11;
  /** how far a landing runs on past the head of a flight, and how far the one at the top does */
  const LAND = 1.6;
  const TOP = 1.9;
  const T0 = 23.5;
  /** the edge of the carriageway */
  const ROADSIDE = -7.45;
  // (rails stand just inside the edge of what they are on)
  const IN = 0.05;
  // its foot is a doorstep at the road's edge, a little above it
  const y0 = gy(T0 - 0.6, ROADSIDE) + 0.1;
  interface Flight { t: number; y: number; n: number; t1: number; y1: number }
  const flights: Flight[] = [];
  for (let k = 0; k < 3; k++) {
    const t = T0 + k * (STEPS * RUN + LAND);
    const y = y0 + k * STEPS * RISE;
    // The face of the cutting leans back. Each flight stands as far into it as the snow under its
    // treads (and under the landing it leaves from) allows, so each is a stride nearer the mountain
    // than the one below it, and none of it is on long legs.
    let inner = -1e9;
    for (let i = k ? -4 : 1; i <= STEPS; i++) inner = Math.max(inner, reach(t + (i - 0.5) * RUN, y + Math.max(i, 0) * RISE - 0.14, -8.1, -14));
    // (the first keeps off the road, whatever the snow says)
    if (!k) inner = Math.min(inner, ROADSIDE - 0.05 - HALF * 2);
    flights.push({ t, y, n: inner + HALF, t1: t + STEPS * RUN, y1: y + STEPS * RISE });
  }
  const first = flights[0];
  const last = flights[flights.length - 1];
  // the doorstep: boards on a block of timber that fills the ditch
  slab(wood, T0 - 1.15, T0, first.n - HALF - 0.06, first.n + HALF + 0.06, y0, 0.7, DARK, BOARD);
  put(snow, T0 - 0.95, first.n - HALF + 0.12, y0).box(0.3, 0.04, 0.5, SNOW);
  lantern(p3(T0 - 1.03, first.n - HALF + 0.07, y0));
  /** where the boards at the top come ashore on the slope above the cutting */
  let ashore = 0;
  flights.forEach((f, k) => {
    for (let i = 1; i <= STEPS; i++) {
      slab(wood, f.t + (i - 1) * RUN - 0.03, f.t + i * RUN + 0.02, f.n - HALF, f.n + HALF, f.y + i * RISE, 0.07, TIMBER, BOARD, 'none');
      // (snow lies where nobody treads: along the edge of every other one)
      if (i % 2 === 0 && i < STEPS) put(snow, f.t + (i - 0.5) * RUN, f.n + HALF - 0.17, f.y + i * RISE).box(0.2, 0.03, RUN * 0.8, SNOW);
    }
    // (The treads are only drawn. What is walked on is one even slope laid over them, from the boards a
    // tread's depth before the first of them to the edge of the last, which is level with the landing
    // it comes to: see FindKit.ghost.)
    {
      const q = (t: number, n: number, y: number) => v(p3(t, n, y));
      const [ta, tb] = [f.t - RUN, f.t + (STEPS - 1) * RUN];
      ghost.reset().quad(q(ta, f.n - HALF, f.y), q(ta, f.n + HALF, f.y), q(tb, f.n + HALF, f.y1), q(tb, f.n - HALF, f.y1));
      ghost.quad(q(tb, f.n - HALF, f.y1), q(tb, f.n + HALF, f.y1), q(f.t1 + 0.03, f.n + HALF, f.y1), q(f.t1 + 0.03, f.n - HALF, f.y1));
    }
    // two beams under the treads, a rail down each side, and a pair of legs half-way
    for (const s of [-0.42, 0.42]) strut(wood, v(p3(f.t - 0.1, f.n + s, f.y), -0.3), v(p3(f.t1 + 0.1, f.n + s, f.y1), -0.3), 0.09, 0.18, DARK, DARK);
    for (const s of [-1, 1]) rail(p3(f.t, f.n + s * (HALF - IN), f.y), p3(f.t1, f.n + s * (HALF - IN), f.y1));
    for (const s of [-0.42, 0.42]) leg((f.t + f.t1) / 2, f.n + s, (f.y + f.y1) / 2 - 0.4);
    boards.push({ line: [p3(f.t - (k ? 0 : 1.15), f.n, f.y), p3(f.t1, f.n, f.y1)], half: HALF + 0.15 });

    // A landing at the head of every flight: one rectangle, as wide as both flights that meet at it.
    // The last is wider still, and runs back until it is ashore.
    const next = flights[k + 1];
    const [ta, tb] = [f.t1, f.t1 + (next ? LAND : TOP)];
    const nOut = f.n + HALF;
    let nIn = next ? next.n - HALF : 0;
    if (!next) {
      nIn = 1e9;
      for (let t = ta; t <= tb + 0.01; t += (tb - ta) / 4) nIn = Math.min(nIn, reach(t, f.y1 + 0.12, -9, -16));
      ashore = nIn;
    }
    slab(wood, ta, tb, nIn, nOut, f.y1, 0.09, TIMBER, BOARD);
    put(snow, (ta + tb) / 2, nOut - 0.22, f.y1).box(0.26, 0.04, (tb - ta) * 0.8, SNOW);
    boards.push({ line: [p3(ta, (nIn + nOut) / 2, f.y1), p3(tb, (nIn + nOut) / 2, f.y1)], half: (nOut - nIn) / 2 + 0.1 });
    // round it: the valley side, then whatever of its two ends no flight opens onto, and the side against the cutting
    rail(p3(ta, nOut - IN, f.y1), p3(tb - IN, nOut - IN, f.y1));
    if (next) {
      rail(p3(tb - IN, nOut - IN, f.y1), p3(tb - IN, next.n + HALF - IN, f.y1));
      rail(p3(ta + IN, nIn + IN, f.y1), p3(tb, nIn + IN, f.y1));
      rail(p3(ta + IN, f.n - HALF + IN, f.y1), p3(ta + IN, nIn + IN, f.y1));
    } else {
      // (at the top the way on is off its far side, onto the mountain)
      rail(p3(tb - IN, nOut - IN, f.y1), p3(tb - IN, nIn + 0.3, f.y1));
      rail(p3(ta + IN, f.n - HALF + IN, f.y1), p3(ta + IN, nIn + 0.3, f.y1));
    }
    // legs under its corners, crossed with two braces where they are long, and a lantern on the outer one
    const corners: [number, number][] = [[ta + 0.12, nOut - 0.12], [tb - 0.12, nOut - 0.12], [ta + 0.12, nIn + 0.12], [tb - 0.12, nIn + 0.12]];
    for (const [t, n] of corners) leg(t, n, f.y1 - 0.09);
    const [ga, gb] = [gy(corners[0][0], corners[0][1]), gy(corners[1][0], corners[1][1])];
    if (f.y1 - Math.max(ga, gb) > 2.2) {
      const [a, b] = [p3(corners[0][0], corners[0][1], 0), p3(corners[1][0], corners[1][1], 0)];
      strut(wood, [a.x, ga + 0.3, a.z], [b.x, f.y1 - 0.35, b.z], 0.06, 0.1, DARK, DARK);
      strut(wood, [b.x, gb + 0.3, b.z], [a.x, f.y1 - 0.35, a.z], 0.06, 0.1, DARK, DARK);
    }
    lantern(p3(tb - 0.13, nOut - 0.13, f.y1));
  });

  // A notice at the foot, turned a little toward the road: a board fixed between two posts, under
  // a roof of two planks, with the company's fox on it.
  const np = on(T0 - 1.75, first.n - 0.2);
  {
    const turn = 0.5;
    const facing = [-D[0] * Math.cos(turn) + N[0] * Math.sin(turn), -D[1] * Math.cos(turn) + N[1] * Math.sin(turn)];
    const yaw = Math.atan2(facing[0], facing[1]);
    const nb = (b: Builder) => b.reset().translate(np.x, np.y, np.z).rotateY(yaw);
    for (const s of [-0.43, 0.43]) nb(wood).translate(s, -0.4, 0).box(0.09, 2.3, 0.09, DARK, TIMBER, 0.7);
    // (as solid as it looks: a wall where the board is, from the snow to the roof)
    {
      const [cx, cz] = [Math.cos(yaw) * 0.47, -Math.sin(yaw) * 0.47];
      fence.reset().quad([np.x - cx, np.y - 0.4, np.z - cz], [np.x + cx, np.y - 0.4, np.z + cz], [np.x + cx, np.y + 1.9, np.z + cz], [np.x - cx, np.y + 1.9, np.z - cz]);
    }
    nb(bits).translate(0, 1.0, -0.02).box(0.77, 0.6, 0.04, PAPER);
    nb(bits).translate(0, 1.26, 0.02).box(0.26, 0.2, 0.02, EMBER);
    for (const s of [-1, 1]) nb(bits).translate(s * 0.09, 1.46, 0.02).box(0.08, 0.1, 0.02, EMBER);
    // (two lines of writing under it)
    for (const [y, w] of [[1.16, 0.5], [1.08, 0.38]]) nb(bits).translate(0, y, 0.02).box(w, 0.03, 0.012, [0.2, 0.2, 0.24]);
    for (const s of [-1, 1]) {
      nb(wood).translate(0, 1.92, 0).rotateX(s * 0.5).translate(0, -0.02, s * 0.15).box(1.12, 0.03, 0.34, DARK, TIMBER);
      nb(snow).translate(0, 1.92, 0).rotateX(s * 0.5).translate(0, 0.01, s * 0.15).box(1.06, 0.04, 0.3, SNOW);
    }
  }

  /* ---- the first gate, where the stair comes ashore, and stepping stones on up the slope ---- */

  const PT = last.t1 + TOP / 2;
  const g1 = on(PT, -14.9);
  torii(kit, g1.x, g1.y, g1.z, YAW_N, 2.3, 3.2);

  /* the stage: where it stands, and how high */
  const C = 34.4;                                             // its middle, along the mountainside
  const [W, E] = [30.2, 38.6];
  const BACK = -31.2;                                         // where the hillside is level with it, in the middle
  const F = -25.0;                                            // its front edge, out over the slope
  const Y = gy(C, BACK) - 0.05;
  const tp = (t: number, n: number): P3 => p3(t, n, Y);
  // The stones climb past its east side, and the way is brought round onto the boards in a made bend:
  // a fan of five stone steps about the end of the east rail, winding a quarter turn as they climb,
  // the fifth level with the boards and hard against their edge: the threshold. A kerb of stone goes
  // round the outside of the fan and keeps the hillside off it. (There was one flag, set where the
  // slope came level with the boards: the hill is steep here, half of the flag was under the snow, and
  // the way onto the boards was a square turn off the end of it.) The fan begins where the snow on the
  // stones' line is five steps below the boards, so every step of it stands clear of the slope.
  const TS = E + 0.8;
  const nTop = reach(TS, Y, -27, -37);
  const WIND = 5;
  const [R0, R1] = [0.12, 1.3];
  /** the fan's centre is on the boards' edge, this far along it (and never so far up that its head is in the hill) */
  const nC = Math.max(reach(TS, Y - WIND * 0.25 - 0.1, -22, -37), nTop + 0.25 + R1);
  const RISE_F = clamp((Y - gy(TS, nC) - 0.1) / WIND, 0.1, 0.3);
  /** a place on the fan: so many degrees round it from where the stones arrive, so far out from its centre */
  const fan = (deg: number, r: number): [number, number] => [E + 0.02 + r * Math.cos(rad(deg)), nC - r * Math.sin(rad(deg))];
  const lineT = (n: number) => lerp(PT, TS, smooth(-16.5, -23.5, n));
  // (the last stone is a short pace from the fan, and the stones are spaced evenly back from it)
  const nLast = nC + 0.8;
  const count = Math.max(1, Math.round((-13.7 - nLast) / 1.25));
  for (let i = 0; i <= count; i++) {
    const n = lerp(-13.7, nLast, i / count);
    const t = lineT(n), s = on(t, n);
    // Bed the downhill edge as well. The snow drops almost half a
    // metre over a single stone up near the gate.
    const base = Math.min(s.y, gy(t - 0.65, n + 0.4), gy(t + 0.65, n + 0.4)) - 0.13;
    hull.add(stone, () => stone.reset().translate(s.x, base, s.z).rotateY(YAW_N)
      .box(1.3, s.y + 0.1 - base, 0.8, STONE_A, STONE_B, 0.6), true, false);
  }
  /** A block of stone on a four-cornered plan (road coordinates, in order round it), its top at `y`
   *  and its sides going down into the ground under its lowest corner: stood on. */
  const block = (b: Builder, plan: [number, number][], y: number, c: RGB, cTop: RGB, deep = 0) => {
    const P = plan.map(([t, n]) => at(t, n));
    const foot = deep ? y - deep : Math.min(...plan.map(([t, n]) => gy(t, n))) - 0.5;
    let turn = 0;
    for (let i = 0; i < 4; i++) turn += P[i][0] * P[(i + 1) % 4][1] - P[(i + 1) % 4][0] * P[i][1];
    // (so ordered that its top looks up and its sides look out)
    const Q = turn < 0 ? P : [...P].reverse();
    const make = () => {
      b.reset().quad([Q[0][0], y, Q[0][1]], [Q[1][0], y, Q[1][1]], [Q[2][0], y, Q[2][1]], [Q[3][0], y, Q[3][1]], [0, 0, 1, 1], cTop);
      for (let i = 0; i < 4; i++) {
        const [p, q] = [Q[i], Q[(i + 1) % 4]];
        b.quad([p[0], foot, p[1]], [q[0], foot, q[1]], [q[0], y, q[1]], [p[0], y, p[1]], [0, 0, 1, Math.max(0.4, (y - foot) * 0.6)], c, c, cTop, cTop);
      }
    };
    if (deep) make();
    else hull.add(b, make, true, false);
  };
  const SWEEP = 90 / WIND;
  const topOf = (k: number) => Y - (WIND - 1 - k) * RISE_F;
  for (let k = 0; k < WIND; k++) {
    const [a0, a1] = [k * SWEEP, (k + 1) * SWEEP];
    block(stone, [fan(a0, R0), fan(a0, R1), fan(a1, R1), fan(a1, R0)], topOf(k), STONE_A, STONE_B);
    // the kerb outside it, and the snow that lies along the kerb
    block(stone, [fan(a0, R1), fan(a0, R1 + 0.22), fan(a1, R1 + 0.22), fan(a1, R1)], topOf(k) + 0.2, STONE_A, STONE_B);
    block(snow, [fan(a0 + 1.5, R1 + 0.02), fan(a0 + 1.5, R1 + 0.2), fan(a1 - 1.5, R1 + 0.2), fan(a1 - 1.5, R1 + 0.02)], topOf(k) + 0.27, [0.9, 0.95, 1.06], SNOW, 0.07);
  }
  // (What is walked on, out from the middle of the fan, is one even slope from the edge of each step to
  // the edge of the next: up off the snow onto the first, and level on the last. See FindKit.ghost.)
  {
    const RIN = 0.45;
    const edge = (deg: number, y: number | null): [V3, V3] => {
      const [a, b] = [fan(deg, RIN), fan(deg, R1)];
      return [v(p3(a[0], a[1], y ?? gy(a[0], a[1]) + 0.02)), v(p3(b[0], b[1], y ?? gy(b[0], b[1]) + 0.02))];
    };
    let [a0, b0] = edge(-16, null);
    for (let k = 0; k <= WIND; k++) {
      const [a1, b1] = edge(k < WIND ? k * SWEEP : 90, topOf(Math.min(k, WIND - 1)));
      ghost.reset().quad(a0, b0, b1, a1);
      [a0, b0] = [a1, b1];
    }
    // The boards end 2 cm shy of the last stone. Bridge the expansion
    // gap underfoot, even for a single frame in the middle of a stride.
    ghost.quad(a0, b0, v(tp(E - 0.06, nC - R1)), v(tp(E - 0.06, nC - RIN)));
  }
  // snow poles with lanterns, beside the way: two on the climb, one where it reaches the stage
  for (const n of [-19.5, -25.5, nC + 1.3]) {
    const s = on(lineT(n) + 1.3, n);
    wood.reset().translate(s.x, s.y - 0.3, s.z).box(0.09, 1.5, 0.09, TIMBER);
    column(s.x, s.z, 0.08, s.y - 0.3, s.y + 1.5);
    bits.reset().translate(s.x, s.y + 1.17, s.z).box(0.24, 0.03, 0.24, IRON);
    bits.reset().translate(s.x, s.y + 1.2, s.z).box(0.2, 0.26, 0.2, [1.5, 1.0, 0.55]);
    bits.reset().translate(s.x, s.y + 1.46, s.z).rotateY(Math.PI / 4).prism(0.2, 0.03, 0.1, 4, { color: IRON, colorTop: [0.5, 0.47, 0.48], capBottom: true });
    lights.push({ pos: [s.x, s.y + 1.4, s.z], color: [1.5, 0.85, 0.36], range: 8 });
    lamps.push({ at: { x: s.x, y: s.y + 1.32, z: s.z }, color: [1.3, 0.75, 0.32], size: 0.55, flame: 0.3 });
  }
  // The snow is trodden from the head of the stair to the stage. (Below it there is nothing to
  // tread: the road and the lay-by are ploughed, and the stair is boards.)
  {
    const up: [number, number][] = [[PT, ashore + 0.2]];
    for (let n = -14.5; n > nC + 0.9; n -= 1.5) up.push([lineT(n), n]);
    up.push([TS, nC + 0.3]);
    trail(up, 1.6);
  }

  /* ---- the stage: boards carried out from the hillside on posts and tie beams ---- */

  /** half the width of the bay that stands out from its front edge, and how far out that goes */
  const BAY = 1.15;
  const OUT = 2.4;
  /** the gate at the mouth of the bay: how far apart its posts are */
  const GW = 2.6;
  // The boards run back until they are under the snow, so there is no edge to them on the uphill
  // side: the hillside comes down onto them.
  slab(wood, W, E, nTop - 1.4, F, Y, 0.14, POST_A, BOARD);
  slab(wood, C - BAY, C + BAY, F, F + OUT, Y, 0.14, POST_A, BOARD);
  for (const t of [C - 2.8, C, C + 2.8]) boards.push({ line: [tp(t, reach(t, Y, F, BACK - 3) + 1.5), tp(t, F - 1.4)], half: 1.5 });
  boards.push({ line: [tp(C, F), tp(C, F + OUT - 1.1)], half: BAY });
  // Under the boards the slope comes up to meet them, and the space between pinches out. Where
  // there is no longer room to stand nobody walks in: that much of it is shut (never drawn), so
  // that whoever goes exploring under the stage does not come up through its floor.
  {
    const line = [W, C - 2.1, C, C + 2.1, E].map((t) => p3(t, reach(t, Y - 1.5, F, BACK - 3), 0));
    for (let i = 0; i < line.length - 1; i++) {
      const [a, b] = [line[i], line[i + 1]];
      fence.reset().quad([a.x, Y - 1.9, a.z], [b.x, Y - 1.9, b.z], [b.x, Y - 0.14, b.z], [a.x, Y - 0.14, a.z]);
    }
  }
  // a beam along every open edge, under the boards
  slab(wood, W - 0.05, E + 0.05, F - 0.12, F + 0.04, Y - 0.14, 0.24, POST_A, POST_B, 'none');
  for (const t of [W + 0.03, E - 0.03]) slab(wood, t - 0.08, t + 0.08, nTop - 1.4, F, Y - 0.14, 0.24, POST_A, POST_B, 'none');
  for (const t of [C - BAY + 0.03, C + BAY - 0.03]) slab(wood, t - 0.08, t + 0.08, F, F + OUT, Y - 0.14, 0.24, POST_A, POST_B, 'none');
  slab(wood, C - BAY, C + BAY, F + OUT - 0.12, F + OUT + 0.04, Y - 0.14, 0.24, POST_A, POST_B, 'none');

  // The lattice. Posts stand in rows across the slope and in columns down it, each on the ground
  // where it is; tie beams run through them at every storey, one way and then (a hand higher) the
  // other, their ends standing out past the last post. The two posts under the end of the bay are
  // the tallest of it. (A beam is as solid as a post: the ones that run back into the hillside can
  // be walked out along, by anybody who cares to.)
  const COLS = [-3.95, -2.55, 0.2 - BAY, BAY - 0.2, 2.55, 3.95].map((d) => C + d);
  const ROWS = [F + OUT - 0.3, F - 0.3, F - 2.3, F - 4.3, F - 6.3];
  const UNDER = Y - 0.38;
  const stands = (r: number, c: number) => (r > 0 || c === 2 || c === 3) && UNDER - gy(COLS[c], ROWS[r]) > 0.5;
  let lowest = Y;
  ROWS.forEach((n, r) => {
    COLS.forEach((t, c) => {
      if (!stands(r, c)) return;
      const g = gy(t, n);
      lowest = Math.min(lowest, g);
      const [x, z] = at(t, n);
      hull.add(wood, () => wood.reset().translate(x, g - 0.4, z).prism(0.17, 0.15, UNDER - g + 0.4, 6, { color: POST_A, colorTop: POST_B, uRepeat: 1, vRepeat: Math.max(1, Math.round((UNDER - g) / 1.4)) }), false);
    });
    // a girder over each row, under the boards
    const over = COLS.filter((_, c) => stands(r, c));
    if (over.length > 1) slab(wood, over[0] - 0.35, over[over.length - 1] + 0.35, n - 0.11, n + 0.11, Y - 0.14, 0.24, POST_A, POST_B, 'none');
  });
  for (let y = Y - 1.6; y > lowest + 0.5; y -= 1.5) {
    // across the slope: through every post of a row that is still clear of the ground at this height
    ROWS.forEach((n, r) => {
      const run = COLS.filter((t, c) => stands(r, c) && gy(t, n) < y - 0.35);
      if (run.length > 1) slab(wood, run[0] - 0.42, run[run.length - 1] + 0.42, n - 0.06, n + 0.06, y, 0.2, POST_A, POST_B, 'beam');
    });
    // down the slope: from the foremost post of a column back into the hillside
    COLS.forEach((t, c) => {
      const r0 = ROWS.findIndex((n, r) => stands(r, c) && gy(t, n) < y - 0.35);
      if (r0 < 0) return;
      const front = ROWS[r0] + 0.42;
      const back = reach(t, y + 0.3, front, BACK - 3) - 0.2;
      if (front - back > 0.9) slab(wood, t - 0.06, t + 0.06, back, front, y + 0.22, 0.2, POST_A, POST_B, 'beam');
    });
  }
  // a lantern hung under the root of the bay, so that the lattice is seen from below
  {
    const h = tp(C, F - 0.3);
    wood.reset().translate(h.x, Y - 1.0, h.z).box(0.03, 0.62, 0.03, IRON);
    bits.reset().translate(h.x, Y - 1.26, h.z).rotateY(YAW_T).box(0.22, 0.26, 0.22, FLAME);
    bits.reset().translate(h.x, Y - 1.0, h.z).rotateY(YAW_T + Math.PI / 4).prism(0.22, 0.04, 0.1, 4, { color: IRON, colorTop: IRON, capBottom: true });
    lamps.push({ at: { x: h.x, y: Y - 1.13, z: h.z }, color: [1.3, 0.75, 0.32], size: 0.7, flame: 0.25 });
    lights.push({ pos: [h.x, Y - 1.3, h.z], color: [1.7, 0.95, 0.4], range: 9.5 });
  }

  // the second gate, at the mouth of the bay, looking out over the valley (and, through it, the tower)
  const g2 = tp(C, F - 0.2);
  torii(kit, g2.x, Y, g2.z, YAW_N, GW, 3.5);
  // A low rail round every open edge: along the front as far as the gate's posts, round the bay,
  // and down both sides. On the west it runs back until it is in the snow; on the east it stops
  // at the fan of flags, which is the way on and off.
  const low = { top: 0.86, bars: [0.56, 0.26], lo: POST_A, hi: POST_B };
  const post = GW / 2 + 0.17;
  rail(tp(W + 0.08, F - 0.08), tp(C - post, F - 0.08), low);
  rail(tp(C + post, F - 0.08), tp(E - 0.08, F - 0.08), low);
  for (const s of [-1, 1]) rail(tp(C + s * (BAY - 0.08), F - 0.05), tp(C + s * (BAY - 0.08), F + OUT - 0.08), low);
  rail(tp(C - BAY + 0.08, F + OUT - 0.08), tp(C + BAY - 0.08, F + OUT - 0.08), low);
  rail(tp(W + 0.08, F - 0.08), tp(W + 0.08, reach(W + 0.08, Y, F, BACK - 3) + 0.25), low);
  rail(tp(E - 0.08, F - 0.08), tp(E - 0.08, nC - R0 + 0.1), low);
  // (a post on the far side of the way in, standing in the edge of the snow)
  {
    const q = tp(E - 0.08, nC - R1 - 0.1);
    wood.reset().translate(q.x, Y - 0.1, q.z).rotateY(YAW_T).box(0.08, 0.99, 0.08, POST_A, POST_B, 0.7);
    column(q.x, q.z, 0.06, Y - 0.1, Y + 0.89);
  }
  lantern(tp(W + 0.12, F - 0.12), 8);
  lantern(tp(E - 0.12, F - 0.12), 8);
  // snow has drifted into the two front corners, where nobody walks
  for (const [t, n, r, seed] of [[W + 0.7, F - 0.65, 0.62, 21], [E - 0.75, F - 0.6, 0.55, 22]]) {
    put(snow, t, n, Y - 0.03).blob(r, { seed, jitter: 0.22, detail: 1, squash: [1.25, 0.2, 1], color: [0.9, 0.95, 1.06], colorTop: SNOW, uvScale: 1.2 });
  }
  // a bench across the end of the bay, to sit and look out from
  const bench = tp(C, F + OUT - 0.38);
  slab(wood, C - 0.8, C + 0.8, F + OUT - 0.56, F + OUT - 0.2, Y + 0.42, 0.06, TIMBER, BOARD);
  for (const s of [-0.62, 0.62]) slab(wood, C + s - 0.04, C + s + 0.04, F + OUT - 0.52, F + OUT - 0.24, Y + 0.36, 0.36, DARK, TIMBER, 'none');

  // the little house at the back, on its plinth
  const hk = tp(C, BACK + 1.2);
  hull.add(stone, () => stone.reset().translate(hk.x, Y, hk.z).rotateY(YAW_T).box(1.1, 0.75, 1.4, STONE_A, STONE_B, 0.6), false);
  wood.reset().translate(hk.x, Y + 0.75, hk.z).rotateY(YAW_T).box(0.8, 0.8, 1.0, [0.5, 0.36, 0.3], TIMBER, 1.5);
  wood.reset().translate(hk.x, Y + 1.55, hk.z).rotateY(YAW_T).box(1.1, 0.07, 1.4, [0.2, 0.17, 0.18]);
  snow.reset().translate(hk.x, Y + 1.62, hk.z).rotateY(YAW_T).scale(0.62, 1, 0.78).rotateY(Math.PI / 4).prism(1.414, 0.3, 0.42, 4, { color: [0.9, 0.95, 1.06], colorTop: SNOW });
  const hearth = tp(C, BACK + 1.2 + 0.44);
  bits.reset().translate(hearth.x, Y + 0.88, hearth.z).rotateY(YAW_N).box(0.5, 0.52, 0.03, [0.16, 0.13, 0.13]);
  carve(bits, 5, hearth.x + N[0] * 0.03, Y + 0.92, hearth.z + N[1] * 0.03, YAW_N, [1.3, 0.95, 0.5]);
  // two foxes in stone, either side
  for (const s of [-1, 1]) {
    const f = tp(C + s * 1.7, BACK + 1.55);
    statue(kit, f.x, Y, f.z, YAW_N);
    column(f.x, f.z, 0.3, Y, Y + 1.15);
  }
  // the offering box, and a bell on a frame over it
  const box = tp(C, BACK + 2.3);
  hull.add(wood, () => wood.reset().translate(box.x, Y, box.z).rotateY(YAW_T).box(0.5, 0.52, 0.95, [0.44, 0.34, 0.28], TIMBER, 1.5), false);
  for (const s of [-0.3, -0.1, 0.1, 0.3]) bits.reset().translate(box.x, Y + 0.52, box.z).rotateY(YAW_T).translate(0, 0, s).box(0.42, 0.02, 0.05, [0.12, 0.1, 0.1]);
  for (const s of [-1, 1]) {
    const q = tp(C + s * 0.72, BACK + 2.3);
    wood.reset().translate(q.x, Y, q.z).box(0.09, 2.5, 0.09, [0.7, 0.24, 0.14], VERMILION);
    column(q.x, q.z, 0.08, Y, Y + 2.5);
  }
  wood.reset().translate(box.x, Y + 2.45, box.z).rotateY(YAW_T).box(0.1, 0.1, 1.7, [0.7, 0.24, 0.14], VERMILION);
  bits.reset().translate(box.x, Y + 2.08, box.z).prism(0.17, 0.1, 0.26, 7, { color: [0.85, 0.66, 0.26], colorTop: [1.1, 0.9, 0.42], capBottom: true });
  bits.reset().translate(box.x, Y + 1.15, box.z).box(0.035, 0.95, 0.035, [0.95, 0.9, 0.82]);
  // a stone lantern, lit
  const ln = tp(C + 3.3, BACK + 3.2);
  hull.add(stone, () => stone.reset().translate(ln.x, Y, ln.z).box(0.5, 0.22, 0.5, STONE_A, STONE_B, 0.8), false);
  column(ln.x, ln.z, 0.22, Y, Y + 1.7);
  stone.reset().translate(ln.x, Y + 0.22, ln.z).prism(0.13, 0.1, 0.85, 6, { color: STONE_A, colorTop: STONE_B });
  stone.reset().translate(ln.x, Y + 1.07, ln.z).box(0.44, 0.07, 0.44, STONE_B);
  bits.reset().translate(ln.x, Y + 1.14, ln.z).box(0.3, 0.3, 0.3, [1.6, 1.05, 0.55]);
  stone.reset().translate(ln.x, Y + 1.44, ln.z).rotateY(Math.PI / 4).prism(0.42, 0.06, 0.3, 4, { color: STONE_A, colorTop: STONE_B });
  snow.reset().translate(ln.x, Y + 1.6, ln.z).blob(0.2, { seed: 9, jitter: 0.08, detail: 0, squash: [1.3, 0.5, 1.3], color: SNOW, uvScale: 2 });
  lamps.push({ at: { x: ln.x, y: Y + 1.3, z: ln.z }, color: [1.5, 0.85, 0.36], size: 0.9, flame: 0.3 });
  lights.push({ pos: [ln.x, Y + 1.5, ln.z], color: [2.2, 1.25, 0.52], range: 11 });
  // three stones along the west side, one to each place on the way round, each with its sign cut in the face that looks across
  const stones: P3[] = [];
  for (let i = 0; i < 3; i++) {
    const s = tp(W + 0.6, F - 1.7 - i * 1.25);
    hull.add(stone, () => stone.reset().translate(s.x, Y, s.z).rotateY(YAW_T).box(0.72, 1.05, 0.2, STONE_A, STONE_B, 1.2), false);
    snow.reset().translate(s.x, Y + 1.05, s.z).rotateY(YAW_T).box(0.66, 0.07, 0.22, SNOW);
    carve(bits, i, s.x + D[0] * 0.11, Y + 0.36, s.z + D[1] * 0.11, YAW_T, [1.15, 1.2, 1.3]);
    stones.push({ x: s.x + D[0] * 0.2, y: Y + 0.6, z: s.z + D[1] * 0.2 });
  }

  // the way up, for whoever is leading: the stair flight by flight, the gate, the stones, the flag, and round the east fox
  const way: P3[] = [on(T0 - 3.2, -6.4), p3(T0 - 0.6, first.n, y0)];
  flights.forEach((f, k) => {
    way.push(p3(f.t1 + 0.35, f.n, f.y1));
    const next = flights[k + 1];
    if (next) way.push(p3(next.t - 0.25, next.n, f.y1));
  });
  way.push(
    p3(PT, last.n, last.y1),
    p3(PT, ashore + 0.5, last.y1),
    on(PT, -13.9),
    on(PT, -15.7),
    on(lineT(-20.5), -20.5),
    on(lineT(-26.5), -26.5),
    on(TS, nC + 1.0),
    p3(...fan(26, 1.0), topOf(1)),
    p3(...fan(78, 1.06), topOf(4)),
    tp(E - 0.9, nC - 0.8),
    tp(C + 2.9, BACK + 2.2),
    tp(C + 0.85, BACK + 2.9),
  );
  return {
    way,
    seat: way[way.length - 1],
    seatYaw: YAW_N,
    box: { x: box.x, y: Y + 0.6, z: box.z },
    bell: { x: box.x, y: Y + 1.9, z: box.z },
    hearth: { x: hearth.x + N[0] * 0.1, y: Y + 1.12, z: hearth.z + N[1] * 0.1 },
    stones,
    notice: { x: np.x, y: np.y + 1.3, z: np.z },
    gate: { x: g2.x, y: Y, z: g2.z, fx: N[0], fz: N[1], width: GW - 0.34, height: 3.5 - 0.82 },
    // (turned to look straight out, a little down: the loop bridge, the road going away, the town)
    bench: { at: { x: bench.x, y: Y + 0.42, z: bench.z }, yaw: (Math.atan2(N[0], -N[1]) * 180) / Math.PI, pitch: -13 },
    lamps,
    lights,
    boards,
  };
}

/* ---- the stones and the gate -------------------------------------------------------- */

export interface PassageCtx {
  engine: Engine;
  /** hung in the world, but only shown while somebody is walking about */
  root: Group;
  /** what a gate's veil is drawn with */
  noise: Texture;
  glows: GlowBatch;
  /** this world's gate, in the tunnel's mouth, and where it stands */
  gate: Gate;
  mouth: { x: number; y: number; z: number };
  /** this mountain's own stone was used with no way open: the tower is hailed, and answers */
  hail(): void;
  say(lines: string[], seconds?: number): void;
  rand(): number;
}

/** The shrine's three stones and the gate at the front of its stage. A stone opens the way to its
 *  place: its sign burns, and the gate fills with that place's light, and hums. Walking through
 *  the gate while it is lit is what does it. Whoever does is taken as they are from the Overlook's
 *  beach: off the stage, out across the valley and into the gate in the tunnel's mouth, its light
 *  filling the frame. Nothing is asked of anybody but to walk. */
export class Passage {
  readonly interactables: Interactable[] = [];
  private warp: Warp;
  private sparks: Particles;
  private veil: Mesh;
  private mat: ShaderMaterial;
  private glow: number;
  private idle: number[];
  /** which place the veil was last coloured for */
  private lit = -1;
  /** how far past the gate the walker was a moment ago (null: not in its opening) */
  private last: number | null = null;
  private hum = 0;
  /** something being said plainly in the middle of the frame, and how much longer it is up for */
  private said: { words: string; more: string; color: RGBA; t: number } | null = null;

  constructor(private c: PassageCtx, private shrine: Shrine) {
    const e = c.engine;
    this.sparks = new Particles(e.shared, 110, 'add', 2, 0);
    c.root.add(this.sparks.points);
    const m = c.mouth;
    this.warp = new Warp({ engine: e, glows: c.glows, spray: this.sparks, gate: c.gate, arch: { x: m.x, z: m.z, base: m.y, mid: 3.3 }, hail: c.hail, rand: c.rand, door: true });
    const out = new Vector3(D[0], 0, D[1]);
    this.idle = shrine.stones.map((s) => c.glows.add(s.x, s.y, s.z, 0.75, [0, 0, 0]));
    shrine.stones.forEach((s, i) => {
      const w = WORLDS[i];
      const sign = new Vector3(s.x, s.y, s.z);
      const use = this.warp.add(w, sign, out, SIGNS[i]);
      this.interactables.push({
        id: `stone-${i}`,
        label: () => this.warp.label(w),
        center: sign,
        radius: 0.55,
        walkOnly: true,
        marker: false,
        hidden: () => e.carried,
        onClick: () => {
          const before = this.warp.bound;
          use();
          this.told(i, before !== null);
        },
      });
    });

    // the veil: a sheet of light in the gate's opening, there only while a way is open
    const g = shrine.gate;
    const hw = g.width / 2;
    const b = new Builder();
    b.translate(g.x, g.y + 0.02, g.z).rotateY(Math.atan2(g.fx, g.fz));
    b.quad([-hw, 0, 0], [hw, 0, 0], [hw, g.height, 0], [-hw, g.height, 0], [0, 0, g.width / 20, g.height / 21], [1, 1, 1], [1, 1, 1], [0.3, 0.3, 0.3], [0.3, 0.3, 0.3]);
    this.mat = psxMaterial(e.shared, { map: c.noise, lit: false, blend: 'add', twoSided: true, alpha: 0, tint: [1, 1, 1], uv: [1, 1, 0.01, 0.05] });
    this.veil = new Mesh(b.build(), this.mat);
    this.veil.frustumCulled = false;
    this.veil.renderOrder = 12;
    this.veil.visible = false;
    c.root.add(this.veil);
    this.glow = c.glows.add(g.x, g.y + g.height * 0.5, g.z, 2.4, [0, 0, 0]);
  }

  /** What using a stone came to. A way that has opened is said plainly, with what to do about it. */
  private told(i: number, wasOpen: boolean) {
    const w = WORLDS[i];
    const to = this.warp.bound;
    const c = SIGNS[i];
    if (to === w) this.shout(`The way to ${w.title} is open.`, 'Walk through the gate.', [Math.min(1, c[0]), Math.min(1, c[1]), Math.min(1, c[2]), 1]);
    else if (wasOpen && !to) {
      this.said = null;
      this.c.say(['The way is shut'], 3);
    } else if (!to && w.id === this.c.engine.level?.id) this.c.say([`${G.rune(w.rune)}  ${w.title}`, 'This mountain. The fox keeps it'], 5);
  }

  /** Say something plainly in the middle of the frame for a few seconds: a line, and a shorter one under it. */
  shout(words: string, more: string, color: RGBA = HUD_EMBER, seconds = 4.5) {
    this.said = { words, more, color, t: seconds };
  }

  /** While somebody is walking about. */
  tick(dt: number, pl: Player) {
    this.warp.tick(dt);
    const g = this.shrine.gate;
    const dx = pl.x - g.x;
    const dz = pl.z - g.z;
    const along = dx * g.fx + dz * g.fz;
    const inside = Math.abs(dx * g.fz - dz * g.fx) < g.width / 2 && Math.abs(pl.y - g.y) < 1.2 && Math.abs(along) < 1.5;
    // through the gate while it is lit, from either side: taken
    if (inside && this.last !== null && along * this.last < 0) this.warp.through();
    this.last = inside ? along : null;
    // the lit gate hums, for anybody near enough to hear it
    if (this.warp.open > 0.5 && !this.warp.taking && (this.hum -= dt) <= 0) {
      this.hum = 1.1;
      const k = clamp(1 - Math.hypot(dx, dz, pl.y - g.y) / 28) ** 2;
      if (k > 0.01) {
        const a = this.c.engine.audio;
        a.tone({ f: a.hz(-12), dur: 2.4, type: 'sine', gain: 0.075 * k, attack: 0.8, send: 0.5 });
        a.tone({ f: a.hz(-5), dur: 2.4, type: 'triangle', gain: 0.022 * k, attack: 1.0, lp: 700, send: 0.7 });
      }
    }
  }

  /** Every frame that any of it is drawn. `on` is 0 when nobody is out there to see it. */
  update(dt: number, time: number, on: number) {
    const g = this.c.glows;
    if (this.said && (this.said.t -= dt) <= 0) this.said = null;
    // the three stones burn low, each in its own place's colour
    this.idle.forEach((id, i) => {
      const k = on * (0.75 + 0.25 * Math.sin(time * 2.1 + i * 2));
      g.setColor(id, SIGNS[i][0] * k, SIGNS[i][1] * k, SIGNS[i][2] * k);
    });
    const to = this.warp.bound;
    const open = this.warp.open * on;
    if (to) {
      const i = WORLDS.indexOf(to);
      if (i !== this.lit) {
        this.lit = i;
        (this.mat.uniforms.uTint.value as Vector3).set(SIGNS[i][0], SIGNS[i][1], SIGNS[i][2]);
      }
    }
    this.veil.visible = open > 0.01;
    // (brighter still for the moment somebody is taken through it)
    const flare = this.warp.taking ? 0.6 : 0;
    this.mat.uniforms.uAlpha.value = open * (0.7 + 0.1 * Math.sin(time * 1.7) + flare);
    const c = SIGNS[Math.max(0, this.lit)];
    const k = open * (0.42 + 0.06 * Math.sin(time * 1.7) + flare * 0.5);
    g.setColor(this.glow, c[0] * k, c[1] * k, c[2] * k);
    this.sparks.update(dt, time);
  }

  /** The gate's light filling the frame as somebody is taken; and whatever is being said. */
  hud(hud: Hud) {
    this.warp.hud(hud);
    const e = this.c.engine;
    if (this.said && e.exploring && !e.inScope && !this.warp.taking) hud.shout(this.said.words, { words: this.said.more, color: this.said.color });
  }

  /** Somebody stepped in, or back out: no way is open. */
  explore(on: boolean) {
    this.warp.explore(on);
    this.last = null;
    this.said = null;
    this.veil.visible = false;
  }
}
