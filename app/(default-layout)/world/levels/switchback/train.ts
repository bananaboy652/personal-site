// THE SLEEPER
// The sleeper stands at the platform with its doors open: an
// engine and three cars in deep blue with a gold line, lit warm. It is the
// railway's best: the long way round to the Relay, taken slowly, in a bed.
//
// From the back (the end you come to first from the waiting room):
//   CAR 1, the lounge. An open platform at its tail with a brass rail, to stand
//     on and watch the line go away behind; a saloon of armchairs turned to the
//     windows; a lattice screen; and the vestibule you board by, where the
//     conductor stands. (Nobody rings for it to go: it goes when its time
//     comes, which is when somebody has stepped aboard. See ride.ts.)
//   CAR 2, the dining car. Tables set either side of an aisle, each with its
//     own small shaded lamp; at its far end a galley with a serving hatch, and
//     a passage past it.
//   CAR 3, the sleeping car. A corridor down the platform's side, four
//     compartments on the other (the side the view will be on). Three of them
//     are taken, their paper doors shut and lit from inside; the door of the
//     third stands open on a made bed, a reading lamp, a window.
//   THE ENGINE. Nobody but its crew goes in there.
// Dark lacquered wood, brass, deep green cloth, paper-shaded lamps.
//
// It is built in a space of its own: x runs the way it goes, from its nose at
// 0 back to -75.2; z is its right-hand side, where the platform is; y is above
// the rails. It moves on this frame the full way round the line (ride.ts).
// What is solid in it is said apart from what is drawn (solidTrain), as plain
// boxes: the floor, the walls less their doorways, a block for each group of
// seats. Nothing in a gangway to catch on.
import { AXLES, BROW, FRONT, HEADLIGHTS, SLOPE, SNOUT, bogies, buildDiesel, runningGear, windowFrame } from './diesel';
import type { Builder } from '../../engine/builder';
import type { RGB } from '../../engine/math';
import { type Batch, BRASS, type Face, IRON, type V, pendant, wall, wallSolid, write } from './make';

/** the floor and the ceiling, above the rails; half its width outside and inside */
export const FY = 1.12;
const CY = 3.62;
const HW = 1.45;
const IW = 1.35;
const SILL = 1.97;
const HEAD = 3.3;
const DOOR_H = FY + 2.06;
/** each car: where it begins (its tail) and ends, and where its side walls begin (car 1 has its open platform first) */
export const CARS = [
  { x0: -75.2, xa: -73.0, x1: -55.6 },
  { x0: -55.0, xa: -55.0, x1: -35.4 },
  { x0: -34.8, xa: -34.8, x1: -15.2 },
];
export const ENGINE = { x0: -14.6, x1: 0 };
export const FRAMES = [...CARS, { x0: ENGINE.x0, x1: ENGINE.x1 - 0.4 }];
const OCHRE: RGB = [1.03, 0.61, 0.21];
const STEEL: RGB = [0.652, 0.672, 0.702];
export const TRACK_Z = HW + 0.054;
/** The two doors on the platform's side, and which way the leaf slides to open. */
export const OPEN_TO = [1, -1];
export const DOORS: [number, number][] = [[-58.25, -57.15], [-17.3, -16.2]];

const BLUE_A: RGB = [0.13, 0.22, 0.29];
const BLUE_B: RGB = [0.26, 0.38, 0.49];
const GOLD: RGB = [1.08, 0.91, 0.6];
const ROOF: RGB = [0.3, 0.32, 0.4];
const UNDER: RGB = [0.09, 0.09, 0.11];
/** the railway's dark lacquered wood and its green cloth (the station's waiting room is fitted out in the same) */
export const WOOD_A: RGB = [0.42, 0.35, 0.31];
export const WOOD_B: RGB = [0.71, 0.61, 0.53];
const CREAM: RGB = [1.15, 1.05, 0.86];
export const GREEN_A: RGB = [0.18, 0.25, 0.31];
export const GREEN_B: RGB = [0.36, 0.43, 0.46];
const CARPET: RGB = [0.22, 0.25, 0.27];
const SNOW: RGB = [1.02, 1.07, 1.18];
const LAMP: RGB = [0.465, 0.445, 0.393];

type Holes = [number, number, number, number][];
const win = (a: number, b: number, y0 = SILL, y1 = HEAD): [number, number, number, number] => [a, b, y0, y1];

/** The side walls of each car, as holes: its right (the platform's side) and its left. */
const SIDES: { right: Holes; left: Holes }[] = [
  (() => {
    const w = [2.9, 4.8, 6.7, 8.6, 10.5, 12.4].map((u) => win(CARS[0].x0 + u, CARS[0].x0 + u + 1.6));
    return { right: [...w, [DOORS[0][0], DOORS[0][1], FY, DOOR_H]], left: [...w, win(CARS[0].x0 + 16.9, CARS[0].x0 + 18.1)] };
  })(),
  (() => {
    const c = [0, 1, 2, 3, 4, 5].map((i) => CARS[1].x0 + 2.5 + i * 1.95);
    const w = c.map((x) => win(x - 0.75, x + 0.75));
    return { right: [...w, win(CARS[1].x0 + 14.2, CARS[1].x0 + 15.6), win(CARS[1].x0 + 16.2, CARS[1].x0 + 17.6)], left: [...w, win(CARS[1].x0 + 15.2, CARS[1].x0 + 16.4, 2.45, HEAD)] };
  })(),
  {
    right: [...[2.2, 4.4, 6.6, 8.8, 11.0, 13.2].map((u) => win(CARS[2].x0 + u, CARS[2].x0 + u + 1.6)), [DOORS[1][0], DOORS[1][1], FY, DOOR_H]],
    left: [3.5, 7.1, 10.7, 14.3].map((u) => win(CARS[2].x0 + u - 1.25, CARS[2].x0 + u + 1.25)),
  },
];
/** the sleeping car: where its compartments' middles are, the wall between them and the corridor, and which door is open */
const BEDS = [3.5, 7.1, 10.7, 14.3].map((u) => CARS[2].x0 + u);
const CORRIDOR = { z: 0.3, x0: CARS[2].x0 + 1.7, x1: CARS[2].x0 + 16.1 };
const OPEN = 2;
/** the dining car: the middles of its table bays, and its galley */
const BAYS = [0, 1, 2, 3, 4, 5].map((i) => CARS[1].x0 + 2.5 + i * 1.95);
const GALLEY = { x0: CARS[1].x0 + 13.4, x1: CARS[1].x0 + 18.2, z: 0.4 };
/** Walls across a car: at x, from z to z, with doorways [z0, z1]; `screen` for the lattice one. */
const ACROSS: { x: number; z0: number; z1: number; doors: [number, number][]; screen?: boolean }[] = [
  { x: CARS[0].x0 + 15.3, z0: -IW, z1: IW, doors: [[-0.52, 0.52]], screen: true },
  { x: CARS[1].x0 + 1.4, z0: -IW, z1: IW, doors: [[-0.42, 0.56]] },
  { x: GALLEY.x0, z0: -IW, z1: IW, doors: [[0.46, 1.3]] },
  { x: GALLEY.x1, z0: -IW, z1: GALLEY.z, doors: [] },
  ...[1.7, 5.3, 8.9, 12.5, 16.1].map((u) => ({ x: CARS[2].x0 + u, z0: -IW, z1: CORRIDOR.z, doors: [] as [number, number][] })),
];
/** What stands in a walker's way inside: [x0, x1, z0, z1]. Groups of seats, the bed, a counter. */
const BLOCKS: [number, number, number, number][] = [
  // the lounge: armchairs down the left under the windows, two more and a table on the right, a bookcase
  [CARS[0].x0 + 3.2, CARS[0].x0 + 13.7, -IW, -0.5],
  [CARS[0].x0 + 4.6, CARS[0].x0 + 8.6, 0.55, IW],
  [CARS[0].x0 + 13.6, CARS[0].x0 + 15.2, 0.75, IW],
  // the dining car: the tables on the left, the tables on the right (one bay short, where the passage turns)
  [BAYS[0] - 0.98, BAYS[5] + 0.98, -IW, -0.42],
  [BAYS[0] - 0.98, BAYS[4] + 0.98, 0.58, IW],
  // the conductor, in his corner of the vestibule
  [CARS[0].x0 + 15.7, CARS[0].x0 + 16.3, -1.2, -0.6],
  // the open compartment: its bed, and the seat at the foot of it
  [BEDS[OPEN] - 1.65, BEDS[OPEN] + 1.65, -IW, -0.55],
];

