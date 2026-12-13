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
//   The FM aerial stands between the bay and the stores on the west,
//   clear of the main tower and its stays. The WEATHER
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
import { type RGB, TAU, clamp, mixRGB, smooth } from '../../engine/math';
import { BACKGATE, FENCE, GATEWAY, HUT, MAST, ROAD, ROAD_HALF, YARD } from './land';
import { type Builders, CABLE, CAGE, CONC, CONDUIT, DARK, DOOR_LAMP, FEEDERS, GALV, PLINTH, RISER, RISER_FROM, STEEL, bandColour, bench, plate, run, strut } from './station';
import { STRIP_PATH } from './strip';
import { SIGN } from './textures';
import { AERIAL } from './receiver';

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

/* ---- the ground ----------------------------------------------------------- */

const [MX, MZ] = MAST;
/** The compacted ways in plan: a line of [x, z] from the mast's foot, half the width of each, and how far it
 *  is laid above the yard's gravel (never two the same where they meet). Under the slabs, over the gravel. */
const WAYS: { pts: [number, number][]; half: number; lift: number }[] = [
  // in at the road gate, up the west side, round behind the mast and out at the back gate
  { pts: [[-9.5, 11.7], [-9.3, 9.4], [-8.5, 5.4], [-7.7, 1], [-6.8, -3.5], [-4.6, -7.3], [-1.3, -9.2], [0.7, -10.3], [1.2, -12.3]], half: 1.5, lift: 0.014 },
  // a branch across the front, to the mast's door and the hut's
  { pts: [[-8.4, 4.8], [-5.4, 3.7], [-2.2, 3.2], [1.2, 3.2], [3.5, 3.8]], half: 1.25, lift: 0.022 },
  // and one from behind the mast to the fuel tank
  { pts: [[0.6, -9.6], [4.5, -9], [8, -8.3], [10, -8]], half: 1.15, lift: 0.022 },
];
/** the road's own gravel, the yard's, and the yard's where wheels have packed it down */
const WORN: RGB = [0.72, 0.7, 0.66];
const LOOSE: RGB = [0.88, 0.862, 0.836];
const PACKED: RGB = [0.6, 0.58, 0.545];

/** how far a spot is from a line of points */
function off(pts: [number, number][], x: number, z: number) {
  let best = 1e9;
  for (let i = 0; i < pts.length - 1; i++) {
    const [ax, az] = pts[i], [bx, bz] = pts[i + 1];
    const t = clamp(((x - ax) * (bx - ax) + (z - az) * (bz - az)) / ((bx - ax) ** 2 + (bz - az) ** 2 || 1));
    best = Math.min(best, Math.hypot(x - ax - (bx - ax) * t, z - az - (bz - az) * t));
  }
  return best;
}
/** how hard the ground at a spot has been run over, 0..1 */
const wear = (x: number, z: number) => Math.max(...WAYS.map((w) => 1 - smooth(w.half - 0.8, w.half, off(w.pts, x - MX, z - MZ))));

/** A ribbon along a line of points: `across` is where its edges and seams are, in metres left of the line;
 *  `put` makes each vertex (and says what colour it is). Laid as quads, wound to face up. */
function ribbon(g: Builder, pts: [number, number][], across: number[], put: (x: number, z: number, i: number, k: number) => [V3, RGB], uv = 0.5) {
  const row = pts.map(([x, z], i) => {
    const [ax, az] = pts[Math.max(0, i - 1)], [bx, bz] = pts[Math.min(pts.length - 1, i + 1)];
    const l = Math.hypot(bx - ax, bz - az) || 1;
    // (to the left of the way it runs)
    const nx = (bz - az) / l, nz = -(bx - ax) / l;
    return across.map((a, k) => put(x + nx * a, z + nz * a, i, k));
  });
  g.reset();
  for (let i = 0; i < row.length - 1; i++) {
    for (let k = 0; k < across.length - 1; k++) {
      const [a, ca] = row[i][k], [c, cc] = row[i][k + 1], [d, cd] = row[i + 1][k + 1], [e, ce] = row[i + 1][k];
      const t = (p: V3): [number, number] => [p[0] * uv, p[2] * uv];
      g.tri(a, c, d, t(a), t(c), t(d), ca, cc, cd);
      g.tri(a, d, e, t(a), t(d), t(e), ca, cd, ce);
    }
  }
}

/** The road, brought in: a gravel apron that joins the end of the road to the gateway (with a bank down
 *  from its open side), and inside the gate the compacted ways the yard is worked by. All of it is ground:
 *  it goes in with the yard's gravel, to be driven on. */
