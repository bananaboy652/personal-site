// THE OVERLOOK, ON FOOT
// Everything that is only found by stepping into the scene and walking about:
// a stair down the cliff, the inside of the tent and the cabin, a swing,
// steps up onto the pier, three carved stones on the beach, a
// cairn and a second telescope on the far headland, a jetty at the foot of the
// tower with somebody's boat tied to it, the tower's door and what is behind
// it (keep.ts), a floatplane kept round the point from the pier (dock.ts),
// boards to jump from by the telescope and a rope back up the cliff (edge.ts),
// a blanket by the fire to sit on, and the old net fishery (tidal.ts).
//
// The camp's own framed view is not to change. So: nothing here stands on the
// cliff top where that view could see it (the stair hangs below the lip of
// the shoulder, under a pine; what is in the tent is only there on foot); the
// rest is down in the valley or far out, a few dark pixels at most; and every
// light and glow here is driven only while somebody is walking, and put out
// again when they step back (see explore()).
import { type BufferAttribute, type Group, Mesh, type ShaderMaterial, type Texture, Vector3 } from 'three';
import { dirFrom, pointLight } from '../../engine/atmos';
import { type BakedLight, Builder, type V3 } from '../../engine/builder';
import type { Engine, Interactable } from '../../engine/engine';
import { G, runeRows } from '../../engine/font';
import type { FlameBatch, GlowBatch, Particles } from '../../engine/fx';
import { EMBER as HUD_EMBER, type Hud, INK, MUTED } from '../../engine/hud';
import type { Gate } from '../../engine/kit';
import { type RGB, TAU, clamp, lerp, rad, rng, smooth } from '../../engine/math';
import type { Player, Vehicle } from '../../engine/player';
import { psxMaterial } from '../../engine/shaders';
import type { Solid } from '../../engine/solid';
import { type Textures, makeTexture } from '../../engine/textures';
import { Warp } from '../../engine/warp';
import { WORLDS, nextWorld } from '../../engine/worlds';
import { Dock, LANTERN_MID, lanternHead } from './dock';
import { Edge } from './edge';
import { LANYARD, WHEEL } from './harbour';
import { Keep } from './keep';
import { MOODS, MOOD_ORDER, type Mood } from './moods';
import { ROAD, SEA, TOP_WAY, brinkZ, heightAt } from './terrain';
import { Tidal } from './tidal';
import { laid, layPatch, layWay } from './ways';

/** The cabin by the shore. Its shell is built with the valley's other
 *  woodwork (from the camp it is the dark hut with a light on that it always
 *  was); its inside is built here. Lengths are in its own frame: x along it,
 *  z toward the camp, y up from its footing. */
export const CABIN = {
  x: -5, z: -183, yaw: 0.25, w: 7, h: 3.4, d: 5.5, wall: 0.25, floor: 0.8,
  /** the doorway in the east wall: from z to z */
  door: [-0.3, 1.0] as [number, number],
  /** the window in the south wall: from x to x, and from y to y */
  win: { x: [-0.25, 0.95] as [number, number], y: [1.55, 2.5] as [number, number] },
  /** The wide window in the north wall, the same way. It looks down the bay: from back in the room the
   *  gate and the foot of the tower are in it (the eaves hide the rest); from up at its sill, the whole of
   *  the tower, with the pier and its lamps off to the right. */
  view: { x: [-1.85, 0.65] as [number, number], y: [1.7, 3.0] as [number, number] },
  /** half the width of the roof at its eaves, and how high it rises */
  eave: 5.6 * Math.SQRT1_2, rise: 2.6,
  /** where the stove's flue goes up: through the ceiling inside, and out of the roof as the stovepipe (x, z) */
  flue: [-2.55, -1.85] as [number, number],
};
export const cabinY = () => heightAt(CABIN.x, CABIN.z) - 0.3;
/** A point given in the cabin's own frame, in the world. */
export function cabinPoint(lx: number, ly: number, lz: number) {
  const cs = Math.cos(CABIN.yaw);
  const sn = Math.sin(CABIN.yaw);
  return new Vector3(CABIN.x + lx * cs + lz * sn, cabinY() + ly, CABIN.z - lx * sn + lz * cs);
}
/** The candle end on the sill of the cabin's south window, in the cabin's own frame: where it stands,
 *  and the middle of its flame, which is where the valley hangs the glow that the camp sees. */
const CANDLE = { x: (CABIN.win.x[0] + CABIN.win.x[1]) / 2 + 0.3, z: CABIN.d / 2 - CABIN.wall + 0.09, flame: 0.17 };
export const candleAt = () => cabinPoint(CANDLE.x, CABIN.win.y[0] + CANDLE.flame, CANDLE.z);
/** The daylight in the cabin (Explore.relight). How bright the sun or the moon lies on what it reaches
 *  through the north window (the moon as bright as the sun: a patch of moonlight is the thing to see), and
 *  how strong the sky's light is on what faces the window; how far into the room the sky's light carries,
 *  in metres; how much of the open air's own light the roof keeps off; and how soft the edge of a patch
 *  of sun is, in metres. */
const BEAM = 2;
const SKY = 3.5;
const SKY_REACH = 9;
const SHADE = 0.3;
const SOFT = 0.12;

/** The cabin from outside: four walls with a doorway in the east one (the side
 *  turned away from the camp, toward the trail), a window in the south one and
 *  a wide one in the north, corner posts, and the eaves, soffit and stovepipe
 *  of its roof. */
export function cabinShell(wood: Builder) {
  const { x, z, yaw, w, h, d, wall: T, floor, door, win, view, eave: E, rise } = CABIN;
  const a: RGB = [0.55, 0.5, 0.48];
  const b: RGB = [0.8, 0.75, 0.7];
  const mix = (t: number): RGB => [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)];
  const trim: RGB = [0.42, 0.38, 0.37];
  const trimHi: RGB = [0.6, 0.55, 0.52];
  const at = () => wood.reset().translate(x, cabinY(), z).rotateY(yaw);
  // the west wall; and the north wall, round its window
  at().translate(-w / 2 + T / 2, 0, 0).box(T, h, d - 2 * T, a, b, 0.3);
  const nz = -d / 2 + T / 2;
  const [vx0, vx1] = view.x;
  const [vy0, vy1] = view.y;
  at().translate((-w / 2 + vx0) / 2, 0, nz).box(vx0 + w / 2, h, T, a, b, 0.3);
  at().translate((vx1 + w / 2) / 2, 0, nz).box(w / 2 - vx1, h, T, a, b, 0.3);
  at().translate((vx0 + vx1) / 2, 0, nz).box(vx1 - vx0, vy0, T, a, mix(vy0 / h), 0.3);
  at().translate((vx0 + vx1) / 2, vy1, nz).box(vx1 - vx0, h - vy1, T, mix(vy1 / h), b, 0.3);
  // the south wall, round its window
  const sz = d / 2 - T / 2;
  const [wx0, wx1] = win.x;
  const [wy0, wy1] = win.y;
  at().translate((-w / 2 + wx0) / 2, 0, sz).box(wx0 + w / 2, h, T, a, b, 0.3);
  at().translate((wx1 + w / 2) / 2, 0, sz).box(w / 2 - wx1, h, T, a, b, 0.3);
  at().translate((wx0 + wx1) / 2, 0, sz).box(wx1 - wx0, wy0, T, a, mix(wy0 / h), 0.3);
  at().translate((wx0 + wx1) / 2, wy1, sz).box(wx1 - wx0, h - wy1, T, mix(wy1 / h), b, 0.3);
  // the east wall, round its doorway
  const ex = w / 2 - T / 2;
  const z0 = -d / 2 + T;
  const z1 = d / 2 - T;
  at().translate(ex, 0, (z0 + door[0]) / 2).box(T, h, door[0] - z0, a, b, 0.3);
  at().translate(ex, 0, (door[1] + z1) / 2).box(T, h, z1 - door[1], a, b, 0.3);
  at().translate(ex, floor + 2.25, (door[0] + door[1]) / 2).box(T, h - floor - 2.25, door[1] - door[0], b, b, 0.3);
  at().translate(ex, 0, (door[0] + door[1]) / 2).box(T, floor, door[1] - door[0], a, a, 0.3);
  // posts at the corners, standing a little proud of the walls
  for (const cx of [-1, 1]) for (const cz of [-1, 1]) at().translate(cx * (w / 2 - 0.1), 0, cz * (d / 2 - 0.1)).box(0.32, h, 0.32, trim, trimHi, 0.5);
  // the window: a frame, a sill, bars across it and a pair of shutters folded back
  const wm = (wx0 + wx1) / 2;
  const ww = wx1 - wx0;
  const wh = wy1 - wy0;
  const out = d / 2;
  at().translate(wm, wy0 - 0.09, out + 0.01).box(ww + 0.3, 0.09, 0.16, trim, trimHi, 1);
  at().translate(wm, wy1, out).box(ww + 0.2, 0.09, 0.06, trim, trimHi, 1);
  for (const side of [-1, 1]) at().translate(wm + side * (ww / 2 + 0.045), wy0, out).box(0.09, wh, 0.06, trim, trimHi, 1);
  at().translate(wm, wy0, out - T / 2).box(0.04, wh, 0.04, trim, trimHi, 1);
  at().translate(wm, wy0 + wh / 2 - 0.02, out - T / 2).box(ww, 0.04, 0.04, trim, trimHi, 1);
  for (const side of [-1, 1]) at().translate(wm + side * (ww / 2 + 0.42), wy0 - 0.02, out + 0.02).box(0.56, wh + 0.06, 0.035, [0.4, 0.44, 0.46], [0.56, 0.62, 0.64], 0.9);
  // the north window: a frame and a sill, and one post up the middle of it (no bars: it is there to be looked out of)
  const vm = (vx0 + vx1) / 2;
  const vw = vx1 - vx0;
  const vh = vy1 - vy0;
  at().translate(vm, vy0 - 0.09, -out - 0.01).box(vw + 0.3, 0.09, 0.16, trim, trimHi, 1);
  at().translate(vm, vy1, -out).box(vw + 0.2, 0.09, 0.06, trim, trimHi, 1);
  for (const side of [-1, 1]) at().translate(vm + side * (vw / 2 + 0.045), vy0, -out).box(0.09, vh, 0.06, trim, trimHi, 1);
  at().translate(vm, vy0, -out + T / 2).box(0.06, vh, 0.06, trim, trimHi, 1);
  // boards round the doorway
  const dm = (door[0] + door[1]) / 2;
  for (const dz of door) at().translate(w / 2 + 0.01, floor, dz + (dz < dm ? -0.05 : 0.05)).box(0.05, 2.3, 0.1, trim, trimHi, 1);
  at().translate(w / 2 + 0.01, floor + 2.25, dm).box(0.05, 0.1, door[1] - door[0] + 0.2, trim, trimHi, 1);
  // under the eaves: a soffit all the way round and a board along the edge, so the roof is a roof from below too
  const so: RGB = [0.46, 0.42, 0.4];
  for (const side of [-1, 1]) {
    at().translate(0, h - 0.05, side * (d / 2 + E) / 2).box(2 * E, 0.05, E - d / 2, so, so, 0.5);
    at().translate(side * (w / 2 + E) / 2, h - 0.05, 0).box(E - w / 2, 0.05, d, so, so, 0.5);
    at().translate(0, h - 0.15, side * E).box(2 * E + 0.08, 0.2, 0.07, trim, trimHi, 0.5);
    at().translate(side * E, h - 0.15, 0).box(0.07, 0.2, 2 * E + 0.08, trim, trimHi, 0.5);
  }
  // the stovepipe comes out through the roof, with a hat on it
  const iron: RGB = [0.32, 0.32, 0.36];
  const [px, pz] = CABIN.flue;
  const through = h + rise * (1 - Math.max(Math.abs(px), Math.abs(pz)) / E);
  at().translate(px, through - 0.25, pz).prism(0.11, 0.11, 1.3, 6, { color: iron, colorTop: [0.22, 0.22, 0.26] });
  at().translate(px, through + 1.1, pz).prism(0.22, 0.03, 0.16, 6, { color: iron, colorTop: iron, capBottom: true });
}

/** The timber ramp that carries the pickup's track from the cliff top down to the valley floor: where it
 *  leaves the top, where it lands, and how wide its deck is. It is only there while somebody is in the world. */
export const TRESTLE = { top: [43.9, -3.3] as [number, number], foot: [-45.9, -133.3] as [number, number], width: 5, level: 8, ease: 0.16 };
/** Pines that would stand in the ramp's way (by their place in plantPines()), to be taken away while it is
 *  there. As it runs now it clears the tops of all of them, so there are none. */
export const FELLED: number[] = [];
/** How far below its head the ramp's deck is, as a share of its whole fall, a given share of the way
 *  along its slope: it leaves the cliff level, tips over gently, and then runs straight down. */
const rampFall = (u: number) => (u <= TRESTLE.ease ? (u * u) / (TRESTLE.ease * (2 - TRESTLE.ease)) : (2 * u - TRESTLE.ease) / (2 - TRESTLE.ease));
/** The pickup's track across the cliff top, from where it is parked round to the head of the ramp. */
export const TRACK_TOP: [number, number][] = [[17.6, -3.6], [22, 2.6], [29.5, 10.2], [36.5, 15.6], [43, 17.5], [47, 16.4], [49.9, 13.5], [51, 9.5], [49.6, 4.9], [46.6, 0.6]];
/** ...and along the valley floor, from the foot of the ramp to the trail and down it to the pier. */
export const TRACK_VALLEY: [number, number][] = [[-45.9, -133.3], [-47.2, -139.2], [-43.8, -144.4], [-39.3, -145.8], [-30, -146], [-20, -145], [-10, -143.2], [-2, -142.6], [3.5, -144.5], [7, -152], [8.8, -162], [10.5, -176], [10.4, -190], [12.2, -199]];

/** A brass-bound telescope on a wooden tripod, standing at (x, y, z) with y the
 *  ground there. `aim` is the compass bearing it points along, in radians;
 *  `tilt` how far above level. Legs go into `wood`, the instrument into `metal`. */
export function buildTelescope(wood: Builder, metal: Builder, x: number, y: number, z: number, aim: number, tilt: number) {
  const LEG: RGB = [0.75, 0.7, 0.65];
  const BRASS: RGB = [1.9, 1.42, 0.66];
  const BRASS_HI: RGB = [2.5, 1.95, 0.98];
  const TUBE: RGB = [0.9, 0.9, 1];
  const TUBE_HI: RGB = [1.2, 1.2, 1.3];
  const DARK_IRON: RGB = [0.55, 0.55, 0.62];
  // the tripod: three legs meeting under a hub, a spreader a third of the way up, and feet
  for (let i = 0; i < 3; i++) {
    const a = (i / 3) * TAU + 0.3;
    wood.reset().translate(x, y, z).rotateY(a).translate(0.42, 0, 0).rotateZ(0.3).box(0.05, 1.42, 0.05, LEG);
    wood.reset().translate(x, y + 0.52, z).rotateY(a + Math.PI / 3).translate(0.13, 0, 0).box(0.028, 0.028, 0.46, LEG);
    metal.reset().translate(x, y - 0.02, z).rotateY(a).translate(0.43, 0, 0).box(0.09, 0.06, 0.09, DARK_IRON);
  }
  metal.reset().translate(x, y + 1.27, z).prism(0.075, 0.06, 0.1, 6, { color: DARK_IRON, colorTop: [0.8, 0.8, 0.9], capTop: true, capBottom: true });
  // the instrument, built along its own length: +Y is the way it points, +Z is its top
  const at = () => metal.reset().translate(x, y + 1.38, z).rotateY(-aim).rotateX(-(Math.PI / 2 - tilt));
  // a saddle under it, on the hub
  at().translate(0, -0.05, -0.15).box(0.1, 0.1, 0.09, BRASS, BRASS_HI);
  // the tube
  at().translate(0, -0.38, 0).prism(0.074, 0.094, 1.0, 8, { color: TUBE, colorTop: TUBE_HI, uRepeat: 1, vRepeat: 1, capBottom: true });
  // the dew shield at the far end, with the glass set a little way in
  at().translate(0, 0.56, 0).prism(0.108, 0.108, 0.18, 8, { color: [0.74, 0.74, 0.84], colorTop: [0.95, 0.95, 1.05] });
  at().translate(0, 0.725, 0).prism(0.1, 0.1, 0.004, 8, { color: [0.5, 0.9, 1.5], colorTop: [0.5, 0.9, 1.5], capTop: true });
  // brass rings round it
  for (const [ry, rr] of [[0.545, 0.118], [0.12, 0.098], [-0.39, 0.086]] as const) at().translate(0, ry, 0).prism(rr, rr, 0.034, 8, { color: BRASS, colorTop: BRASS_HI, capTop: true, capBottom: true });
  // the draw tube and the eyepiece
  at().translate(0, -0.55, 0).prism(0.046, 0.046, 0.17, 6, { color: BRASS, colorTop: BRASS_HI });
  at().translate(0, -0.63, 0).prism(0.05, 0.058, 0.08, 6, { color: [0.45, 0.45, 0.52], colorTop: DARK_IRON, capBottom: true, capTop: true });
  // a knob to focus it with
  at().translate(0.07, -0.3, 0).rotateZ(-Math.PI / 2).prism(0.022, 0.022, 0.07, 5, { color: BRASS, colorTop: BRASS_HI, capTop: true });
  // a finder on top, on two small stalks
  at().translate(0, 0.04, 0.135).prism(0.02, 0.024, 0.4, 5, { color: TUBE, colorTop: TUBE_HI, capTop: true, capBottom: true });
  for (const fy of [0.11, 0.37]) at().translate(0, fy, 0.105).box(0.02, 0.03, 0.05, BRASS, BRASS_HI);
}

export interface Ctx {
  engine: Engine;
  root: Group;
  tex: Textures;
  glows: GlowBatch;
  flames: FlameBatch;
  solid: Solid;
  /** a pool of small bright points, for spray */
  spray: Particles;
  gate: Gate;
  boat: Vehicle;
  fire: Vector3;
  /** the lantern post at the head of the trail */
  lantern: Vector3;
  arch: { x: number; z: number; yaw: number; base: number };
  tower: { x: number; z: number };
  pierEnd: { x: number; z: number; dx: number; dz: number };
  /** a ring on the sea */
  ripple(x: number, z: number, strength: number): void;
  /** have the visitor from the deep come up at this spot, heading this way (radians, as an object's rotation.y) */
  surface(x: number, z: number, yaw: number): void;
  /** the tower gives its answer */
  answer(): void;
  /** the tower is called on from the beach, and answers */
  hail(): void;
  /** is it up at the moment */
  surfaced(): boolean;
  rand(): number;
  /** the hour as its light stands this frame (part-way between two, while one is turning into the next) */
  light(): Mood;
  /** which hour it is, by name */
  hour(): string;
  /** go straight to another hour: somebody has slept through to it */
  wakeAt(name: string): void;
}