/** Somebody on their feet where a seat, a table or the bed is (they have just got up from it, or woken
 *  in it): the z of the gangway beside it, where there is room to stand. Null if they are in nothing. */
export function clearOf(x: number, z: number): number | null {
  for (const [xa, xb, za, zb] of BLOCKS) if (x > xa && x < xb && z > za && z < zb) return zb < 0 ? zb + 0.34 : za - 0.34;
  return null;
}

/** Where things are in it that somebody does something at, in its own space. */
export const SPOTS = {
  /** where the conductor stands, and the way he faces (dx, dz) */
  conductor: [CARS[0].x0 + 16.0, FY, -0.9] as V,
  conductorFaces: [0.45, 1] as [number, number],
  /** the bunk: the small of the sleeper's back, and the way their feet point */
  bunk: [BEDS[OPEN] - 0.5, FY + 0.52, -0.95] as V,
  bunkFeet: [1, 0] as [number, number],
  /** the floor beside the bunk: where somebody who wakes in it finds their feet */
  bedside: [BEDS[OPEN], FY, -0.15] as V,
  /** seats: where, the way they look (dx, dz), and how far up */
  seats: [
    { at: [CARS[0].x0 + 7.5, FY + 0.42, -0.86] as V, look: [0.08, -1] as [number, number], pitch: 3 },
    { at: [CARS[0].x0 + 9.4, FY + 0.42, -0.86] as V, look: [0.08, -1] as [number, number], pitch: 3 },
    { at: [BAYS[2] - 0.62, FY + 0.42, -1.0] as V, look: [0.8, -0.7] as [number, number], pitch: 0 },
  ],
  /** the glass of each of the engine's two headlamps, and of the lamp on the tail's rail */
  headlamps: HEADLIGHTS,
  tail: [CARS[0].x0 - 0.1, 2.3, 0] as V,
  /** the middle of each car's windows, for the glow they throw on a platform */
  cars: CARS.map((c) => [(c.xa + c.x1) / 2, 2.5, 0] as V),
};

/** a builder, at a place in the train's own space */
const at = (b: Builder, x = 0, y = 0, z = 0) => b.reset().translate(x, y, z);

function roofOver(k: Batch, xa: number, xb: number, snow = true) {
  const p: [number, number][] = [[HW + 0.04, CY], [1.18, CY + 0.3], [0.62, CY + 0.42], [-0.62, CY + 0.42], [-1.18, CY + 0.3], [-HW - 0.04, CY]];
  for (let i = 0; i < p.length - 1; i++) {
    const [[za, ya], [zb, yb]] = [p[i], p[i + 1]];
    const white = snow && i >= 1 && i <= 3;
    at(k.on(white ? 'snow' : 'panel')).quad([xa, ya, za], [xb, ya, za], [xb, yb, zb], [xa, yb, zb], [0, 0, (xb - xa) / 2, 0.5], white ? SNOW : ROOF);
  }
  // its two ends, filled in
  for (const [x, s] of [[xa, -1], [xb, 1]]) {
    for (let i = 1; i < p.length - 2; i++) {
      const pts: V[] = [[x, p[0][1], p[0][0]], [x, p[i][1], p[i][0]], [x, p[i + 1][1], p[i + 1][0]]];
      if (s < 0) at(k.on('panel')).tri(pts[0], pts[1], pts[2], [0, 0], [1, 0], [1, 1], ROOF);
      else at(k.on('panel')).tri(pts[0], pts[2], pts[1], [0, 0], [1, 1], [1, 0], ROOF);
    }
    at(k.on('panel')).tri([x, p[0][1], p[0][0]], s < 0 ? [x, p[4][1], p[4][0]] : [x, p[5][1], p[5][0]], s < 0 ? [x, p[5][1], p[5][0]] : [x, p[4][1], p[4][0]], [0, 0], [1, 0], [1, 1], ROOF);
  }
}

function underframe(k: Batch, xa: number, xb: number) {
  const len = xb - xa;
  runningGear(k, xa, xb);
  at(k.on('panel'), (xa + xb) / 2, 0.62, 0).box(len - 0.3, 0.42, 2.6, UNDER, [0.16, 0.16, 0.2]);
  for (const bx of bogies(xa, xb)) {
    at(k.on('panel'), bx, 0.2, 0).box(3.0, 0.44, 2.1, UNDER, [0.14, 0.14, 0.17]);
    for (const wx of AXLES) for (const wz of [-0.72, 0.72]) at(k.on('panel'), bx + wx, 0.43, wz - 0.06).rotateX(Math.PI / 2).prism(0.43, 0.43, 0.12, 10, { color: [0.2, 0.2, 0.24], capTop: true, capBottom: true });
  }
}

/** The train as it is seen from anywhere: the engine, the three cars' bodies, roofs and wheels, their
 *  walls inside and out, floors, ceilings and the lamps in them. (What is in the cars is furnishTrain's.) */
