// The yard as its crew has it. A working compound, twenty-eight metres by
// twenty-three, laid out by the people who have to use it. (North is -z, the
// airstrip's side; the road and the tor are to the south.)
//
//   THE WAYS. The road comes in by the gate at the south-west corner and goes
//   on as a compacted way: north up the west side, round behind the mast, to
//   the gate in the back fence and the fuel tank beyond it. A branch turns
//   east across the front, to the mast's door and the hut's. Nothing is stood
//   on a way. The buggy has a bay just inside the gate, nose to the road, and
//   the slabs to the hut's door start beside it: drive in, park, walk over.
//
//   THE MAST stands in the middle, in a cage, with its door to the south:
//   the side both the gate and the hut are on. The hut is east of it. The
//   FEEDERS leave the hut by a plate low on its back wall, hang in a loop,
//   and cross to the mast on a knee-high rack that runs north and then west
//   and goes in through the cage's east side: behind the hut and the mast,
//   out of the way of anybody walking between their doors. The equipment
//   cabinets stand in the angle of that rack, facing the yard.
//
//   POWER is the north-east corner, behind the hut: the generator on its pad,
//   the fuel tank in its bund beyond, a pipe between them. STORES are the
//   north-west corner, along the fence, where a load can be dropped off the
//   way: a spare section of mast, cable drums, the gas bottles in their cage.
//   The DISH is on the west side between the bay and the stores, with its
//   back to the fence and the whole southern sky in front of it. The WEATHER
//   instruments are in the south-east corner, as far from the hut's wall and
//   the mast as the fence allows. The CREW'S CORNER is the hut's south-west
//   corner, by its door: a bench against the wall, the table, somewhere to put
//   a mug down.
//
//   OUT THE BACK a beaten way goes down over the brow to the standing at the
//   top of the airstrip, with a fingerpost at the gate and a lamp on a post
//   every dozen metres.
//
// Everything here is drawn from builders of its own and is solid by way of a
// hull that is never drawn (see Hull): a block for each thing, so that no
// cable or louvre is a wall by itself.
import { Builder, type V3 } from '../../engine/builder';
import type { RGB } from '../../engine/math';
import { HUT, MAST, YARD } from './land';
import { type Builders, CABLE, CAGE, CONDUIT, DARK, DOOR_LAMP, FEEDERS, GALV, PLINTH, RISER, RISER_FROM, run, strut } from './station';

/** What is solid about the yard's furniture: `wall` is what gets in the way, `floor` what can be stood on.
 *  Neither is drawn. */
export interface Hull {
  wall: Builder;
  floor: Builder;
}
export const makeHull = (): Hull => ({ wall: new Builder(), floor: new Builder() });

/** A block of the hull, standing at (x, y0, z): four sides, and (unless it is not to be stood on) a top. */
export function block(h: Hull, x: number, y0: number, z: number, w: number, hgt: number, d: number, yaw = 0, top = true) {
  const a = w / 2, c = d / 2;
  const q = h.wall.reset().translate(x, y0, z).rotateY(yaw);
  q.quad([-a, 0, c], [a, 0, c], [a, hgt, c], [-a, hgt, c]);
  q.quad([a, 0, c], [a, 0, -c], [a, hgt, -c], [a, hgt, c]);
  q.quad([a, 0, -c], [-a, 0, -c], [-a, hgt, -c], [a, hgt, -c]);
  q.quad([-a, 0, -c], [-a, 0, c], [-a, hgt, c], [-a, hgt, -c]);
  if (top) h.floor.reset().translate(x, y0, z).rotateY(yaw).quad([-a, hgt, c], [a, hgt, c], [a, hgt, -c], [-a, hgt, -c]);
}

/* ---- the feeders ---------------------------------------------------------- */

/** The rack the feeders cross on: where it leaves the hut's north wall (x), where it turns west for the
 *  mast (z), how high its rails are above the yard, and half its width. */
export const RACK = { x: HUT.x - HUT.hw + 0.55, turn: RISER.z, y: 0.6, half: RISER.half };

/** The feeders, from the hut to the mast: a plate on the hut's back wall with a boot for each of them, a
 *  loop hanging below it (so that rain runs off the bottom of the loop and not in at the wall), then a
 *  galvanised ladder-rack on short posts, north from the wall and west to the mast, in through the slot in
 *  the cage and up: the mast draws them on from where the cage stops (mastDetail). */