interface Lamp {
  /** its glow in the batch (-1: it has none, and is only light on things) */
  glow: number;
  pos: Vector3;
  color: RGB;
  size: number;
  /** how near you must be for it to be lit at all, and its light on things round it */
  near: number;
  light?: number;
  /** how much stronger its light on things is than its own glow */
  gain: number;
  on: () => number;
}

interface Note {
  id: string;
  pages: string[][];
  page: number;
  at: Vector3;
  /** how far you can go from it before it is put down */
  leash: number;
  map?: boolean;
}

const WOOD_A: RGB = [0.62, 0.56, 0.5];
const WOOD_B: RGB = [0.92, 0.85, 0.77];
const DARK: RGB = [0.42, 0.38, 0.36];

/** A length of timber from one point to another. */
function strut(b: Builder, p: V3, q: V3, w: number, d: number, c: RGB, c2: RGB = c) {
  const dx = q[0] - p[0], dy = q[1] - p[1], dz = q[2] - p[2];
  const len = Math.hypot(dx, dy, dz);
  b.reset().translate(p[0], p[1], p[2]).rotateY(Math.atan2(dx, dz)).rotateX(Math.acos(dy / len)).box(w, len, d, c, c2, 1);
  b.reset();
}

/** The blanket by the fire: where it lies, and the way whoever sits on it is turned to look (across
 *  the fire to the tent and the telescope, with the tower under the moon beyond). */
const SEAT = { at: [5.07, -7.46] as [number, number], yaw: 5, pitch: -9 };

/** The three places in the order the gate goes round them, starting from here. */
const ROUND = (() => {
  const out: (typeof WORLDS)[number][] = [];
  let w = WORLDS.find((x) => x.id === 'overlook') ?? WORLDS[0];
  for (let i = 0; i < WORLDS.length; i++) {
    out.push(w);
    w = nextWorld(w.id);
  }
  return out;
})();
/** How far round the gate's way a place is from here, in a word or two. */
const wayRound = (id: string) => ['here', 'through the gate', 'through it twice'][Math.max(0, ROUND.findIndex((w) => w.id === id))] ?? 'further on';

/** The swing: how far below its beam the seat hangs and how far below it the rider's eye is (metres); how
 *  hard it is pulled back to rest (gravity over length: radians a second, a second); how far round it
 *  can go (a bit over level); how far it sways with somebody sat on it doing nothing; and how many times
 *  the speed a swing had it throws whoever lets go at the top of one. */
const SWING = { seat: 2.66, eye: 1.86, pull: 3.7, top: 1.85, easy: 0.12, fling: 4 };

export class Explore {
  readonly interactables: Interactable[] = [];
  /** 1 while the lantern at the head of the stair is lit */
  lantern = 1;

  private lamps: Lamp[] = [];
  private note: Note | null = null;
  private meshes: Mesh[] = [];
  private runeMat!: ShaderMaterial;
  private runeMesh!: Mesh;
  private tentMesh!: Mesh;
  private runeTex = makeTexture(24, 8, (x, y) => {
    const rows = runeRows(Math.floor(x / 8));
    const row = rows[7 - y];
    return [1, 1, 1, row && row[x % 8] === '#' ? 1 : 0];
  }, false);
  private tmp = new Vector3();
  private tmp2 = new Vector3();
  private tmp3 = new Vector3();
  private last = new Vector3();
  private stroke = 0;
  private wake = 0;
  private lap = 0;
  private hum = 0;
  private fish = 6;
  private deep = 30;
  private inGate = false;
  private owlNear = false;
  private stoveFlame = 0;
  private stoveHeat = 0;
  /** the mouth of the stove; whether it has warmed anybody's hands yet this visit; and how many seconds the frame goes on saying so */
  private stoveAt = new Vector3();
  private warmed = false;
  private warmth = 0;
  private candleFlame = 0;
  /** the bunk: where whoever sleeps in it lies, and the way their feet point */
  private bunk = { at: new Vector3(), yaw: 0 };
  /** somebody asleep in it: the hour they wake at, how far through it they are, and seconds into that */
  private nap: { to: string; stage: 'down' | 'out' | 'dark'; t: number } | null = null;
  /** The room: every mesh in the cabin that has its light worked into its corners, with the lamplight
   *  alone as it was built (see relight for the daylight that is added to it). */
  private room: { mesh: Mesh; lamps: Float32Array; twoSided: boolean }[] = [];
  /** the hour the room's daylight was last worked out for */
  private litFor: Mood | null = null;
  /** The north window, in the world: the middle of its opening on the inside face of the wall, the way
   *  along it, the way in through it, half its width and height, how thick the wall is, and the edge of
   *  the eaves over it (how high, and how far out from the wall). */
  private pane = { at: new Vector3(), along: new Vector3(), into: new Vector3(), hw: 0, hh: 0, wall: 0, eaveY: 0, eaveOut: 0 };
  private cairnFlame = 0;
  // the swing
  private swing!: Mesh;
  private swingAt = new Vector3();
  private swingYaw = 0;
  private swingA = 0;
  private swingV = 0;
  private seated = false;
  /** its angle a frame ago, how long somebody has been sat on it, and whether they have been told the keys */
  private swingWas = 0;
  private sat = 0;
  private swung = false;
  private swingDir = 0;
  private creak = 2;
  private lapping = 3;
  private flap = 4;
  private stones: { pos: Vector3; world: number }[] = [];
  private doorPos = new Vector3();
  /** the small flames in the stair's lanterns */
  private lampFlames: number[] = [];
  private flies: { glow: number; at: Vector3; ph: number }[] = [];
  private haul: { t: number; from: Vector3; to: Vector3 } | null = null;
  /** the middle of the head and foot of each flight of the stair, top to bottom (handy for checking it can be walked) */
  readonly stairPath: Vector3[] = [];
  /** Things made of boards, as boxes lying flat: [middle x, middle z, turn about Y, half width, half length, lowest y, highest y].
   *  Whoever stands inside one is standing on wood. */
  readonly boards: number[][] = [];
  /** where the floatplane is kept (dock.ts) */
  readonly dock: Dock;
  private tidal?: Tidal;
  /** the three stones on the beach, and what using one does (engine/warp.ts) */
  readonly warp: Warp;
  /** the boards to jump from, what they have to say, and the rope back up (edge.ts) */
  readonly edge: Edge;
  /** the tower's door and what is behind it (keep.ts) */
  keep!: Keep;
  /** the middle of the jetty at the tower's foot */
  quay = { x: 0, z: 0 };
  /** the same, for things made of metal */
  private plates: number[][] = [];
  /** the ramp and the pickup's tracks: built the first time somebody steps in, and shown only while they are in */
  private drive: Mesh[] | null = null;
  private ramp = { x: 0, z: 0, dx: 0, dz: 1, len: 1, y0: 0, y1: 0 };
  private rampSign = new Vector3();

  constructor(private c: Ctx) {
    const wood = new Builder();
    const walk = new Builder();          // the parts of the woodwork that can be stood on (never drawn; only for collision)
    const stone = new Builder();
    const cloth = new Builder();
    const metal = new Builder();
    const inside = new Builder();        // the cabin's furniture, with the stove's light worked into it
    const soft = new Builder();          // its blankets, its rug and its papers, lit the same way
    const iron = new Builder();          // and its stove
    const tent = new Builder();        // what is in the tent: the one thing here that the camp's own view could see, so it is only there on foot
    const runes = new Builder();
    const glass = new Builder();         // the lit part of a lantern: drawn as bright as it is, whatever the hour (dock.ts)
    const tuft = new Builder();          // grass, where a little more of it is wanted
    const loose = new Builder();         // small things that lie on worn ground: flat stones, stones kicked to its edge, flowers
    const planks = new Builder();        // boards that lie in a path
    const ground = (x: number, z: number) => c.solid.floor(x, z, 1e9);

    const rails = new Builder();         // what keeps somebody on the stair: collided with, never drawn, and never stood on
    this.warp = new Warp({ engine: c.engine, glows: c.glows, spray: c.spray, gate: c.gate, arch: c.arch, hail: () => c.hail(), rand: c.rand });
    const trodden = new Builder();       // bare ground, where feet have worn it: laid on the land and textured as it is (ways.ts)
    const over = new Builder();          // the same, where it is laid over other worn ground
    this.buildStair(wood, walk, rails, planks);
    this.buildTent(tent);
    this.buildSeat(tent);
    this.buildCabin(wood, walk, inside, soft, iron, ground);
    this.buildSwing(wood, ground);
    this.buildShore(wood, walk, rails, stone, metal, runes, ground, trodden, over, tuft, loose);
    this.buildHeadland(wood, stone, metal, ground);
    this.buildTowerFoot(wood, walk, metal, cloth, runes, glass);
    this.thing('wind-chest', 'Turn the valve', WHEEL, 0.58, () => this.tidal?.blow(), 3.5);
    this.thing('lightship', 'Sound the foghorn', LANYARD, 0.45, () => this.tidal?.hail(), 3.4);
    this.buildFlies();
    this.dock = new Dock({
      engine: c.engine,
      root: c.root,
      tex: c.tex,
      solid: c.solid,
      rand: c.rand,
      pierFoot: { x: c.pierEnd.x - c.pierEnd.dx * 40, z: c.pierEnd.z - c.pierEnd.dz * 40 },
      fire: [c.fire.x, c.fire.z],
      thing: (id, label, center, radius, onClick, reach) => this.thing(id, label, center, radius, onClick, reach),
      lamp: (pos, color, size, near, light, on, gain) => this.lamp(pos, color, size, near, light, on, gain),
      read: (id, pages, at) => this.read(id, pages, at),
      boards: this.boards,
    });
    this.edge = new Edge({ engine: c.engine, root: c.root, tex: c.tex, solid: c.solid, boards: this.boards });
    this.interactables.push(...this.edge.interactables);
    // (the sign at the head of the pickup's ramp: the ramp itself is built the first time somebody steps in)
    {
      const [tx, tz] = TRESTLE.top;
      const [fx, fz] = TRESTLE.foot;
      const len = Math.hypot(fx - tx, fz - tz);
      const head = Math.atan2((fx - tx) / len, (fz - tz) / len);
      const sx = tx - ((fx - tx) / len) * 5 + Math.cos(head) * 3.3;
      const sz = tz - ((fz - tz) / len) * 5 - Math.sin(head) * 3.3;
      this.rampSign.set(sx, heightAt(sx, sz), sz);
      this.thing('ramp-sign', 'Read the sign', new Vector3(sx, this.rampSign.y + 1.3, sz), 0.6, () =>
        this.read('ramp-sign', [['THE OLD LOG RAMP.', 'ONE TRUCK AT A TIME.', 'LOW GEAR. MIND THE EDGE.']], this.rampSign),
      );
    }

    const shared = c.engine.shared;
    const add = (b: Builder, mat: ShaderMaterial, solid = false) => {
      if (!b.triangles) return null;
      const mesh = new Mesh(b.build(), mat);
      mesh.frustumCulled = false;
      c.root.add(mesh);
      this.meshes.push(mesh);
      if (solid) c.solid.add(mesh);
      return mesh;
    };
    add(wood, psxMaterial(shared, { map: c.tex.wood, vertexColors: true }));
    // (what lies on the land is drawn a hair nearer than it lies, and what lies on that a hair nearer again: ways.ts)
    add(trodden, laid(psxMaterial(shared, { map: c.tex.ground, vertexColors: true, twoSided: true, texFade: [70, 300] })));
    add(over, laid(psxMaterial(shared, { map: c.tex.ground, vertexColors: true, twoSided: true, texFade: [70, 300] }), 2.5));
    add(planks, laid(psxMaterial(shared, { map: c.tex.wood, vertexColors: true }), 2.5));
    add(loose, laid(psxMaterial(shared, { map: c.tex.stone, vertexColors: true, texFade: [120, 400] }), 3.5));
    add(tuft, psxMaterial(shared, { map: c.tex.tuft, vertexColors: true, cut: true, twoSided: true, wind: [0.07, 2.2, 1], windUv: true }));
    add(glass, psxMaterial(shared, { map: c.tex.white, lit: false, vertexColors: true }));
    add(stone, psxMaterial(shared, { map: c.tex.stone, vertexColors: true, texFade: [120, 400] }), true);
    add(cloth, psxMaterial(shared, { map: c.tex.canvas, vertexColors: true, twoSided: true }));
    // (What is solid of the metalwork is all of it but the tower's door, which opens. The door is added
    // last, after the Solid has had its look, and so can be left out of what is drawn as well: see keep.ts.)
    const metalSolid = new Mesh(metal.build());
    c.solid.add(metalSolid);
    metalSolid.geometry.dispose();
    const doorFrom = metal.triangles * 3;
    this.keep.slab(metal);
    this.keep.attach(add(metal, psxMaterial(shared, { map: c.tex.metal, vertexColors: true, texFade: [200, 600], fogScale: 0.6 })) as Mesh, doorFrom);
    // The cabin's room. Its lamplight was worked into every corner as it was built; what the hour puts on
    // top of that is worked in while somebody is walking about (relight), so each mesh keeps the lamplight
    // by itself to go back to. (Cloth gets in nobody's way: the rest is solid.)
    const room = (b: Builder, map: Texture, twoSided: boolean, solid: boolean) => {
      const mesh = add(b, psxMaterial(shared, { map, vertexColors: true, baked: true, twoSided }), solid);
      if (mesh) this.room.push({ mesh, lamps: Float32Array.from((mesh.geometry.attributes.light as BufferAttribute).array), twoSided });
    };
    room(inside, c.tex.wood, false, true);
    room(soft, c.tex.canvas, true, false);
    room(iron, c.tex.metal, false, true);
    this.tentMesh = add(tent, psxMaterial(shared, { map: c.tex.canvas, vertexColors: true, twoSided: true })) as Mesh;
    this.runeMat = psxMaterial(shared, { map: this.runeTex, lit: false, cut: true, twoSided: true, vertexColors: true, fogScale: 0.3, tint: [0, 0, 0] });
    this.runeMesh = add(runes, this.runeMat) as Mesh;
    // what can be stood on is collided with but never drawn
    const ghost = new Mesh(walk.build());
    c.solid.add(ghost);
    ghost.geometry.dispose();
    const fence = new Mesh(rails.build());
    c.solid.add(fence, { floor: false });
    fence.geometry.dispose();
    this.paintRunes();
  }

  /* ---- building ---- */