export function buildTrain(k: Batch) {
  const outF: Face = { b: k.on('enamel'), c: [0.87, 0.84, 0.73], top: CREAM, uv: 0.5 };
  const innF: Face = { b: k.on('lacquer'), c: WOOD_A, top: WOOD_B, uv: 1.1 };
  const lamp = (x: number, z: number, range = 5.2) => {
    at(k.on('paper'), x, CY - 0.14, z).box(0.36, 0.13, 0.36, [1, 1, 1]);
    at(k.on('panel'), x, CY - 0.02, z).box(0.42, 0.02, 0.42, BRASS);
    k.lights.push({ pos: [x, CY - 0.34, z], color: LAMP, range });
  };
  CARS.forEach((c, i) => {
    const { right, left } = SIDES[i];
    const flip = (hs: Holes): Holes => hs.map(([a, b, y0, y1]) => [-b, -a, y0, y1]);
    const sides: [(b: Builder) => Builder, number, number, Holes][] = [
      [(b) => at(b, 0, 0, HW - 0.05), c.xa, c.x1, right],
      [(b) => at(b, 0, 0, -HW + 0.05).rotateY(Math.PI), -c.x1, -c.xa, flip(left)],
    ];
    for (const [place, a, b, holes] of sides) {
      wall(place, a, b, 1.0, CY, 0.1, holes, outF, innF);
      for (const [ha, hb, hy0, hy1] of holes) {
        if (hy0 < SILL - 0.1) continue;
        windowFrame(place, k, ha, hb, hy0, hy1);
        place(k.on('glass')).quad([ha, hy0, 0], [hb, hy0, 0], [hb, hy1, 0], [ha, hy1, 0], [0, 0, 1, 1], [0.25, 0.32, 0.46]);
      }
      // the gold line under the windows, a thinner one over them, and what the car is. (A line is
      // painted on the wall: it stops at any opening it comes to, a doorway or a window, and takes up
      // again beyond it. The door's own leaf carries the piece between: see buildDoor.)
      const line = (y: number, h: number, color: RGB = GOLD) => {
        let x = a;
        for (const [ha, hb] of holes.filter((o) => o[2] < y + h && o[3] > y).sort((p, q) => p[0] - q[0])) {
          if (ha - x > 0.01) place(k.on('mark')).translate((x + ha) / 2, y, 0.053).box(ha - x, h, 0.004, color);
          x = Math.max(x, hb);
        }
        if (b - x > 0.01) place(k.on('mark')).translate((x + b) / 2, y, 0.053).box(b - x, h, 0.004, color);
      };
      line(1.0, 0.765, BLUE_B);
      line(1.765, 0.067, OCHRE);
      line(HEAD + 0.184, 0.126, BLUE_B);
      place(k.on('panel')).translate((a + b) / 2, CY - 0.054, 0.083).box(b - a, 0.056, 0.088, IRON, STEEL);
      for (const x of [a + 0.12, b - 0.12]) place(k.on('panel')).translate(x, 1.09, 0.066).box(0.064, 2.48, 0.046, ROOF);
      write(place(k.on('text')).translate((a + b) / 2, 1.42, 0.062), ['LOUNGE', 'DINING', 'SLEEPING'][i], 0.15, GOLD);
      // (and the end of the wall itself at each corner of the car, which would otherwise stand open)
      for (const [x, s] of [[a, -1], [b, 1]]) {
        const q: V[] = [[x, 1.0, s * 0.05], [x, 1.0, -s * 0.05], [x, CY, -s * 0.05], [x, CY, s * 0.05]];
        place(k.on('panel')).quad(q[0], q[1], q[2], q[3], [0, 0, 0.1, 1.3], BLUE_A, BLUE_A, BLUE_B, BLUE_B);
      }
    }
    // its ends, with the way through to the next car (the sleeping car's far end is the engine: shut)
    const way: Holes = [[-0.5, 0.5, FY, DOOR_H]];
    const tail: Holes = i === 0 ? [...way, win(-1.2, -0.68), win(0.68, 1.2)] : way;
    wall((b) => at(b, c.xa + 0.05, 0, 0).rotateY(-Math.PI / 2), -IW, IW, 1.0, CY, 0.1, tail, outF, innF);
    if (i === 0) for (const [ha, hb] of [[-1.2, -0.68], [0.68, 1.2]]) at(k.on('glass'), c.xa + 0.05, 0, 0).rotateY(-Math.PI / 2).quad([ha, SILL, 0], [hb, SILL, 0], [hb, HEAD, 0], [ha, HEAD, 0], [0, 0, 1, 1], [0.25, 0.32, 0.46]);
    wall((b) => at(b, c.x1 - 0.05, 0, 0).rotateY(Math.PI / 2), -IW, IW, 1.0, CY, 0.1, i === 2 ? [] : way, outF, innF);
    // floor (carpet, or boards in the dining car), ceiling, the roof and what it runs on
    const floor = i === 1 ? k.on('wood') : k.on('cloth');
    // (in strips, so that each lamp's light has corners to fall on)
    const strips = Math.round((c.x1 - c.xa) / 1.3);
    for (let n = 0; n < strips; n++) {
      const [xa, xb] = [c.xa + ((c.x1 - c.xa) * n) / strips, c.xa + ((c.x1 - c.xa) * (n + 1)) / strips];
      for (const [za, zb] of [[-IW, 0], [0, IW]]) {
        at(floor).quad([xa, FY, zb], [xb, FY, zb], [xb, FY, za], [xa, FY, za], i === 1 ? [xa / 1.2, za, xb / 1.2, zb] : [xa * 2, za * 2, xb * 2, zb * 2], i === 1 ? [1.0, 0.8, 0.62] : CARPET);
        at(k.on('panel')).quad([xa, CY, za], [xb, CY, za], [xb, CY, zb], [xa, CY, zb], [xa / 2, za / 2, xb / 2, zb / 2], CREAM);
      }
    }
    for (let x = c.xa + 1.2; x < c.x1; x += 2.45) at(k.on('lacquer'), x, CY - 0.07, 0).box(0.08, 0.07, IW * 2, WOOD_A);
    roofOver(k, c.x0, c.x1);
    for (let x = c.xa + 2.39; x < c.x1 - 1.31; x += 4.96) {
      at(k.on('enamel'), x, CY + 0.38, 0).box(0.85, 0.2, 1.07, ROOF);
      at(k.on('snow'), x, CY + 0.58, 0).box(0.93, 0.074, 1.17, SNOW);
    }
    // the gangway to the next: a plate to walk on, and a dark bellows round it
    if (i < 2) {
      const [ga, gb] = [c.x1, CARS[i + 1].x0];
      at(k.on('panel')).quad([ga, FY, 0.6], [gb, FY, 0.6], [gb, FY, -0.6], [ga, FY, -0.6], [0, 0, 1, 1], [0.3, 0.3, 0.34]);
      for (const s of [-1, 1]) at(k.on('cloth'), (ga + gb) / 2, FY - 0.1, s * 0.66).box(gb - ga, 2.3, 0.1, [0.12, 0.12, 0.14]);
      at(k.on('cloth'), (ga + gb) / 2, DOOR_H + 0.06, 0).box(gb - ga, 0.1, 1.42, [0.12, 0.12, 0.14]);
    }
  });
  DOORS.forEach(([a, b], i) => entrance(k, a, b, i));

  // the walls across the cars; the screen in the lounge is lattice and paper
  for (const w of ACROSS) {
    const holes: Holes = w.doors.map(([a, b]) => [a, b, FY, DOOR_H]);
    const f: Face = w.screen ? { b: k.on('paper'), c: [1, 1, 1], uv: 2 } : innF;
    wall((b) => at(b, w.x, 0, 0).rotateY(-Math.PI / 2), w.z0, w.z1, FY, CY, 0.07, holes, f, f);
  }
  // the sleeping car's corridor wall: a doorway to each compartment
  {
    const holes: Holes = BEDS.map((x) => [x - 0.45, x + 0.45, FY, DOOR_H]);
    wall((b) => at(b, 0, 0, CORRIDOR.z), CORRIDOR.x0, CORRIDOR.x1, FY, CY, 0.07, holes, innF, innF);
    BEDS.forEach((x, n) => {
      // (a paper door: shut and lit from inside where somebody has the compartment, slid back on the open one)
      const shut = n !== OPEN;
      at(k.on('paper'), shut ? x : x + 0.86, FY, CORRIDOR.z + (shut ? 0 : 0.06)).box(0.9, DOOR_H - FY, 0.03, [1, 1, 1]);
      write(at(k.on('text'), x - 0.62, FY + 1.7, CORRIDOR.z + 0.04), String(n + 1), 0.12, GOLD);
      if (shut) {
        // (and the blind is down at its window)
        at(k.on('paper'), x, SILL, -HW + 0.13).box(2.5, HEAD - SILL, 0.02, [0.8, 0.8, 0.8]);
        // (what comes through the paper into the corridor: its light is at the door it comes through)
        k.lights.push({ pos: [x, FY + 1.25, CORRIDOR.z + 0.22], color: [0.3, 0.22, 0.12], range: 2.4 });
      }
    });
  }
  // the galley's wall along the passage, with its hatch
  wall((b) => at(b, 0, 0, GALLEY.z), GALLEY.x0, GALLEY.x1, FY, CY, 0.07, [[GALLEY.x0 + 1.3, GALLEY.x0 + 3.3, FY + 1.0, FY + 1.85]], innF, innF);
  // Luggage racks above the windows, with grab rails and folded brackets.
  for (const c of CARS) for (const s of [-1, 1]) {
    const start = c.xa + 0.61;
    const end = c.x1 - 0.51;
    const m = (start + end) / 2;
    for (const z of [IW - 0.33, IW - 0.13]) {
      at(k.on('panel'), m, CY - 0.31, s * z).box(end - start, 0.039, 0.047, [0.5, 0.5, 0.49]);
    }
    for (let x = start + 0.1; x <= end; x += 1.62) {
      at(k.on('panel'), x, CY - 0.35, s * (IW - 0.21)).box(0.034, 0.042, 0.41, BRASS);
      at(k.on('panel'), x, CY - 0.35, s * (IW - 0.37)).box(0.034, 0.34, 0.036, BRASS);
    }
  }
  // lamps down every car: paper boxes on the ceiling
  for (let x = CARS[0].x0 + 3.6; x < CARS[0].x1; x += 2.45) lamp(x, 0);
  for (const x of BAYS) lamp(x + 0.98, 0.07, 4.6);
  lamp(GALLEY.x0 + 2.3, 0.9, 4);
  lamp(GALLEY.x0 + 2.3, -0.5, 4);
  lamp(CARS[1].x0 + 0.7, 0, 3.5);
  lamp(CARS[1].x1 - 0.7, 0, 3.5);
  for (let x = CARS[2].x0 + 0.9; x < CARS[2].x1; x += 2.45) lamp(x, x > CORRIDOR.x0 && x < CORRIDOR.x1 ? 0.84 : 0, 4.4);
  lamp(BEDS[OPEN] + 0.9, -0.6, 3.2);

  /* ---- the open platform at the tail ---- */
  {
    const c = CARS[0];
    // (Its boards are a slab of their own, out to its edge, and the frame they lie on is under them:
    // two faces at one height flicker against each other from every step along the platform.)
    at(k.on('wood'), (c.x0 + c.xa) / 2, FY - 0.04, 0).box(c.xa - c.x0, 0.04, HW * 2, [0.9, 0.74, 0.6], [0.9, 0.74, 0.6], 0.8);
    at(k.on('panel'), (c.x0 + c.xa) / 2, FY - 0.18, 0).box(c.xa - c.x0, 0.14, HW * 2, UNDER);
    // the rail: brass along the top, iron under it, round three sides (the platform's side has a chain across)
    const rail = (xa: number, za: number, xb: number, zb: number) => {
      const len = Math.hypot(xb - xa, zb - za);
      const turn = -Math.atan2(zb - za, xb - xa);
      at(k.on('panel'), (xa + xb) / 2, FY + 1.0, (za + zb) / 2).rotateY(turn).box(len, 0.05, 0.05, BRASS);
      at(k.on('panel'), (xa + xb) / 2, FY + 0.5, (za + zb) / 2).rotateY(turn).box(len, 0.03, 0.03, IRON);
      for (let d = 0; d <= len + 0.01; d += len / Math.max(1, Math.round(len / 0.55))) at(k.on('panel'), xa + ((xb - xa) * d) / len, FY, za + ((zb - za) * d) / len).box(0.035, 1.0, 0.035, IRON);
    };
    rail(c.x0 + 0.06, -HW + 0.06, c.x0 + 0.06, HW - 0.06);
    rail(c.x0 + 0.06, -HW + 0.06, c.xa, -HW + 0.06);
    rail(c.x0 + 0.06, HW - 0.06, c.x0 + 0.5, HW - 0.06);
    rail(c.xa - 0.5, HW - 0.06, c.xa, HW - 0.06);
    // posts up to the roof at its corners, a lamp under the roof, the tail lamp, and the train's name
    for (const s of [-1, 1]) at(k.on('panel'), c.x0 + 0.08, FY, s * (HW - 0.08)).box(0.06, CY - FY, 0.06, BRASS);
    at(k.on('panel')).quad([c.x0, CY, -IW], [c.xa, CY, -IW], [c.xa, CY, IW], [c.x0, CY, IW], [0, 0, 1, 1], CREAM);
    pendant(k, (b) => at(b, c.x0 + 1.1, CY, 0), 0.18, [0.2, 0.34, 0.3], [2.0, 1.5, 0.9], 0.2);
    k.lights.push({ pos: [c.x0 + 1.1, CY - 0.5, 0], color: [0.8, 0.58, 0.34], range: 4.4 });
    // (the tail lamp: an iron case stood on the middle of the rail, its red glass to the rear, and what it throws back on the rail)
    at(k.on('panel'), c.x0 + 0.05, FY + 1.05, 0).box(0.18, 0.26, 0.2, IRON, [0.4, 0.42, 0.5]);
    at(k.on('glow'), c.x0 - 0.04, 2.3, 0).rotateZ(Math.PI / 2).prism(0.085, 0.085, 0.03, 8, { color: [2.2, 0.25, 0.15], capTop: true });
    k.lights.push({ pos: [c.x0 - 0.25, 2.3, 0], color: [0.55, 0.07, 0.04], range: 1.7 });
    at(k.on('panel'), c.x0 + 0.03, FY + 0.32, 0).box(0.04, 0.34, 1.5, BLUE_A);
    write(at(k.on('text'), c.x0 + 0.005, FY + 0.42, 0).rotateY(-Math.PI / 2), 'NIGHT SLEEPER', 0.13, GOLD);
  }

  /* ---- the engine ---- */
  buildDiesel(k, ENGINE.x0);
  roofOver(k, ENGINE.x0, SNOUT, false);
  for (const car of FRAMES) underframe(k, car.x0, car.x1);
}

