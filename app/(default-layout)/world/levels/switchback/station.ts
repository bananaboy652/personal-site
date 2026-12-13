// THE STATION AT THE END OF THE BRANCH
// Beyond the river the railway runs along the valley on a low bank (it has the
// same river to cross on a girder bridge half a kilometre down, and has to be
// clear of the ice). The town made up the ground between the river wall and
// the line to the same level, and that is the FORECOURT: Main Street comes off
// the bridge onto it, goes straight on over the line by a level crossing, and
// gives out among the fields on the far side, which nobody ploughs in winter.
// To the right of the street as you come off the bridge is the forecourt
// proper: a loop for the bus to turn in round an island with the town clock on
// it, the stop and its shelter by the river wall, a telephone box, a row of
// lamps, bicycles left for the winter.
//
// The STATION stands on the platform's own level, six steps up from the
// forecourt between two of those lamps: one timber building under a big roof,
// a waiting room with a stove in the middle of it, and the office behind a
// ticket window. You walk straight through it onto the PLATFORM, which has a
// canopy on posts along its back, lamps hung under that, and the name of the
// place on a board the way the railway writes it: this station large, the one
// before and the one after small beneath. The sleeper stands at it (train.ts).
//
// Everything here is laid out in the line's own frame (see lineFrame): x runs
// along the line the way the train goes, from where its nose stops; z is toward
// the town; y is above the rails.
import type { BakedLight, Builder } from '../../engine/builder';
import { BAY, type Canopy, platformLight, platformTruss } from '../../engine/platform';
import { type RGB, lerp } from '../../engine/math';
import { type Batch, BRASS, Frame, IRON, lantern, pendant, wall, wallSolid, write } from './make';
import { buildVending } from './props';
import { bore } from './bore';
import { EAST, WEST } from './railway';
import { forecourt, shelter } from './shelter';
import { type P3, ROAD, banks, ribbon } from './road';
import { D, FLOOR, TRACK_N, at, riverN } from './terrain';
import { type Address, type Kit, PACKED, RAIL_Y, RUN_IN, RUN_OUT, SNOW, STONE_A, STONE_B, STOP_T, type TownLamp, type Way, YARD } from './town';
import { GREEN_A, GREEN_B, WOOD_A, WOOD_B } from './train';

/** the line's own frame is turned this way: its x is the way the train goes */
export const LINE_YAW = -Math.atan2(D[1], D[0]);
export function lineFrame(): Frame {
  const [x, z] = at(STOP_T, TRACK_N);
  return new Frame(x, RAIL_Y, z, LINE_YAW);
}
// Along the station front, turn back at walking speed, then
// pull in beside the shelter. A straight approach to the steps
// leaves room to reverse out of the stop even with a bus there.
export function busTurn(f: Frame): P3[] {
  const way: P3[] = [];
  const lane = (x: number, z: number) => way.push(f.pt(x, 0.035, z));
  lane(-86.21, 11.45);
  lane(-83.1, 11.78);
  lane(-80.9, 12.44);
  lane(-78.1, 14.43);
  lane(-75.4, 16.04);
  lane(-73, 17);
  lane(-69.5, 17.65);
  for (let x = -65.5; x < -28; x += 4) lane(x, 17.75);
  for (let i = 0; i <= 14; i++) {
    const a = Math.PI * (i / 14 - 0.5);
    lane(-28 + Math.cos(a) * 6.25, 24 + Math.sin(a) * 6.25);
  }
  for (let x = -31; x >= -63; x -= 4) lane(x, 30.25);
  lane(-66.4, 29.64);
  lane(-69.36, 28.19);
  lane(-71.53, 25.85);
  lane(-74.8, 21.42);
  lane(-77.43, 19.14);
  lane(-80.7, 15.96);
  lane(-83.95, 14.87);
  lane(-86.21, 14.77);
  return way;
}

/** The platform in that frame: from x0 to x1, between its edge (z0) and its back (z1), `top` above the rails. */
export const PLAT = { x0: -80, x1: 4, z0: 1.6, z1: 8.5, top: 1.1 };
/** the building: from x0 to x1, its back wall and its front wall; and the wall between the waiting room and the office */
export const HALL = { x0: -77, x1: -55, z0: 6.4, z1: 12.2, wall: -62.3, door: -66, eave: 4.1, ridge: 6.0 };
/** where the waiting room's stove stands (x, z): its flue goes up through the roof from there */
const STOVE: [number, number] = [-72.4, 8.8];
/** the river bridge the line crosses by, in that frame */
const SPAN = { x0: 100, x1: 296 };

const POST: RGB = [0.8, 0.6, 0.5];
const BOARD: RGB = [1.05, 0.84, 0.68];
const BOARD_T: RGB = [1.25, 1.02, 0.84];
const PLASTER: RGB = [1.12, 1.08, 0.98];
const PLASTER_A: RGB = [0.9, 0.83, 0.7];
const PLASTER_B: RGB = [1.02, 0.96, 0.84];
const BALLAST: RGB = [0.5, 0.52, 0.6];
const RAIL: RGB = [0.5, 0.52, 0.62];
const WHITE: RGB = [1.15, 1.15, 1.12];
const NAVY: RGB = [0.16, 0.24, 0.5];
const GOLD: RGB = [1.25, 0.95, 0.4];

export interface Station {
  address: Address;
  lamps: TownLamp[];
  /** what its lamps throw, for whatever else is built near them */
  lights: BakedLight[];
  ways: Way[];
  /** where the station master stands, on the platform by the door */
  master: P3;
  /** the stove's fire, and the top of its flue */
  fire: P3;
  flue: P3;
  timetable: P3;
  bell: P3;
}

/** A length of track: the stone it lies in, its sleepers, its two rails. From x0 to x1 in `F`. */
export function buildTrack(k: Batch, F: Frame, x0: number, x1: number, sleepers = true) {
  const len = x1 - x0;
  const mid = (x0 + x1) / 2;
  F.at(k.on('conc')).quad([x0, -0.2, 2.3], [x1, -0.2, 2.3], [x1, -0.2, -2.3], [x0, -0.2, -2.3], [0, 0, len / 3, 1.5], BALLAST);
  for (const s of [-0.72, 0.72]) F.at(k.on('panel')).translate(mid, -0.14, s).box(len, 0.14, 0.07, RAIL);
  if (!sleepers) return;
  for (let x = x0 + 0.4; x < x1; x += 0.8) F.at(k.on('mark')).quad([x - 0.12, -0.17, 1.25], [x + 0.12, -0.17, 1.25], [x + 0.12, -0.17, -1.25], [x - 0.12, -0.17, -1.25], [0, 0, 0.2, 1], [0.34, 0.3, 0.32]);
}

// On the exposed stretches a gallery carries snow from the hillside
// over the tracks. Its downhill side is open between the buttresses.
function snowShed(k: Batch, f: Frame, start: number) {
  const end = start + 136;
  const mid = (start + end) / 2;
  const b = k.on('conc');
  const snow = k.on('snow');
  for (const [bd, cap] of [[b, snow], [k.col, k.col]]) {
    f.at(bd).translate(mid, 6.86, 0).box(136, 0.77, 8.9, STONE_A, STONE_B);
    f.at(bd).translate(mid, -2.65, -3.27).box(136, 9.51, 0.55, STONE_A);
    f.at(cap).quad([start, 7.66, 4.7], [end, 7.66, 4.7], [end, 9.12, -4.5], [start, 9.12, -4.5], [0, 0, 14, 2], SNOW);
    f.at(cap).quad([start, 9.12, -4.5], [end, 9.12, -4.5], [end, -2.9, -22], [start, -2.9, -22], [0, 0, 14, 2], SNOW);
  }
  f.at(snow).translate(mid, 7.48, 4.44).box(136, 0.2, 0.62, SNOW);
  for (let x = start; x <= end; x += 4) {
    for (const m of [b, k.fence]) f.at(m).translate(x, -2.43, 3.32).box(0.63, 9.36, 0.62, STONE_A, STONE_B);
    f.at(b).translate(x, 6.51, 0).box(0.76, 0.36, 7.88, STONE_A);
  }
  for (const s of [-1, 1]) {
    const x = s > 0 ? end : start;
    f.at(snow).translate(x, 0, 0).rotateY(s * Math.PI / 2)
      .tri([4.5 * s, 9.12, 0], [4.5 * s, 7.6, 0], [-4.7 * s, 7.6, 0], [1, 1], [1, 0], [0, 0], SNOW);
    f.at(b).translate(x, -2.64, -4.1).box(1, 11.7, 1.44, STONE_A);
  }
}