  /** A wooden stair down the cliff face to the valley floor, from the shoulder
   *  a few steps west of the lantern post. It hangs just off the rock. There is
   *  a rail down both sides of every flight and round every landing: nobody
   *  walks off it by accident, and anybody who wants to jumps over. What is
   *  walked on is a ramp to each flight, never drawn (the treads are only
   *  drawn): a head goes down it level, and not like a hammer. */
  private buildStair(wood: Builder, walk: Builder, rails: Builder, planks: Builder) {
    const RISE = 0.24;
    const RUN = 0.32;
    const N = 15;
    /** half the width of a flight */
    const HALF = 0.6;
    /** how far a landing runs on past the foot of a flight */
    const LAND = 1.7;
    // (well along the shoulder from the lantern: nearer the notch, the camp looks straight across at the rock face)
    const xA = -14;
    // where the cliff's surface is, at a given height
    const face = (x: number, y: number) => {
      let lo = brinkZ(x) - 34;
      let hi = brinkZ(x) + 0.5;
      for (let i = 0; i < 22; i++) {
        const mid = (lo + hi) / 2;
        if (heightAt(x, mid) > y) hi = mid;
        else lo = mid;
      }
      return (lo + hi) / 2;
    };
    /** Boards: one rectangle, from x to x and from z to z, with its top at y. A landing is stood on; a tread is only seen. */
    const slab = (xa: number, xb: number, za: number, zb: number, y: number, h = 0.09, stood = true) => {
      const [cx, cz, w, d] = [(xa + xb) / 2, (za + zb) / 2, Math.abs(xb - xa), Math.abs(zb - za)];
      wood.reset().translate(cx, y - h, cz).box(w, h, d, WOOD_A, WOOD_B, 0.7);
      if (stood) walk.reset().translate(cx, y - h, cz).box(w, h, d);
      this.boards.push([cx, cz, 0, w / 2 + 0.1, d / 2 + 0.1, y - 0.5, y + 0.6]);
    };
    const post = (x: number, y: number, z: number) => {
      const g = heightAt(x, z) - 0.3;
      if (y - g > 0.2) wood.reset().translate(x, g, z).box(0.13, y - g, 0.13, DARK, WOOD_A, 0.7);
    };
    /** A rail from one place on the boards to another: a bar at the hand and one at the knee, an upright
     *  every stride or so, and (never drawn) something solid from under the boards to the top of the top
     *  bar and no higher: it is walked into, and it is jumped over. */
    const rail = (ax: number, ay: number, az: number, bx: number, by: number, bz: number) => {
      const flat = Math.hypot(bx - ax, bz - az);
      if (flat < 0.15) return;
      strut(wood, [ax, ay + 0.95, az], [bx, by + 0.95, bz], 0.07, 0.07, WOOD_A, WOOD_B);
      strut(wood, [ax, ay + 0.5, az], [bx, by + 0.5, bz], 0.05, 0.05, DARK, WOOD_A);
      const ups = Math.max(1, Math.round(flat / 1.45));
      for (let k = 0; k <= ups; k++) {
        const u = k / ups;
        wood.reset().translate(lerp(ax, bx, u), lerp(ay, by, u) - 0.1, lerp(az, bz, u)).box(0.07, 1.08, 0.07, WOOD_A, WOOD_B, 0.7);
      }
      rails.reset().quad([ax, ay - 0.3, az], [bx, by - 0.3, bz], [bx, by + 1.0, bz], [ax, ay + 1.0, az]);
    };
    /** A lantern standing on the corner of a landing, at the height of the rail: a short post, a cage, a
     *  cap, and a small flame in it. Lit only while somebody is walking about. */
    const lantern = (x: number, y: number, z: number, near: number) => {
      wood.reset().translate(x, y - 0.1, z).box(0.1, 1.08, 0.1, DARK, WOOD_A, 0.7);
      const iron: RGB = [0.32, 0.3, 0.32];
      const top = y + 0.98;
      wood.reset().translate(x, top, z).box(0.19, 0.03, 0.19, iron);
      for (const [cx, cz] of [[-0.075, -0.075], [0.075, -0.075], [-0.075, 0.075], [0.075, 0.075]]) wood.reset().translate(x + cx, top + 0.03, z + cz).box(0.02, 0.23, 0.02, iron);
      wood.reset().translate(x, top + 0.26, z).rotateY(Math.PI / 4).prism(0.17, 0.025, 0.11, 4, { color: iron, colorTop: [0.5, 0.47, 0.48], capBottom: true });
      const at = new Vector3(x, top + 0.14, z);
      this.lamp(at, [1.1, 0.7, 0.34], 0.36, near, 6);
      this.lampFlames.push(this.c.flames.add(x, top + 0.045, z, 0.07, 0.13, 0));
    };

    // -- where it goes: each flight runs along the face, keeping clear of the rock all the way, and the next comes back under it, a little further out
    interface Flight { x: number; y: number; dir: number; z: number; n: number; x1: number; y1: number }
    const flights: Flight[] = [];
    const y0 = heightAt(xA, brinkZ(xA) + 0.6) - 0.5;
    const z0 = face(xA, y0 - 0.35) - 0.85;
    {
      let [x, y, z, dir] = [xA, y0, z0, -1];
      for (let f = 0; f < 12; f++) {
        let zf = z;
        for (let i = 1; i <= N; i++) zf = Math.min(zf, face(x + dir * (i - 0.5) * RUN, y - i * RISE - 0.35) - 0.8);
        zf = Math.max(zf, z - 2.6);
        let n = 0;
        for (let i = 1; i <= N; i++) {
          if (y - i * RISE <= heightAt(x + dir * (i - 0.5) * RUN, zf) + 0.1) break;
          n = i;
        }
        flights.push({ x, y, dir, z: zf, n, x1: x + dir * n * RUN, y1: y - n * RISE });
        // (it has reached the ground)
        if (n < N) break;
        x += dir * n * RUN;
        y -= n * RISE;
        z = zf - 1.3;
        dir = -dir;
      }
    }

    // -- the head of it: a landing a step down from the grass, on the side the first flight does not go
    // down, and boards laid back into the turf so that the way on is from the flat top
    const first = flights[0];
    const [hx0, hx1] = [xA, xA - first.dir * LAND];
    const [hz0, hz1] = [first.z - HALF, z0 + 0.75];
    slab(hx0, hx1, hz0, hz1, y0);
    slab(Math.min(hx0, hx1) - 0.45, Math.max(hx0, hx1) + 0.45, hz1, hz1 + 1.4, y0);
    post(hx1 - Math.sign(hx1 - hx0) * 0.1, y0 - 0.09, hz0 + 0.1);
    rail(hx1, y0, hz0, hx1, y0, hz1);
    rail(hx0, y0, hz0, hx1, y0, hz0);
    rail(hx0, y0, first.z + HALF, hx0, y0, hz1);
    lantern(hx1 - Math.sign(hx1 - hx0) * 0.12, y0, hz0 + 0.12, 70);
    // and from the boards up onto the field, a few planks set in the slope as steps, each on the ground where it is
    TOP_WAY.slice(0, 3).forEach(([ax, az], i, all) => {
      const [bx, bz] = all[Math.min(i + 1, all.length - 1)];
      const [qx, qz] = i ? [(ax + all[i - 1][0]) / 2, (az + all[i - 1][1]) / 2] : [ax, az];
      for (const [px, pz] of i ? [[qx, qz], [ax, az]] : [[ax, az]]) {
        const turn = Math.atan2(bx - ax, bz - az) + ((i * 7) % 3 - 1) * 0.07;
        const g = this.c.solid.floor(px, pz, heightAt(px, pz) + 0.8);
        planks.reset().translate(px, g - 0.03, pz).rotateY(turn).box(1.05, 0.08, 0.3, WOOD_A, WOOD_B, 1.2);
        this.boards.push([px, pz, turn, 0.6, 0.22, g - 0.4, g + 0.5]);
      }
    });

    // -- the flights, and a landing at the foot of each but the last
    flights.forEach((f, k) => {
      const { x, y, dir, z, n, x1, y1 } = f;
      for (let i = 1; i <= n; i++) {
        const tx = x + dir * (i - 0.5) * RUN;
        slab(tx - (RUN + 0.05) / 2, tx + (RUN + 0.05) / 2, z - HALF, z + HALF, y - i * RISE, 0.07, false);
      }
      // What is walked on: one flat ramp over the noses of the treads, from the edge of the landing above
      // to the landing below. (The last flight's runs on down into the ground, so that there is no step
      // at the foot of the stair either.)
      const on = flights[k + 1] ? 0 : 3;
      if (n > 0) walk.reset().quad([x, y, z - HALF], [x, y, z + HALF], [x1 + dir * on * RUN, y1 - on * RISE, z + HALF], [x1 + dir * on * RUN, y1 - on * RISE, z - HALF]);
      this.stairPath.push(new Vector3(x - dir * 0.4, y, z), new Vector3(x1 + dir * 0.5, y1, z));
      // two beams under the treads, and a rail down each side
      const len = Math.hypot(x1 - x, y1 - y);
      const tilt = Math.atan2(y1 - y, x1 - x);
      for (const side of [-0.45, 0.45]) wood.reset().translate(x, y - 0.24, z + side).rotateZ(tilt).translate(len / 2, 0, 0).box(len, 0.14, 0.08, DARK, DARK, 0.7);
      if (n > 1) for (const side of [-1, 1]) rail(x, y, z + side * (HALF + 0.02), x1, y1, z + side * (HALF + 0.02));
      const next = flights[k + 1];
      if (!next) return;
      // One rectangle, as wide as both flights that meet at it: the one that comes down onto it and the one that goes on down from it.
      const [lx0, lx1] = [x1, x1 + dir * LAND];
      const [lz0, lz1] = [next.z - HALF, z + HALF];
      slab(lx0, lx1, lz0, lz1, y1);
      post(lx1 - dir * 0.1, y1 - 0.09, lz0 + 0.1);
      post(lx1 - dir * 0.1, y1 - 0.09, lz1 - 0.1);
      rail(lx1, y1, lz0, lx1, y1, lz1);
      rail(lx0, y1, lz0, lx1, y1, lz0);
      rail(lx0, y1, lz1, lx1, y1, lz1);
      // (and across whatever of its near side is between the two flights)
      rail(lx0, y1, next.z + HALF, lx0, y1, z - HALF);
      // a lantern on the outer corner of every other one
      if (k % 2 === 1) lantern(lx1 - dir * 0.12, y1, lz0 + 0.12, 60);
    });

    // a signpost where the stair meets the valley floor, and the ways part
    const last = flights[flights.length - 1];
    const sx = last.x1 - last.dir * 1.2;
    const sz = last.z - 2.2;
    const sy = heightAt(sx, sz) - 0.1;
    wood.reset().translate(sx, sy, sz).box(0.12, 2, 0.12, DARK, WOOD_A, 0.7);
    wood.reset().translate(sx, sy + 1.55, sz).rotateY(0.5).translate(0.4, 0, 0).box(0.9, 0.22, 0.05, WOOD_A, WOOD_B, 1.5);
    wood.reset().translate(sx, sy + 1.2, sz).rotateY(-1.1).translate(0.4, 0, 0).box(0.9, 0.22, 0.05, WOOD_A, WOOD_B, 1.5);
    this.thing('sign', 'Read the sign', new Vector3(sx, sy + 1.4, sz), 0.5, () =>
      this.read('sign', [['UP: THE CAMP.', 'ALONG THE CLIFF: A ROPE,', 'FOR THOSE IN A HURRY.'], ['ON: THE CABIN, THE PIER,', 'AND WHATEVER IS OUT THERE.']], new Vector3(sx, sy, sz)),
    );
  }

  /** Fireflies, where fireflies would be: over the long grass between the pines at the top, in the
   *  meadow under the cliff either side of the road, about the cabin, and along the water's edge. They
   *  lead nowhere, and nothing is said about them. */
  private buildFlies() {
    const spots: [number, number, number][] = [
      // the top: the grass between the pines, west of the lantern
      [-9.4, -4.9, 0.9], [-12.6, -6.4, 0.6], [-15.9, -8.4, 1.1], [-18.7, -4.6, 0.8], [-14.8, -2.2, 1.3], [-22.4, -8.2, 0.7], [-11.2, -8.1, 0.5],
      // the meadow at the foot of the cliff
      [-21.5, -40.5, 0.7], [-9.5, -41.8, 1.0], [-25.4, -57.5, 0.6], [-13.2, -68.4, 0.9], [-24, -79, 1.2], [-9.6, -96.2, 0.7], [1.8, -122, 0.8], [8.8, -146.5, 0.6],
      // about the cabin: by the net, the wood pile, the swing
      [-9.3, -179.6, 0.8], [-1.2, -187.4, 0.6], [-10.4, -187.9, 1.0], [0.6, -177.6, 1.2],
    ];
    // the water's edge: a couple of strides up the beach from wherever the sea begins
    for (const [x, up] of [[-38, 0.5], [-24, 0.8], [-13, 0.6], [1, 0.9], [20, 0.5], [29, 0.7]]) {
      let z = -186;
      while (heightAt(x, z) > SEA + 0.4 && z > -240) z -= 0.5;
      spots.push([x + 0.4, z + 1.6, up]);
    }
    spots.forEach(([x, z, up], i) => {
      const at = new Vector3(x, heightAt(x, z) + up, z);
      this.flies.push({ glow: this.c.glows.add(x, -1e4, z, 0.24, [0, 0, 0]), at, ph: i * 1.9 });
    });
  }

  /** Inside the tent: a bedroll, a mug, and the notebook. (The camp's own
   *  view looks in at the tent's mouth, so these are only there on foot.) */
  private buildTent(b: Builder) {
    const [tx, tz] = [6.9, -11.7];
    const face = Math.atan2(this.c.fire.x - tx, this.c.fire.z - tz);
    const c = Math.cos(face);
    const s = Math.sin(face);
    // The ground under the tent is not level. The groundsheet lies flat on the highest of it, with
    // enough thickness below to reach the lowest: none of it is under the turf, and no turf is over it.
    const ground = (x: number, z: number) => this.c.solid.floor(x, z, heightAt(x, z) + 0.6);
    let ty = -1e9;
    let low = 1e9;
    for (let lx = -1.1; lx <= 1.101; lx += 0.2) {
      for (let lz = -2.86; lz <= -0.059; lz += 0.2) {
        const g = ground(tx + lx * c + lz * s, tz - lx * s + lz * c);
        ty = Math.max(ty, g);
        low = Math.min(low, g);
      }
    }
    ty += 0.014;
    const at = () => b.reset().translate(tx, ty, tz).rotateY(face);
    at().translate(0, low - 0.06 - ty, -1.46).box(2.2, ty - low + 0.06, 2.8, [0.3, 0.3, 0.34], [0.38, 0.38, 0.42], 1.2);          // a groundsheet
    at().translate(0.38, 0, -1.55).box(0.72, 0.1, 1.9, [0.4, 0.37, 0.42], [0.52, 0.48, 0.52], 1.2);
    at().translate(0.38, 0.1, -2.3).box(0.5, 0.09, 0.32, [0.6, 0.57, 0.55], [0.7, 0.66, 0.62], 1.2);
    at().translate(-0.5, 0, -1.9).rotateY(0.3).box(0.24, 0.04, 0.32, [0.5, 0.36, 0.3], [0.62, 0.44, 0.36], 3);
    at().translate(-0.62, 0, -1.35).prism(0.05, 0.055, 0.1, 5, { color: [0.7, 0.7, 0.76], capTop: true });
    const book = new Vector3(tx + -0.5 * c + -1.9 * s, ty + 0.1, tz - -0.5 * s + -1.9 * c);
    this.thing('notebook', 'Read the notebook', book, 0.3, () =>
      this.read('notebook', [
        ['DAY 41.', 'FOG TO THE DOOR.', 'MENDED TWO NETS BY EAR.'],
        ['ALL NIGHT THE SEA PLAYED', 'THE LOW PIPE. THIS MORNING', 'I FOUND A BOOT IN IT.'],
      ], book),
      3.4,
    );
  }

  /** By the fire, on the side the view is best from: a blanket left on the grass, folded over once
   *  and not very straight. Nobody was expecting company; it is only where somebody has been sitting.
   *  (Like what is in the tent, it is only there on foot.) */
  private buildSeat(b: Builder) {
    const [x, z] = SEAT.at;
    const turn = rad(-SEAT.yaw);
    const ground = (px: number, pz: number) => this.c.solid.floor(px, pz, heightAt(px, pz) + 0.6);
    let top = 0;
    // It is cloth: it lies on the ground and takes the shape of it. Each half is a few squares across
    // and along, every corner of every square at the height of the turf under it and a little over.
    const drape = (w: number, d: number, nx: number, nz: number, skew: number, ox: number, oz: number, lift: (u: number, v: number) => number, colour: (i: number) => [RGB, RGB]) => {
      const c2 = Math.cos(turn + skew);
      const s2 = Math.sin(turn + skew);
      const corner = (i: number, j: number): V3 => {
        const u = i / nx;
        const v = j / nz;
        const lx = ox + (u - 0.5) * w;
        const lz = oz + (v - 0.5) * d;
        const wx = x + lx * c2 + lz * s2;
        const wz = z - lx * s2 + lz * c2;
        // (never quite flat: it was put down, not laid out)
        const rumple = 0.012 * Math.sin(i * 2.3 + j * 1.7) * Math.cos(j * 2.9 - i * 0.8);
        return [wx, ground(wx, wz) + lift(u, v) + rumple, wz];
      };
      b.reset();
      for (let i = 0; i < nx; i++) {
        const [dim, lit] = colour(i);
        for (let j = 0; j < nz; j++) b.quad(corner(i, j + 1), corner(i + 1, j + 1), corner(i + 1, j), corner(i, j), [i / nx * 3, j / nz * 2, (i + 1) / nx * 3, (j + 1) / nz * 2], dim, dim, lit, lit);
      }
    };
    const wool: RGB = [0.4, 0.22, 0.2];
    const woolLit: RGB = [0.6, 0.33, 0.28];
    const band: RGB = [0.8, 0.72, 0.58];
    // the under half
    drape(1.3, 0.92, 8, 6, 0.14, 0, 0, () => 0.02, () => [wool, woolLit]);
    // the half folded back over it, not very straight: two pale bands near its end, and the corner
    // nearest the fire turned up where it was thrown down
    drape(1.12, 0.74, 10, 5, 0.03, 0.07, -0.05, (u, v) => 0.05 + 0.1 * Math.max(0, 1 - Math.hypot(u, 1 - v) * 3.2), (i) => (i === 7 || i === 8 ? [band, band] : [[wool[0] * 1.08, wool[1] * 1.08, wool[2] * 1.08], [woolLit[0] * 1.08, woolLit[1] * 1.08, woolLit[2] * 1.08]]));
    top = ground(x, z);
    const seat = new Vector3(x, top + 0.06, z);
    const e = this.c.engine;
    this.thing('seat', 'Sit down by the fire', new Vector3(x, top + 0.2, z), 0.55, () => {
      e.sit([seat.x, seat.y, seat.z], SEAT.yaw, SEAT.pitch);
      e.audio.noise({ dur: 0.22, gain: 0.07, type: 'lowpass', f: [900, 300], attack: 0.04 });
    }, 3.4).hidden = () => e.down;
  }