export function yardWays(g: Builder) {
  const p = ROAD[0];
  const y = p.y + 0.02;
  const z1 = FENCE[3];
  // the two ends of the road's last edge; where that edge crosses the line of the fence; the gate's east post
  const A: V3 = [p.x - p.dz * ROAD_HALF, y, p.z + p.dx * ROAD_HALF], B: V3 = [p.x + p.dz * ROAD_HALF, y, p.z - p.dx * ROAD_HALF];
  const t = (z1 - A[2]) / (B[2] - A[2]);
  const X: V3 = [A[0] + (B[0] - A[0]) * t, y, z1], E: V3 = [GATEWAY[1], y, z1];
  const uv = (q: V3): [number, number] => [q[0] / 2, q[2] / 2];
  g.reset().tri(B, E, X, uv(B), uv(E), uv(X), WORN);
  // the bank down from its east side, turned at the corner to meet the road's own verge
  const l = Math.hypot(B[0] - E[0], B[2] - E[2]);
  const nx = ((B[2] - E[2]) / l) * 1.7, nz = (-(B[0] - E[0]) / l) * 1.7;
  const E2: V3 = [E[0] + nx, y - 1.1, E[2] + nz], B2: V3 = [B[0] + nx, y - 1.1, B[2] + nz], V: V3 = [B[0] + p.dz * 1.7, y - 1.1, B[2] - p.dx * 1.7];
  const low: RGB = [0.5, 0.49, 0.46];
  g.quad(E, B, B2, E2, [0, 0, l / 2, 0.8], WORN, WORN, low, low);
  g.tri(B, V, B2, uv(B), uv(V), uv(B2), WORN, low, low);
  // the ways: worn in the middle, fading into the loose gravel at each side (and dipping with the yard's
  // edge where one of them goes out under the fence)
  const [x0, zn, x1, zs] = FENCE;
  for (const w of WAYS) {
    ribbon(g, w.pts.map(([x, z]): [number, number] => [MX + x, MZ + z]), [w.half, w.half - 0.8, 0.8 - w.half, -w.half], (x, z) => {
      const out = Math.max(0, x0 - x, x - x1, zn - z, z - zs);
      return [[x, YARD + w.lift - 0.344 * out, z], mixRGB(LOOSE, PACKED, wear(x, z))];
    });
  }
}

/* ---- the buggy's bay ------------------------------------------------------ */

/** where the buggy stands: just inside the road gate, on the west side, nose to the road */
export const BAY: [number, number] = [MX - 10.6, MZ + 5.8];

/** Its bay: whitewashed sleepers down each side and a stop across the back, and its number on a post. */
function bay(b: Builders, h: Hull) {
  const [x, z] = BAY;
  const white: RGB = [1.15, 1.15, 1.1];
  for (const [dx, dz, w, d] of [[-1.12, -0.3, 0.16, 2.7], [1.12, -0.3, 0.16, 2.7], [0, -1.75, 2.08, 0.18]] as const) {
    b.wood.reset().translate(x + dx, YARD - 0.03, z + dz).box(w, 0.14, d, [0.8, 0.8, 0.77], white, 0.6);
    block(h, x + dx, YARD, z + dz, w, 0.11, d);
  }
  b.wood.reset().translate(x - 1.12, YARD - 0.3, z - 2.05).prism(0.06, 0.05, 1.55, 6, { color: [0.5, 0.46, 0.42], colorTop: [0.78, 0.74, 0.68], vRepeat: 2 });
  b.paint.reset().translate(x - 1.12, YARD + 0.86, z - 2.05 + 0.062);
  b.sign.reset().translate(x - 1.12, YARD + 0.86, z - 2.05 + 0.062);
  plate(b, 0.44, 0.33, SIGN.door);
}

/* ---- equipment by the mast ------------------------------------------------ */

/** the two cabinets in the angle of the rack: where each stands (its middle), and how high its lamps are */
const CABINETS: [number, number][] = [[MX + 2.75, RACK.turn + RACK.half + 0.33], [MX + 3.85, RACK.turn + RACK.half + 0.33]];

/** Two outdoor cabinets on a slab, backs to the rack, doors to the yard: a rain roof, a vent, a handle, a
 *  pair of pilot lamps, and a cable from each over into the rack behind it. */