/** The platform and what stands on it: the slab with its ramps and its edge, the canopy on its posts,
 *  the lamps hung under that, the name board. Built in `F`; solid if `solid`. Returns its lamps. */
export function buildPlatform(k: Batch, F: Frame, solid: boolean): P3[] {
  const { x0, x1, z0, z1, top } = PLAT;
  const [mx, mz] = [(x0 + x1) / 2, (z0 + z1) / 2];
  F.at(k.on('conc')).translate(mx, -0.3, mz).box(x1 - x0, top + 0.3, z1 - z0, STONE_A, STONE_B, 0.2);
  if (solid) F.at(k.col).translate(mx, -0.3, mz).box(x1 - x0, top + 0.3, z1 - z0);
  // a ramp down at each end
  for (const [a, b] of [[x0, x0 - 5], [x1, x1 + 5]]) {
    const up = (bd: Builder) => (a < b ? bd.quad([a, top, z1], [b, 0, z1], [b, 0, z0], [a, top, z0], [0, 0, 1, 1], STONE_B, STONE_A, STONE_A, STONE_B) : bd.quad([b, 0, z1], [a, top, z1], [a, top, z0], [b, 0, z0], [0, 0, 1, 1], STONE_A, STONE_B, STONE_B, STONE_A));
    up(F.at(k.on('conc')));
    if (solid) up(F.at(k.col));
    for (const z of [z0, z1]) {
      const out = (z === z1) === a < b;
      if (out) F.at(k.on('conc')).tri([a, 0, z], [b, 0, z], [a, top, z], [0, 0], [1, 0], [0, 1], STONE_A);
      else F.at(k.on('conc')).tri([b, 0, z], [a, 0, z], [a, top, z], [1, 0], [0, 0], [0, 1], STONE_A);
    }
  }
  // its edge: a pale coping, and the line nobody stands beyond
  const strip = (za: number, zb: number, c: RGB) => F.at(k.on('mark')).quad([x0, top + 0.004, zb], [x1, top + 0.004, zb], [x1, top + 0.004, za], [x0, top + 0.004, za], [0, 0, (x1 - x0) / 2, 0.2], c);
  strip(z0, z0 + 0.32, [0.95, 0.97, 1.05]);
  strip(z0 + 0.62, z0 + 0.76, WHITE);
  // the canopy: a row of posts along the back, arms across, a shallow roof of boards under snow
  const [ca, cb] = [x0 + 2, x1 - 9];
  const [ridgeZ, ridgeY, frontZ, frontY, backZ, backY] = [5.0, top + 3.66, z0 - 0.4, top + 3.12, 7.7, top + 3.3];
  const kit: Canopy = {
    panel: k.on('enamel'), dark: k.on('panel'), white: k.on('mark'), lamp: k.on('glow'),
    at: (b, x, y, z) => F.at(b).translate(x, y, z),
  };
  const grey: RGB = [0.5, 0.54, 0.58];
  for (let x = ca + 1; x <= cb - 0.5; x += BAY) {
    platformTruss(kit, x, top);
    if (solid) F.at(k.fence).translate(x, top, 5.6).box(0.23, 2.6, 0.23);
  }
  for (const z of [2, 3.05, 4.2, 5, 6.15, 7.3]) {
    const y = ridgeY - Math.abs(z - 5) * 0.139;
    kit.at(kit.panel, (ca + cb) / 2, y - 0.142, z).box(cb - ca, 0.117, 0.081, grey);
  }
  kit.at(kit.dark, (ca + cb) / 2, top + 3.37, 4.2).box(cb - ca, 0.119, 0.224, IRON);
  // The coping is made in short precast sections, yellow tiles behind it.
  for (let x = x0; x < x1 - 0.01; x += 1.5) {
    F.at(k.on('conc')).translate(x + 0.75, top - 0.184, z0 + 0.11).box(1.486, 0.181, 0.357, grey, WHITE);
    kit.at(kit.white, x + 0.75, top + 0.012, z0 + 0.68).box(1.46, 0.019, 0.267, [0.84, 0.63, 0.27]);
  }
  for (let x = x0; x < x1 - 0.01; x += 2) for (let z = z0 + 0.31; z < z1; z += 2.2) {
    const end = Math.min(z + 2.18, z1);
    F.at(k.on('road')).quad([x, top + 0.006, end], [x + 1.98, top + 0.006, end], [x + 1.98, top + 0.006, z], [x, top + 0.006, z], [x / 6, z / 6, (x + 2) / 6, end / 6], grey, STONE_B, STONE_B, grey);
  }
  for (const [bd, lift, c] of [[k.on('under'), 0, grey], [k.on('snow'), 0.1, SNOW]] as const) {
    F.at(bd).quad([ca, ridgeY + lift, ridgeZ], [cb, ridgeY + lift, ridgeZ], [cb, frontY + lift, frontZ], [ca, frontY + lift, frontZ], [0, 0, (cb - ca) / 2, 2], c);
    F.at(bd).quad([ca, backY + lift, backZ], [cb, backY + lift, backZ], [cb, ridgeY + lift, ridgeZ], [ca, ridgeY + lift, ridgeZ], [0, 0, (cb - ca) / 2, 2], c);
  }
  if (solid) {
    F.at(k.col).quad([ca, ridgeY + 0.1, ridgeZ], [cb, ridgeY + 0.1, ridgeZ], [cb, frontY + 0.1, frontZ], [ca, frontY + 0.1, frontZ]);
    F.at(k.col).quad([ca, backY + 0.1, backZ], [cb, backY + 0.1, backZ], [cb, ridgeY + 0.1, ridgeZ], [ca, ridgeY + 0.1, ridgeZ]);
  }
  for (const [z, y] of [[frontZ, frontY], [backZ, backY]]) {
    kit.at(kit.panel, (ca + cb) / 2, y - 0.18, z).box(cb - ca, 0.23, 0.083, grey);
    kit.at(k.on('snow'), (ca + cb) / 2, y, z).box(cb - ca + 0.21, 0.123, 0.195, SNOW);
  }
  const lamps: P3[] = [];
  for (let x = ca + 4.5, i = 0; x < cb; x += BAY, i++) {
    const alive = i % 2 === 1 && i !== 5;
    platformLight(kit, x, top, alive);
    if (alive) lamps.push(F.pt(x, top + 2.74, 4.2));
  }
  // The name of the place, as the railway writes it: this station large; the one the train has come
  // from and the one it goes on to, small beneath, each on its own side with an arrow that way.
  const bx = -48;
  for (const s of [-1.42, 1.42]) F.at(k.on('wood')).translate(bx + s, top, 7.9).box(0.12, 2.5, 0.12, POST);
  F.at(k.on('panel')).translate(bx, top + 1.22, 7.9).box(2.72, 1.2, 0.07, WHITE);
  F.at(k.on('snow')).translate(bx, top + 2.42, 7.9).box(2.8, 0.08, 0.16, SNOW);
  for (const turn of [Math.PI, 0]) {
    const face = (b: Builder, lx: number, ly: number) => F.at(b).translate(bx, top + 1.22 + ly, 7.9).rotateY(turn).translate(lx, 0, 0.042);
    face(k.on('mark'), 0, 0.37).translate(0, 0, 0.002).box(2.72, 0.2, 0.004, NAVY);
    face(k.on('mark'), 0, 0.33).translate(0, 0, 0.003).box(2.72, 0.03, 0.004, GOLD);
    write(face(k.on('text'), 0, 0.68), 'SWITCHBACK', 0.3, [0.12, 0.13, 0.2]);
    // (seen from the track the next station is on the left; from the town, on the right)
    const next = turn ? -1 : 1;
    write(face(k.on('text'), next * 1.24, 0.1), next < 0 ? '\x83 RELAY' : 'RELAY \x84', 0.15, [0.12, 0.13, 0.2], next);
    write(face(k.on('text'), -next * 1.24, 0.1), next < 0 ? 'OVERLOOK \x84' : '\x83 OVERLOOK', 0.15, [0.4, 0.42, 0.5], -next);
  }
  return lamps;
}