/** The runner sits above the glass. The rail bolted to the body is on the
 *  closing side so the leaf never has to travel through it. */
function entrance(k: Batch, a: number, b: number, index: number) {
  const dir = OPEN_TO[index], m = (a + b) / 2, w = b - a;
  const p = k.on('panel');
  at(p, m + dir * 0.575, DOOR_H + 0.012, TRACK_Z).box(w + 1.36, 0.093, 0.147, IRON, ROOF);
  at(p, m + dir * 0.575, DOOR_H + 0.094, TRACK_Z).box(w + 1.39, 0.021, 0.183, STEEL);
  for (const x of [a, b]) {
    at(p, x, FY, HW - 0.048).box(0.049, DOOR_H - FY, 0.135, UNDER);
    at(p, x, FY, IW - 0.025).box(0.067, DOOR_H - FY, 0.068, WOOD_A, WOOD_B);
    at(p, x, FY + 0.38, IW - 0.105).prism(0.019, 0.019, 1.04, 6, { color: BRASS });
    for (const y of [0.36, 1.4]) at(p, x, FY + y, IW - 0.081).box(0.057, 0.042, 0.084, IRON, STEEL);
  }
  at(p, m, DOOR_H - 0.016, HW - 0.068).box(w, 0.067, 0.155, UNDER);
  at(p, m, FY - 0.078, HW - 0.026).box(w + 0.09, 0.081, 0.322, IRON, STEEL);
  for (let n = 0; n < 4; n++) at(p, m, FY + 0.003, HW - 0.154 + n * 0.074).box(w - 0.03, 0.008, 0.028, UNDER);
  at(p, m, FY - 0.026, HW + 0.115).box(w + 0.08, 0.036, 0.042, OCHRE, GOLD);
  const post = m - dir * (w / 2 + 0.106);
  at(p, post, FY + 0.358, HW + 0.097).prism(0.021, 0.021, 1.236, 7, { color: STEEL, colorTop: CREAM });
  for (const y of [0.34, 1.56]) {
    at(p, post, FY + y - 0.02, HW + 0.012).box(0.085, 0.092, 0.032, IRON);
    at(p, post, FY + y, HW + 0.066).box(0.044, 0.046, 0.113, STEEL);
  }
  const plaque = post - dir * 0.29;
  at(p, plaque, FY + 1.337, HW + 0.016).box(0.285, 0.297, 0.041, BRASS);
  at(p, plaque, FY + 1.355, HW + 0.042).box(0.248, 0.262, 0.022, BLUE_A);
  write(at(k.on('text'), plaque, FY + 1.407, HW + 0.057), String(1 + index * 2), 0.158, CREAM);
  // A hood keeps snow off the boarding light.
  at(p, m, DOOR_H + 0.172, HW + 0.053).box(0.494, 0.137, 0.136, IRON);
  at(p, m, DOOR_H + 0.292, HW + 0.089).box(0.542, 0.032, 0.216, STEEL);
  at(k.on('glow'), m, DOOR_H + 0.158, HW + 0.083).box(0.412, 0.079, 0.122, [1.5, 1.2, 0.86]);
  k.lights.push({ pos: [m, DOOR_H - 0.05, HW + 0.47], color: [1.53, 1.21, 0.88], range: 2.67 });
}