function cabinets(b: Builders, h: Hull) {
  const z = CABINETS[0][1];
  const mid = (CABINETS[0][0] + CABINETS[1][0]) / 2;
  b.conc.reset().translate(mid, YARD - 0.05, z + 0.04).box(2.5, 0.15, 0.95, [0.72, 0.72, 0.72], CONC, 0.5);
  block(h, mid, YARD, z + 0.04, 2.5, 0.1, 0.95);
  CABINETS.forEach(([x], i) => {
    const p = b.paint.reset().translate(x, YARD + 0.1, z);
    const body: RGB = i ? [0.46, 0.5, 0.52] : [0.48, 0.53, 0.47];
    p.push().box(0.84, 0.08, 0.52, DARK).pop();
    p.push().translate(0, 0.08, 0).box(0.8, 1.4, 0.5, body, [body[0] * 1.35, body[1] * 1.35, body[2] * 1.35]).pop();
    // the roof, falling to the back; the door, a hand's breadth proud; its handle; a vent low down
    p.push().translate(0, 1.5, 0.02).rotateX(-0.09).box(0.92, 0.04, 0.62, [body[0] * 1.2, body[1] * 1.2, body[2] * 1.2]).pop();
    p.push().translate(0, 0.16, 0.25).box(0.68, 1.22, 0.02, [body[0] * 1.1, body[1] * 1.1, body[2] * 1.1], [body[0] * 1.5, body[1] * 1.5, body[2] * 1.5]).pop();
    p.push().translate(0.27, 0.74, 0.27).box(0.035, 0.17, 0.035, DARK).pop();
    for (let k = 0; k < 4; k++) p.push().translate(-0.05, 0.24 + k * 0.055, 0.262).box(0.4, 0.022, 0.012, DARK).pop();
    // pilot lamps: green for power, amber for the one that is working
    p.push().translate(-0.2, 1.3, 0.27).box(0.05, 0.05, 0.03, [0.5, 3.0, 1.0]).pop();
    if (i) p.push().translate(-0.1, 1.3, 0.27).box(0.05, 0.05, 0.03, [3.0, 1.7, 0.3]).pop();
    run(b.felt, [[x + 0.2, YARD + 1.3, z - 0.25], [x + 0.2, YARD + 1.3, z - 0.36], [x + 0.2, YARD + RACK.y + 0.1, z - 0.47]], 0.045, CABLE);
    block(h, x, YARD + 0.1, z, 0.84, 1.52, 0.54);
  });
}

/* ---- power ---------------------------------------------------------------- */

/** the generator (the middle of its housing) and the fuel tank (the middle of the tank), behind the hut */
const GENSET: [number, number] = [MX + 12, MZ - 1.4];
const TANK: [number, number] = [MX + 12.3, MZ - 7.6];

/** The generator: a diesel set in a louvred housing on a slab, its exhaust up through the lid at one end
 *  and its panel on the other; and the fuel tank on its piers in a bund, with a pipe along the ground from
 *  the one to the other. The set is the standby (the mains come up the road on poles), so it is not running. */