  /** The cabin: a floor, a ceiling, an iron stove, a bunk to sleep in, a table with a map and the log, a
   *  wide window on the bay, and a step up to the door. */
  private buildCabin(wood: Builder, walk: Builder, inside: Builder, soft: Builder, iron: Builder, ground: (x: number, z: number) => number) {
    const { x, z, yaw, w, h, d, wall: T, floor, door, win, view } = CABIN;
    const hy = cabinY();
    const cab = cabinPoint;
    const at = (b: Builder) => b.reset().translate(x, hy, z).rotateY(yaw);
    const plank: RGB = [0.5, 0.44, 0.4];
    const plankB: RGB = [0.66, 0.58, 0.52];
    /** A flat sheet cut into squares no bigger than `cell`: from `o`, along `u` and along `v` (it faces
     *  u × v), wherever `b` has been put. Light in this room is worked out at corners, the lamps' and the
     *  window's alike, so a floor or a wall needs corners where the light falls for any of it to show.
     *  `tex` is how many times the texture repeats in a metre; `colour` the colour at a point. */
    const sheet = (b: Builder, o: V3, u: V3, v: V3, cell: number, tex: number, colour: (p: V3) => RGB, u0 = 0, v0 = 0) => {
      const lu = Math.hypot(u[0], u[1], u[2]);
      const lv = Math.hypot(v[0], v[1], v[2]);
      const nu = Math.max(1, Math.ceil(lu / cell - 1e-6));
      const nv = Math.max(1, Math.ceil(lv / cell - 1e-6));
      const pt = (i: number, j: number): V3 => [o[0] + (u[0] * i) / nu + (v[0] * j) / nv, o[1] + (u[1] * i) / nu + (v[1] * j) / nv, o[2] + (u[2] * i) / nu + (v[2] * j) / nv];
      for (let i = 0; i < nu; i++) {
        for (let j = 0; j < nv; j++) {
          const [p0, p1, p2, p3] = [pt(i, j), pt(i + 1, j), pt(i + 1, j + 1), pt(i, j + 1)];
          b.quad(p0, p1, p2, p3, [u0 + (lu * tex * i) / nu, v0 + (lv * tex * j) / nv, u0 + (lu * tex * (i + 1)) / nu, v0 + (lv * tex * (j + 1)) / nv], colour(p0), colour(p1), colour(p2), colour(p3));
        }
      }
    };
    // floor and ceiling, and three beams across under the ceiling
    const [fx, fz] = [w / 2 - T, d / 2 - T];
    sheet(at(inside), [-fx, floor, fz], [2 * fx, 0, 0], [0, 0, -2 * fz], 0.3, 0.6, () => plankB);
    sheet(at(inside), [-fx, h - 0.14, -fz], [2 * fx, 0, 0], [0, 0, 2 * fz], 0.6, 0.6, () => [0.5, 0.45, 0.42]);
    for (const bx of [-2.1, 0, 2.1]) at(inside).translate(bx, h - 0.34, 0).box(0.16, 0.2, d - 2 * T, DARK, [0.5, 0.45, 0.42], 0.8);
    // The walls from inside. The shell's own inner faces are there, but these take the light that is worked
    // into the room, so that the place is warm to walk into and glows through its windows and its door.
    const X = w / 2 - T - 0.012;
    const Z = d / 2 - T - 0.012;
    const lo: RGB = [0.56, 0.5, 0.46];
    const hi: RGB = [0.76, 0.69, 0.63];
    const tone = (ly: number): RGB => [lerp(lo[0], hi[0], (ly - floor) / (h - floor)), lerp(lo[1], hi[1], (ly - floor) / (h - floor)), lerp(lo[2], hi[2], (ly - floor) / (h - floor))];
    // one piece of wall seen from inside: from its bottom-left corner to its bottom-right, between two heights
    const lining = (ax: number, az: number, bx: number, bz: number, y0 = floor, y1 = h - 0.14) =>
      sheet(at(inside), [ax, y0, az], [bx - ax, 0, bz - az], [0, y1 - y0, 0], 0.42, 0.5, (p) => tone(p[1]), (Math.abs(ax) + Math.abs(az)) * 0.5, y0 * 0.5);
    const [vx0, vx1] = view.x;
    const [vy0, vy1] = view.y;
    lining(-X, -Z, vx0, -Z);                                 // north, either side of the wide window, under it and over it
    lining(vx1, -Z, X, -Z);
    lining(vx0, -Z, vx1, -Z, floor, vy0);
    lining(vx0, -Z, vx1, -Z, vy1);
    lining(-X, Z, -X, -Z);                                   // west
    lining(X, Z, win.x[1], Z);                               // south, either side of the window, under it and over it
    lining(win.x[0], Z, -X, Z);
    lining(win.x[1], Z, win.x[0], Z, floor, win.y[0]);
    lining(win.x[1], Z, win.x[0], Z, win.y[1]);
    lining(X, -Z, X, door[0]);                               // east, either side of the door and over it
    lining(X, door[1], X, Z);
    lining(X, door[0], X, door[1], floor + 2.25);
    // The north window from inside: boards round the opening, and a sill deep enough to lean on.
    const vm = (vx0 + vx1) / 2;
    const vw = vx1 - vx0;
    at(inside).translate(vm, vy0 - 0.045, -Z + 0.06).box(vw + 0.26, 0.05, 0.2, plankB, WOOD_B, 1.2);
    at(inside).translate(vm, vy1, -Z + 0.015).box(vw + 0.26, 0.1, 0.03, plank, plankB, 1.2);
    for (const side of [-1, 1]) at(inside).translate(vm + side * (vw / 2 + 0.05), vy0, -Z + 0.015).box(0.1, vy1 - vy0, 0.03, plank, plankB, 1.2);
    // (what relight needs to know of it: where the opening is, which way is in, and where the eaves' edge hangs over it)
    this.pane.at.copy(cab(vm, (vy0 + vy1) / 2, -(d / 2 - T)));
    this.pane.along.set(Math.cos(yaw), 0, -Math.sin(yaw));
    this.pane.into.set(Math.sin(yaw), 0, Math.cos(yaw));
    Object.assign(this.pane, { hw: vw / 2, hh: (vy1 - vy0) / 2, wall: T, eaveY: hy + h - 0.15, eaveOut: CABIN.eave - d / 2 });
    // a lantern hung from the middle beam
    const iron0: RGB = [0.34, 0.34, 0.38];
    at(inside).translate(0, h - 0.74, -0.2).box(0.02, 0.4, 0.02, iron0);
    at(inside).translate(0, h - 0.96, -0.2).prism(0.07, 0.09, 0.22, 5, { color: [1.6, 1.1, 0.5], colorTop: [1.9, 1.4, 0.7], capTop: true, capBottom: true });
    at(inside).translate(0, h - 0.76, -0.2).prism(0.11, 0.02, 0.06, 5, { color: iron0, capBottom: true });
    const hung = cab(0, h - 0.85, -0.2);
    // The stove in the far corner: a small iron box on four legs, on a sheet of tin that keeps the sparks
    // off the floor. Its door hangs open and the fire is inside it, seen through the doorway; there is a
    // plate on top to boil a kettle on; and its flue goes up from the back of it and out through the
    // ceiling, under the stovepipe on the roof (cabinShell).
    const IRON: RGB = [0.62, 0.62, 0.7];
    const IRON_HI: RGB = [0.9, 0.9, 1.0];
    const SOOT: RGB = [0.4, 0.38, 0.38];
    const BRASS: RGB = [1.9, 1.75, 1.4];
    /** small parts take one corner of the plating, not a whole sheet of it shrunk to nothing */
    const plain = { uRepeat: 0.2, vRepeat: 0.2 };
    const [sx, sz] = [-2.55, -1.72];
    /** the box: how wide, how deep and how high it is; its underside; and its front */
    const [SW, SD, SH] = [0.7, 0.56, 0.5];
    const under = floor + 0.185;
    const front = sz + SD / 2;
    /** the doorway in its front: how wide, how high, and how far up from the underside */
    const [mw, mh, lip] = [0.3, 0.22, 0.09];
    at(iron).translate(sx, floor, sz + 0.12).box(1.1, 0.02, 1.05, [0.45, 0.45, 0.5], [0.6, 0.6, 0.66], 1);
    for (const lx of [-1, 1]) for (const lz of [-1, 1]) at(iron).translate(sx + lx * (SW / 2 - 0.07), floor + 0.02, sz + lz * (SD / 2 - 0.07)).prism(0.03, 0.045, 0.165, 4, { color: SOOT, colorTop: IRON, ...plain });
    // (its back, its two sides and its floor; then its front, in four pieces round the doorway)
    at(iron).translate(sx, under, sz - SD / 2 + 0.015).box(SW, SH, 0.03, IRON, IRON_HI, 1);
    for (const side of [-1, 1]) at(iron).translate(sx + side * (SW / 2 - 0.015), under, sz).box(0.03, SH, SD - 0.06, IRON, IRON_HI, 1);
    at(iron).translate(sx, under, sz).box(SW - 0.06, 0.03, SD - 0.06, SOOT, SOOT, 1);
    for (const side of [-1, 1]) at(iron).translate(sx + side * (mw / 2 + (SW - mw) / 4), under, front - 0.015).box((SW - mw) / 2, SH, 0.03, IRON, IRON_HI, 1);
    at(iron).translate(sx, under, front - 0.015).box(mw, lip, 0.03, IRON, IRON, 1);
    at(iron).translate(sx, under + lip + mh, front - 0.015).box(mw, SH - lip - mh, 0.03, IRON, IRON_HI, 1);
    // the plate on top; and the door, swung right back on its hinges, with a brass latch on its edge
    const plate = under + SH;
    at(iron).translate(sx, plate, sz).box(SW + 0.08, 0.035, SD + 0.08, IRON_HI, [1.15, 1.15, 1.27], 1);
    const hinge = () => at(iron).translate(sx - mw / 2 - 0.014, under + lip - 0.012, front + 0.016).rotateY(-1.95);
    hinge().translate(mw / 2 + 0.012, 0, 0).box(mw + 0.024, mh + 0.024, 0.022, IRON, IRON_HI, 1);
    hinge().translate(mw + 0.012, mh / 2 - 0.005, 0).box(0.03, 0.035, 0.05, BRASS);
    // What is burning in it: a bed of embers up to the lip of the doorway and a log across them (far brighter
    // than the iron: the fire is an inch off), and the flame standing on those, no wider than the doorway
    // nor much taller, so that it is a fire in a box that is seen and not a square of yellow.
    at(iron).translate(sx, under + 0.03, sz).box(SW - 0.14, lip - 0.015, SD - 0.14, [3.4, 2.4, 1.6], [4.2, 3, 2], 1);
    at(iron).translate(sx - 0.17, under + lip + 0.05, sz - 0.04).rotateZ(-Math.PI / 2).prism(0.045, 0.04, 0.34, 5, { color: [1.6, 1.2, 1.0], colorTop: [2.4, 1.8, 1.3], capTop: true, capBottom: true });
    const hearth = cab(sx, under + lip + 0.015, sz + 0.03);
    this.stoveFlame = this.c.flames.add(hearth.x, hearth.y, hearth.z, 0.25, 0.27, 0);
    // the flue: a collar on the plate, the pipe up to the ceiling and through it, and a damper with its handle
    const [px, pz] = CABIN.flue;
    at(iron).translate(px, plate + 0.035, pz).prism(0.135, 0.105, 0.07, 8, { color: IRON, colorTop: IRON_HI, ...plain });
    at(iron).translate(px, plate + 0.105, pz).prism(0.1, 0.1, h - 0.04 - plate - 0.105, 8, { color: IRON_HI, colorTop: SOOT, uRepeat: 1, vRepeat: 2 });
    at(iron).translate(px, plate + 0.7, pz).prism(0.112, 0.112, 0.05, 8, { color: IRON, colorTop: IRON_HI, ...plain });
    at(iron).translate(px, plate + 0.725, pz + 0.1).rotateX(Math.PI / 2).prism(0.014, 0.014, 0.08, 4, { color: BRASS, ...plain });
    // on the plate a kettle, with its spout and its handle
    const TIN: RGB = [1.5, 1.5, 1.75];
    at(iron).translate(sx + 0.17, plate + 0.035, sz + 0.12).prism(0.12, 0.09, 0.15, 6, { color: TIN, colorTop: [2.3, 2.3, 2.6], capTop: true, ...plain });
    at(iron).translate(sx + 0.28, plate + 0.105, sz + 0.12).rotateZ(-0.9).prism(0.022, 0.015, 0.15, 4, { color: TIN, ...plain });
    at(iron).translate(sx + 0.17, plate + 0.2, sz + 0.12).box(0.15, 0.012, 0.02, SOOT);
    // by the stove a stack of split wood against the wall, and a log dropped beside the hearth
    const split = { color: [0.6, 0.5, 0.42] as RGB, colorTop: [0.9, 0.78, 0.62] as RGB, capTop: true, capBottom: true };
    for (let i = 0; i < 6; i++) at(inside).translate(-1.55 - (i % 3) * 0.2, floor + 0.09 + Math.floor(i / 3) * 0.17, -2.38).rotateX(Math.PI / 2).rotateY(i * 1.3).prism(0.09, 0.085, 0.42, 5, split);
    at(inside).translate(-1.92, floor + 0.085, -1.5).rotateY(0.9).rotateX(Math.PI / 2).rotateY(0.6).prism(0.085, 0.08, 0.4, 5, split);
    // a bunk along the near wall, made up to be slept in
    const wool: RGB = [0.5, 0.3, 0.26];
    const woolB: RGB = [0.66, 0.4, 0.33];
    at(inside).translate(-1.7, floor, 1.95).box(2.1, 0.45, 0.95, plank, plankB, 1);
    at(soft).translate(-1.7, floor + 0.45, 1.95).box(2.05, 0.118, 0.9, wool, woolB, 1.2);
    sheet(at(soft), [-1.7 - 1.025, floor + 0.57, 1.95 + 0.45], [2.05, 0, 0], [0, 0, -0.9], 0.3, 1.2, () => woolB);
    at(soft).translate(-2.45, floor + 0.57, 1.95).box(0.5, 0.1, 0.6, [0.72, 0.7, 0.66], [0.84, 0.82, 0.78], 1.2);
    // (Whoever lies in it has their head on the pillow at its west end and their feet toward the door. They
    // lie on the room's side of it: flat on their back the lens is wide, and with their head any nearer the
    // wall the edge of the picture would cut into it.)
    this.bunk.at.copy(cab(-1.75, floor + 0.57, 1.68));
    this.bunk.yaw = (Math.atan2(Math.cos(yaw), Math.sin(yaw)) * 180) / Math.PI;
    // a table and a stool
    at(inside).translate(1.15, floor + 0.72, -1.7).box(1.6, 0.07, 0.85, plankB, WOOD_B, 1.2);
    for (const [lx, lz] of [[0.45, -2.05], [1.85, -2.05], [0.45, -1.35], [1.85, -1.35]]) at(inside).translate(lx, floor, lz).box(0.08, 0.72, 0.08, plank, plankB, 1);
    at(inside).translate(1.2, floor, -0.85).box(0.4, 0.42, 0.4, plank, plankB, 1);
    // on the table: a map pinned flat, and the log
    at(soft).translate(0.85, floor + 0.795, -1.7).rotateY(0.12).box(0.74, 0.012, 0.56, [0.86, 0.8, 0.66], [0.95, 0.9, 0.76], 2.5);
    at(inside).translate(1.62, floor + 0.79, -1.62).rotateY(-0.25).box(0.26, 0.05, 0.34, [0.5, 0.22, 0.18], [0.66, 0.3, 0.24], 3);
    // a shelf on the wall beside the window, over the end of the table, with jars and a few books; and a rug
    at(inside).translate(1.85, floor + 1.55, -2.34).box(1.6, 0.05, 0.28, plankB, WOOD_B, 1.2);
    for (const lx of [1.15, 1.42, 1.7]) at(inside).translate(lx, floor + 1.6, -2.34).prism(0.07, 0.06, 0.2, 5, { color: [0.5, 0.56, 0.6], colorTop: [0.8, 0.86, 0.9], capTop: true });
    [[2.0, 0.3, [0.6, 0.26, 0.22]], [2.08, 0.26, [0.3, 0.42, 0.5]], [2.16, 0.32, [0.62, 0.52, 0.3]], [2.26, 0.28, [0.36, 0.5, 0.36]], [2.42, 0.22, [0.5, 0.3, 0.44]]].forEach(([lx, bh, col]) =>
      at(inside).translate(lx as number, floor + 1.6, -2.34).box(0.07, bh as number, 0.2, col as RGB, col as RGB, 2));
    const rug: RGB = [0.55, 0.38, 0.38];
    sheet(at(soft).translate(0.2, floor + 0.012, 0.35).rotateY(0.1), [-1.05, 0, 0.65], [2.1, 0, 0], [0, 0, -1.3], 0.3, 1.6, () => rug);
    // by the door a coat on a peg and a pair of boots
    at(inside).translate(X - 0.05, floor + 1.72, -1.2).box(0.1, 0.04, 0.04, iron0);
    at(soft).translate(X - 0.08, floor + 0.78, -1.2).box(0.12, 0.96, 0.46, [0.3, 0.36, 0.42], [0.42, 0.5, 0.56], 1.4);
    for (const bz of [-1.75, -1.55]) at(inside).translate(X - 0.2, floor, bz).box(0.26, 0.2, 0.11, [0.26, 0.2, 0.18], [0.36, 0.28, 0.24], 2);
    // a chart pinned to the wall by the bunk
    at(soft).translate(-X + 0.02, floor + 1.25, 0.2).rotateY(Math.PI / 2).box(0.9, 0.62, 0.012, [0.8, 0.74, 0.6], [0.92, 0.86, 0.72], 2.2);
    // On the sill of the south window, the light that is left on: a candle end in a tin dish, with its flame.
    // (The glow the camp sees it by is one of the valley's lamps: see index.ts. The sill has a board of its
    // own here, cut small, for the candle's light to lie on.)
    sheet(at(inside), [win.x[0] + 0.005, win.y[0] + 0.004, d / 2 - 0.005], [win.x[1] - win.x[0] - 0.01, 0, 0], [0, 0, -(T - 0.01)], 0.14, 1.2, () => [0.5, 0.46, 0.44]);
    at(inside).translate(CANDLE.x, win.y[0] + 0.004, CANDLE.z).prism(0.06, 0.07, 0.014, 6, { color: iron0, colorTop: [0.5, 0.5, 0.56], capTop: true });
    at(inside).translate(CANDLE.x, win.y[0] + 0.018, CANDLE.z).prism(0.027, 0.022, 0.09, 5, { color: [1.3, 1.2, 0.95], colorTop: [1.9, 1.7, 1.2], capTop: true });
    at(inside).translate(CANDLE.x, win.y[0] + 0.108, CANDLE.z).box(0.006, 0.014, 0.006, [0.1, 0.08, 0.06]);
    const wick = cab(CANDLE.x, win.y[0] + 0.12, CANDLE.z);
    this.candleFlame = this.c.flames.add(wick.x, wick.y, wick.z, 0.055, 2 * (CANDLE.flame - 0.12), 0);
    // The light worked into the room: the stove's, from its doorway; the lantern's; the fire's on the
    // inside of its own box; and the candle's, on the sill and the wall beside it.
    const mouth = cab(sx, under + lip + mh / 2, front + 0.16);
    const fire = cab(sx, under + lip + 0.1, sz + 0.03);
    const flame = candleAt();
    // (The candle stands in the thickness of the wall, and a flat wall gets nothing from a light that is
    // behind its face: so what it puts on the wall round the window is worked out from a hand's breadth
    // into the room, and what it puts on the sill from where it burns.)
    const spill = cab(CANDLE.x, win.y[0] + CANDLE.flame, Z - 0.12);
    const lit: BakedLight[] = [
      { pos: [mouth.x, mouth.y, mouth.z], color: [1.1, 0.54, 0.22], range: 6.5 },
      { pos: [hung.x, hung.y - 0.2, hung.z], color: [0.8, 0.56, 0.32], range: 6.5 },
      { pos: [fire.x, fire.y, fire.z], color: [2.6, 1.1, 0.34], range: 0.6 },
      { pos: [flame.x, flame.y, flame.z], color: [1.3, 0.8, 0.34], range: 1 },
      { pos: [spill.x, spill.y, spill.z], color: [1.1, 0.68, 0.3], range: 2.4 },
    ];
    for (const b of [inside, soft, iron]) b.bake(lit);
    // (The fire's glow is kept inside the box, where only the doorway shows it: out in front it would be cut
    // off by the iron it passed into. Its light on the room is a lamp with no glow, just outside the doorway.)
    const burn = () => 0.75 + this.stoveHeat * 0.6;
    this.stoveAt.copy(mouth);
    this.lamp(cab(sx, under + 0.2, sz + 0.12), [1.25, 0.62, 0.26], 0.3, 40, undefined, burn);
    this.lamp(mouth, [1.25, 0.62, 0.26], 0, 40, 6.5, burn, 1.4);
    this.lamp(hung, [1.3, 0.85, 0.42], 0.5, 60, 6.5, () => 1, 1.0);

    // the door stands ajar, and there are steps up to it
    const mid = (door[0] + door[1]) / 2;
    at(wood).translate(w / 2 + 0.02, floor, door[0]).rotateY(1.25).translate(0, 0, 0.6).box(0.07, 2.2, 1.2, WOOD_A, WOOD_B, 0.9);
    const out = cab(w / 2 + 0.7, 0, mid);
    const g = ground(out.x, out.z) - hy;
    // (What is walked on is a ramp, never drawn: from the sill, over the nose of each step, and on down
    // into the ground. The steps are only drawn.)
    const noses: [number, number][] = [[w / 2 - 0.3, floor], [w / 2 + 0.025, floor]];
    for (let i = 0; i < 2; i++) {
      const top = floor - 0.28 * (i + 1);
      if (top < g + 0.08) break;
      const base = Math.min(g - 0.5, top - 0.2);
      at(wood).translate(w / 2 + 0.3 + i * 0.5, base, mid).box(0.55, top - base, 1.5, DARK, WOOD_A, 0.9);
      noses.push([w / 2 + 0.575 + i * 0.5, top]);
    }
    if (noses.length > 2) {
      const [lx, ly] = noses[noses.length - 1];
      noses.push([lx + 1.0, ly - 0.56]);
      for (let i = 0; i + 1 < noses.length; i++) {
        const [[ax, ay], [bx, by]] = [noses[i], noses[i + 1]];
        at(walk).quad([ax, ay, mid - 0.75], [ax, ay, mid + 0.75], [bx, by, mid + 0.75], [bx, by, mid - 0.75]);
      }
    }
    this.boards.push([x, z, yaw, w / 2, d / 2, hy + floor - 0.3, hy + floor + 1]);
    const stepsAt = cab(w / 2 + 0.65, 0, mid);
    this.boards.push([stepsAt.x, stepsAt.z, yaw, 0.7, 0.85, hy - 0.2, hy + floor + 0.4]);
    const table = cab(1.15, floor + 0.85, -1.7);
    this.thing('map', 'Look at the map', cab(0.85, floor + 0.85, -1.7), 0.32, () => this.read('map', [[]], table, true), 3.2);
    this.thing('log', 'Read the log', cab(1.62, floor + 0.86, -1.62), 0.24, () =>
      this.read('log', [
        ['THE GATE GOES ONE WAY', 'ROUND, AND COMES BACK.'],
        ['FIRST: A MOUNTAIN ROAD', 'UNDER SNOW. THE TOWER', 'IS FAR OFF THERE, AND SHY.'],
        ['THEN: A HILL ABOVE', 'THE CLOUD, AND A MAST', 'THAT NEVER GOES DARK.'],
        ['THEN HERE AGAIN.', 'THREE PLACES. ONE TOWER,', 'IN SIGHT OF ALL THREE.'],
      ], table),
      3.2,
    );
    // (The stove asks for nothing: whoever walks up to it warms their hands, and is told so. See tick.)
    const e = this.c.engine;
    this.thing('bunk', 'Sleep', cab(-1.7, floor + 0.62, 1.95), 0.6, () => this.bed(), 3.2).hidden = () => e.down || !!this.nap;
  }