/** A glazed door with a rubber edge and a handle on its leading stile. */
export function buildDoor(k: Batch, index: number) {
  const w = DOORS[index][1] - DOORS[index][0] + 0.06;
  const h = DOOR_H - FY, p = k.on('panel');
  const inner = w - 0.36, h0 = 0.86, h1 = 1.875;
  at(p).box(w, 1.765 - FY, 0.046, BLUE_A, BLUE_B);
  at(p, 0, 1.765 - FY).box(w, h0 - (1.765 - FY), 0.046, CREAM);
  at(p, 0, h1).box(w, h - h1, 0.046, CREAM);
  for (const s of [-1, 1]) {
    at(p, s * (w / 2 - 0.09), h0).box(0.18, h1 - h0, 0.046, CREAM);
    at(p, s * (w / 2 - 0.019), 0).box(0.042, h, 0.053, UNDER);
    at(p, s * (inner / 2), h0 - 0.027).box(0.049, h1 - h0 + 0.056, 0.057, IRON);
  }
  for (const y of [h0, h1]) at(p, 0, y - 0.027).box(inner, 0.054, 0.057, IRON);
  at(p).box(w, 0.076, 0.051, IRON, STEEL);
  at(k.on('glass')).quad([-inner / 2, h0, 0], [inner / 2, h0, 0], [inner / 2, h1, 0], [-inner / 2, h1, 0], [0, 0, 1, 1], [0.25, 0.32, 0.46]);
  at(k.on('mark'), 0, 1.765 - FY, 0.025).box(w - 0.076, 0.067, 0.004, OCHRE);
  const x = -OPEN_TO[index] * (w / 2 - 0.109);
  at(p, x, 0.983, 0.036).box(0.086, 0.334, 0.034, IRON);
  for (const y of [1.002, 1.256]) at(p, x, y, 0.072).box(0.032, 0.04, 0.072, STEEL);
  at(p, x, 1.002, 0.096).box(0.038, 0.293, 0.037, BRASS);
}