function power(b: Builders, h: Hull) {
  const [gx, gz] = GENSET;
  const p = b.paint;
  const body: RGB = [0.36, 0.46, 0.4], lit: RGB = [0.5, 0.63, 0.55];
  b.conc.reset().translate(gx, YARD - 0.05, gz).box(3.0, 0.17, 1.8, [0.72, 0.72, 0.72], CONC, 0.5);
  block(h, gx, YARD, gz, 3.0, 0.12, 1.8);
  const at = () => p.reset().translate(gx, YARD + 0.12, gz);
  at().box(2.4, 0.12, 0.9, DARK);
  at().translate(0, 0.12, 0).box(2.3, 1.1, 0.96, body, lit);
  // the lid: a little wider than the housing, and stepped
  at().translate(0, 1.22, 0).box(2.4, 0.05, 1.06, lit);
  at().translate(0, 1.27, 0).box(2.0, 0.05, 0.66, lit, [0.58, 0.72, 0.63]);
  // louvres down both long sides: a dark opening with five slats across it
  for (const s of [-1, 1]) {
    for (const dx of [-0.6, 0.35]) {
      at().translate(dx, 0.32, s * 0.48).box(0.78, 0.72, 0.02, [0.13, 0.14, 0.16]);
      for (let k = 0; k < 5; k++) at().translate(dx, 0.37 + k * 0.14, s * 0.5).rotateX(-s * 0.5).box(0.78, 0.085, 0.02, lit);
    }
  }
  // its notice (on the side the hut is on), the panel on the west end with its lamp, and the exhaust
  at().translate(0.95, 0.5, 0.492);
  b.sign.reset().translate(gx + 0.95, YARD + 0.62, gz + 0.492);
  plate(b, 0.34, 0.255, SIGN.volts);
  at().translate(-1.18, 0.6, 0).box(0.07, 0.46, 0.52, [0.3, 0.32, 0.35], [0.42, 0.44, 0.48]);
  at().translate(-1.225, 0.9, 0.12).box(0.03, 0.05, 0.05, [0.5, 3.0, 1.0]);
  at().translate(0.85, 1.32, 0).prism(0.05, 0.05, 0.3, 8, { color: DARK });
  at().translate(0.85, 1.62, 0).prism(0.11, 0.11, 0.5, 8, { color: [0.3, 0.3, 0.32], colorTop: [0.38, 0.38, 0.4], capTop: true, capBottom: true });
  at().translate(0.85, 2.12, 0).prism(0.045, 0.045, 0.5, 8, { color: [0.26, 0.26, 0.28], colorTop: [0.14, 0.14, 0.15] });
  at().translate(0.85, 2.63, 0).rotateZ(0.5).prism(0.07, 0.07, 0.012, 8, { color: DARK, capTop: true, capBottom: true });
  block(h, gx, YARD + 0.12, gz, 2.4, 1.26, 1.06);
  // its cable to the hut: along the ground and up into a box on the back wall
  const wall = HUT.z - HUT.hd;
  run(p, [[gx - 0.6, YARD + 0.2, gz + 0.48], [gx - 0.6, YARD + 0.05, gz + 0.7], [gx - 0.6, YARD + 0.05, wall - 0.06], [gx - 0.6, YARD + 0.55, wall - 0.06]], 0.045, CONDUIT);
  p.reset().translate(gx - 0.6, YARD + 0.5, wall - 0.05).box(0.26, 0.3, 0.1, [0.5, 0.52, 0.56], [0.64, 0.66, 0.7]);

  // the tank
  const [tx, tz] = TANK;
  const grey: RGB = [0.56, 0.6, 0.55], pale: RGB = [0.78, 0.82, 0.76];
  for (const [dx, dz, w, d] of [[0, 1.0, 3.2, 0.14], [0, -1.0, 3.2, 0.14], [1.53, 0, 0.14, 1.86], [-1.53, 0, 0.14, 1.86]] as const) {
    b.conc.reset().translate(tx + dx, YARD - 0.05, tz + dz).box(w, 0.47, d, [0.68, 0.68, 0.68], CONC, 0.5);
    block(h, tx + dx, YARD, tz + dz, w, 0.42, d);
  }
  for (const dx of [-0.7, 0.7]) b.conc.reset().translate(tx + dx, YARD - 0.05, tz).box(0.34, 0.63, 1.0, [0.68, 0.68, 0.68], CONC, 0.5);
  const cy = YARD + 0.58 + 0.55;
  const lay = () => p.reset().translate(tx, cy, tz).rotateZ(-Math.PI / 2);
  lay().translate(0, -1.05, 0).prism(0.55, 0.55, 2.1, 12, { color: grey, colorTop: pale, uRepeat: 3, vRepeat: 2 });
  lay().translate(0, 1.05, 0).prism(0.55, 0.34, 0.13, 12, { color: pale, capTop: true });
  p.reset().translate(tx, cy, tz).rotateZ(Math.PI / 2).translate(0, 1.05, 0).prism(0.55, 0.34, 0.13, 12, { color: grey, capTop: true });
  for (const dx of [-0.7, 0.7]) lay().translate(0, dx - 0.035, 0).prism(0.565, 0.565, 0.07, 12, { color: DARK });
  // filler and vent on top; its name on the side the yard is on
  p.reset().translate(tx - 0.35, cy + 0.54, tz).prism(0.07, 0.07, 0.12, 8, { color: DARK, capTop: true });
  run(p, [[tx + 0.4, cy + 0.54, tz], [tx + 0.4, cy + 0.9, tz], [tx + 0.52, cy + 0.9, tz], [tx + 0.52, cy + 0.8, tz]], 0.03, GALV);
  p.reset().translate(tx, cy - 0.12, tz + 0.552);
  b.sign.reset().translate(tx, cy - 0.12, tz + 0.552);
  plate(b, 0.68, 0.24, SIGN.fuel);
  block(h, tx, YARD, tz, 2.4, 1.69, 1.1);
  // the fuel line: out of the tank's foot, through the bund, and along the ground on blocks to the set
  const px = gx - 0.4, north = gz - 0.48;
  run(p, [[px, cy - 0.5, tz + 0.2], [px, YARD + 0.24, tz + 0.5], [px, YARD + 0.24, tz + 1.2], [px, YARD + 0.1, tz + 1.5], [px, YARD + 0.1, north - 0.3], [px, YARD + 0.36, north]], 0.035, [0.6, 0.45, 0.3]);
  for (const k of [0.3, 0.7]) b.conc.reset().translate(px, YARD - 0.02, tz + 1.5 + (north - 0.3 - tz - 1.5) * k).box(0.2, 0.1, 0.2, [0.7, 0.7, 0.7]);
}

/* ---- stores --------------------------------------------------------------- */

/** Along the fence in the north-west corner: a spare section of the mast laid on two baulks, a drum of
 *  feeder cable stood on its rim and an empty one on its side, and the gas bottles in their cage. */