  /** The bunk: ask how long to sleep for, and lie down. Every hour but this one is on offer, in the
   *  order they come round. */
  private bed() {
    const c = this.c;
    const now = Math.max(0, MOOD_ORDER.indexOf(c.hour()));
    c.engine.hud.open({
      title: 'Sleep until',
      items: MOOD_ORDER.slice(1).map((_, i) => {
        const to = MOOD_ORDER[(now + i + 1) % MOOD_ORDER.length];
        return { label: MOODS[to].label, pick: () => this.sleep(to) };
      }),
    });
  }

  /** Lie down in the bunk, to wake at another hour (tick sees to the sleeping). */
  private sleep(to: string) {
    const e = this.c.engine;
    const b = this.bunk;
    e.rest([b.at.x, b.at.y, b.at.z], b.yaw);
    if (!e.resting) return;
    this.nap = { to, stage: 'down', t: 0 };
    // the blanket, and the boards of the bunk taking the weight
    e.audio.noise({ dur: 0.34, gain: 0.08, type: 'lowpass', f: [800, 260], attack: 0.06 });
    e.audio.tone({ f: [150, 110], dur: 0.22, type: 'sawtooth', gain: 0.045, lp: 700, attack: 0.03, at: 0.3 });
  }

  /** The stove flares up for whoever holds their hands out to it. */
  private warm() {
    this.stoveHeat = 1;
    const a = this.c.engine.audio;
    a.noise({ dur: 0.5, gain: 0.13, type: 'lowpass', f: [700, 240], attack: 0.05, send: 0.2 });
    a.tone({ f: [210, 150], dur: 0.09, type: 'triangle', gain: 0.09, lp: 700 });
    for (let i = 0; i < 5; i++) a.noise({ dur: 0.02, gain: 0.17, f: 1600 + Math.random() * 2600, q: 3, at: 0.08 + Math.random() * 0.4 });
  }

  /** A swing on a frame behind the cabin, facing the bay. */
  private buildSwing(wood: Builder, ground: (x: number, z: number) => number) {
    const { x, z, yaw, d } = CABIN;
    const cs = Math.cos(yaw);
    const sn = Math.sin(yaw);
    const lz = -d / 2 - 5.2;
    const px = x + lz * sn;
    const pz = z + lz * cs;
    const gy = ground(px, pz);
    const H = 3.3;
    // each end is an A: two legs with their feet apart, leaning in to cross just above the beam they carry
    const LEAN = 0.2;
    const spread = ((H + 0.22) / Math.cos(LEAN)) * Math.sin(LEAN);
    for (const side of [-1.5, 1.5]) {
      for (const way of [-1, 1]) {
        wood.reset().translate(px, gy - 0.3, pz).rotateY(yaw).translate(side, 0, way * spread).rotateX(-way * LEAN).box(0.16, H + 0.6, 0.16, DARK, WOOD_A, 0.7);
      }
    }
    wood.reset().translate(px, gy + H - 0.16, pz).rotateY(yaw).box(3.4, 0.16, 0.16, WOOD_A, WOOD_B, 0.7);
    const seat = new Builder();
    for (const side of [-0.32, 0.32]) seat.reset().translate(side, -2.62, 0).box(0.035, 2.62, 0.035, [0.75, 0.7, 0.6]);
    seat.reset().translate(0, -2.66, 0).box(0.8, 0.05, 0.26, WOOD_A, WOOD_B, 1.5);
    this.swing = new Mesh(seat.build(), psxMaterial(this.c.engine.shared, { map: this.c.tex.wood, vertexColors: true }));
    this.swing.frustumCulled = false;
    this.swing.rotation.order = 'YXZ';
    this.swing.position.set(px, gy + H - 0.16, pz);
    this.swing.rotation.y = yaw;
    this.swingYaw = yaw;
    this.swingAt.copy(this.swing.position);
    this.c.root.add(this.swing);
    this.meshes.push(this.swing);
    this.thing('swing', 'Sit on the swing', new Vector3(px, gy + 0.9, pz), 0.6, () => this.sit(), 3.6).hidden = () => this.seated;
  }

  /** The shore: steps up onto the pier and what is left at the end of it, a bottle, a wrecked rowboat,
   *  and three standing stones, one for each of the three places the gate goes round. */
  private buildShore(wood: Builder, walk: Builder, rails: Builder, stone: Builder, metal: Builder, runes: Builder, ground: (x: number, z: number) => number, trodden: Builder, over: Builder, tuft: Builder, loose: Builder) {
    const c = this.c;
    const pe = c.pierEnd;
    const head = Math.atan2(pe.dx, pe.dz);
    /** how long the pier is, and the top of its boards (as the valley builds it: index.ts) */
    const LEN = 40;
    const DECK = SEA + 1.5;
    /** A spot on the pier, or in line with it: so far out from where it leaves the shore, so far east of its middle. */
    const on = (along: number, east: number): [number, number] => [pe.x - pe.dx * (LEN - along) - pe.dz * east, pe.z - pe.dz * (LEN - along) + pe.dx * east];
    const at = (b: Builder, along: number, east: number, y: number) => {
      const [x, z] = on(along, east);
      return b.reset().translate(x, y, z).rotateY(head);
    };
    // (the pier itself is forty metres of boards)
    this.boards.push([pe.x - pe.dx * 20, pe.z - pe.dz * 20, head, 2, 20.4, SEA + 0.8, SEA + 3]);

    // Steps up onto it from the beach. Its boards are a metre above the sand where it leaves the shore,
    // and the only way onto it was to jump. A short flight comes down between the two piles at its root,
    // in line with it: plank treads on two strings, as many as stand clear of the sand, and for the last
    // step one broad stone bedded in the beach, so that nothing made of boards runs into the ground.
    const RISE = 0.2;
    const RUN = 0.32;
    /** half the width of a tread: they fit between the piles */
    const HALF = 1.41;
    const sand = (along: number, east: number) => {
      const [x, z] = on(along, east);
      // (under the boards, not on them)
      return c.solid.floor(x, z, SEA + 1.1);
    };
    const clears = (i: number) => [-HALF, 0, HALF].every((east) => [i - 1, i].every((k) => sand(-k * RUN, east) < DECK - i * RISE - 0.11));
    let treads = 0;
    while (treads < 8 && clears(treads + 1)) treads++;
    for (let i = 1; i <= treads; i++) {
      at(wood, -(i - 0.5) * RUN, 0, DECK - i * RISE - 0.07).box(HALF * 2, 0.07, RUN + 0.05, WOOD_A, WOOD_B, 0.7);
    }
    // the stone: its top a step below the last tread, or just proud of the sand at its highest corner if that is higher
    const foot = -treads * RUN;
    const DEEP = 0.75;
    const slab = Math.max(DECK - (treads + 1) * RISE, ...[-1.7, 1.7].flatMap((east) => [foot, foot - DEEP].map((along) => sand(along, east) + 0.03)));
    at(stone, foot - DEEP / 2 + 0.03, 0, slab - 0.6).box(3.5, 0.6, DEEP + 0.06, [0.52, 0.5, 0.52], [0.8, 0.78, 0.78], 0.45);
    // What is walked on is a ramp, never drawn: from the pier's own edge, over the noses of the treads,
    // down to the top of the stone. (The treads are only drawn: stood on one by one, they shook the head.)
    {
      const reach = foot - ((DECK - treads * RISE - slab) * RUN) / RISE;
      const corner = (along: number, east: number, y: number): V3 => {
        const [x, z] = on(along, east);
        return [x, y, z];
      };
      walk.reset().quad(corner(0.02, -HALF, DECK), corner(0.02, HALF, DECK), corner(reach, HALF, slab), corner(reach, -HALF, slab));
    }
    this.boards.push([...on(foot / 2, 0), head, HALF + 0.1, -foot / 2 + 0.1, slab - 0.2, DECK + 0.6]);
    for (const east of [-1, 1]) {
      // a string under the ends of the treads, from the pier's own edge down onto the stone
      const fall = RISE / RUN;
      const [ax, az] = on(-0.2, east * (HALF + 0.035));
      const [bx, bz] = on(foot - 0.16, east * (HALF + 0.035));
      strut(wood, [ax, DECK - 0.2 * fall - 0.12, az], [bx, DECK + (foot - 0.16) * fall - 0.12, bz], 0.07, 0.24, DARK, WOOD_A);
      // a post on the end of the stone, and a rail from it up to the head of the pile
      const [nx, nz] = on(foot - 0.34, east * 1.6);
      const [qx, qz] = on(-0.2, east * 1.6);
      at(wood, foot - 0.34, east * 1.6, slab - 0.02).box(0.11, 1.0, 0.11, DARK, WOOD_A, 0.7);
      strut(wood, [nx, slab + 0.93, nz], [qx, DECK + 0.62, qz], 0.07, 0.07, WOOD_A, WOOD_B);
      strut(wood, [nx, slab + 0.5, nz], [qx, DECK + 0.2, qz], 0.05, 0.05, DARK, WOOD_A);
      // (and nobody walks in under the rail, or through the side of the flight: solid from the sand up to
      // the top of the rail, though not drawn. It can be jumped over.)
      rails.reset().quad([nx, slab - 0.8, nz], [qx, slab - 0.8, qz], [qx, DECK + 0.68, qz], [nx, slab + 0.99, nz]);
      // Nor in under the boards beside it, where the beach is still near enough to them that whoever
      // did would be standing up through them. (Further out the pier's own edge is in the way.)
      const [ux, uz] = on(-0.2, east * 1.8);
      const [vx, vz] = on(3.4, east * 1.8);
      rails.reset().quad([ux, SEA - 0.4, uz], [vx, SEA - 0.4, vz], [vx, DECK - 0.3, vz], [ux, DECK - 0.3, uz]);
    }

    // Two bollards out at its edges, a few strides back from the end, and a ladder down to the water on its
    // eastern side. (The boat lies along the western edge of the last four metres, and is stepped down
    // into from there: that edge is left clear, and the bollard on that side stands astern of the boat.
    // What is left at the very end is all on the eastern half.)
    for (const east of [-1.54, 1.54]) at(wood, LEN - 4.8, east, DECK).prism(0.13, 0.17, 0.5, 6, { color: DARK, colorTop: WOOD_A, capTop: true });
    for (const side of [-0.22, 0.22]) at(wood, LEN - 4, 1.86, SEA - 0.9).translate(0, 0, side).box(0.07, 2.6, 0.07, DARK, WOOD_A, 0.7);
    for (let i = 0; i < 7; i++) at(wood, LEN - 4, 1.86, SEA - 0.6 + i * 0.34).box(0.05, 0.05, 0.5, WOOD_A, WOOD_B, 0.7);
    // Somebody fishes from the end of it, and has left their things: a rod propped in the corner the lamp
    // post makes with the edge, a box of tackle to sit on, a bucket. (There was a line here to cast. It
    // caught nothing worth having, so for now the rod is only a rod. The lamp post stands 0.7 m short of
    // the end and 1.58 m east of the middle: index.ts.)
    {
      const [bx, bz] = on(LEN - 1.12, 1.3);
      const [tx, tz] = on(LEN - 0.79, 1.47);
      wood.reset().translate(bx, DECK, bz).rotateY(Math.atan2(tx - bx, tz - bz)).rotateX(Math.atan2(Math.hypot(tx - bx, tz - bz), 2.48)).prism(0.022, 0.008, 2.5, 4, { color: [0.6, 0.5, 0.36] });
      // (its reel, a hand's breadth up from the butt)
      metal.reset().translate(bx, DECK + 0.34, bz).rotateY(head).rotateZ(Math.PI / 2).translate(0, -0.03, 0.035).prism(0.045, 0.045, 0.05, 6, { color: [0.5, 0.5, 0.56], colorTop: [0.8, 0.8, 0.9], capTop: true, capBottom: true });
      for (const b of [wood, walk]) at(b, LEN - 1.75, 1.36, DECK).rotateY(0.12).box(0.34, 0.27, 0.56, [0.42, 0.5, 0.46], [0.6, 0.7, 0.64], 1.6);
      at(wood, LEN - 1.75, 1.36, DECK + 0.27).rotateY(0.12).box(0.37, 0.03, 0.59, [0.36, 0.42, 0.4], [0.5, 0.58, 0.54], 1.6);
      at(metal, LEN - 0.5, 0.82, DECK).prism(0.13, 0.17, 0.3, 7, { color: [0.6, 0.62, 0.7], colorTop: [0.95, 0.97, 1.05], uRepeat: 2 });
      // (A bucket has an inside: the same tin seen from within, from its rim down to a floor with a little
      // water standing on it. It is the outside turned about, so its corners are the outside's corners.)
      at(metal, LEN - 0.5, 0.82, DECK + 0.03).scale(1, 1, -1).prism(0.124, 0.17, 0.27, 7, { color: [0.36, 0.38, 0.44], colorTop: [0.82, 0.84, 0.92], uRepeat: 2 });
      at(metal, LEN - 0.5, 0.82, DECK + 0.02).prism(0.126, 0.126, 0.01, 7, { color: [0.2, 0.25, 0.32], capTop: true });
    }

    // a bottle at the waterline
    const bx = 24;
    let bz = -190;
    while (ground(bx, bz) > SEA + 0.35 && bz > -230) bz -= 0.5;
    bz += 1;
    const by = ground(bx, bz);
    metal.reset().translate(bx, by + 0.06, bz).rotateZ(1.35).prism(0.06, 0.03, 0.3, 5, { color: [0.3, 0.75, 0.7], colorTop: [0.5, 1, 0.95] });
    this.lamp(new Vector3(bx, by + 0.2, bz), [0.4, 0.85, 0.8], 0.2, 30, undefined, () => 0.55 + 0.45 * Math.sin(c.engine.time * 2.1));
    this.thing('bottle', 'Read the message', new Vector3(bx, by + 0.15, bz), 0.3, () =>
      this.read('bottle', [['TO WHOEVER KEEPS THE FIRE:', 'THE THING IN THE BAY', 'IS FRIENDLY. IT LIKES', 'THE BOAT. DO NOT RUSH IT.']], new Vector3(bx, by, bz)),
      3.4,
    );

    // a rowboat that did not make it
    const wx = -46;
    let wz = -196;
    while (ground(wx, wz) > SEA + 0.6 && wz > -240) wz -= 0.5;
    wz += 2.5;
    const wy = ground(wx, wz);
    wood.reset().translate(wx, wy - 0.14, wz).rotateY(0.9).rotateZ(0.13).scale(1, 1, 2.4).prism(0.85, 0.42, 0.62, 5, { color: [0.36, 0.33, 0.33], colorTop: [0.56, 0.52, 0.5], uRepeat: 3, capTop: true });

    // the three stones, in a ring that faces inward
    const sx = -30;
    let sz = -188;
    while (ground(sx, sz) > SEA + 1.4 && sz > -230) sz -= 0.5;
    sz += 4;
    WORLDS.slice(0, 3).forEach((w, i) => {
      const a = -0.9 + i * 0.9;
      const px = sx + Math.sin(a) * 3.2;
      const pz = sz - Math.cos(a) * 3.2;
      const py = ground(px, pz) - 0.4;
      stone.reset().translate(px, py, pz).rotateY(-a + 0.2 * (i - 1)).rotateZ(0.04 * (i - 1)).prism(0.62, 0.4, 2.7, 4, { color: [0.62, 0.6, 0.68], colorTop: [0.95, 0.93, 1], uRepeat: 2, vRepeat: 2, capTop: true, twist: 0.5 });
      // its sign, cut into the face that looks at the middle of the ring
      const nx = -Math.sin(a);
      const nz = Math.cos(a);
      const fx = px + nx * 0.46;
      const fz = pz + nz * 0.46;
      const tx = nz * 0.34;
      const tz = -nx * 0.34;
      runes.reset().quad([fx - tx, py + 1.3, fz - tz], [fx + tx, py + 1.3, fz + tz], [fx + tx, py + 1.98, fz + tz], [fx - tx, py + 1.98, fz - tz], [w.rune / 3 + 0.004, 0, (w.rune + 1) / 3 - 0.045, 1]);
      const pos = new Vector3(px, py + 1.6, pz);
      this.stones.push({ pos, world: i });
      this.lamp(new Vector3(fx + nx * 0.2, py + 1.65, fz + nz * 0.2), [1.0, 0.5, 0.22], 0.5, 45, 5);
      // Using one calls on the gate from here (or, this place's own, on the tower): engine/warp.ts.
      const use = this.warp.add(w, new Vector3(fx, py + 1.64, fz), new Vector3(nx, 0, nz));
      this.thing(`stone${i}`, () => this.warp.label(w), pos, 0.75, use, 4.2).hidden = () => c.engine.carried;
    });
    // The ground the stones stand round is trodden bare, with a few flat stones set in it; and from it a
    // faint way, grown over for whole stretches, goes off past the hut to the road. All of it lies on the
    // land itself. (It was laid on whatever was highest at each place, and where the way passes under the
    // cabin's eaves that was the roof: a sheet of ground stood up the wall, from the path to the eaves.)
    const land = (x: number, z: number) => {
      const g = c.solid.floor(x, z, heightAt(x, z) + 1.5);
      return g > -1e8 ? g : heightAt(x, z);
    };
    const fire: [number, number] = [c.fire.x, c.fire.z];
    const [mx, mz] = [sx, sz - 0.5];
    layPatch(trodden, mx, mz, 2.5, { ground: land, fire, seed: 5 });
    for (let k = 0; k < 6; k++) {
      const a = k * 1.05 + 0.4;
      const r = 1.15 + 0.5 * ((k * 3) % 2);
      const [fx, fz] = [mx + Math.sin(a) * r, mz - Math.cos(a) * r];
      loose.reset().translate(fx, land(fx, fz) - 0.04, fz).rotateY(k * 1.7).scale(1, 0.24, 0.8).prism(0.42, 0.36, 0.5, 5 + (k % 2), { color: [0.56, 0.54, 0.6], colorTop: [0.86, 0.84, 0.9], capTop: true, uRepeat: 1 });
    }
    // (The way is laid over the road at one end and over the worn ground at the other, and ends in each:
    // its edges fade into whatever it lies on, so there is no line where one becomes the other.)
    const road = ROAD[ROAD.length - 2];
    layWay(over, [[road[0] - 1.2, road[1] + 8.5], [3.2, -178.4], [-8.5, -178.6], [-19.5, -181.2], [mx + 0.9, mz + 1.5]], { half: 0.45, ground: land, fire, seed: 6, fadeIn: 1.2, wear: 0.62, patchy: true });
    // A little more to look at where the stones stand. Before the middle one, where feet stop and turn,
    // the ground is worn again. Small stones lie kicked out to the rim of the bare ground, and three
    // larger ones have always been there. Tufts of grass come in over its edge, a few of them in flower.
    const dr = rng(4143);
    const clear = (x: number, z: number, by: number) => this.stones.every((st) => Math.hypot(x - st.pos.x, z - st.pos.z) > by);
    layPatch(over, mx - 0.25, mz - 1.75, 0.8, { ground: land, fire, seed: 12 });
    for (let i = 0; i < 12; i++) {
      const a = dr() * TAU;
      const r = 2.5 * (0.95 + dr() * 0.35);
      const size = i < 3 ? 0.2 + dr() * 0.1 : 0.07 + dr() * 0.08;
      const [turn, seed] = [dr() * TAU, Math.floor(dr() * 1e6)];
      const [px, pz] = [mx + Math.sin(a) * r, mz - Math.cos(a) * r];
      if (!clear(px, pz, 0.95)) continue;
      loose.reset().translate(px, land(px, pz) + size * 0.12, pz).rotateY(turn);
      loose.blob(size, { seed, jitter: 0.25, detail: 0, squash: [1, 0.6, 1], color: [0.62, 0.6, 0.66], colorTop: [0.95, 0.93, 1], uvScale: 1.1 });
    }
    const PETALS: RGB[] = [[1.5, 0.85, 1.15], [1.5, 1.5, 1.4], [1.6, 1.35, 0.5]];
    for (let i = 0; i < 16; i++) {
      const a = dr() * TAU;
      const r = 2.5 * (i < 6 ? 0.78 + dr() * 0.2 : 1.0 + dr() * 0.5);
      const size = 0.2 + dr() * 0.2;
      const k = 0.5 + dr() * 0.35;
      const turn = dr() * TAU;
      const petal = dr() < 0.34 ? PETALS[i % 3] : null;
      const [px, pz] = [mx + Math.sin(a) * r, mz - Math.cos(a) * r];
      if (!clear(px, pz, 0.85)) continue;
      tuft.reset().translate(px, land(px, pz) - 0.03, pz).rotateY(turn);
      for (let j = 0; j < 2; j++) {
        tuft.rotateY(Math.PI / 2);
        tuft.quad([-size, 0, 0], [size, 0, 0], [size, size * 1.3, 0], [-size, size * 1.3, 0], [0, 0, 1, 1], [k, k, k * 0.9]);
      }
      if (!petal) continue;
      // (in flower: three heads standing up out of it, each on its stalk)
      for (let f = 0; f < 3; f++) {
        const [fx, fz, tall] = [px + (dr() - 0.5) * size, pz + (dr() - 0.5) * size, size * (0.95 + dr() * 0.5)];
        loose.reset().translate(fx, land(fx, fz), fz).box(0.014, tall, 0.014, [0.3, 0.42, 0.26]);
        loose.reset().translate(fx, land(fx, fz) + tall, fz).rotateY(dr() * TAU).prism(0.012, 0.03, 0.03, 5, { color: [petal[0] * 0.7, petal[1] * 0.7, petal[2] * 0.7], colorTop: petal, capTop: true });
      }
    }
  }