export function buildStation(kit: Kit, k: Batch, yard: P3[]): Station {
  const { dark, ground } = kit;
  const F = lineFrame();
  const lamps: TownLamp[] = [];
  const ways: Way[] = [];
  const lights: BakedLight[] = [];
  const shine = (p: P3, color: RGB, range: number) => {
    const l = { pos: [p.x, p.y, p.z] as [number, number, number], color, range };
    k.lights.push(l);
    lights.push(l);
    return p;
  };
  /** the far edge of the made-up ground: the river wall, as z in the line's frame */
  const wallZ = (x: number) => TRACK_N - (riverN(x + STOP_T) + 26.6);

  /* ---- the railway: a bank the length of the valley, a girder bridge where the river comes under it ---- */

  const west = RUN_IN - STOP_T - 230;
  const east = RUN_OUT - STOP_T + 156;
  for (const [left, right] of [[west, SPAN.x0], [SPAN.x1, east]]) {
    buildTrack(k, F, left, right, false);
    for (let a = left; a < right; a += 25) {
      const b = Math.min(a + 25, right);
      const low = (lx: number, lz: number) => ground(F.pt(lx, 0, lz).x, F.pt(lx, 0, lz).z) - RAIL_Y - 0.3;
      for (const s of [-1, 1]) {
        // (on the town's side the forecourt is made up level with it: no bank there)
        if (s > 0 && b > YARD.t0 - STOP_T && a < YARD.t1 - STOP_T) continue;
        const [fa, fb] = [Math.min(-0.5, low(a, s * 6.4)), Math.min(-0.5, low(b, s * 6.4))];
        const quad = (bd: Builder) => (s < 0 ? bd.quad([a, -0.2, -2.3], [b, -0.2, -2.3], [b, fb, -6.4], [a, fa, -6.4], [0, 0, 5, 1], SNOW) : bd.quad([a, fa, 6.4], [b, fb, 6.4], [b, -0.2, 2.3], [a, -0.2, 2.3], [0, 0, 5, 1], SNOW));
        quad(F.at(k.on('snow')));
        quad(F.at(k.col));
      }
      F.at(k.col).quad([a, -0.2, 2.3], [b, -0.2, 2.3], [b, -0.2, -2.3], [a, -0.2, -2.3]);
    }
  }
  for (const joint of [WEST - STOP_T, EAST - STOP_T]) {
    snowShed(k, F, joint - 68);
    bore(k, F, joint, 56);
  }
  // (sleepers where anybody will stand near enough to see them)
  for (let x = -130; x < 30; x += 0.8) F.at(k.on('mark')).quad([x - 0.12, -0.17, 1.25], [x + 0.12, -0.17, 1.25], [x + 0.12, -0.17, -1.25], [x - 0.12, -0.17, -1.25], [0, 0, 0.2, 1], [0.34, 0.3, 0.32]);
  {
    const steel: RGB = [0.34, 0.42, 0.44];
    const len = SPAN.x1 - SPAN.x0;
    const mid = (SPAN.x0 + SPAN.x1) / 2;
    F.at(k.on('wood')).quad([SPAN.x0, -0.2, 1.9], [SPAN.x1, -0.2, 1.9], [SPAN.x1, -0.2, -1.9], [SPAN.x0, -0.2, -1.9], [0, 0, len / 2, 2], [0.7, 0.6, 0.55]);
    F.at(k.col).quad([SPAN.x0, -0.2, 1.9], [SPAN.x1, -0.2, 1.9], [SPAN.x1, -0.2, -1.9], [SPAN.x0, -0.2, -1.9]);
    for (const s of [-0.72, 0.72]) F.at(k.on('panel')).translate(mid, -0.14, s).box(len, 0.14, 0.07, RAIL);
    for (const s of [-2.05, 2.05]) {
      F.at(k.on('panel')).translate(mid, -0.75, s).box(len, 1.8, 0.14, [steel[0] * 0.7, steel[1] * 0.7, steel[2] * 0.7], steel, 0.25);
      F.at(k.fence).translate(mid, -0.75, s).box(len, 1.8, 0.2);
      F.at(k.on('snow')).translate(mid, 1.05, s).box(len, 0.08, 0.36, SNOW);
      for (let x = SPAN.x0 + 3.5; x < SPAN.x1; x += 7) F.at(k.on('panel')).translate(x, -0.75, s + Math.sign(s) * 0.12).box(0.12, 1.8, 0.14, steel);
    }
    for (let x = SPAN.x0; x <= SPAN.x1 + 0.1; x += 28) F.at(k.on('conc')).translate(x, FLOOR - RAIL_Y - 1, 0).box(2.2, RAIL_Y - FLOOR + 0.25, 6.2, STONE_A, STONE_B, 0.3);
  }

  /* ---- the forecourt: made-up ground from the river wall to the line ---- */

  const xs: number[] = [];
  for (let x = YARD.t0 - STOP_T; x <= -96; x += 6) xs.push(x);
  xs.push(-94, -86);
  for (let x = -84; x <= YARD.t1 - STOP_T; x += 6) xs.push(x);
  const ymin = FLOOR - RAIL_Y - 0.6;
  for (let i = 0; i < xs.length - 1; i++) {
    const [a, b] = [xs[i], xs[i + 1]];
    if (b - a < 1) continue;
    // (under the foot of the bridge it stops at the ramp)
    const ramp = a === -94;
    const [za, zb] = ramp ? [17, 17] : [wallZ(a), wallZ(b)];
    const quad = (bd: Builder) => bd.quad([a, 0, za], [b, 0, zb], [b, 0, 2.3], [a, 0, 2.3], [0, 0, (b - a) / 3, 6], PACKED);
    quad(F.at(k.on('snow')));
    quad(F.at(k.col));
    if (ramp) continue;
    // the river wall, and the parapet on it
    const len = Math.hypot(b - a, zb - za);
    const turn = -Math.atan2(zb - za, b - a);
    for (const bd of [k.on('conc'), k.fence]) F.at(bd).translate((a + b) / 2, ICE_LOW, (za + zb) / 2 + 0.2).rotateY(turn).box(len + 0.3, 0.9 - ICE_LOW, 0.44, STONE_A, STONE_B, 0.3);
    F.at(k.on('snow')).translate((a + b) / 2, 0.9, (za + zb) / 2 + 0.2).rotateY(turn).box(len + 0.3, 0.1, 0.5, SNOW);
  }
  for (const x of [xs[0], xs[xs.length - 1]]) {
    const s = x < 0 ? -1 : 1;
    for (const bd of [k.on('conc'), k.fence]) F.at(bd).translate(x + s * 0.25, ymin, (2.3 + wallZ(x)) / 2 + 0.3).box(0.5, -ymin, wallZ(x) - 2.3 + 0.9, STONE_A, STONE_B, 0.3);
  }
  // under the foot of the bridge: its sides filled in, and the wall closed across under the deck
  {
    const top = 1.7;                                            // the deck, above the rails, where it leaves the bridge
    for (const s of [-1, 1]) {
      const x = -90 + s * 3.56;
      if (s < 0) F.at(k.on('conc')).tri([x, 0, 17], [x, 0, 37.9], [x, top, 37.9], [0, 0], [3, 0], [3, 1], STONE_A, STONE_A, STONE_B);
      else F.at(k.on('conc')).tri([x, 0, 37.9], [x, 0, 17], [x, top, 37.9], [3, 0], [0, 0], [3, 1], STONE_A, STONE_A, STONE_B);
    }
    F.at(k.on('conc')).translate(-90, ICE_LOW, 37.7).box(7.5, top - ICE_LOW - 0.1, 0.5, STONE_A, STONE_B, 0.3);
  }
  // Main Street across it: from the foot of the bridge to the line, boards between the rails, and
  // down the far side of the bank to where the ploughing stops.
  F.at(k.on('road')).quad([-93.8, 0.03, 17], [-86.2, 0.03, 17], [-86.2, 0.03, 2.4], [-93.8, 0.03, 2.4], [0, 0, 1, 2], ROAD);
  F.at(k.on('wood')).quad([-93.8, 0.012, 2.4], [-86.2, 0.012, 2.4], [-86.2, 0.012, -2.4], [-93.8, 0.012, -2.4], [0, 0, 4, 2.5], [0.8, 0.66, 0.58]);
  F.at(k.col).quad([-93.8, 0.012, 2.4], [-86.2, 0.012, 2.4], [-86.2, 0.012, -2.4], [-93.8, 0.012, -2.4]);
  {
    const far: P3[] = [];
    for (const z of [-2.4, -8, -14, -20, -26, -32, -42, -54, -68]) {
      const p = F.pt(-90, 0, z);
      const g = ground(p.x, p.z) + 0.14;
      far.push({ x: p.x, y: Math.max(g, lerp(RAIL_Y + 0.012, g, Math.min(1, (-z - 2.4) / 27))), z: p.z });
    }
    ribbon(k.on('road'), far, 7.2, ROAD);
    ribbon(k.col, far, 7.2, ROAD);
    banks(k.on('snow'), far, 7.2, [0.8, 0.86, 1.0], ground, 3.4);
    banks(k.col, far, 7.2, [0.8, 0.86, 1.0], ground, 3.4);
    ways.push({ pts: far, half: 3.8, is: 'gravel' });
    // where it gives out: a trestle across it, and what it says
    const end = far[far.length - 1];
    for (const s of [-2.2, 2.2]) F.at(k.on('wood')).translate(-90 + s, end.y - RAIL_Y - 0.1, -68).rotateX(0.2).box(0.1, 1.2, 0.1, POST);
    F.at(k.on('panel')).translate(-90, end.y - RAIL_Y + 0.72, -67.9).box(5, 0.26, 0.06, [1.1, 0.7, 0.2]);
    write(F.at(k.on('text')).translate(-90, end.y - RAIL_Y + 0.78, -67.86), 'SHUT TILL SPRING', 0.14, [0.1, 0.1, 0.12]);
  }
  // the crossing's two signs, one on each side of the line
  for (const [x, z, turn] of [[-85.4, 3.6, 0], [-94.6, -3.6, Math.PI]] as const) {
    F.at(k.on('panel')).translate(x, -0.2, z).box(0.1, 3.5, 0.1, [0.9, 0.9, 0.95]);
    for (const a of [0.62, -0.62]) F.at(k.on('panel')).translate(x, 2.85, z).rotateY(turn).rotateZ(a).translate(0, -0.08, 0.07).box(1.5, 0.16, 0.03, WHITE);
    for (const s of [-0.24, 0.24]) F.at(k.on('glow')).translate(x + s, 2.1, z).rotateY(turn).translate(0, 0, 0.08).prism(0.1, 0.1, 0.05, 8, { color: [0.3, 0.03, 0.03], capTop: true });
    F.at(k.on('panel')).translate(x, 2.02, z).box(0.74, 0.3, 0.1, [0.1, 0.1, 0.12]);
    F.at(k.fence).translate(x, 0, z).box(0.2, 2.4, 0.2);
  }
  // the loop the bus turns in, and the way into it from the street
  {
    const cx = -46, cz = 24;
    const lane = busTurn(F);
    ribbon(k.on('road'), lane, 4.72, ROAD);
    ways.push({ pts: lane, half: 2.36, is: 'gravel' });
    ways.push({ pts: [F.pt(-90, 0, 17), F.pt(-90, 0, 2.4)], half: 3.8, is: 'gravel' });
    // Patch of swept snow between the lanes at the fork.
    F.at(k.on('road')).quad([-85.8, 0.031, 17.3], [-71.2, 0.031, 22.7], [-70, 0.031, 17.4], [-85.8, 0.031, 11.9], [0, 0, 2, 1], ROAD);

    // Low granite kerb and a barrel of undisturbed snow around
    // the town clock. The ends follow the bus's turning circle.
    const radius = 3.28;
    const grey: RGB = [0.48, 0.54, 0.63];
    const bed = (b: Builder, y: number) => F.at(b).translate(cx, y, cz);
    bed(k.col, 0).box(36, 0.26, 2 * radius);
    bed(k.on('conc'), -0.04).box(36, 0.21, 2 * radius, grey, STONE_B, 0.56);
    for (let i = 0; i < 6; i++) {
      bed(k.on('snow'), 0.17).translate(6 * i - 15, 0, 0).box(6, 0.1, 6.5, STONE_B, SNOW, 0.45);
    }
    for (const side of [-1, 1]) {
      const end = (b: Builder, y: number) => bed(b, y).translate(side * 18, 0, 0);
      end(k.col, 0).prism(radius, radius, 0.26, 20, { capTop: true });
      end(k.on('conc'), -0.04).prism(radius, radius, 0.21, 20, { color: grey, colorTop: STONE_B });
      end(k.on('snow'), 0.17).prism(3.25, 3.19, 0.096, 20, { color: STONE_B, colorTop: SNOW, capTop: true });
      end(k.on('panel'), 0.12).translate(side * 2.8, 0, 0).prism(0.055, 0.055, 0.9, 6, { color: IRON });
      for (const y of [0.64, 0.81]) end(k.on('glow'), y).translate(side * 2.8, 0, 0).prism(0.064, 0.064, 0.081, 6, { color: [0.95, 0.33, 0.08] });
    }
    F.at(k.on('panel')).translate(cx, 0.1, cz).prism(0.11, 0.07, 3.3, 6, { color: IRON, colorTop: [0.4, 0.42, 0.5] });
    F.at(k.fence).translate(cx, 0, cz).box(0.24, 2.4, 0.24);
    for (const turn of [0, Math.PI]) {
      const face = (b: Builder) => F.at(b).translate(cx, 3.75, cz).rotateY(turn);
      face(k.on('panel')).rotateX(Math.PI / 2).translate(0, -0.06, 0).prism(0.48, 0.48, 0.12, 12, { color: IRON });
      face(k.on('glow')).rotateX(Math.PI / 2).translate(0, 0.061, 0).prism(0.42, 0.42, 0.004, 12, { color: [1.5, 1.4, 1.1], capTop: true });
      // (twenty to midnight)
      face(k.on('mark')).translate(0, 0, 0.075).rotateZ(0.52).translate(0, 0.1, 0).box(0.04, 0.22, 0.005, [0.05, 0.05, 0.07]);
      face(k.on('mark')).translate(0, 0, 0.075).rotateZ(2.09).translate(0, 0.16, 0).box(0.03, 0.34, 0.005, [0.05, 0.05, 0.07]);
    }
    F.at(k.on('snow')).translate(cx, 4.2, cz).box(0.5, 0.1, 0.2, SNOW);
    // (its two lit faces are its lamps: the glow of each is on its own glass, not out in front of the post)
    shine(F.pt(cx, 3.75, cz + 0.4), [1.2, 1.1, 0.85], 7);
    for (const s of [-1, 1]) lamps.push({ at: F.pt(cx, 3.75, cz + s * 0.14), color: [0.75, 0.71, 0.56], size: 0.75 });
  }

  /* ---- the six lamps of the yard: the bend has always seen them, and here is what they hang on ---- */

  yard.forEach((p, i) => {
    const [lx, lz] = F.local(p.x, p.z);
    const ly = p.y - RAIL_Y;
    // (the first hangs over the street on an arm; the rest stand on posts of their own along the kerb)
    const px = i === 0 ? lx - 4.5 : lx;
    F.at(k.on('panel')).translate(px, 0, lz).prism(0.09, 0.06, ly + (i === 0 ? 0.5 : -0.3), 6, { color: IRON, colorTop: [0.4, 0.42, 0.5] });
    F.at(k.fence).translate(px, 0, lz).box(0.22, 2.4, 0.22);
    if (i === 0) F.at(k.on('panel')).translate((px + lx) / 2, ly + 0.36, lz).box(4.6, 0.07, 0.07, IRON);
    lantern(k, (b) => F.at(b).translate(lx, ly - 0.3, lz), 0.56, [1.05, 1.08, 1.0]);
    F.at(k.on('snow')).translate(lx, ly + 0.2, lz).box(0.34, 0.07, 0.34, SNOW);
    shine(F.pt(lx, ly - 0.1, lz), [0.71, 0.75, 0.73], 13);
  });

  /* ---- the platform ---- */

  for (const p of buildPlatform(k, F, true)) lamps.push({ at: shine(p, [0.75, 0.85, 0.94], 10), color: [0.43, 0.51, 0.52], size: 0.78 });
  // a fence along its back, either side of the building
  for (const [a, b] of [[PLAT.x0, HALL.x0 - 0.3], [HALL.x1 + 0.3, PLAT.x1]]) {
    for (let x = a + 0.2; x <= b; x += 2.2) F.at(k.on('wood')).translate(x, PLAT.top, PLAT.z1 - 0.12).box(0.1, 1.05, 0.1, POST);
    for (const y of [0.5, 0.95]) F.at(k.on('wood')).translate((a + b) / 2, PLAT.top + y, PLAT.z1 - 0.12).box(b - a, 0.08, 0.05, POST);
    F.at(k.fence).translate((a + b) / 2, PLAT.top, PLAT.z1 - 0.12).box(b - a, 1.5, 0.14);
  }

  /* ---- the building ---- */

  const { x0, x1, z0, z1, eave, ridge } = HALL;
  const top = PLAT.top;
  // what it stands on in front of the platform, and the steps up from the forecourt between two lamps
  for (const bd of [k.on('conc'), k.col]) F.at(bd).translate((x0 + x1) / 2, -0.3, (PLAT.z1 + z1 + 0.15) / 2).box(x1 - x0 + 0.6, top + 0.3, z1 + 0.15 - PLAT.z1, STONE_A, STONE_B, 0.3);
  for (let i = 0; i < 6; i++) {
    const h = top - (i + 1) * (top / 6);
    F.at(k.on('conc')).translate(HALL.door, -0.2, z1 + 0.15 + (i + 0.5) * 0.34).box(9, h + 0.2, 0.34, STONE_A, STONE_B, 0.4);
  }
  // (The steps are only drawn. What is walked on is one even slope from the edge of the platform to the
  // edge of the last of them, and what is walked into is a wall down each side of that.)
  {
    const [za, zb] = [z1 + 0.15, z1 + 0.15 + 6 * 0.34];
    F.at(k.col).quad([HALL.door - 4.5, top, za], [HALL.door + 4.5, top, za], [HALL.door + 4.5, 0, zb], [HALL.door - 4.5, 0, zb]);
    for (const x of [HALL.door - 4.5, HALL.door + 4.5]) F.at(k.col).tri([x, -0.2, za], [x, top, za], [x, -0.2, zb], [0, 0], [0, 1], [1, 0]);
  }
  const outer = { b: k.on('wood'), c: BOARD, top: BOARD_T, uv: 0.5 };
  // (inside it is painted plaster; the waiting room's panelling and everything else in it is furnishStation's)
  const inner = { b: k.on('panel'), c: PLASTER_A, top: PLASTER_B, uv: 0.5 };
  const dz = HALL.door;
  type Holes = [number, number, number, number][];
  const walls: [(b: Builder) => Builder, number, number, Holes][] = [
    // front: the door, two windows on the waiting room
    [(b) => F.at(b).translate(0, 0, z1), x0, x1, [[dz - 0.9, dz + 0.9, top, top + 2.2], [-76, -73.4, top + 0.9, top + 2.2], [-72.6, -70.0, top + 0.9, top + 2.2]]],
    // back: the door onto the platform, two windows
    [(b) => F.at(b).translate(0, 0, z0).rotateY(Math.PI), -x1, -x0, [[-dz - 0.9, -dz + 0.9, top, top + 2.2], [72.5, 75.5, top + 0.9, top + 2.2], [68.5, 71.5, top + 0.9, top + 2.2]]],
    // the west end, with a window; the east end
    [(b) => F.at(b).translate(x0, 0, 0).rotateY(-Math.PI / 2), z0, z1, [[8.2, 10.4, top + 0.9, top + 2.2]]],
    [(b) => F.at(b).translate(x1, 0, 0).rotateY(Math.PI / 2), -z1, -z0, []],
    // between the waiting room and the office: the ticket window
    [(b) => F.at(b).translate(HALL.wall, 0, 0).rotateY(Math.PI / 2), -z1, -z0, [[-9.8, -8.6, top + 0.95, top + 1.9]]],
  ];
  for (const [place, a, b, holes] of walls) {
    wall(place, a, b, top, eave, 0.2, holes, outer, inner);
    wallSolid(() => place(k.fence), a, b, top, 0.2, holes);
    // glass in the windows, and a dark frame round each
    for (const [ha, hb, hy0, hy1] of holes) {
      if (hy0 < top + 0.5 || hb - ha < 1.5) continue;
      place(k.on('glass')).quad([ha, hy0, 0], [hb, hy0, 0], [hb, hy1, 0], [ha, hy1, 0], [0, 0, 1, 1], [0.3, 0.36, 0.5]);
      place(k.on('wood')).translate((ha + hb) / 2, hy0, 0).box(0.06, hy1 - hy0, 0.07, POST);
      place(k.on('wood')).translate((ha + hb) / 2, (hy0 + hy1) / 2 - 0.03, 0).box(hb - ha, 0.06, 0.07, POST);
    }
  }
  // the floor, the ceiling, and a band of plaster under the eaves outside
  // (the floor is laid in strips, so that the lamp's light and the stove's have corners to fall on)
  for (let x = x0; x < x1 - 0.01; x += 2.2) for (let z = z0; z < z1 - 0.01; z += 1.45) F.at(k.on('boards')).quad([x, top + 0.012, z + 1.45], [x + 2.2, top + 0.012, z + 1.45], [x + 2.2, top + 0.012, z], [x, top + 0.012, z], [x / 2, z / 2, (x + 2.2) / 2, (z + 1.45) / 2], [1.0, 0.84, 0.7]);
  F.at(k.on('wood')).quad([x0, eave, z0], [x1, eave, z0], [x1, eave, z1], [x0, eave, z1], [0, 0, 11, 3], [0.9, 0.75, 0.62]);
  for (const zz of [z1 + 0.105, z0 - 0.105]) F.at(k.on('mark')).translate((x0 + x1) / 2, eave - 0.62, zz).box(x1 - x0 + 0.2, 0.62, 0.012, PLASTER);
  // the office: its windows on the forecourt are dark until somebody knocks
  {
    const [a, b, zz] = [HALL.wall + 0.7, x1 - 0.5, z1 + 0.17];
    // (two windows of the kind the houses have, in their frames)
    for (const x of [HALL.wall + 1.3, HALL.wall + 5.3]) F.at(dark[2]).quad([x - 0.75, top + 0.75, zz], [x + 0.75, top + 0.75, zz], [x + 0.75, top + 2.45, zz], [x - 0.75, top + 2.45, zz], [0.1, 0.3, 0.4, 0.74], [1.3, 1.25, 1.2]);
    // and on the platform it shows a lamp behind paper
    F.at(k.on('paper')).translate((a + b) / 2, top + 1.0, z0 - 0.12).box(2.0, 1.1, 0.03, [1, 1, 1]);
  }
  // the roof: one big gable under snow, boards under it; the two ends boarded in
  {
    const [ex0, ex1, ez0, ez1, rz] = [x0 - 0.8, x1 + 0.8, z0 - 0.9, z1 + 0.9, (z0 + z1) / 2];
    const slope = (ridge - eave) / ((z1 - z0) / 2);
    const ey = eave - 0.9 * slope;
    for (const [bd, lift, c] of [[k.on('under'), 0, BOARD], [k.on('snow'), 0.12, SNOW], [k.col, 0.12, SNOW]] as const) {
      F.at(bd).quad([ex0, ey + lift, ez1], [ex1, ey + lift, ez1], [ex1, ridge + lift, rz], [ex0, ridge + lift, rz], [0, 0, 6, 2], c);
      F.at(bd).quad([ex1, ey + lift, ez0], [ex0, ey + lift, ez0], [ex0, ridge + lift, rz], [ex1, ridge + lift, rz], [0, 0, 6, 2], c);
    }
    F.at(k.on('wood')).tri([x0, eave, z0], [x0, eave, z1], [x0, ridge, rz], [0, 0], [1, 0], [0.5, 1], BOARD);
    F.at(k.on('wood')).tri([x1, eave, z1], [x1, eave, z0], [x1, ridge, rz], [0, 0], [1, 0], [0.5, 1], BOARD);
  }
  // the porch over the steps: two posts, a small gable, and the name of the place across it
  {
    const [pa, pb, pz, py, pr] = [dz - 4.6, dz + 4.6, z1 + 2.5, 3.55, 4.75];
    for (const x of [pa + 0.4, pb - 0.4]) {
      F.at(k.on('wood')).translate(x, 0, pz - 0.3).box(0.2, py, 0.2, POST);
      F.at(k.fence).translate(x, 0, pz - 0.3).box(0.24, 2.4, 0.24);
    }
    for (const [bd, lift, c] of [[k.on('under'), 0, BOARD], [k.on('snow'), 0.1, SNOW], [k.col, 0.1, SNOW]] as const) {
      F.at(bd).quad([dz, pr + lift, pz + 0.3], [dz, pr + lift, z1], [pa - 0.3, py + lift - 0.1, z1], [pa - 0.3, py + lift - 0.1, pz + 0.3], [0, 0, 1, 2], c);
      F.at(bd).quad([dz, pr + lift, z1], [dz, pr + lift, pz + 0.3], [pb + 0.3, py + lift - 0.1, pz + 0.3], [pb + 0.3, py + lift - 0.1, z1], [0, 0, 1, 2], c);
    }
    F.at(k.on('wood')).tri([pa, py, pz], [pb, py, pz], [dz, pr - 0.1, pz], [0, 0], [3, 0], [1.5, 1], BOARD);
    F.at(k.on('wood')).translate(dz, py - 0.2, pz - 0.3).box(pb - pa, 0.2, 0.16, POST);
    F.at(k.on('panel')).translate(dz, py + 0.04, pz + 0.02).box(4.4, 0.52, 0.05, WHITE);
    write(F.at(k.on('text')).translate(dz, py + 0.15, pz + 0.06), 'SWITCHBACK', 0.3, [0.12, 0.13, 0.2]);
    lantern(k, (b) => F.at(b).translate(dz, py - 0.72, pz - 0.9), 0.46);
    F.at(k.on('panel')).translate(dz, py - 0.26, pz - 0.9).box(0.03, 0.26, 0.03, IRON);
    lamps.push({ at: shine(F.pt(dz, py - 0.5, pz - 0.9), [1.7, 1.2, 0.65], 9), color: [1.3, 0.9, 0.45], size: 0.8 });
  }
  // the waiting room's own lamp (the stove's light is a fire's, and is seen to elsewhere)
  pendant(k, (b) => F.at(b).translate(-70, eave, 9.3), 0.55, [0.2, 0.34, 0.3], [2.2, 1.7, 1.0], 0.3);
  shine(F.pt(-70, eave - 0.9, 9.3), [1.7, 1.25, 0.72], 9);
  lamps.push({ at: F.pt(-70, eave - 0.8, 9.3), color: [1.2, 0.9, 0.5], size: 0.7 });
  // (the stove's light comes out of its open door, on the side the room is: that is where it is)
  const fire = F.pt(STOVE[0], top + 0.4, STOVE[1] + 0.33);
  shine({ x: fire.x, y: fire.y + 0.06, z: fire.z }, [1.8, 0.8, 0.3], 5);
  // (the stove's flue comes out through the roof)
  F.at(k.on('panel')).translate(-72.4, ridge - 0.9, 8.8).prism(0.1, 0.1, 1.6, 6, { color: IRON });
  F.at(k.on('panel')).translate(-72.4, ridge + 0.7, 8.8).prism(0.2, 0.05, 0.14, 6, { color: IRON });

  const master = F.pt(-62.6, top, 4.3);
  return {
    address: {
      name: 'The station',
      door: F.pt(-58.6, top + 0.2, HALL.z0 - 0.5),
      windows: [HALL.wall + 1.3, HALL.wall + 5.3].map((x) => F.pt(x, top + 1.9, z1 + 0.4)),
    },
    lamps,
    lights,
    ways,
    master,
    fire,
    flue: F.pt(-72.4, ridge + 0.9, 8.8),
    timetable: F.pt(-63.8, top + 1.6, z0 + 0.2),
    bell: F.pt(HALL.wall - 0.25, top + 1.05, 9.2),
  };
}