function stores(b: Builders, h: Hull) {
  const p = b.paint;
  // the spare section: two bays of the same lattice, painted in its bands
  const sx = MX - 11.5, y0 = YARD + 0.29, hw = 1.1, z0 = MZ - 11.3;
  for (const dz of [0.7, 3.3]) b.wood.reset().translate(sx, YARD - 0.05, z0 + dz).box(2.7, 0.25, 0.25, [0.42, 0.38, 0.33], [0.6, 0.55, 0.48], 1);
  const corners: [number, number][] = [[-hw, 0], [hw, 0], [hw, 2 * hw], [-hw, 2 * hw]];
  for (let k = 0; k < 2; k++) {
    const c = bandColour(k * 8), za = z0 + k * 2, zb = za + 2;
    corners.forEach(([ax, ay], i) => {
      const [cx, cy] = corners[(i + 1) % 4];
      p.reset().translate(sx + ax, y0 + ay - 0.09, (za + zb) / 2).box(0.18, 0.18, 2, c);
      strut(p.reset(), [sx + ax, y0 + ay, za], [sx + cx, y0 + cy, za], 0.09, c);
      strut(p, [sx + ax, y0 + ay, za], [sx + cx, y0 + cy, zb], 0.08, c);
      strut(p, [sx + cx, y0 + cy, za], [sx + ax, y0 + ay, zb], 0.08, c);
      if (k) strut(p, [sx + ax, y0 + ay, zb], [sx + cx, y0 + cy, zb], 0.09, c);
    });
  }
  block(h, sx, YARD, z0 + 2, 2.38, 2.58, 4.1);
  // cable drums: timber flanges on a barrel, one with its cable still on
  const wood: RGB = [0.5, 0.44, 0.36], top: RGB = [0.72, 0.64, 0.52];
  const drum = (x: number, z: number, upright: boolean, full: boolean) => {
    const at = () => (upright ? b.wood.reset().translate(x, YARD + 0.62, z).rotateZ(-Math.PI / 2) : b.wood.reset().translate(x, YARD, z).translate(0, 0.36, 0));
    for (const s of [-1, 1]) at().translate(0, s * 0.33 - 0.035, 0).prism(0.62, 0.62, 0.07, 12, { color: wood, colorTop: top, capTop: true, capBottom: true, uRepeat: 4 });
    at().translate(0, -0.3, 0).prism(0.27, 0.27, 0.6, 10, { color: wood });
    if (full) (upright ? b.felt.reset().translate(x, YARD + 0.62, z).rotateZ(-Math.PI / 2) : b.felt.reset().translate(x, YARD + 0.36, z)).translate(0, -0.29, 0).prism(0.5, 0.5, 0.58, 12, { color: CABLE, uRepeat: 6 });
    if (upright) {
      for (const s of [-1, 1]) b.wood.reset().translate(x, YARD - 0.02, z + s * 0.36).rotateY(Math.PI / 4).box(0.3, 0.13, 0.3, wood);
      block(h, x, YARD, z, 0.78, 1.24, 1.16);
    } else block(h, x, YARD, z, 1.02, 0.73, 1.02);
  };
  drum(MX - 8.6, MZ - 10.6, true, true);
  drum(MX - 7, MZ - 9.5, false, false);
  // the gas cage: a steel frame, mesh on every side but the back, four bottles in a row
  const gx = MX - 12.4, gz = MZ - 4.6, W = 1.6, D = 0.7, H = 1.85;
  for (const [dx, dz] of [[-D / 2, -W / 2], [D / 2, -W / 2], [D / 2, W / 2], [-D / 2, W / 2]] as const) p.reset().translate(gx + dx, YARD - 0.02, gz + dz).box(0.05, H + 0.02, 0.05, STEEL);
  for (const y of [0.05, H]) {
    for (const s of [-1, 1]) {
      strut(p.reset(), [gx + (s * D) / 2, YARD + y, gz - W / 2], [gx + (s * D) / 2, YARD + y, gz + W / 2], 0.045, STEEL);
      strut(p, [gx - D / 2, YARD + y, gz + (s * W) / 2], [gx + D / 2, YARD + y, gz + (s * W) / 2], 0.045, STEEL);
    }
  }
  const mesh: RGB = [0.76, 0.79, 0.84];
  const l = b.link.reset().translate(gx, YARD, gz);
  l.quad([D / 2, 0.05, W / 2], [D / 2, 0.05, -W / 2], [D / 2, H, -W / 2], [D / 2, H, W / 2], [0, 0, W * 1.2, H * 1.2], mesh);
  for (const s of [-1, 1]) l.quad([-D / 2, 0.05, (s * W) / 2], [D / 2, 0.05, (s * W) / 2], [D / 2, H, (s * W) / 2], [-D / 2, H, (s * W) / 2], [0, 0, D * 1.2, H * 1.2], mesh);
  l.quad([-D / 2, H, W / 2], [D / 2, H, W / 2], [D / 2, H, -W / 2], [-D / 2, H, -W / 2], [0, 0, D * 1.2, W * 1.2], mesh);
  for (let k = 0; k < 4; k++) {
    const c: RGB = k === 2 ? [0.42, 0.5, 0.6] : [0.74, 0.27, 0.19];
    const at = () => p.reset().translate(gx - 0.03, YARD + 0.03, gz - 0.54 + k * 0.36);
    at().prism(0.15, 0.15, 1.12, 8, { color: [c[0] * 0.7, c[1] * 0.7, c[2] * 0.7], colorTop: c, capBottom: true });
    at().translate(0, 1.12, 0).prism(0.15, 0.06, 0.14, 8, { color: c });
    at().translate(0, 1.26, 0).prism(0.06, 0.06, 0.1, 6, { color: DARK, capTop: true });
  }
  p.reset().translate(gx + D / 2 + 0.012, YARD + 1.05, gz).rotateY(Math.PI / 2);
  b.sign.reset().translate(gx + D / 2 + 0.012, YARD + 1.05, gz).rotateY(Math.PI / 2);
  plate(b, 0.6, 0.375, SIGN.gas);
  block(h, gx, YARD, gz, D + 0.06, H, W + 0.06);
}

/* ---- the dish, and the weather -------------------------------------------- */