  /** The far headland: a cairn somebody built, their lantern, and a telescope
   *  that points back at the camp. */
  private buildHeadland(wood: Builder, stone: Builder, metal: Builder, ground: (x: number, z: number) => number) {
    const c = this.c;
    // on the open shore of the headland, in front of its trees, where the camp can be seen across the water
    const az = rad(-33);
    let hr = 424;
    while (hr < 470 && ground(Math.sin(az) * hr, -Math.cos(az) * hr) < SEA + 2.2) hr += 2;
    const hx = Math.sin(az) * hr;
    const hz = -Math.cos(az) * hr;
    const hy = ground(hx, hz);
    let y = hy - 0.2;
    [0.75, 0.6, 0.48, 0.36, 0.25].forEach((r, i) => {
      stone.reset().translate(hx + (i % 2 ? 0.08 : -0.06), y, hz + (i % 3 ? 0.05 : -0.07)).rotateY(i * 1.1).blob(r, { seed: 60 + i, jitter: 0.2, detail: 0, squash: [1, 0.62, 1], color: [0.6, 0.58, 0.64], colorTop: [0.95, 0.93, 1], uvScale: 0.6 });
      y += r * 0.82;
    });
    metal.reset().translate(hx, y - 0.1, hz).box(0.2, 0.3, 0.2, [0.5, 0.5, 0.56]);
    this.cairnFlame = c.flames.add(hx, y + 0.02, hz, 0.16, 0.24, 0);
    this.lamp(new Vector3(hx, y + 0.12, hz), [1.2, 0.68, 0.3], 0.6, 260, 9);
    this.thing('cairn', 'The cairn', new Vector3(hx, hy + 1, hz), 0.9, () =>
      this.read('cairn', [['SOMEBODY KEPT WATCH HERE', 'FOR A LONG TIME.', 'THE GLASS POINTS HOME.']], new Vector3(hx, hy, hz)),
    );
    // the telescope, a few steps toward the water, trained on the camp
    const toCamp = this.tmp.set(c.fire.x - hx, 0, c.fire.z - hz).normalize().clone();
    const sx = hx + toCamp.x * 3.4 - toCamp.z * 1.2;
    const sz = hz + toCamp.z * 3.4 + toCamp.x * 1.2;
    const sy = ground(sx, sz);
    const aim = Math.atan2(c.fire.x - sx, -(c.fire.z - sz));
    buildTelescope(wood, metal, sx, sy - 0.04, sz, aim, -0.02);
    this.thing('scope2', 'Look through the telescope', new Vector3(sx, sy + 1.2, sz), 0.8, () => {
      this.note = null;
      const shot = { pos: [sx + toCamp.x * 1.6, sy + 1.8, sz + toCamp.z * 1.6] as [number, number, number], look: [c.fire.x, c.fire.y + 1.2, c.fire.z] as [number, number, number], yaw: 0, pitch: 0, fov: 2.4 };
      c.engine.enterScope(shot);
      c.engine.cut(shot);
    });
  }

  /** At the tower's foot: a jetty with somebody else's boat tied to it, and the
   *  door (which is keep.ts's business). */
  private buildTowerFoot(wood: Builder, walk: Builder, metal: Builder, cloth: Builder, runes: Builder, glass: Builder) {
    const c = this.c;
    const [tx, tz] = [c.tower.x, c.tower.z];
    // the face of the shaft that looks most nearly toward the camp
    const nx = Math.cos(rad(112.5));
    const nz = Math.sin(rad(112.5));
    const yaw = Math.atan2(nx, nz);
    // (the island's rock, not the collars and fins overhead)
    const rock = (x: number, z: number) => c.solid.floor(x, z, SEA + 45);
    // The door, and everything behind it, is keep.ts: the door opens for whoever walks up to it.
    this.keep = new Keep({
      engine: c.engine,
      root: c.root,
      tex: c.tex,
      solid: c.solid,
      rand: c.rand,
      fire: c.fire,
      answer: c.answer,
      thing: (id, label, center, radius, onClick, reach) => this.thing(id, label, center, radius, onClick, reach),
      lamp: (pos, color, size, near, light, on, gain) => this.lamp(pos, color, size, near, light, on, gain),
      read: (id, pages, at) => this.read(id, pages, at),
    }, metal, runes);
    this.doorPos.copy(this.keep.doorAt);

    // the jetty: walk out along the same line until the rock goes under
    let r = 30;
    while (r < 220 && rock(tx + nx * r, tz + nz * r) > SEA + 0.4) r += 2;
    const jx = tx + nx * (r + 6);
    const jz = tz + nz * (r + 6);
    this.quay = { x: jx, z: jz };
    // (a lantern on the stage beside it, where a floatplane can come alongside: the stage itself is afield.ts's)
    this.lamp(new Vector3(jx + nx * 2.2 - nz * 1.9, SEA + 2.42 + LANTERN_MID, jz + nz * 2.2 + nx * 1.9), [1.2, 0.72, 0.34], 0.6, 300, 9);
    wood.reset().translate(jx, SEA + 0.9, jz).rotateY(yaw).box(2.4, 0.25, 16, WOOD_A, WOOD_B, 0.4);
    walk.reset().translate(jx, SEA + 0.9, jz).rotateY(yaw).box(2.4, 0.25, 16);
    this.boards.push([jx, jz, yaw, 1.3, 8.1, SEA + 0.6, SEA + 2.5]);
    // (and the tower itself, its door, its fins and its collars, are plate)
    this.plates.push([tx, tz, 0, 40, 40, SEA + 12, SEA + 900]);
    for (const along of [-7, -2, 3, 7.5]) for (const side of [-1.05, 1.05]) wood.reset().translate(jx, SEA - 2.5, jz).rotateY(yaw).translate(side, 0, along).box(0.3, 3.7, 0.3, DARK, WOOD_A, 0.5);
    // a post with a lamp at its end, and a skiff that is not yours
    const ex = jx + nx * 7.6;
    const ez = jz + nz * 7.6;
    wood.reset().translate(ex - nz * 0.9, SEA + 1.1, ez + nx * 0.9).box(0.16, 2.6, 0.16, DARK, WOOD_A, 0.5);
    // (the lamp itself, on the head of the post: there was a glow here and nothing for it to be the glow of)
    lanternHead((b) => b.reset().translate(ex - nz * 0.9, SEA + 3.7, ez + nx * 0.9).rotateY(yaw), metal, glass, 1.4);
    this.lamp(new Vector3(ex - nz * 0.9, SEA + 3.7 + LANTERN_MID * 1.4, ez + nx * 0.9), [1.2, 0.72, 0.34], 1.2, 420, 12);
    const kx = jx + nx * 3 + nz * 2.6;
    const kz = jz + nz * 3 - nx * 2.6;
    wood.reset().translate(kx, SEA - 0.2, kz).rotateY(yaw + 0.15).scale(1, 1, 2.5).prism(0.6, 0.95, 0.65, 6, { color: [0.5, 0.42, 0.4], colorTop: [0.8, 0.7, 0.62], uRepeat: 3, capTop: true, capBottom: true });
    cloth.reset().translate(kx, SEA + 0.45, kz).rotateY(yaw + 0.15).box(1.36, 0.04, 3.7, [0.46, 0.5, 0.5], [0.6, 0.64, 0.62], 1.2);
    wood.reset().translate(kx, SEA + 0.49, kz).rotateY(yaw + 0.22).translate(0.3, 0, 0).box(0.07, 0.05, 3.1, [0.72, 0.62, 0.5]);
    this.thing('skiff', "Somebody's boat", new Vector3(kx, SEA + 0.6, kz), 1.5, () =>
      this.read('skiff', [['NOT YOUR BOAT.', 'THE ROPE IS STILL WET.']], new Vector3(kx, SEA, kz)),
    );
  }

  /** The pickup's way down: a level track across the top, a long timber ramp on trestles from the lip of
   *  the cliff to the valley floor, and a track on from its foot to the trail and the pier. */
  private buildDrive() {
    const c = this.c;
    const wood = new Builder();
    const walk = new Builder();
    const ruts = new Builder();
    // (the land itself where nothing can be stood on: a cliff face is not a floor)
    const ground = (x: number, z: number) => {
      const g = c.solid.floor(x, z, 1e9);
      return g > -1e8 ? g : heightAt(x, z);
    };
    const [tx, tz] = TRESTLE.top;
    const [fx, fz] = TRESTLE.foot;
    const len = Math.hypot(fx - tx, fz - tz);
    const dx = (fx - tx) / len;
    const dz = (fz - tz) / len;
    // (its head stands just proud of the turf all the way back along the boards that lead onto it)
    const y0 = Math.max(heightAt(tx, tz), heightAt(tx - dx * 2.7, tz - dz * 2.7), heightAt(tx - dx * 5.4, tz - dz * 5.4)) + 0.12;
    const y1 = heightAt(fx, fz) + 0.06;
    const yaw = Math.atan2(dx, dz);
    const W = TRESTLE.width;
    this.ramp = { x: tx, z: tz, dx, dz, len, y0, y1 };
    const SPANS = 22;
    const span = len / SPANS;
    const deckY = (s: number) => this.deckY(s);
    const at = (b: Builder, s: number, lift = 0) => b.reset().translate(tx + dx * s, deckY(s) + lift, tz + dz * s).rotateY(yaw);
    const plank: RGB = [0.66, 0.6, 0.54];
    const plankHi: RGB = [0.95, 0.88, 0.8];
    for (let i = 0; i < SPANS; i++) {
      const [s0, s1] = [i * span, (i + 1) * span];
      const [ya, yb] = [deckY(s0), deckY(s1)];
      const tilt = Math.atan2(ya - yb, span);            // how steeply this length of it falls
      const slope = Math.hypot(span, ya - yb);           // and how long it is, measured along the deck
      // (each length is laid from the middle of its own chord)
      const mid = (b: Builder, lift: number) => b.reset().translate(tx + dx * (s0 + s1) / 2, (ya + yb) / 2 + lift, tz + dz * (s0 + s1) / 2).rotateY(yaw).rotateX(tilt);
      // the deck, and two heavy beams under it
      mid(wood, -0.3).box(W, 0.3, slope + 0.06, plank, plankHi, 0.3);
      // What is driven on is its top and nothing else, one length joined to the next along the very edge
      // they share. (As a box to each length, the end of every box was a wall across the deck at each
      // trestle, standing just proud of the length below it: a truck's nose met it going up, and its
      // tail was knocked by it going down.)
      const corner = (at: number, side: number, lift = 0): V3 => [tx + dx * at + dz * side, deckY(at) + lift, tz + dz * at - dx * side];
      walk.reset().quad(corner(s0, -W / 2), corner(s0, W / 2), corner(s1, W / 2), corner(s1, -W / 2));
      for (const side of [-1.5, 1.5]) mid(wood, -0.62).translate(side, 0, 0).box(0.28, 0.34, slope + 0.06, DARK, WOOD_A, 0.5);
      // a rail either side: two bars on posts (and something solid, as tall as the rail, to keep a truck on)
      for (const side of [-1, 1]) {
        const rx = side * (W / 2 - 0.12);
        for (const h of [0.5, 0.98]) mid(wood, h).translate(rx, 0, 0).box(0.09, 0.1, slope + 0.06, WOOD_A, WOOD_B, 0.6);
        at(wood, s0, -0.05).translate(rx, 0, 0).box(0.14, 1.17, 0.14, DARK, WOOD_A, 0.6);
        // (the same goes for what keeps a truck on: one upright sheet along each side, with no ends to it)
        walk.reset().quad(corner(s0, rx, 0.05), corner(s1, rx, 0.05), corner(s1, rx, 1.12), corner(s0, rx, 1.12));
      }
    }
    // the trestles that carry it: a pair of legs under each joint, a beam across their heads, and braces
    for (let i = 1; i < SPANS; i++) {
      const s = i * span;
      const px = tx + dx * s;
      const pz = tz + dz * s;
      const top = deckY(s) - 0.62;
      const feet = [-1, 1].map((side) => heightAt(px + Math.cos(yaw) * side * 2.15, pz - Math.sin(yaw) * side * 2.15) - 0.8);
      const low = Math.min(feet[0], feet[1]);
      const tall = top - low;
      if (tall < 0.7) continue;
      [-1, 1].forEach((side, k) => {
        at(wood, s, 0).translate(side * 2.15, feet[k] - deckY(s), 0).box(0.3, top - feet[k], 0.3, DARK, WOOD_A, 0.5);
        // (a leg gets in the way of whatever is down among them, and of nothing that is up on the deck:
        // the deck above the next trestle uphill is higher than a truck's own wheels)
        c.solid.circle(px + Math.cos(yaw) * side * 2.15, pz - Math.sin(yaw) * side * 2.15, 0.24, feet[k], top - 1.6);
      });
      at(wood, s, -0.92).box(W + 0.3, 0.3, 0.34, DARK, WOOD_A, 0.5);
      if (tall > 3.4) {
        // cross braces, in pairs up the height of it
        const tiers = Math.min(6, Math.max(1, Math.round(tall / 6.5)));
        const each = (tall - 0.9) / tiers;
        for (let t = 0; t < tiers; t++) {
          const mid = top - 0.6 - (t + 0.5) * each - deckY(s);
          const run = Math.hypot(4.3, each);
          for (const side of [-1, 1]) at(wood, s, mid).translate(0, 0, side * 0.2).rotateZ(side * Math.atan2(4.3, each)).translate(0, -run / 2, 0).box(0.13, run, 0.1, WOOD_A, WOOD_B, 0.5);
          if (t > 0) at(wood, s, mid + each / 2).translate(0, -0.1, 0).box(4.6, 0.2, 0.16, DARK, WOOD_A, 0.5);
        }
      }
    }
    // boards laid on the turf at its head, and a sign
    const head = Math.atan2(dx, dz);
    wood.reset().translate(tx - dx * 2.6, y0 - 0.07, tz - dz * 2.6).rotateY(head).box(W, 0.1, 5.4, plank, plankHi, 0.3);
    walk.reset().translate(tx - dx * 2.6, y0 - 0.07, tz - dz * 2.6).rotateY(head).box(W, 0.1, 5.4);
    this.boards.push([tx - dx * 2.6, tz - dz * 2.6, head, W / 2, 2.8, y0 - 0.6, y0 + 0.8]);
    const sign = this.rampSign;
    wood.reset().translate(sign.x, sign.y - 0.2, sign.z).box(0.12, 1.9, 0.12, DARK, WOOD_A, 0.7);
    wood.reset().translate(sign.x, sign.y + 1.1, sign.z).rotateY(head + 0.2).box(1.3, 0.5, 0.05, WOOD_A, WOOD_B, 1.2);

    // Wheel tracks, worn into the grass: two ruts along a line, laid on whatever the ground is there. (For
    // much of their length that is the road, itself laid a hand's breadth over the land: so they lie a
    // hand's breadth over that, and are drawn nearer than anything else that is laid. They were a
    // finger's breadth above the road, and flickered through it.)
    const rut: RGB = [0.5, 0.42, 0.34];
    const lay = (line: [number, number][]) => {
      // (walk the line in short steps, so the ruts follow the ground)
      const pts: [number, number][] = [];
      for (let i = 0; i < line.length - 1; i++) {
        const [ax, az] = line[i];
        const [bx, bz] = line[i + 1];
        const n = Math.max(1, Math.round(Math.hypot(bx - ax, bz - az) / 0.9));
        for (let k = i ? 1 : 0; k <= n; k++) pts.push([ax + ((bx - ax) * k) / n, az + ((bz - az) * k) / n]);
      }
      for (const off of [-0.8, 0.8]) {
        let prev: [V3, V3] | null = null;
        pts.forEach(([x, z], i) => {
          const [nx, nz] = pts[Math.min(i + 1, pts.length - 1)];
          const [qx, qz] = pts[Math.max(i - 1, 0)];
          const l = Math.hypot(nx - qx, nz - qz) || 1;
          const rx = (nz - qz) / l;
          const rz = -(nx - qx) / l;
          const edge = (o: number): V3 => {
            const ex = x + rx * o;
            const ez = z + rz * o;
            return [ex, ground(ex, ez) + 0.085, ez];
          };
          const cur: [V3, V3] = [edge(off - 0.24), edge(off + 0.24)];
          if (prev) ruts.quad(prev[1], prev[0], cur[0], cur[1], [0, i * 0.4, 0.3, i * 0.4 + 0.4], rut);
          prev = cur;
        });
      }
    };
    lay(TRACK_TOP);
    lay(TRACK_VALLEY);

    const shared = c.engine.shared;
    const meshes = [new Mesh(wood.build(), psxMaterial(shared, { map: c.tex.wood, vertexColors: true, texFade: [140, 420] })), new Mesh(ruts.build(), laid(psxMaterial(shared, { map: c.tex.ground, vertexColors: true, twoSided: true, texFade: [60, 200] }), 3.5))];
    for (const m of meshes) {
      m.frustumCulled = false;
      c.root.add(m);
      this.meshes.push(m);
    }
    const ghost = new Mesh(walk.build());
    c.solid.add(ghost);
    ghost.geometry.dispose();
    this.drive = meshes;
  }