export function feederRack(b: Builders, h: Hull) {
  const wall = HUT.z - HUT.hd;
  const { x: X, turn: T, half } = RACK;
  const Y = YARD + RACK.y;
  // (the cables lie on the rungs)
  const cy = Y + 0.065;
  const p = b.paint;
  // the plate, and a little hood over it
  const py = YARD + 1.2;
  p.reset().translate(X, py - 0.21, wall - 0.015).box(0.78, 0.42, 0.03, GALV, [0.82, 0.85, 0.88]);
  p.reset().translate(X, py + 0.25, wall - 0.09).rotateX(-0.35).box(0.88, 0.025, 0.2, GALV);
  FEEDERS.forEach((off, i) => {
    const conduit = i === FEEDERS.length - 1;
    const x = X - off;
    const gy = py + (i % 2 === 0 ? 0.07 : -0.07);
    b.felt.reset().translate(x, gy, wall - 0.03).rotateX(-Math.PI / 2).prism(0.042, 0.032, 0.07, 6, { color: [0.42, 0.42, 0.44] });
    run(conduit ? p : b.felt, [
      // out of its boot, down into the loop, and up onto the rack
      [x, gy, wall - 0.03], [x, gy, wall - 0.24], [x, gy - 0.3, wall - 0.38], [x, YARD + 0.52, wall - 0.47], [x, YARD + 0.4, wall - 0.62], [x, YARD + 0.44, wall - 0.78], [x, cy, wall - 0.95],
      // north along it, round the corner, west to the mast, and up
      [x, cy, T + off + 0.14], [x - 0.14, cy, T + off], [RISER.x + 0.185, cy, T + off], [RISER.x, cy + 0.185, T + off], [RISER.x, YARD + PLINTH + RISER_FROM, T + off],
    ], conduit ? 0.04 : 0.05, conduit ? CONDUIT : CABLE);
  });
  // the rack: two rails with rungs between, on posts in pairs
  const rail = (a: V3, c: V3) => strut(p.reset(), a, c, 0.04, GALV, 0.08);
  const start = wall - 0.92, end = RISER.x + 0.045;
  rail([X - half, Y, start], [X - half, Y, T + half + 0.02]);
  rail([X + half, Y, start], [X + half, Y, T - half - 0.02]);
  rail([X - half + 0.02, Y, T + half], [end, Y, T + half]);
  rail([X + half + 0.02, Y, T - half], [end, Y, T - half]);
  for (let z = start; z > T + half + 0.1; z -= 0.36) strut(p.reset(), [X - half, Y, z], [X + half, Y, z], 0.03, GALV);
  for (let x = X - half - 0.16; x > end + 0.2; x -= 0.36) strut(p.reset(), [x, Y, T - half], [x, Y, T + half], 0.03, GALV);
  // (and, where it turns up inside the cage, the foot of the mast's own cable ladder)
  const up = YARD + PLINTH + RISER_FROM;
  for (const s of [-1, 1]) p.reset().translate(end, Y - 0.04, T + s * half).box(0.04, up - Y + 0.04, 0.04, GALV);
  p.reset().translate(RISER.x - 0.035, YARD + PLINTH + 1.38, T).box(0.025, 0.04, 2 * half, GALV);
  const post = (x: number, z: number, from = YARD) => {
    p.reset().translate(x, from - 0.02, z).box(0.05, Y - 0.02 - from, 0.05, GALV);
    p.reset().translate(x, from - 0.01, z).box(0.15, 0.025, 0.15, DARK);
  };
  for (const s of [-1, 1]) {
    post(X + s * half, start);
    post(X + s * half, T - s * half);
    for (const x of [MAST[0] + 4.05, MAST[0] + 2.5]) post(x, T + s * half);
    post(MAST[0] + 1.48, T + s * half, YARD + PLINTH);
  }
  // what of it is in the way: the loop against the wall, and the two legs of the rack
  const w = 2 * half + 0.1;
  block(h, X, YARD, wall - 0.475, w, 1.38, 0.95);
  block(h, X, YARD, (wall - 0.95 + T - half - 0.05) / 2, w, 0.72, wall - 0.95 - (T - half - 0.05));
  block(h, (X - half - 0.05 + MAST[0] + CAGE.r) / 2, YARD, T, X - half - 0.05 - (MAST[0] + CAGE.r), 0.72, w);
}

/* ---- lamps ---------------------------------------------------------------- */

/** Every small lamp about the yard: where its glass is, its colour, and how big its glow. */
export function yardLamps(): { p: V3; col: RGB; size: number }[] {
  return [{ p: DOOR_LAMP, col: [1.0, 0.84, 0.58], size: 0.55 }];
}