/** Everything in the cars. */
export function furnishTrain(k: Batch) {
  const cloth = k.on('cloth');
  const lac = k.on('lacquer');
  /** an armchair: where its seat's middle is, and the way it faces (a turn about Y; 0 faces +z) */
  const chair = (x: number, z: number, turn: number) => {
    const p = (b: Builder) => at(b, x, FY, z).rotateY(turn);
    p(lac).translate(0, 0.05, 0).prism(0.2, 0.26, 0.14, 8, { color: WOOD_A });
    p(cloth).translate(0, 0.19, 0.02).box(0.62, 0.25, 0.6, GREEN_A, GREEN_B);
    p(cloth).translate(0, 0.44, -0.26).rotateX(-0.16).box(0.62, 0.62, 0.14, GREEN_A, GREEN_B);
    for (const s of [-1, 1]) p(cloth).translate(s * 0.34, 0.19, 0).box(0.1, 0.44, 0.58, GREEN_A, GREEN_B);
    p(k.on('panel')).translate(0, 0.98, -0.3).box(0.4, 0.14, 0.02, [1.1, 1.05, 0.92]);
  };
  /** a small lamp on a table: a brass stem and a shade of paper, lit */
  const tableLamp = (x: number, y: number, z: number) => {
    at(k.on('panel'), x, y, z).prism(0.05, 0.02, 0.04, 6, { color: BRASS });
    at(k.on('panel'), x, y + 0.04, z).box(0.014, 0.2, 0.014, BRASS);
    at(k.on('glow'), x, y + 0.2, z).prism(0.1, 0.06, 0.13, 6, { color: [1.0, 0.77, 0.51], colorTop: [1.08, 0.93, 0.73] });
    k.lights.push({ pos: [x, y + 0.22, z], color: [0.5, 0.34, 0.18], range: 1.7 });
  };
  /** The train's curtains are hooked up for the night. The two pleats
   *  narrow at the tie and fall loose again just above the windowsill. */
  const curtains = (a: number, b: number, side: number) => {
    const rail = k.on('panel');
    const m = (a + b) / 2;
    const z = side * (IW - 0.054);
    at(rail, m, HEAD + 0.06, z).box(b - a + 0.1, 0.023, 0.024, BRASS);
    at(lac, m, SILL - 0.057, z).box(b - a + 0.116, 0.059, 0.164, WOOD_A, WOOD_B);
    at(rail, m, SILL - 0.028, z - side * 0.084).box(b - a + 0.106, 0.016, 0.015, BRASS);
    for (const [edge, d] of [[a, 1], [b, -1]]) {
      const c = at(cloth, edge - 0.055 * d, SILL, z);
      // The fold faces the aisle. From the platform only the turned
      // edge of the cloth and its lining show behind the glass.
      const point = (i: number, height: number, width: number): V => [d * width * i / 4, height, -side * (i % 2 === 0 ? 0 : 0.044)];
      const back = (u: number, y: number, w: number): V => [d * w * u, y, side * 0.009];
      const reverse = side * d > 0;
      for (const [y0, x0, y1, x1] of [[0.021, 0.246, 0.5, 0.113], [0.5, 0.113, HEAD - SILL + 0.071, 0.337]]) {
        for (let j = 0; j < 4; j++) {
          const l = reverse ? j + 1 : j, r = reverse ? j : j + 1;
          const tone: RGB = j % 2 === 0 ? [0.38, 0.51, 0.56] : GREEN_A;
          c.quad(point(l, y0, x0), point(r, y0, x0), point(r, y1, x1), point(l, y1, x1), [0, y0, 0.11, y1], tone);
        }
        const u = reverse ? 0 : 1;
        c.quad(back(u, y0, x0), back(1 - u, y0, x0), back(1 - u, y1, x1), back(u, y1, x1), [0, y0, 0.22, y1], GREEN_B);
      }
      at(rail, edge, SILL + 0.472, z - side * 0.017).box(0.132, 0.056, 0.076, BRASS, GOLD);
    }
  };
  SIDES.forEach((s, i) => {
    for (const [a, b, y0] of s.right) if (y0 >= SILL - 0.01) curtains(a, b, 1);
    for (const [a, b, y0] of s.left) if (y0 >= SILL - 0.01 && !(i === 2 && Math.abs((a + b) / 2 - BEDS[OPEN]) > 1)) curtains(a, b, -1);
  });

  const trim = k.on('panel');
  CARS.forEach((car, i) => {
    for (let x = car.xa + 2.39; x < car.x1 - 1.31; x += 4.96) {
      for (const dir of [-1, 1]) {
        // Snow on the cowl, slats open at the two ends.
        const grille = at(trim, x + dir * 0.428, CY + 0.427, 0).rotateY(dir * Math.PI / 2);
        grille.quad([-0.47, 0, 0], [0.47, 0, 0], [0.47, 0.144, 0], [-0.47, 0.144, 0], undefined, UNDER);
        for (const y of [0.038, 0.092]) grille.quad([-0.46, y, 0.033], [0.46, y, 0.033], [0.46, y + 0.029, 0], [-0.46, y + 0.029, 0], undefined, STEEL);
      }
    }
    // A low heater opposite each outside door.
    if (i === 1) return;
    const x = car.x1 - 1.58;
    at(trim, x, FY + 0.09, -IW + 0.05).box(1.36, 0.39, 0.103, IRON, STEEL);
    for (const h of [0.2, 0.258, 0.316, 0.374]) at(trim, x, FY + h, -IW + 0.106).box(1.19, 0.022, 0.023, UNDER);
    at(trim, x, FY + 0.48, -IW + 0.056).box(1.412, 0.047, 0.135, WOOD_A, WOOD_B);
    for (const s of [-1, 1]) at(trim, x + s * 0.58, FY, -IW + 0.05).box(0.06, 0.09, 0.05, IRON);
  });

  /* ---- car 1: the lounge ---- */
  {
    const x0 = CARS[0].x0;
    // (each armchair at the middle of a window, turned to it)
    for (const u of [3.7, 7.5, 9.4, 13.2]) chair(x0 + u, -0.86, Math.PI - 0.12);
    for (const u of [5.6, 11.3]) {
      at(lac, x0 + u, FY, -1.0).prism(0.05, 0.05, 0.5, 6, { color: WOOD_A });
      at(lac, x0 + u, FY + 0.5, -1.0).prism(0.27, 0.27, 0.035, 10, { color: WOOD_B, capTop: true });
      tableLamp(x0 + u, FY + 0.535, -1.06);
    }
    chair(x0 + 5.2, 0.92, 0.5);
    chair(x0 + 8.0, 0.92, -0.5);
    at(lac, x0 + 6.6, FY, 0.98).prism(0.05, 0.05, 0.5, 6, { color: WOOD_A });
    at(lac, x0 + 6.6, FY + 0.5, 0.98).prism(0.3, 0.3, 0.035, 10, { color: WOOD_B, capTop: true });
    // (a pot of tea on it, and two cups)
    at(k.on('panel'), x0 + 6.6, FY + 0.535, 0.98).prism(0.07, 0.05, 0.1, 6, { color: [0.3, 0.32, 0.4], capTop: true });
    for (const d of [-0.16, 0.16]) at(k.on('panel'), x0 + 6.6 + d, FY + 0.535, 0.9).prism(0.03, 0.035, 0.05, 6, { color: CREAM, capTop: true });
    // a bookcase by the screen, with a clock on it
    at(lac, x0 + 14.4, FY, 1.05).box(1.5, 1.3, 0.5, WOOD_A, WOOD_B, 1.1);
    for (let n = 0; n < 9; n++) at(cloth, x0 + 13.8 + n * 0.14, FY + 0.72 + (n % 2) * 0.01, 0.8).box(0.1, 0.3 + (n % 3) * 0.04, 0.02, [[0.6, 0.2, 0.18], [0.2, 0.3, 0.5], [0.6, 0.5, 0.25]][n % 3] as RGB);
    at(k.on('panel'), x0 + 14.4, FY + 1.3, 1.05).prism(0.13, 0.13, 0.22, 8, { color: BRASS, capTop: true });
    // a runner down the middle of the carpet
    at(k.on('mark')).quad([x0 + 2.5, FY + 0.006, 0.3], [x0 + 15.1, FY + 0.006, 0.3], [x0 + 15.1, FY + 0.006, -0.3], [x0 + 2.5, FY + 0.006, -0.3], [0, 0, 12, 1], [0.39, 0.29, 0.24]);
    // the vestibule: the car's number
    write(at(k.on('text'), x0 + 18.7, FY + 1.6, IW - 0.01).rotateY(Math.PI), 'CAR 1', 0.11, GOLD);
  }

  /* ---- car 2: the dining car ---- */
  {
    const linen: RGB = [0.95, 0.92, 0.84];
    BAYS.forEach((x, i) => {
      for (const side of [-1, 1]) {
        if (side > 0 && i === 5) continue;
        const [za, zb] = side < 0 ? [-IW, -0.42] : [0.58, IW];
        const zm = (za + zb) / 2;
        const wide = zb - za;
        // a table laid with a cloth, a lamp at the window end of it, two places
        at(lac, x, FY, zm).box(0.08, 0.72, 0.08, WOOD_A);
        at(k.on('panel'), x, FY + 0.72, zm).box(0.72, 0.04, wide - 0.06, linen);
        tableLamp(x, FY + 0.76, side * (IW - 0.2));
        for (const d of [-0.2, 0.2]) at(k.on('panel'), x + d, FY + 0.762, zm - side * 0.1).prism(0.1, 0.1, 0.012, 8, { color: [1.3, 1.3, 1.25], capTop: true });
        // seats either side of it, back to back with the next bay's
        for (const d of [-1, 1]) {
          at(cloth, x + d * 0.64, FY, zm).box(0.44, 0.44, wide - 0.08, GREEN_A, GREEN_B);
          at(lac, x + d * 0.93, FY, zm).box(0.09, 1.12, wide - 0.04, WOOD_A, WOOD_B, 1.1);
          at(cloth, x + d * 0.86, FY + 0.46, zm).box(0.06, 0.52, wide - 0.14, GREEN_A, GREEN_B);
        }
      }
    });
    // the galley: a counter under the hatch, shelves of pots behind it with the light on, a kettle steaming
    const g = GALLEY;
    at(lac, g.x0 + 2.3, FY, g.z - 0.3).box(2.4, 1.0, 0.5, WOOD_A, WOOD_B, 1.1);
    at(k.on('glow'), g.x0 + 2.3, FY + 1.0, -IW + 0.08).box(2.6, 1.0, 0.02, [1.3, 0.95, 0.55], [1.6, 1.2, 0.7]);
    for (let n = 0; n < 6; n++) at(k.on('panel'), g.x0 + 1.3 + n * 0.4, FY + 1.2 + (n % 2) * 0.42, -IW + 0.2).prism(0.1, 0.08, 0.16 + (n % 3) * 0.05, 6, { color: [[0.9, 0.5, 0.3], [0.5, 0.56, 0.6], [1.2, 1.1, 0.9]][n % 3] as RGB, capTop: true });
    at(k.on('panel'), g.x0 + 3.0, FY + 1.0, g.z - 0.3).prism(0.11, 0.08, 0.14, 6, { color: [1.2, 0.75, 0.4], capTop: true });
    write(at(k.on('text'), g.x0 + 2.3, FY + 1.95, g.z + 0.045), 'GALLEY', 0.1, GOLD);
    write(at(k.on('text'), CARS[1].x0 + 0.7, FY + 1.6, IW - 0.01).rotateY(Math.PI), 'CAR 2', 0.11, GOLD);
  }

  /* ---- car 3: the sleeping car ---- */
  {
    const x = BEDS[OPEN];
    const wool: RGB = [0.16, 0.22, 0.46];
    // the bed, made: a mattress on a frame of dark wood, a pillow, a blanket folded back with a gold stripe
    at(lac, x - 0.4, FY, -0.95).box(2.1, 0.34, 0.8, WOOD_A, WOOD_B, 1.1);
    at(k.on('panel'), x - 0.4, FY + 0.34, -0.95).box(2.04, 0.16, 0.76, [1.15, 1.12, 1.05]);
    at(k.on('panel'), x - 1.15, FY + 0.5, -0.95).box(0.46, 0.1, 0.56, [1.25, 1.22, 1.15]);
    at(cloth, x + 0.05, FY + 0.5, -0.95).box(1.14, 0.07, 0.78, wool, [0.22, 0.3, 0.6]);
    at(k.on('mark'), x - 0.4, FY + 0.572, -0.95).box(0.08, 0.004, 0.78, GOLD);
    at(lac, x - 1.48, FY, -0.95).box(0.06, 1.0, 0.8, WOOD_A, WOOD_B, 1.1);
    // a reading lamp on the wall over the pillow, a shelf with a book and a cup, slippers, a robe on a hook
    // (its arm comes off the compartment's end wall, over the headboard, to the shade)
    at(k.on('panel'), x - 1.53, FY + 1.2, -1.1).box(0.47, 0.02, 0.02, BRASS);
    at(k.on('glow'), x - 1.3, FY + 1.08, -1.1).prism(0.09, 0.05, 0.12, 6, { color: [1.0, 0.77, 0.51], colorTop: [1.08, 0.93, 0.73] });
    k.lights.push({ pos: [x - 1.3, FY + 1.12, -1.04], color: [0.7, 0.46, 0.23], range: 2.6 });
    at(lac, x + 1.2, FY, -1.0).box(0.8, 0.44, 0.66, WOOD_A, WOOD_B, 1.1);
    at(cloth, x + 1.2, FY + 0.44, -1.0).box(0.76, 0.06, 0.62, GREEN_A, GREEN_B);
    at(lac, x + 1.2, SILL - 0.08, -IW + 0.14).box(0.9, 0.03, 0.26, WOOD_B);
    at(cloth, x + 1.0, SILL - 0.05, -IW + 0.14).rotateY(0.3).box(0.2, 0.035, 0.14, [0.6, 0.2, 0.18]);
    at(k.on('panel'), x + 1.42, SILL - 0.05, -IW + 0.14).prism(0.035, 0.04, 0.06, 6, { color: CREAM, capTop: true });
    for (const d of [0, 0.14]) at(cloth, x - 0.2 + d, FY, -0.4).box(0.1, 0.05, 0.26, [0.7, 0.66, 0.56]);
    at(cloth, x + 1.72, FY + 0.7, -0.3).box(0.04, 1.0, 0.4, [0.62, 0.66, 0.8], [0.8, 0.84, 1.0]);
    // in the corridor: a strip of carpet, the car's number; the engine's door
    at(k.on('mark')).quad([CORRIDOR.x0, FY + 0.006, 1.1], [CORRIDOR.x1, FY + 0.006, 1.1], [CORRIDOR.x1, FY + 0.006, 0.55], [CORRIDOR.x0, FY + 0.006, 0.55], [0, 0, 12, 1], [0.39, 0.29, 0.24]);
    write(at(k.on('text'), CARS[2].x0 + 0.8, FY + 1.6, IW - 0.01).rotateY(Math.PI), 'CAR 3', 0.11, GOLD);
    at(lac, CARS[2].x1 - 0.12, FY, 0).box(0.04, 2.0, 0.9, WOOD_A, WOOD_B, 1.1);
    write(at(k.on('text'), CARS[2].x1 - 0.15, FY + 1.5, 0).rotateY(-Math.PI / 2), 'CREW', 0.1, GOLD);
  }
}