  /** How high the ramp's deck is, `s` metres along it from its head. */
  private deckY(s: number) {
    const r = this.ramp;
    if (s <= TRESTLE.level) return r.y0;
    return r.y0 - (r.y0 - r.y1) * rampFall((s - TRESTLE.level) / (r.len - TRESTLE.level));
  }

  /** What somebody at (x, z) with their feet at y is standing on, if it is something built: boards or
   *  plating. Null on the land itself (the level answers for that). */
  built(x: number, z: number, y: number): 'wood' | 'metal' | null {
    // (the ramp: under it is the valley, so it is only boards for whoever is at the height of its deck)
    const r = this.ramp;
    if (this.drive) {
      const s = (x - r.x) * r.dx + (z - r.z) * r.dz;
      const off = Math.abs((x - r.x) * r.dz - (z - r.z) * r.dx);
      if (s > -0.5 && s < r.len + 0.5 && off < TRESTLE.width / 2 + 0.2 && Math.abs(y - this.deckY(clamp(s, 0, r.len))) < 1.3) return 'wood';
    }
    const inside = (b: number[]) => {
      if (y < b[5] || y > b[6]) return false;
      const dx = x - b[0];
      const dz = z - b[1];
      const cs = Math.cos(b[2]);
      const sn = Math.sin(b[2]);
      return Math.abs(dx * cs - dz * sn) <= b[3] && Math.abs(dx * sn + dz * cs) <= b[4];
    };
    for (const b of this.boards) if (inside(b)) return 'wood';
    for (const b of this.plates) if (inside(b)) return 'metal';
    return null;
  }

  /* ---- helpers ---- */

  private thing(id: string, label: string | (() => string), center: Vector3, radius: number, onClick: () => void, reach?: number) {
    const it: Interactable = { id, label, center, radius, reach, walkOnly: true, marker: false, onClick };
    this.interactables.push(it);
    return it;
  }

  /** A lamp: a glow `size` across at a place, and (given `light`) its light on what is round it. A size
   *  of nothing is a lamp with no glow to it, only the light. */
  private lamp(pos: Vector3, color: RGB, size: number, near: number, light?: number, on: () => number = () => 1, gain = 1) {
    this.lamps.push({ glow: size > 0 ? this.c.glows.add(pos.x, pos.y, pos.z, size, [0, 0, 0]) : -1, pos, color, size, near, light, gain, on });
  }

  /** Work the hour's light into the cabin's room. Everything in the world is lit by the sun or the moon
   *  as if nothing stood between it and the sky; in here a roof does. So what the sky would have put on
   *  each corner is taken off again (all of the sun, and some of the sky's own light), and what comes in
   *  at the north window is put on in its place: the sun or the moon itself wherever it shines in through
   *  the opening (a patch across the floor by night, on the far walls when the sun is low; by day the
   *  eaves keep it out), and the light of the sky on whatever faces the window. It is not much. */
  private relight(m: Mood) {
    const w = this.pane;
    const sun = dirFrom(m.sunAz, m.sunEl, this.tmp2);
    const fill = dirFrom(m.sunAz - 162, 50, this.tmp3);
    // how squarely the sun shines in at the window (nothing at all from behind the wall), and how far it
    // slants along the wall and upward for each metre it comes in
    const square = -sun.dot(w.into);
    const slant = square > 0.05 ? sun.dot(w.along) / square : 0;
    const climb = square > 0.05 ? sun.y / square : 0;
    const sky: RGB = [0.4 * m.mid[0] + 0.3 * (m.horCool[0] + m.horWarm[0]), 0.4 * m.mid[1] + 0.3 * (m.horCool[1] + m.horWarm[1]), 0.4 * m.mid[2] + 0.3 * (m.horCool[2] + m.horWarm[2])];
    // (the patch it throws is the sun's colour at one brightness, whatever the hour: the moon's would be lost under the lamps)
    const peak = Math.max(m.sunCol[0], m.sunCol[1], m.sunCol[2], 1e-3);
    const ray: RGB = [(m.sunCol[0] / peak) * BEAM, (m.sunCol[1] / peak) * BEAM, (m.sunCol[2] / peak) * BEAM];
    /** how nearly inside the opening a point on the plane of the wall is: `a` along it and `b` up it, from its middle */
    const through = (a: number, b: number) => (1 - smooth(w.hw - SOFT, w.hw + SOFT, Math.abs(a))) * (1 - smooth(w.hh - SOFT, w.hh + SOFT, Math.abs(b)));
    for (const r of this.room) {
      const g = r.mesh.geometry;
      const pos = g.attributes.position.array;
      const nor = g.attributes.normal.array;
      const out = g.attributes.light as BufferAttribute;
      const lit = out.array as Float32Array;
      const facing = (d: number) => (r.twoSided ? Math.max(d, 0) + 0.22 * Math.max(-d, 0) : Math.max(d, 0));
      for (let i = 0; i < lit.length; i += 3) {
        const [px, py, pz] = [pos[i], pos[i + 1], pos[i + 2]];
        const [nx, ny, nz] = [nor[i], nor[i + 1], nor[i + 2]];
        const ns = nx * sun.x + ny * sun.y + nz * sun.z;
        // how far into the room this corner is, and where along and up the wall it stands
        const deep = (px - w.at.x) * w.into.x + (pz - w.at.z) * w.into.z;
        const a = (px - w.at.x) * w.along.x + (pz - w.at.z) * w.along.z;
        const b = py - w.at.y;
        // The sun itself: follow its light back from this corner to the wall. It has to have come through
        // the opening on the inside face and on the outside one, and under the edge of the eaves before that.
        let beam = 0;
        if (square > 0.05 && ns > 0 && deep > 0.02) {
          const outer = deep + w.wall;
          const eave = py + climb * (outer + w.eaveOut);
          beam = through(a + slant * deep, b + climb * deep) * through(a + slant * outer, b + climb * outer) * (1 - smooth(w.eaveY - SOFT, w.eaveY + SOFT, eave)) * (0.6 + 0.4 * ns);
        }
        // The sky: the window as two lamps side by side, shining inward, on whatever is turned toward them.
        let glow = 0;
        if (deep > 0.02) {
          for (const side of [-0.5, 0.5]) {
            const dx = w.at.x + w.along.x * w.hw * side - px;
            const dy = -b;
            const dz = w.at.z + w.along.z * w.hw * side - pz;
            const far = Math.hypot(dx, dy, dz);
            if (far >= SKY_REACH) continue;
            glow += 0.5 * (1 - far / SKY_REACH) ** 2 * (deep / far) * (0.25 + 0.75 * Math.max((nx * dx + ny * dy + nz * dz) / far, 0));
          }
        }
        const given = facing(ns);
        const filled = facing(nx * fill.x + ny * fill.y + nz * fill.z);
        const up = ny * 0.5 + 0.5;
        for (let k = 0; k < 3; k++) {
          lit[i + k] = r.lamps[i + k] + ray[k] * beam - m.sunCol[k] * given - m.fillCol[k] * filled - SHADE * (m.ambient[k] + m.hemi[k] * up) + sky[k] * glow * SKY;
        }
      }
      out.needsUpdate = true;
    }
  }

  /** Open something to read, or turn its page; reading the last page puts it down. */
  private read(id: string, pages: string[][], at: Vector3, map = false) {
    const a = this.c.engine.audio;
    if (this.note?.id === id) {
      if (++this.note.page >= this.note.pages.length) this.note = null;
      a.noise({ dur: 0.07, gain: 0.11, f: [2600, 1200], q: 1.2 });
      return;
    }
    const p = this.c.engine.player;
    const from = Math.hypot(at.x - p.x, at.y - (p.y + 1.5), at.z - p.z);
    this.note = { id, pages, page: 0, at: at.clone(), leash: Math.max(4.2, from + 1.5), map };
    a.noise({ dur: 0.09, gain: 0.12, f: [1400, 3000], q: 1.2 });
    a.tone({ f: [520, 660], dur: 0.05, type: 'triangle', gain: 0.05, at: 0.02 });
  }

  /** The carved signs glow, all of them, the colour of the fire. */
  private paintRunes() {
    const col = this.runeMesh.geometry.attributes.color as BufferAttribute;
    for (let v = 0; v < col.count; v++) col.setXYZ(v, 2.4, 1.15, 0.42);
    col.needsUpdate = true;
  }

  /** The swing's ropes on its beam: a soft dry creak, two narrow bands of noise that slide a little.
   *  (Nothing with a pitch to it, nothing low, and nothing that buzzes.) `k` is how hard it is worked. */
  private creakSwing(k: number, up = true) {
    const a = this.c.engine.audio;
    const f = (up ? 880 : 740) + Math.random() * 200;
    a.noise({ dur: 0.24, gain: 0.1 * k, type: 'bandpass', f: [f, f * (up ? 1.16 : 0.88)], q: 9, attack: 0.06, send: 0.15 });
    a.noise({ dur: 0.15, gain: 0.05 * k, type: 'bandpass', f: [f * 2.35, f * 2.2], q: 8, attack: 0.03, at: 0.07 });
  }

  /** Sit on the swing. It has hold of whoever is on it, as the rope has of a climber (see ride). */
  private sit() {
    const e = this.c.engine;
    if (this.seated || !e.hold((dt, p) => this.ride(dt, p))) return;
    this.seated = true;
    this.sat = 0;
    this.swingWas = this.swingA;
    // (sitting down on a swing sets it going a little)
    this.swingV += 0.45;
    // the seat taking a weight, and the ropes drawing tight
    e.audio.noise({ dur: 0.08, gain: 0.07, type: 'bandpass', f: [560, 400], q: 1.6 });
    this.creakSwing(1);
    if (!this.swung) e.hud.toast(e.touch ? 'Forward and back to swing. Jump to let go' : 'W and S to swing. Space to let go', 4.5);
    this.swung = true;
  }

  /** Every frame while somebody is on the swing. They go where its seat goes and tip as its ropes tip;
   *  the air goes by, and the ropes creak at the top of each swing. A jump lets go. Let go at the top of a
   *  forward swing, it throws them out toward the bay with all the speed that swing had at the bottom of
   *  it, several times over. Anywhere else they only come off it, as fast as it was going. */
  private ride(dt: number, p: Player): boolean {
    if (!this.seated) return false;
    const e = this.c.engine;
    const a = e.audio;
    const sy = Math.sin(this.swingYaw);
    const cy = Math.cos(this.swingYaw);
    const A = this.swingA;
    const w = this.swingV;
    this.sat += dt;
    const lz = -SWING.eye * Math.sin(A);
    Object.assign(p, { x: this.swingAt.x + lz * sy, y: this.swingAt.y - SWING.eye * Math.cos(A) - p.eye + 0.2, z: this.swingAt.z + lz * cy, vx: 0, vy: 0, vz: 0, onGround: false, bob: 0 });
    // The view tips with the ropes (by as much as they have tipped since the last frame: it can still be
    // turned), and the lens opens with the speed. Sitting down, they are turned to look out over the bay.
    p.pitch = clamp(p.pitch + (A - this.swingWas) * (180 / Math.PI) * 0.55, -88, 88);
    p.kick += (Math.min(13, Math.abs(w) * SWING.seat * 1.5) - p.kick) * Math.min(1, dt * 5);
    if (this.sat < 0.9) {
      let d = (-(this.swingYaw * 180) / Math.PI - p.yaw) % 360;
      if (d > 180) d -= 360;
      if (d < -180) d += 360;
      p.yaw += d * Math.min(1, dt * 5);
    }
    if (dt > 0) {
      // the air going by, through the bottom of each swing: more of it the faster it goes
      if (A * this.swingWas <= 0 && A !== this.swingWas && Math.abs(w) > 0.8) {
        const k = Math.min(1, Math.abs(w) / 3);
        a.noise({ dur: 0.5, gain: 0.03 + 0.12 * k, type: 'bandpass', f: [260 + 380 * k, 620 + 1100 * k], q: 0.6, attack: 0.16, pan: 0.2 * Math.sign(w) });
      }
      // the ropes, at the top of each swing: every time when it is worked, now and then when it is only sat on
      const dir = Math.sign(w);
      if (dir !== this.swingDir && this.swingDir !== 0 && Math.abs(A) > 0.05 && (Math.abs(A) > 0.3 || Math.random() < 0.5)) this.creakSwing(0.55 + Math.min(1, Math.abs(A)) * 0.9, dir < 0);
      this.swingDir = dir;
    }
    this.swingWas = A;
    if (!e.controls.jump) return true;
    // let go of
    this.seated = false;
    const energy = 0.5 * w * w + SWING.pull * (1 - Math.cos(A));
    let out = SWING.seat * Math.cos(A) * w;
    let up = SWING.seat * Math.sin(A) * w + 2.2;
    if (A > 0.3 && w > -0.9) {
      // (how fast the seat goes through the bottom of a swing as high as this one, and then some; up and out)
      const v = Math.sqrt(2 * energy) * SWING.seat * SWING.fling;
      const loft = clamp(0.3 + 0.32 * A, 0.4, 0.85);
      [out, up] = [Math.cos(loft) * v, Math.sin(loft) * v];
      const k = Math.min(1, v / 30);
      a.noise({ dur: 0.07, gain: 0.1, type: 'bandpass', f: [1700, 900], q: 2 });
      a.noise({ dur: 0.9, gain: 0.06 + 0.12 * k, type: 'bandpass', f: [320, 900 + 1500 * k], q: 0.7, attack: 0.25 });
      // (and, thrown far enough, a slide whistle: it is that sort of swing)
      if (k > 0.45) a.tone({ f: [430, 880 + 700 * k], dur: 0.55, type: 'sine', gain: 0.05, attack: 0.03, send: 0.3 });
      // (the seat, let go of, kicks back the other way)
      this.swingV -= 1.4;
    }
    const g = this.c.solid.floor(p.x, p.z, p.y + 1);
    Object.assign(p, { y: Math.max(p.y, g + 0.02), vx: -sy * out, vy: up, vz: -cy * out, onGround: false });
    return false;
  }

  private spray(x: number, z: number, up: number) {
    const r = this.c.rand;
    const a = r() * TAU;
    this.c.spray.spawn({ x: x + Math.cos(a) * 0.3, y: SEA + 0.1, z: z + Math.sin(a) * 0.3, vx: Math.cos(a) * (0.5 + r()), vy: up * (0.5 + r() * 0.7), vz: Math.sin(a) * (0.5 + r()), life: 0.5 + r() * 0.5, size: 0.12, color: [0.8, 0.9, 1], fade: [0.25, 0.35, 0.5], gravity: 9 });
  }

  /* ---- each frame ---- */

  /** Lamps come up as an eye comes near them, and (for somebody on foot) the two nearest light what is
   *  round them. The page's view is an eye too: what is lit for somebody standing where it looks from is
   *  lit in it, so that nothing comes on as they step in. */
  private lampsFor(eye: Vector3, cast: boolean) {
    const c = this.c;
    const u = c.engine.shared;
    let best: [Lamp | null, Lamp | null] = [null, null];
    let bd: [number, number] = [1e9, 1e9];
    for (const l of this.lamps) {
      const d = l.pos.distanceTo(eye);
      const k = (1 - smooth(l.near * 0.6, l.near, d)) * l.on();
      if (l.glow >= 0) c.glows.setColor(l.glow, l.color[0] * k, l.color[1] * k, l.color[2] * k);
      if (l.light && k > 0.02 && d < l.near) {
        if (d < bd[0]) {
          best = [l, best[0]];
          bd = [d, bd[0]];
        } else if (d < bd[1]) {
          best[1] = l;
          bd[1] = d;
        }
      }
    }
    if (!cast) return;
    best.forEach((l, i) => {
      if (!l) pointLight(u, 2 + i, 0, -1e5, 0, 1, 0, 0, 0);
      else {
        const k = (1 - smooth(l.near * 0.6, l.near, bd[i])) * l.on() * 0.9 * l.gain;
        pointLight(u, 2 + i, l.pos.x, l.pos.y, l.pos.z, l.light as number, l.color[0] * k, l.color[1] * k, l.color[2] * k);
      }
    });
  }