// The desk set's VHF aerial. Two vertical elements, without a
// reflector, for reception all round the hill. The coax runs back
// along the stand-off, down the post and across in a buried duct.
function aerial(b: Builders, h: Hull) {
  const { x, z, arm, height, offset } = AERIAL;
  const p = b.paint;
  const at = (a: number, y: number, d: number) => p.reset().translate(x + a, YARD + y, z + d);
  const arris: RGB = [0.902, 0.94, 0.952];
  b.conc.reset().translate(x, YARD - 0.069, z).box(1.08, 0.246, 1.08, STEEL, CONC, 0.6);
  block(h, x, YARD, z, 1.08, 0.177, 1.08);
  block(h, x, YARD, z, 0.25, 5.8, 0.25, 0, false);
  at(0, 0.176, 0).box(0.494, 0.042, 0.494, STEEL);
  for (const a of [-1, 1]) {
    for (const d of [-1, 1])
      at(a * 0.189, 0.218, d * 0.189).prism(0.032, 0.032, 0.067, 6, { color: DARK, capTop: true });
    strut(at(0, 0.218, 0), [a * 0.17, 0, 0], [a * 0.031, 0.41, 0], 0.029, STEEL);
  }
  at(0, 0.21, 0).prism(0.095, 0.075, 3.76, 8, { color: STEEL, colorTop: GALV });
  at(0, 3.924, 0).prism(0.061, 0.048, height - 3.69, 8, { color: GALV, capTop: true });
  at(0, height - 0.09, 0).box(0.183, 0.184, 0.149, DARK, STEEL);
  at(-offset / 2, height - 0.021, 0).box(offset, 0.046, 0.049, GALV, arris);
  at(-offset, height - 0.084, 0).box(0.124, 0.168, 0.114, DARK, GALV);
  for (const sign of [-1, 1]) {
    const y = height + sign * (arm + 0.018);
    at(-offset, sign > 0 ? height + 0.018 : y, 0).prism(0.022, 0.022, arm, 7, { color: arris });
    at(-offset, y - 0.016, 0).prism(0.025, 0.025, 0.038, 7, { color: DARK, capTop: true, capBottom: true });
  }
  const point = (a: number, y: number, d: number): V3 => [x + a, YARD + y, z + d];
  run(b.felt, [point(-offset + 0.056, height, 0), point(-0.7, height - 0.062, 0),
    point(-0.24, height - 0.054, 0), point(-0.116, height - 0.16, 0), point(-0.116, 0.691, 0),
    point(-0.22, 0.358, 0), point(-0.33, 0.35, 0), point(-0.33, 0.176, 0)], 0.025, CABLE);
  for (const y of [0.776, 1.825, 2.941, 3.916, 4.732]) {
    at(-0.019, y, 0).box(0.231, 0.039, 0.166, STEEL);
  }
  at(-0.33, 0.176, 0).prism(0.051, 0.04, 0.132, 6, { color: GALV, capTop: true });

  const face = HUT.z + HUT.hd;
  const { entry: u, sill } = AERIAL;
  b.conc.reset().translate(u, YARD - 0.14, face + 0.667).box(0.445, 0.16, 0.792, STEEL);
  p.reset().translate(u, YARD, face + 0.685).box(0.375, 0.045, 0.686, DARK);
  for (let i = -4; i <= 4; i++) p.reset().translate(u, YARD + 0.04, face + 0.685 + i * 0.063).box(0.355, 0.01, 0.026, STEEL);
  p.reset().translate(u, YARD + 0.76, face + 0.096).box(0.214, 0.261, 0.204, STEEL, GALV);
  run(b.felt, [[u, YARD - 0.03, face + 0.194], [u, YARD + 0.669, face + 0.194], [u, sill, face + 0.079],
    [u, sill, face - 0.254]], 0.06, CONDUIT);
}

/** The weather instruments, out in the south-east corner: a louvred screen on four legs with its door to
 *  the north, a rain gauge, and a mast with cups and a vane at its head. */