/** how far below the rails the foot of the river wall is: just under the ice */
const ICE_LOW = FLOOR + 1.6 - 0.7 - RAIL_Y;

/** What is only worth building for somebody standing in the forecourt or the waiting room: everything
 *  the waiting room is fitted out with (its panelling, its settles, the stove, the ticket window and
 *  the timetable), the bus stop, the telephone box, two drinks machines, bicycles left under the snow,
 *  benches on the platform. Returns the lamps among it. */
export function furnishStation(k: Batch): TownLamp[] {
  const F = lineFrame();
  const lamps: TownLamp[] = [];
  const top = PLAT.top;
  const { z0, z1 } = HALL;
  const seat: RGB = [1.15, 0.95, 0.78];
  const bench = (x: number, z: number, turn: number, len = 2.2) => {
    const at0 = (b: Builder) => F.at(b).translate(x, top, z).rotateY(turn);
    at0(k.on('wood')).translate(0, 0.4, 0).box(len, 0.06, 0.44, seat);
    at0(k.on('wood')).translate(0, 0.62, -0.2).rotateX(-0.12).box(len, 0.36, 0.05, seat);
    for (const s of [-1, 1]) at0(k.on('wood')).translate(s * (len / 2 - 0.12), 0, 0).box(0.07, 0.42, 0.4, POST);
    at0(k.fence).translate(0, 0, -0.04).box(len, 1.3, 0.5);
  };
  /* ---- the waiting room ----
   * The railway fitted it out in what its carriages are fitted out in: dark lacquered wood, brass,
   * green cloth; the walls plaster over panelling, the floor boards. It is two rooms in one. The end
   * by the office is a way through, kept clear: the street door, the platform door straight across
   * from it with a runner between, the ticket window on the left as you come in with its counter and
   * its bell, the timetable by the platform door and a clock over it, the notices by the street door
   * with somewhere for a wet umbrella under them. The other end is for waiting: settles built in
   * along the three walls under the windows, all of them facing the stove, which stands in the middle
   * of them on a stone hearth with its logs in a box beside it. */
  const lac = k.on('lacquer');
  const cloth = k.on('cloth');
  const dz = HALL.door;
  // (the room's four walls from inside: each of these puts a builder on a wall's face, x along it, +z out into the room)
  const [wx0, wx1, wz0, wz1] = [HALL.x0 + 0.1, HALL.wall - 0.1, z0 + 0.1, z1 - 0.1];
  const back = (b: Builder) => F.at(b).translate(0, 0, wz0);
  const front = (b: Builder) => F.at(b).translate(0, 0, wz1).rotateY(Math.PI);
  const west = (b: Builder) => F.at(b).translate(wx0, 0, 0).rotateY(Math.PI / 2);
  const east = (b: Builder) => F.at(b).translate(wx1, 0, 0).rotateY(-Math.PI / 2);
  // panelling to the height of the window sills with a rail along the top of it, less the doors
  const dado = (place: (b: Builder) => Builder, a: number, b: number) => {
    place(lac).translate((a + b) / 2, top, 0.02).box(b - a, 0.82, 0.04, WOOD_A, WOOD_B, 1.1);
    place(lac).translate((a + b) / 2, top + 0.82, 0.03).box(b - a, 0.07, 0.06, WOOD_B);
  };
  dado(back, wx0, dz - 0.9);
  dado(back, dz + 0.9, wx1);
  dado(front, 0.9 - dz, -wx0);
  dado(front, -wx1, -dz - 0.9);
  dado(west, -wz1, -wz0);
  dado(east, wz0, 10.72);
  dado(east, 11.68, wz1);
  /** A settle built in against a wall: a seat of dark wood between two panelled ends that stand up as
   *  arms, a cushion of green cloth along it and a pad up its back. `x` is its middle, along the wall. */
  const settle = (place: (b: Builder) => Builder, x: number, len: number) => {
    const p = (b: Builder) => place(b).translate(x, top, 0.075);
    p(lac).translate(0, 0, 0.025).box(len - 0.14, 0.86, 0.05, WOOD_A, WOOD_B, 1.1);
    p(lac).translate(0, 0.34, 0.28).box(len - 0.14, 0.07, 0.46, WOOD_B);
    for (const s of [-1, 1]) p(lac).translate(s * (len / 2 - 0.035), 0, 0.265).box(0.07, 0.62, 0.53, WOOD_A, WOOD_B, 1.1);
    for (let u = -len / 2 + 1.2; u < len / 2 - 0.6; u += 1.2) p(lac).translate(u, 0, 0.3).box(0.06, 0.34, 0.4, WOOD_A);
    p(cloth).translate(0, 0.41, 0.285).box(len - 0.2, 0.07, 0.43, GREEN_A, GREEN_B);
    p(cloth).translate(0, 0.5, 0.07).box(len - 0.2, 0.32, 0.04, GREEN_A, GREEN_B);
    place(k.fence).translate(x, top, 0.3).box(len, 1.3, 0.6);
  };
  settle(west, -9.3, 3.6);
  settle(back, -74.0, 3.2);
  settle(back, -70.0, 3.2);
  settle(front, 74.7, 2.8);
  settle(front, 71.3, 2.8);
  // (somebody's paper, left on the seat nearest the lamp)
  back(k.on('panel')).translate(-70.7, top + 0.485, 0.36).rotateY(0.3).box(0.3, 0.014, 0.22, [1.08, 1.05, 0.94]);
  // the way through: a runner from door to door
  F.at(k.on('mark')).quad([dz - 0.6, top + 0.02, wz1 - 0.1], [dz + 0.6, top + 0.02, wz1 - 0.1], [dz + 0.6, top + 0.02, wz0 + 0.1], [dz - 0.6, top + 0.02, wz0 + 0.1], [0, 0, 1, 5], [0.5, 0.16, 0.15]);
  // over the platform door: where it leads, and the time
  back(k.on('panel')).translate(dz, top + 2.28, 0.02).box(1.5, 0.24, 0.04, NAVY);
  write(back(k.on('text')).translate(dz, top + 2.335, 0.05), 'TO THE TRAIN', 0.13, GOLD);
  {
    const face = (b: Builder) => back(b).translate(dz, top + 2.78, 0);
    face(k.on('panel')).rotateX(Math.PI / 2).prism(0.2, 0.2, 0.06, 12, { color: BRASS });
    face(k.on('panel')).rotateX(Math.PI / 2).translate(0, 0.02, 0).prism(0.175, 0.175, 0.03, 12, { color: [1.15, 1.1, 0.96], capTop: true });
    // (twenty to midnight, as the clock in the forecourt has it)
    face(k.on('mark')).translate(0, 0, 0.06).rotateZ(0.52).box(0.022, 0.1, 0.004, [0.05, 0.05, 0.07]);
    face(k.on('mark')).translate(0, 0, 0.06).rotateZ(2.09).box(0.016, 0.15, 0.004, [0.05, 0.05, 0.07]);
  }
  // by the street door: the notices on a board, and under them a brass stand with two umbrellas in it
  {
    const at0 = (b: Builder, x: number, y: number, out: number) => front(b).translate(68.4 + x, top + y, out);
    at0(lac, 0, 1.05, 0.02).box(1.7, 1.0, 0.04, WOOD_A, WOOD_B, 1.1);
    at0(k.on('panel'), 0, 1.11, 0.035).box(1.56, 0.88, 0.05, [0.8, 0.64, 0.46]);
    for (const [x, y, w, h, c] of [[-0.48, 1.3, 0.42, 0.56, [1.1, 1.08, 1.0]], [0.08, 1.52, 0.4, 0.34, [1.05, 0.98, 0.8]], [0.1, 1.2, 0.34, 0.24, [0.8, 0.88, 1.0]], [0.52, 1.28, 0.3, 0.5, [1.1, 1.08, 1.0]]] as [number, number, number, number, RGB][]) {
      // (a sheet of paper pinned up, a heading on it and a line or two under that)
      at0(k.on('mark'), x, y, 0.066).box(w, h, 0.004, c);
      for (let n = 0; n < 3; n++) at0(k.on('mark'), x - w * (n ? 0.1 : 0.2), y + h - 0.09 - n * 0.075, 0.076).box(w * (n ? 0.6 : 0.4), 0.022, 0.004, n ? [0.3, 0.3, 0.36] : [0.6, 0.16, 0.14]);
    }
    at0(k.on('panel'), 0, 2.1, 0.02).box(1.1, 0.2, 0.04, NAVY);
    write(at0(k.on('text'), 0, 2.15, 0.05), 'NOTICES', 0.1, GOLD);
    const [ux, uz] = [-67.3, wz1 - 0.3];
    F.at(k.on('panel')).translate(ux, top, uz).prism(0.13, 0.15, 0.5, 8, { color: [0.55, 0.42, 0.2], colorTop: [0.95, 0.72, 0.34], capTop: true });
    for (const [ax, az, lean, c] of [[-0.04, 0.02, 0.1, [0.14, 0.18, 0.34]], [0.05, -0.03, -0.12, [0.1, 0.1, 0.12]]] as [number, number, number, RGB][]) {
      F.at(cloth).translate(ux + ax, top + 0.05, uz + az).rotateZ(lean).prism(0.014, 0.036, 0.72, 5, { color: c, capTop: true });
      F.at(k.on('wood')).translate(ux + ax, top + 0.05, uz + az).rotateZ(lean).translate(0, 0.72, 0).box(0.02, 0.16, 0.02, POST);
    }
    F.at(k.fence).translate(ux, top, uz).box(0.34, 1.0, 0.34);
  }
  // in the corner behind the door, the station master's broom and his snow shovel, stood against the wall
  {
    const at0 = (b: Builder, x: number) => F.at(b).translate(x, top, wz1 - 0.2);
    at0(k.on('wood'), -62.72).rotateX(0.12).box(0.03, 1.3, 0.03, POST);
    at0(cloth, -62.72).box(0.26, 0.15, 0.07, [0.8, 0.64, 0.36]);
    at0(k.on('wood'), -63.0).rotateX(0.13).box(0.03, 1.25, 0.03, POST);
    at0(k.on('panel'), -63.0).translate(0, 0, -0.01).rotateX(0.13).box(0.26, 0.32, 0.016, [0.5, 0.52, 0.6]);
    F.at(k.fence).translate(-62.86, top, wz1 - 0.14).box(0.5, 1.2, 0.26);
  }
  // the stove, in the middle of the settles: iron, on a hearth of stone, its logs in a box at its side
  {
    const [sx, sz] = STOVE;
    const at0 = (b: Builder) => F.at(b).translate(sx, top + 0.012, sz);
    const iron: RGB = [0.34, 0.34, 0.4];
    at0(k.on('conc')).translate(0, 0, 0.1).box(1.4, 0.035, 1.5, STONE_A, STONE_B, 0.6);
    {
      const crate = (b: Builder) => F.at(b).translate(sx - 1.05, top, sz);
      crate(lac).box(0.52, 0.4, 0.66, WOOD_A, WOOD_B, 1.1);
      for (const [lx, ly] of [[-0.16, 0.49], [0.0, 0.49], [0.16, 0.49], [-0.08, 0.64], [0.08, 0.64]]) crate(k.on('wood')).translate(lx, ly, -0.22).rotateX(Math.PI / 2).prism(0.085, 0.08, 0.44, 5, { color: [0.9, 0.75, 0.6], colorTop: [1.3, 1.1, 0.85], capTop: true, capBottom: true });
      // (and the poker, leant on the edge of it)
      crate(k.on('panel')).translate(0.3, 0, 0.26).rotateZ(0.1).box(0.02, 0.66, 0.02, IRON);
      crate(k.fence).box(0.58, 1.0, 0.72);
    }
    for (const [ax, az] of [[-0.2, -0.2], [0.2, -0.2], [-0.2, 0.2], [0.2, 0.2]]) at0(k.on('panel')).translate(ax, 0.035, az).prism(0.03, 0.04, 0.15, 4, { color: iron });
    // (a pot-bellied stove: it swells in the middle, and its door stands open on the fire)
    at0(k.on('panel')).translate(0, 0.18, 0).prism(0.23, 0.31, 0.3, 8, { color: iron, colorTop: [0.5, 0.5, 0.58] });
    at0(k.on('panel')).translate(0, 0.48, 0).prism(0.31, 0.2, 0.34, 8, { color: [0.5, 0.5, 0.58], colorTop: iron });
    at0(k.on('panel')).translate(0, 0.82, 0).prism(0.24, 0.24, 0.04, 8, { color: [0.6, 0.6, 0.68], capTop: true });
    at0(k.on('glow')).translate(0, 0.3, 0.27).box(0.2, 0.16, 0.04, [2.6, 1.2, 0.4], [3.2, 2.0, 0.8]);
    at0(k.on('panel')).translate(0.13, 0.28, 0.33).rotateY(-1.1).box(0.2, 0.2, 0.02, iron);
    at0(k.on('panel')).translate(0, 0.86, -0.04).prism(0.1, 0.1, HALL.eave - top - 0.86, 6, { color: [0.5, 0.5, 0.58], colorTop: iron });
    at0(k.on('panel')).translate(0.02, 0.86, 0.1).prism(0.11, 0.08, 0.13, 6, { color: [1.3, 1.3, 1.5], colorTop: [1.9, 1.9, 2.1], capTop: true });
    at0(k.fence).translate(0, 0, 0).box(0.66, 1.4, 0.66);
  }
  // the ticket window: a counter of dark wood on two brackets with a brass rail along its edge, brass
  // bars across the opening and a paper screen drawn across behind them, a bell to ring, what it is for
  {
    const x = HALL.wall;
    F.at(lac).translate(x - 0.275, top + 0.9, 9.2).box(0.35, 0.05, 1.5, WOOD_B);
    F.at(k.on('panel')).translate(x - 0.46, top + 0.915, 9.2).box(0.02, 0.045, 1.5, BRASS);
    for (const s of [-0.6, 0.6]) F.at(lac).translate(x - 0.27, top + 0.6, 9.2 + s).box(0.3, 0.3, 0.05, WOOD_A, WOOD_B, 1.1);
    for (let n = 0; n < 5; n++) F.at(k.on('panel')).translate(x - 0.06, top + 0.95, 8.8 + n * 0.2).box(0.014, 0.95, 0.014, BRASS);
    F.at(k.on('paper')).translate(x + 0.16, top + 0.95, 9.2).box(0.02, 0.95, 1.2, [1, 1, 1]);
    F.at(k.on('panel')).translate(x - 0.25, top + 0.95, 9.2).prism(0.07, 0.02, 0.07, 8, { color: BRASS, capTop: true });
    F.at(k.on('panel')).translate(x - 0.12, top + 2.0, 9.2).rotateY(-Math.PI / 2).box(1.3, 0.24, 0.03, NAVY);
    write(F.at(k.on('text')).translate(x - 0.14, top + 2.06, 9.2).rotateY(-Math.PI / 2), 'TICKETS', 0.13, GOLD);
    // the door to the office, shut: panelled like the rest, with a brass knob, and what is behind it
    F.at(lac).translate(x - 0.11, top, 11.2).box(0.04, 2.0, 0.9, WOOD_A, WOOD_B, 1.1);
    F.at(k.on('panel')).translate(x - 0.13, top + 1.0, 10.88).rotateZ(Math.PI / 2).prism(0.03, 0.035, 0.05, 6, { color: BRASS, capTop: true });
    write(F.at(k.on('text')).translate(x - 0.14, top + 1.56, 11.2).rotateY(-Math.PI / 2), 'OFFICE', 0.09, GOLD);
  }
  // the timetable, on the wall by the platform door: one train, and when it goes
  {
    const at0 = (b: Builder, ly: number) => F.at(b).translate(-63.8, top + ly, z0 + 0.105);
    at0(k.on('panel'), 0.9).box(1.9, 1.4, 0.03, [0.14, 0.15, 0.2]);
    write(at0(k.on('text'), 2.04).translate(0, 0, 0.03), 'DEPARTURES', 0.13, GOLD);
    write(at0(k.on('text'), 1.72).translate(-0.85, 0, 0.03), 'SLEEPER', 0.11, WHITE, -1);
    write(at0(k.on('text'), 1.72).translate(0.85, 0, 0.03), 'RELAY', 0.11, WHITE, 1);
    write(at0(k.on('text'), 1.48).translate(-0.85, 0, 0.03), 'WHEN YOU ARE ABOARD', 0.09, [0.9, 0.7, 0.4], -1);
    write(at0(k.on('text'), 1.14).translate(0, 0, 0.03), 'NO TRAIN BACK TONIGHT', 0.09, [0.7, 0.72, 0.8]);
  }
  // benches on the platform, their backs to the building
  bench(-73.5, z0 - 0.45, Math.PI);
  bench(-58.5, z0 - 0.45, Math.PI);
  bench(-30, PLAT.z1 - 0.6, Math.PI);
  // the forecourt: the bus stop and its shelter by the river wall
  {
    const stop = forecourt(F);
    shelter(stop, k.on('panel'), k.on('wood'), k.on('snow'), k.on('glass'), k.on('text'), false);
    stop.at(k.fence).translate(0, 0, -0.78).box(2.7, 2.21, 0.1);
    for (const s of [-1, 1]) stop.at(k.fence).translate(1.33 * s, 0, -0.17).box(0.1, 2.21, 1.25);
    stop.at(k.col).translate(0, 0.1, -0.46).box(2.35, 0.382, 0.42);
    stop.at(k.col).translate(0, 2.18, -0.12).box(2.92, 0.226, 1.56);
    F.at(k.on('panel')).translate(-43.2, 0, 32.9).box(0.07, 2.5, 0.07, [0.9, 0.9, 0.95]);
    F.at(k.on('panel')).translate(-43.2, 2.3, 32.9).rotateX(Math.PI / 2).translate(0, -0.03, 0).prism(0.3, 0.3, 0.06, 10, { color: [0.2, 0.36, 0.85], capTop: true, capBottom: true });
    write(F.at(k.on('text')).translate(-43.2, 2.22, 32.9).rotateY(Math.PI).translate(0, 0, 0.035), 'BUS', 0.14, WHITE);
    F.at(k.on('panel')).translate(-43.2, 1.4, 32.9).box(0.34, 0.5, 0.03, WHITE);
  }
  // a telephone box, lit inside
  {
    const at0 = (b: Builder) => F.at(b).translate(-80.65, 0, 9.1);
    const green: RGB = [0.2, 0.42, 0.36];
    for (const [ax, az] of [[-0.42, -0.42], [0.42, -0.42], [-0.42, 0.42], [0.42, 0.42]]) at0(k.on('panel')).translate(ax, 0, az).box(0.07, 2.2, 0.07, green);
    at0(k.on('panel')).translate(0, 2.2, 0).box(1.0, 0.16, 1.0, green);
    at0(k.on('snow')).translate(0, 2.36, 0).box(0.94, 0.1, 0.94, SNOW);
    at0(k.on('panel')).translate(0, 0, 0).box(0.9, 0.5, 0.9, green);
    at0(k.on('glass')).translate(0, 0.5, 0).box(0.88, 1.7, 0.88, [0.5, 0.56, 0.6]);
    at0(k.on('panel')).translate(0, 1.0, -0.3).box(0.3, 0.42, 0.14, [0.12, 0.12, 0.14]);
    at0(k.on('glow')).translate(0, 2.14, 0).box(0.5, 0.05, 0.5, [1.6, 1.6, 1.3]);
    at0(k.fence).box(0.96, 2.2, 0.96);
    // (its light is the panel in its roof: just under that)
    const p = F.pt(-80.65, 2.06, 9.1);
    k.light(p, [1.3, 1.35, 1.1], 5);
    lamps.push({ at: p, color: [0.9, 0.95, 0.75], size: 0.7 });
  }
  // two drinks machines against the platform wall, their fronts lit
  for (const [x, c] of [[-51.4, [0.4, 0.78, 0.9]], [-50.2, [0.9, 0.5, 0.3]]] as [number, RGB][]) {
    const p = F.pt(x, 0, PLAT.z1 + 0.5);
    buildVending(k.on('panel'), k.on('vend'), k.on('snow'), p.x, p.y, p.z, LINE_YAW);
    F.at(k.fence).translate(x, 0, PLAT.z1 + 0.5).box(1.0, 1.9, 0.8);
    const q = F.pt(x, 1.2, PLAT.z1 + 1.3);
    k.light(q, c, 5.5);
    // (what it throws falls in front of it; its glow is on its lit front, which is its lamp)
    lamps.push({ at: F.pt(x, 1.2, PLAT.z1 + 1.0), color: [c[0] * 0.5, c[1] * 0.5, c[2] * 0.5], size: 0.8 });
  }
  // bicycles, left in a rack for the winter and snowed on
  for (let i = 0; i < 4; i++) {
    const at0 = (b: Builder) => F.at(b).translate(-73.14 + i * 0.62, 0, z1 + 1.4).rotateY(0.12 * (i % 2 ? 1 : -1));
    const c: RGB = [[0.6, 0.2, 0.2], [0.2, 0.36, 0.6], [0.3, 0.5, 0.36], [0.6, 0.55, 0.3]][i] as RGB;
    for (const wz of [-0.52, 0.52]) at0(k.on('panel')).translate(0, 0.34, wz).rotateZ(Math.PI / 2).translate(0, -0.02, 0).prism(0.34, 0.34, 0.04, 8, { color: [0.1, 0.1, 0.12] });
    at0(k.on('panel')).translate(0, 0.34, -0.52).rotateX(0.75).box(0.04, 0.78, 0.04, c);
    at0(k.on('panel')).translate(0, 0.34, 0.52).rotateX(-0.42).box(0.04, 0.62, 0.04, c);
    at0(k.on('panel')).translate(0, 0.84, 0.0).box(0.04, 0.04, 0.62, c);
    at0(k.on('snow')).translate(0, 0.9, 0.3).box(0.5, 0.1, 0.14, SNOW);
    at0(k.on('snow')).translate(0, 0.9, -0.26).box(0.16, 0.1, 0.3, SNOW);
  }
  F.at(k.on('panel')).translate(-72.24, 0.3, z1 + 2).box(2.6, 0.05, 0.05, IRON);
  F.at(k.fence).translate(-72.24, 0, z1 + 1.4).box(2.7, 1.2, 1.4);
  return lamps;
}