  /** The fireflies: each wanders about its own spot, and pulses. */
  private fliesFor(eye: Vector3) {
    const c = this.c;
    const now = c.engine.time;
    for (const f of this.flies) {
      const k = (1 - smooth(20, 36, f.at.distanceTo(eye))) * (0.6 + 0.4 * Math.sin(now * 2.3 + f.ph));
      c.glows.setPos(f.glow, f.at.x + Math.sin(now * 0.7 + f.ph) * 0.3, f.at.y + Math.sin(now * 1.1 + f.ph * 2) * 0.2, f.at.z + Math.cos(now * 0.6 + f.ph) * 0.3);
      c.glows.setColor(f.glow, 0.9 * k, 1.2 * k, 0.5 * k);
    }
  }

  /** Runs every frame, walking or not: small things that keep themselves going. */
  update(dt: number, time: number) {
    const c = this.c;
    const walking = c.engine.exploring;
    // (from the page, the lamps and the fireflies are as they would be for somebody standing where it looks from)
    if (!walking) {
      this.lampsFor(c.engine.camera.position, false);
      this.fliesFor(c.engine.camera.position);
    }
    this.stoveHeat = Math.max(0, this.stoveHeat - dt * 0.4);
    c.flames.setPower(this.stoveFlame, walking ? 0.85 + this.stoveHeat * 0.5 : 0.85);
    c.flames.setPower(this.candleFlame, walking ? 0.9 : 0);
    // The hour's light in the cabin is worked in afresh whenever the hour has changed (it is a new record
    // every frame that it is changing), for as long as somebody is on foot and anywhere near.
    if (walking && this.pane.at.distanceToSquared(c.engine.camera.position) < 90 * 90) {
      const m = c.light();
      if (m !== this.litFor) {
        this.litFor = m;
        this.relight(m);
      }
    }
    c.flames.setPower(this.cairnFlame, walking ? 0.8 : 0);
    for (const f of this.lampFlames) c.flames.setPower(f, walking ? 0.75 : 0);
    // The swing: a pendulum. Left alone it comes slowly to rest. With somebody sat on it doing nothing it
    // comes down to an easy sway and keeps to it (their weight, shifting). Worked, it goes higher and
    // higher: each key pushes one way (forward leans back and kicks out; back tucks under), a push that
    // goes with the swing does a great deal and one against it next to nothing, so a key held climbs,
    // and the two in time with it climb twice as fast. It goes up to level, and a bit over.
    if (dt > 0 && (this.seated || Math.abs(this.swingA) > 0.002 || Math.abs(this.swingV) > 0.002)) {
      const lean = this.seated ? clamp(c.engine.controls.f, -1, 1) : 0;
      const energy = 0.5 * this.swingV * this.swingV + SWING.pull * (1 - Math.cos(this.swingA));
      const easy = SWING.pull * (1 - Math.cos(SWING.easy));
      const push = lean * (lean * this.swingV >= 0 ? 1.45 : 0.2);
      // (what it loses: little while it is worked; more left to itself; and under an easy sway, sat on, it is given a little)
      const drag = !this.seated ? 0.5 : lean ? 0.04 : energy > easy * 1.4 ? 0.2 : energy < easy ? -0.3 : 0;
      this.swingV += (-SWING.pull * Math.sin(this.swingA) + push - this.swingV * drag) * dt;
      this.swingA += this.swingV * dt;
      if (Math.abs(this.swingA) > SWING.top) {
        this.swingA = Math.sign(this.swingA) * SWING.top;
        this.swingV = 0;
      }
      this.swing.rotation.x = this.swingA;
    }
    this.keep.update(dt, time);
  }

  /** While somebody is walking about. */
  tick(dt: number, p: Player, vehicle: Vehicle | null) {
    const c = this.c;
    const e = c.engine;
    const a = e.audio;
    const r = c.rand;
    const u = e.shared;
    const eye = this.tmp.set(p.x, p.y + 1.5, p.z);

    this.tidal?.tick(dt, p, vehicle);
    this.dock.tick(dt, p);
    this.keep.tick(dt, p);
    this.edge.tick(dt, p);
    this.warp.tick(dt);
    this.lampsFor(eye, true);
    // The stove warms the hands of whoever walks up to it, and the frame says so in its loud type: once a
    // visit, and with nothing to press.
    this.warmth = Math.max(0, this.warmth - dt);
    if (!this.warmed && !vehicle && Math.hypot(p.x - this.stoveAt.x, p.z - this.stoveAt.z) < 1.7 && Math.abs(p.y + 0.4 - this.stoveAt.y) < 0.8) {
      this.warmed = true;
      this.warmth = 3.4;
      this.warm();
    }
    // Asleep in the bunk. Once they are lying down the picture goes dark; behind the dark it becomes the
    // hour they asked for; and then it comes back, and they are told what hour it is. (Getting up before
    // the dark has begun calls it off. After that they sleep, whether or not they lie still for it.)
    const nap = this.nap;
    if (nap) {
      nap.t += dt;
      if (nap.stage === 'down') {
        if (!e.resting) this.nap = null;
        else if (nap.t > 1.9) {
          nap.stage = 'out';
          nap.t = 0;
          void e.fadeTo(1, 1.6);
        }
      } else if (nap.stage === 'out') {
        if (nap.t > 1.7) {
          nap.stage = 'dark';
          nap.t = 0;
          c.wakeAt(nap.to);
        }
      } else if (nap.t > 1.1) {
        this.nap = null;
        void e.fadeTo(0, 2.2);
        e.hud.toast(MOODS[nap.to].label, 3.2);
        [0, 7, 12].forEach((s, i) => a.chime(s, { at: 0.5 + i * 0.22, gain: 0.07 }));
      }
    }
    // the carved signs show as you come near them
    const near = Math.min(...this.stones.map((s) => s.pos.distanceTo(eye)), this.doorPos.distanceTo(eye) * 0.12);
    const rk = 1 - smooth(14, 60, near) + this.warp.burn;
    (this.runeMat.uniforms.uTint.value as Vector3).set(rk, rk, rk);

    this.fliesFor(eye);

    // something you were reading is put down when you walk off
    if (this.note && this.note.at.distanceTo(eye) > this.note.leash) this.note = null;

    // on the swing: it has them (see ride), and nothing else here is theirs to set off
    if (this.seated) {
      this.last.set(p.x, p.y, p.z);
      return;
    }

    // hauling yourself out of the water. The sea bed leads up onto the beaches, but the islands, the rocks, the pier
    // and the jetty stand straight up out of deep water: swim at one of those and you climb out onto it.
    const up = this.haul;
    if (up) {
      up.t = Math.min(1, up.t + dt / 0.5);
      const k = up.t * up.t * (3 - 2 * up.t);
      p.x = lerp(up.from.x, up.to.x, k);
      p.z = lerp(up.from.z, up.to.z, k);
      p.y = lerp(up.from.y, up.to.y, Math.min(1, k * 1.3));
      p.vx = p.vy = p.vz = 0;
      p.onGround = true;
      p.swimming = false;
      this.last.set(p.x, p.y, p.z);
      if (up.t >= 1) this.haul = null;
      return;
    }
    if ((p.swimming || (p.onGround && p.y < SEA - 0.5)) && !vehicle) {
      const yr = rad(p.yaw);
      let wx = Math.sin(yr) * e.controls.f + Math.cos(yr) * e.controls.r;
      let wz = -Math.cos(yr) * e.controls.f + Math.sin(yr) * e.controls.r;
      const wl = Math.hypot(wx, wz);
      if (wl > 0.5) {
        wx /= wl;
        wz /= wl;
        for (const reach of [1.1, 0.55, 0]) {
          const x = p.x + wx * reach;
          const z = p.z + wz * reach;
          const top = Math.max(c.solid.floor(x, z, SEA + 3), this.tidal?.floor(x, z) ?? -Infinity);
          // dry, within arm's reach, too high to step up to, and with room to stand up on it
          if (top <= SEA - 0.35 || top < p.y + 0.65 || c.solid.floor(x, z, top + 2.1) > top) continue;
          this.haul = { t: 0, from: new Vector3(p.x, p.y, p.z), to: new Vector3(x, top, z) };
          a.noise({ dur: 0.45, gain: 0.09, f: [1500, 500], q: 0.7, attack: 0.03, send: 0.15 });
          a.tone({ f: [120, 80], dur: 0.12, type: 'sine', gain: 0.07, at: 0.38 });
          for (let i = 0; i < 12; i++) this.spray(p.x, p.z, 2.4);
          c.ripple(p.x, p.z, 1);
          break;
        }
      }
    }

    // footsteps, strokes, the boat's wash
    const moved = Math.hypot(p.x - this.last.x, p.z - this.last.z);
    this.last.set(p.x, p.y, p.z);
    if (vehicle && vehicle.y < SEA + 0.86) {
      const sp = Math.abs(vehicle.speed);
      if (sp > 1.5 && (this.wake -= dt) < 0) {
        this.wake = 0.07;
        const hr = rad(vehicle.heading);
        this.spray(vehicle.x - Math.sin(hr) * 2.6, vehicle.z + Math.cos(hr) * 2.6, 0.6 + sp * 0.12);
      }
      if (sp > 1 && (this.lap -= dt) < 0) {
        this.lap = 0.55 + r() * 0.5;
        a.noise({ dur: 0.3, gain: 0.05 + sp * 0.007, f: [500 + r() * 300, 1500], q: 0.8, attack: 0.08, pan: r() - 0.5 });
      }
      // out on deep water, the thing in the bay comes to see who it is
      if (c.solid.floor(p.x, p.z, SEA) < SEA - 5 && !c.surfaced() && (this.deep -= dt) < 0) {
        this.deep = 55 + r() * 45;
        // it comes up ahead and off to one side, going the same way: near enough to fill the view, far enough not to be run into
        const hr = rad(vehicle.heading);
        const side = r() < 0.5 ? -1 : 1;
        const ahead = 66 + sp * 3.6;
        c.surface(vehicle.x + Math.sin(hr) * ahead + Math.cos(hr) * side * 40, vehicle.z - Math.cos(hr) * ahead + Math.sin(hr) * side * 40, Math.PI - hr);
      }
    } else if (!vehicle && p.swimming) {
      // (what swimming and walking sound like is the engine's business: see steps.ts. What they do to the water is ours.)
      if (p.splashed) {
        for (let i = 0; i < 18; i++) this.spray(p.x, p.z, 3.5);
        c.ripple(p.x, p.z, 1.5);
      }
      if (moved > 0.001 && (this.stroke -= dt) < 0) {
        this.stroke = 0.95;
        this.spray(p.x, p.z, 1.2);
        c.ripple(p.x, p.z, 0.5);
      }
    }

    if (!vehicle && dt > 0) {
      // boards creak under somebody walking on them
      if (p.onGround && moved > 0.001 && this.built(p.x, p.z, p.y) === 'wood' && (this.creak -= moved) < 0) {
        this.creak = 3.5 + r() * 7;
        a.tone({ f: [150 + r() * 90, 105 + r() * 40], dur: 0.2 + r() * 0.12, type: 'sawtooth', gain: 0.055, lp: 760, attack: 0.03, pan: r() - 0.5, send: 0.2 });
      }
      // water laps at the posts of the pier and the jetty, and along the shore
      if (p.y < SEA + 3.2 && !p.swimming && (this.lapping -= dt) < 0) {
        this.lapping = 1.6 + r() * 2.6;
        a.noise({ dur: 0.55, gain: 0.07, type: 'bandpass', f: [420 + r() * 200, 950], q: 0.9, attack: 0.16, pan: r() * 1.4 - 0.7, send: 0.25 });
      }
      // the tent's canvas moves in the wind
      if (Math.hypot(p.x - 6.9, p.z + 11.7) < 4.5 && p.y > -3 && (this.flap -= dt) < 0) {
        this.flap = 3 + r() * 6;
        for (const at of [0, 0.13 + r() * 0.1]) a.noise({ dur: 0.14, gain: 0.085, type: 'lowpass', f: [520, 200], attack: 0.015, at, pan: 0.2 });
      }
    }

    // walking under the arch is the same as asking the gate
    const g = c.arch;
    const gx = p.x - g.x;
    const gz = p.z - g.z;
    const lx = gx * Math.cos(g.yaw) - gz * Math.sin(g.yaw);
    const lz = gx * Math.sin(g.yaw) + gz * Math.cos(g.yaw);
    const under = Math.abs(lx) < 9.5 && Math.abs(lz) < 3 && p.y > g.base - 6 && p.y < g.base + 30;
    if (under && !this.inGate && !e.hud.menu) c.gate.open();
    this.inGate = under || (this.inGate && Math.hypot(gx, gz) < 16);

    // the tower hums when you are under it
    const td = Math.hypot(p.x - c.tower.x, p.z - c.tower.z);
    if (td < 150 && (this.hum -= dt) < 0) {
      this.hum = 2.4;
      const k = 1 - td / 150;
      a.tone({ f: a.hz(-24), dur: 2.2, type: 'sine', gain: 0.03 + k * 0.1, attack: 0.9, send: 0.8 });
      a.tone({ f: a.hz(-17), dur: 2.2, type: 'sine', gain: k * 0.035, attack: 1.1, send: 0.8 });
    }

    // fish rise near the pier
    const pe = c.pierEnd;
    if (Math.hypot(p.x - pe.x, p.z - pe.z) < 90 && (this.fish -= dt) < 0) {
      this.fish = 3 + r() * 7;
      const fx = pe.x + (r() - 0.3) * 50;
      const fz = pe.z - r() * 40 - 4;
      if (c.solid.floor(fx, fz, SEA) < SEA - 0.5) {
        for (let i = 0; i < 9; i++) this.spray(fx, fz, 2.2);
        c.ripple(fx, fz, 0.9);
        const near = clamp(1.4 - Math.hypot(fx - p.x, fz - p.z) / 60, 0.25, 1);
        const pan = clamp((fx - p.x) / 30, -1, 1);
        a.tone({ f: [700 + r() * 500, 380], dur: 0.06, type: 'sine', gain: 0.13 * near, pan, send: 0.3 });
        a.noise({ dur: 0.16, gain: 0.1 * near, type: 'bandpass', f: [2000, 600], q: 0.8, at: 0.03, pan, send: 0.3 });
      }
    }
  }

  /** Has somebody just walked up under the owl's tree? (true once per approach) */
  owlNoticed(dist: number) {
    const near = dist < 6;
    const fresh = near && !this.owlNear;
    this.owlNear = near || (this.owlNear && dist < 11);
    return fresh;
  }

  hud(hud: Hud) {
    this.edge.hud(hud);
    this.warp.hud(hud);
    if (this.warmth > 0 && this.c.engine.exploring && !this.c.engine.inScope) hud.shout('You warm your hands.');
    const n = this.note;
    if (!n || !this.c.engine.exploring || this.c.engine.inScope) return;
    const u = hud.unit;
    const cx = Math.round(hud.w / 2);
    if (n.map) {
      const bw = 190 * u;
      const bh = (22 + WORLDS.length * 19) * u;
      const x = Math.round(cx - bw / 2);
      const y = Math.round(hud.h * 0.56);
      hud.panel(x, y, bw, bh);
      hud.text('Three places, one tower', x + 9 * u, y + 7 * u, HUD_EMBER, 1, false);
      // (in the order the gate goes round them, from here)
      ROUND.forEach((w, i) => {
        const ry = y + (22 + i * 19) * u;
        hud.text(G.rune(w.rune), x + 10 * u, ry, i === 0 ? HUD_EMBER : MUTED, 2, false);
        hud.text(w.title, x + 32 * u, ry + 4 * u, INK, 1, false);
        const state = wayRound(w.id);
        hud.text(state, x + bw - 9 * u - hud.measure(state), ry + 4 * u, i === 0 ? HUD_EMBER : MUTED, 1, false);
      });
      return;
    }
    const lines = n.pages[n.page];
    const bw = Math.max(...lines.map((l) => hud.measure(l)), 60 * u) + 22 * u;
    const more = n.pages.length > 1;
    const bh = (lines.length * 11 + 13 + (more ? 9 : 0)) * u;
    const x = Math.round(cx - bw / 2);
    const y = Math.round(hud.h * 0.6);
    hud.panel(x, y, bw, bh);
    lines.forEach((l, i) => hud.text(l, Math.round(cx - hud.measure(l) / 2), y + (8 + i * 11) * u, INK, 1, false));
    if (more) {
      const page = `${n.page + 1}/${n.pages.length}`;
      hud.text(page, x + bw - 8 * u - hud.measure(page), y + bh - 11 * u, MUTED, 1, false);
    }
  }

  /** Somebody stepped in, or back out. On the way out everything goes back
   *  to how the framed view has it. */
  explore(on: boolean) {
    const c = this.c;
    this.note = null;
    this.seated = false;
    this.swung = false;
    this.haul = null;
    this.inGate = false;
    this.owlNear = false;
    this.deep = 25;
    this.warmed = false;
    this.warmth = 0;
    this.nap = null;
    // (the room's daylight is for whoever is in it: the camp sees it by its lamps alone, as it was built)
    this.litFor = null;
    if (!on) {
      for (const r of this.room) {
        const light = r.mesh.geometry.attributes.light as BufferAttribute;
        (light.array as Float32Array).set(r.lamps);
        light.needsUpdate = true;
      }
    }
    const p = c.engine.player;
    this.last.set(p.x, p.y, p.z);
    this.edge.explore(on);
    this.warp.explore(on);
    this.dock.explore(on);
    this.keep.explore(on);
    if (on && !this.drive) this.buildDrive();
    const walk = c.engine.level?.walk;
    if (on && walk && !this.tidal) this.tidal = new Tidal(c, this.boards, this.quay, walk.decks ??= []);
    if (!on) this.tidal?.reset();
    for (const m of this.drive ?? []) m.visible = on;
    if (on) return;
    this.lantern = 1;
    this.swingA = this.swingV = 0;
    this.swing.rotation.x = 0;
    for (const l of this.lamps) if (l.glow >= 0) c.glows.setColor(l.glow, 0, 0, 0);
    for (const f of this.flies) c.glows.setColor(f.glow, 0, 0, 0);
    (this.runeMat.uniforms.uTint.value as Vector3).set(0, 0, 0);
    pointLight(c.engine.shared, 2, 0, -1e5, 0, 1, 0, 0, 0);
    pointLight(c.engine.shared, 3, 0, -1e5, 0, 1, 0, 0, 0);
  }

  dispose() {
    this.runeTex.dispose();
    this.edge.dispose();
    this.tidal?.dispose();
  }
}