function weather(b: Builders, h: Hull) {
  const x = MX + 12.7, z = MZ + 9;
  const p = b.paint;
  const white: RGB = [1.0, 1.0, 0.96], bright: RGB = [1.3, 1.3, 1.24];
  for (const [sx, sz] of [[-1, -1], [1, -1], [1, 1], [-1, 1]] as const) strut(p.reset(), [x + sx * 0.33, YARD - 0.02, z + sz * 0.28], [x + sx * 0.28, YARD + 1.25, z + sz * 0.23], 0.05, white);
  p.reset().translate(x, YARD + 1.23, z).box(0.62, 0.52, 0.52, white, bright);
  for (let k = 0; k < 4; k++) {
    for (const s of [-1, 1]) {
      p.reset().translate(x, YARD + 1.3 + k * 0.11, z + s * 0.265).box(0.56, 0.03, 0.012, [0.42, 0.42, 0.42]);
      p.reset().translate(x + s * 0.315, YARD + 1.3 + k * 0.11, z).box(0.012, 0.03, 0.46, [0.42, 0.42, 0.42]);
    }
  }
  p.reset().translate(x, YARD + 1.77, z).rotateX(0.07).box(0.76, 0.035, 0.66, bright);
  block(h, x, YARD, z, 0.7, 1.8, 0.6);
  p.reset().translate(x - 1.0, YARD - 0.02, z + 0.5).prism(0.075, 0.075, 0.32, 8, { color: [0.5, 0.36, 0.2], colorTop: [0.8, 0.6, 0.34], capTop: true });
  block(h, x - 1.0, YARD, z + 0.5, 0.16, 0.3, 0.16, 0, false);
  // the mast: cups on three arms to one side of its head, a vane with its tail down the wind to the other
  const mx = x + 1.3, mz = z - 0.2, top = YARD + 3;
  p.reset().translate(mx, YARD - 0.02, mz).prism(0.035, 0.022, 3.02, 6, { color: [0.6, 0.62, 0.66], colorTop: [0.8, 0.82, 0.86] });
  strut(p.reset(), [mx - 0.34, top - 0.05, mz], [mx + 0.34, top - 0.05, mz], 0.025, GALV);
  for (let k = 0; k < 3; k++) {
    const a = (k / 3) * TAU + 0.4;
    strut(p.reset(), [mx - 0.34, top + 0.05, mz], [mx - 0.34 + Math.cos(a) * 0.15, top + 0.05, mz + Math.sin(a) * 0.15], 0.018, GALV);
    p.reset().translate(mx - 0.34 + Math.cos(a) * 0.17, top + 0.02, mz + Math.sin(a) * 0.17).prism(0.02, 0.045, 0.06, 6, { color: DARK });
  }
  strut(p.reset(), [mx - 0.34, top - 0.05, mz], [mx - 0.34, top + 0.07, mz], 0.02, GALV);
  strut(p, [mx + 0.34, top - 0.05, mz], [mx + 0.34, top + 0.08, mz], 0.02, GALV);
  // (the wind is out of the north-west)
  strut(p, [mx + 0.34 - 0.13, top + 0.08, mz - 0.14], [mx + 0.34 + 0.13, top + 0.08, mz + 0.14], 0.016, DARK);
  p.reset().translate(mx + 0.34 + 0.13, top + 0.03, mz + 0.14).rotateY(-0.82).box(0.012, 0.1, 0.14, [1.4, 0.5, 0.2]);
  block(h, mx, YARD, mz, 0.12, 3, 0.12, 0, false);
}

/* ---- the crew's corner ---------------------------------------------------- */

/** where the bench is, against the hut's south wall by its door (its middle) */
const SEAT: [number, number] = [HUT.x - 2.3, HUT.z + HUT.hd + 0.27];

/** By the hut's door: a bench against the wall, a crate stood on end for a table with a mug on it, and
 *  another mug left on the big table. */
function crew(b: Builders, h: Hull) {
  const [x, z] = SEAT;
  bench(b, x, YARD, z, Math.PI);
  block(h, x, YARD, z, 1.7, 0.47, 0.44);
  b.wood.reset().translate(x + 1.22, YARD - 0.02, z + 0.02).rotateY(0.2).box(0.42, 0.5, 0.42, [0.44, 0.39, 0.32], [0.64, 0.57, 0.47], 1.5);
  block(h, x + 1.22, YARD, z + 0.02, 0.42, 0.48, 0.42, 0.2);
  const mug = (mx: number, my: number, mz: number, yaw: number) => {
    b.paint.reset().translate(mx, my, mz).rotateY(yaw).prism(0.04, 0.045, 0.09, 8, { color: [1.0, 1.0, 0.95], colorTop: [1.35, 1.35, 1.28], capTop: true });
    b.paint.reset().translate(mx, my + 0.02, mz).rotateY(yaw).translate(0.055, 0, 0).box(0.03, 0.05, 0.014, [1.2, 1.2, 1.14]);
  };
  mug(x + 1.16, YARD + 0.48, z + 0.06, 0.7);
  mug(MX + 3.85, YARD + 0.77, MZ + 8.95, 2.4);
}

/* ---- out the back --------------------------------------------------------- */

/** The beaten way from the back gate over the brow, as far as where the trodden way down to the strip
 *  begins (strip.ts, which goes on from there to the standing). */
export const BACK_WAY: [number, number][] = [[(BACKGATE[0] + BACKGATE[1]) / 2, FENCE[1] - 0.3], [MX + 0.6, MZ - 16], [MX - 2.4, MZ - 22.5], [MX - 6.2, MZ - 29], [MX - 8.1, MZ - 33.6], STRIP_PATH[0]];
/** the whole way, gate to standing */
const WAY_DOWN: [number, number][] = [...BACK_WAY, ...STRIP_PATH.slice(1)];
/** whether a spot is on the beaten part of it (nothing grows there) */
export const onBackWay = (x: number, z: number) => off(BACK_WAY, x, z) < 1.15;