// The doors and the chain over the rear steps move separately. Rail
// carries their collision on a second, detachable deck.
export function solidTrain(k: Batch) {
  const col = k.col;
  const fence = () => k.fence.reset();
  CARS.forEach((c, i) => {
    at(col).quad([c.x0, FY, IW], [c.x1, FY, IW], [c.x1, FY, -IW], [c.x0, FY, -IW]);
    if (i < 2) at(col).quad([c.x1, FY, 0.6], [CARS[i + 1].x0, FY, 0.6], [CARS[i + 1].x0, FY, -0.6], [c.x1, FY, -0.6]);
    if (i < 2) for (const s of [-1, 1]) fence().translate((c.x1 + CARS[i + 1].x0) / 2, FY, s * 0.68).box(CARS[i + 1].x0 - c.x1 + 0.2, 2.3, 0.12);
    // the side walls (the platform's side has the doors in it), the two ends
    const doors: Holes = SIDES[i].right.filter((h) => h[2] < SILL - 0.1);
    wallSolid(() => fence().translate(0, 0, HW - 0.05), c.xa, c.x1, FY, 0.14, doors);
    wallSolid(() => fence().translate(0, 0, -HW + 0.05), c.xa, c.x1, FY, 0.14, []);
    const way: Holes = [[-0.5, 0.5, FY, DOOR_H]];
    wallSolid(() => fence().translate(c.xa + 0.05, 0, 0).rotateY(-Math.PI / 2), -IW, IW, FY, 0.14, way);
    wallSolid(() => fence().translate(c.x1 - 0.05, 0, 0).rotateY(Math.PI / 2), -IW, IW, FY, 0.14, i === 2 ? [] : way);
  });
  // (a plate out over the gap at each open door, so that nobody steps into it)
  for (const [a, b] of DOORS) at(col).quad([a, FY, HW + 0.2], [b, FY, HW + 0.2], [b, FY, IW], [a, FY, IW]);
  for (const w of ACROSS) wallSolid(() => fence().translate(w.x, 0, 0).rotateY(-Math.PI / 2), w.z0, w.z1, FY, 0.1, w.doors.map(([a, b]) => [a, b, FY, DOOR_H]));
  wallSolid(() => fence().translate(0, 0, CORRIDOR.z), CORRIDOR.x0, CORRIDOR.x1, FY, 0.1, [[BEDS[OPEN] - 0.45, BEDS[OPEN] + 0.45, FY, DOOR_H]]);
  wallSolid(() => fence().translate(0, 0, GALLEY.z), GALLEY.x0, GALLEY.x1, FY, 0.1, []);
  for (const [xa, xb, za, zb] of BLOCKS) fence().translate((xa + xb) / 2, FY, (za + zb) / 2).box(xb - xa, 1.5, zb - za);
  // the rail round the tail: low enough to get over, for anybody who must
  const c = CARS[0];
  const rail = (xa: number, xb: number, za: number, zb: number) => fence().translate((xa + xb) / 2, FY, (za + zb) / 2).box(Math.max(0.08, xb - xa), 1.05, Math.max(0.08, zb - za));
  rail(c.x0, c.x0 + 0.08, -HW, HW);
  rail(c.x0, c.xa, -HW, -HW + 0.08);
  rail(c.x0, c.x0 + 0.5, HW - 0.08, HW);
  rail(c.xa - 0.5, c.xa, HW - 0.08, HW);
  at(col).quad([c.x0 + 0.5, FY, HW + 0.2], [c.xa - 0.5, FY, HW + 0.2], [c.xa - 0.5, FY, IW], [c.x0 + 0.5, FY, IW]);
  // the engine, and under the cars: nobody walks through those either
  fence().translate((ENGINE.x0 + ENGINE.x1) / 2, 0, 0).box(ENGINE.x1 - ENGINE.x0, 3.6, HW * 2);
  for (const c2 of CARS) fence().translate((c2.x0 + c2.x1) / 2, 0, 0).box(c2.x1 - c2.x0, FY - 0.02, HW * 2 - 0.3);
  // The roofs, for whoever comes down on one: the same shape they are drawn (roofOver), and carried
  // across the gaps between the cars, which nobody running along the top need go down. The engine's
  // goes on down the glass of its cab to the bonnet.
  const over = (xa: number, xb: number) => {
    const p: [number, number][] = [[HW + 0.04, CY], [1.18, CY + 0.3], [0.62, CY + 0.42], [-0.62, CY + 0.42], [-1.18, CY + 0.3], [-HW - 0.04, CY]];
    for (let i = 0; i < p.length - 1; i++) at(col).quad([xa, p[i][1], p[i][0]], [xb, p[i][1], p[i][0]], [xb, p[i + 1][1], p[i + 1][0]], [xa, p[i + 1][1], p[i + 1][0]]);
  };
  CARS.forEach((c2, i) => over(c2.x0 - (i ? 0.3 : 0), c2.x1 + 0.3));
  over(ENGINE.x0 - 0.3, FRONT);
  at(col).quad([FRONT, BROW, HW - 0.2], [0, SLOPE, HW - 0.2], [0, SLOPE, -HW + 0.2], [FRONT, BROW, -HW + 0.2]);
}