/** a line of points cut into steps of about `step` metres */
function stepped(pts: [number, number][], step: number) {
  const out: [number, number][] = [];
  for (let i = 0; i < pts.length - 1; i++) {
    const [ax, az] = pts[i], [bx, bz] = pts[i + 1];
    const n = Math.ceil(Math.hypot(bx - ax, bz - az) / step);
    for (let j = 0; j < n; j++) out.push([ax + ((bx - ax) * j) / n, az + ((bz - az) * j) / n]);
  }
  out.push(pts[pts.length - 1]);
  return out;
}

/** The way itself: earth trodden bare from the gate to the brow (the same as the path it joins there), and
 *  either side of that, all the way down, the two ruts of whatever fetches the fuel up from the strip. It
 *  goes in with the other paths. `ground` is the height of the drawn ground. */
export function backWay(g: Builder, ground: (x: number, z: number) => number) {
  const way = stepped(BACK_WAY, 1.6);
  const last = way.length - 1;
  // (it wanders a little, and stops wandering where it meets the other)
  ribbon(g, way, [0.45, -0.45], (x, z, i) => {
    const w = Math.sin((last - i) * 0.8) * 0.12;
    return [[x + w, ground(x + w, z) + 0.05, z], [0.5, 0.45, 0.38]];
  }, 0.4);
  const rut: RGB = [0.37, 0.33, 0.29];
  for (const s of [-1, 1]) ribbon(g, stepped(WAY_DOWN, 1.6), [s * 0.7 + 0.09, s * 0.7 - 0.09], (x, z) => [[x, ground(x, z) + 0.05, z], rut], 0.4);
}

/** where the lamps down the way stand (the foot of each post): one every nine metres or so, on alternate sides */
export function wayLamps(ground: (x: number, z: number) => number): V3[] {
  const way = stepped(WAY_DOWN, 0.5);
  const out: V3[] = [];
  let s = 0, next = 2.5, side = 1;
  for (let i = 1; i < way.length; i++) {
    const [ax, az] = way[i - 1], [bx, bz] = way[i];
    const l = Math.hypot(bx - ax, bz - az);
    s += l;
    if (s < next) continue;
    next += 8.4;
    const x = bx + ((bz - az) / l) * 1.45 * side, z = bz - ((bx - ax) / l) * 1.45 * side;
    out.push([x, ground(x, z), z]);
    side = -side;
  }
  return out;
}
/** how high above its foot a way lamp's glass is */
const GLASS = 0.98;

/** A lamp for each of those places: a short timber post, a conduit up the side of it, a glass under a tin hat. */
function lampPosts(b: Builders, at: V3[]) {
  for (const [x, y, z] of at) {
    b.wood.reset().translate(x, y - 0.3, z).prism(0.06, 0.045, 1.2, 6, { color: [0.46, 0.42, 0.38], colorTop: [0.72, 0.68, 0.62], vRepeat: 2 });
    b.paint.reset().translate(x + 0.055, y, z).box(0.02, 0.9, 0.02, CONDUIT);
    b.paint.reset().translate(x, y + 0.9, z).prism(0.055, 0.055, 0.03, 6, { color: DARK });
    b.paint.reset().translate(x, y + GLASS - 0.05, z).prism(0.05, 0.042, 0.1, 6, { color: [3.0, 2.3, 1.2] });
    b.paint.reset().translate(x, y + GLASS + 0.05, z).prism(0.13, 0.02, 0.07, 8, { color: [0.3, 0.32, 0.36], colorTop: [0.5, 0.52, 0.56], capBottom: true });
  }
}

/* ---- all of it ------------------------------------------------------------ */

/** Everything the crew has stood about the yard, and the lamps down the way out the back. */
export function yardWorks(b: Builders, h: Hull, ground: (x: number, z: number) => number) {
  feederRack(b, h);
  cabinets(b, h);
  power(b, h);
  stores(b, h);
  aerial(b, h);
  weather(b, h);
  crew(b, h);
  bay(b, h);
  lampPosts(b, wayLamps(ground));
}

/** Every small lamp about the place: where its glass is, its colour, and how big its glow. */
export function yardLamps(ground: (x: number, z: number) => number): { p: V3; col: RGB; size: number }[] {
  const green: RGB = [0.25, 1.0, 0.4], amber: RGB = [1.0, 0.6, 0.15];
  const pilot = (x: number, z: number, y: number, col: RGB) => ({ p: [x, y, z] as V3, col, size: 0.11 });
  return [
    { p: DOOR_LAMP, col: [1.0, 0.84, 0.58], size: 0.55 },
    ...CABINETS.map(([x, z]) => pilot(x - 0.2, z + 0.29, YARD + 1.425, green)),
    pilot(CABINETS[1][0] - 0.1, CABINETS[1][1] + 0.29, YARD + 1.425, amber),
    pilot(GENSET[0] - 1.25, GENSET[1] + 0.12, YARD + 1.045, green),
    ...wayLamps(ground).map(([x, y, z]) => ({ p: [x, y + GLASS, z] as V3, col: [1.0, 0.72, 0.38] as RGB, size: 0.36 })),
  ];
}
