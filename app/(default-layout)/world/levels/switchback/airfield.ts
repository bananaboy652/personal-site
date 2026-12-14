// THE SWITCHBACK: THE AIRFIELD
// When the pass is shut the valley has one other way out: a bush pilot keeps a
// ski plane on a shelf of the mountain behind the spur, a snowfield flat as a
// table that the bend has never seen. This file is his field; the closed road
// that leads to it, the gate across that road and the steps down are in
// oldroad.ts.
//
// How it is laid out, and why.
//   The strip runs out over the valley from under the spur, downhill and into
//   the wind, between two rows of flare pots that he lights at dusk. Where it
//   stops the land goes on down: there is no far end to run out of.
//   The aeroplane stands at the head of it, nose down the strip, with a wall of
//   cut snow on her weather side and a lamp on a pole on the other: the one
//   cold light on the field, to work on her by. One wing still has its cover
//   on; the other cover is off and lying by the wing tip.
//   The hut stands behind the head of the strip at the foot of the steps, its
//   back to the wind and its door to the yard: a stove, a window on the steps
//   to see who is coming, a window on the aeroplane. Firewood is stacked under
//   its eave, skis and a shovel stand by the door, and a string of small lamps
//   runs from its eave to the pole so that the way out to her is lit.
//   The fire barrel is in the yard between the two, with a bench facing the
//   strip across it. That is where he is.
//   Fuel is kept well away from both fires, out by the edge of the yard on the
//   side the sledge comes in, with a lantern of its own.
//   The windsock is out on the open side, where nothing spoils the wind.
//
// The place is composed to be seen first from the bench on the brink at the top
// of the steps (oldroad.ts): the hut's gable window and its smoke on the left,
// the yard and the fire, the aeroplane under her lamp, and the two rows of
// flares running away to the right and closing up out over the valley. The
// tower is not in that picture: the spur stands between.
import { Mesh, Vector3 } from 'three';
import { PILOT } from '../../cast/pilot';
import { pointLight } from '../../engine/atmos';
import type { BakedLight } from '../../engine/builder';
import { Builder, type V3 } from '../../engine/builder';
import type { Interactable } from '../../engine/engine';
import { Figure } from '../../engine/figure';
import type { RGB } from '../../engine/math';
import type { Plane } from '../../engine/plane';
import type { Player, Vehicle } from '../../engine/player';
import { psxMaterial } from '../../engine/shaders';
import { parseScript } from '../../engine/talk';
import { BANK, BARK, type FieldKit, type FieldLamp, GLASS, IRON, PACKED, SNOW, Sheet, TIMBER, bar, drum, lampStake, lantern, log, mixc, mulc, rope, upQuad } from './fieldkit';
import { buildOldRoad } from './oldroad';
import { EMBER } from './props';
import { type P3, bankEnds, banks, ribbon } from './road';
import { D, N, at } from './terrain';

/** The strip, in road coordinates (t along the mountainside, n out over the valley): where its
 *  upper end is, the way it runs, how long and how wide it is. It runs downhill, a little more
 *  than one in forty, and where it stops the land goes on down at one in ten: there is no far end
 *  to run out of. Its line is turned well away from the spur, which climbs again further out. */
export const STRIP = { from: [-142, 52] as [number, number], dir: [-0.6, 0.8] as [number, number], length: 146, width: 14 };
/** which way a plane on it points: degrees, like a walker's yaw (0 looks down -Z, positive turns right) */
export const STRIP_HEADING = (Math.atan2(STRIP.dir[0] * D[0] + STRIP.dir[1] * N[0], -(STRIP.dir[0] * D[1] + STRIP.dir[1] * N[1])) * 180) / Math.PI;
/** a place by the strip: `s` metres down it from its head, `off` to the left of somebody taking off */
const sp = (s: number, off: number): [number, number] => [STRIP.from[0] + STRIP.dir[0] * s - STRIP.dir[1] * off, STRIP.from[1] + STRIP.dir[1] * s + STRIP.dir[0] * off];
/** the windsock's pole, and how tall it is */
export const SOCK: [number, number] = sp(-6, 14);
export const SOCK_H = 6.2;
/** the hut: its middle, and the way its door looks (a compass bearing: a little east of north, at the yard) */
const HUT: [number, number] = [-132, 39];
const HUT_FACES = 25;

/** The way the snow is blowing: what a rag or a windsock stands out along (radians about Y). */
export const DOWNWIND = Math.atan2(0.55, 0.25);

const STAKE: RGB = [0.8, 0.82, 0.9];
const WALL_A: RGB = [1.2, 0.92, 0.76];
const WALL_B: RGB = [1.5, 1.16, 0.92];
const DOOR: RGB = [0.42, 0.3, 0.26];
const CANVAS: RGB = [0.62, 0.6, 0.46];
const COLD: RGB = [0.72, 0.98, 1.4];

/** What the pilot has to say (written the way Will's lines are: see ../../talk/index.ts). */
const PILOT_SAYS = `
# start
[nod] Evening. You came down the steps. Not many do, once the road is shut.
-> menu

# again
[nod] Still here. So is she. | Back again. Warm yourself.
-> menu

# menu
> The aeroplane -> plane
> The weather -> weather
> The strip -> strip
> Good night -> bye

# plane
She is a ski plane. Same as any other, with boards where the wheels would be.
One wing is uncovered already, and the quilt comes off her engine in a minute. She is fuelled.
[happy] Take her up if you like. She would rather fly than stand.

# weather
The wind is out of the west, down off the mountain. You take off into it.
[think] Snow till morning. It is always snow till morning.

# strip
A hundred and fifty metres, downhill, and after that no ground at all.
Keep between the flares. Past the last pair there is nothing to hit but the valley.
Coming back, land up the hill. It stops you sooner.

# bye
[wave] Good night. Shut the gate after you, if you opened it.
-> end
`;

export type AirfieldKit = FieldKit;

export interface Airfield {
  /** where the plane stands (the snow under its middle), nose down the strip */
  plane: P3;
  heading: number;
  /** the strip's centre line, for knowing what is strip */
  strip: P3[];
  /** lamps: flares along the strip, lanterns down the steps, the hut's own */
  lamps: FieldLamp[];
  lights: BakedLight[];
  /** the top of the windsock's pole, and the way the wind is blowing there (radians about Y) */
  sock: P3;
  downwind: number;
  /** the board at the head of the steps */
  board: P3;
  /** the top of the hut's stovepipe */
  smoke: P3;
  /** what can be used out here: the gate, the benches */
  interactables: Interactable[];
  /** the aeroplane, once it has been made: her covers are hung on her */
  attach(plane: Plane): void;
  dispose(): void;
  update(dt: number, time: number, shown: boolean): void;
  tick(dt: number, pl: Player, v: Vehicle | null): void;
  explore(on: boolean): void;
}

/** The windsock itself, along its own +z from its mouth at the origin: built on its own so that it
 *  can be swung in the wind. */
export function buildSock(): Builder {
  const b = new Builder();
  const cream: RGB = [1.1, 1.05, 0.95];
  const bands: [number, number, number, RGB][] = [[0.34, 0.3, 0.6, EMBER], [0.3, 0.25, 0.6, cream], [0.25, 0.2, 0.55, EMBER], [0.2, 0.15, 0.5, cream]];
  let z = 0;
  for (const [r0, r1, len, col] of bands) {
    b.reset().translate(0, 0, z).rotateX(Math.PI / 2).prism(r0, r1, len, 6, { color: col, colorTop: col });
    z += len;
  }
  return b;
}

export function buildAirfield(kit: AirfieldKit): Airfield {
  const { lit, wood, stone, snow, bits, road, hull, ground, engine } = kit;
  const lamps: FieldLamp[] = [];
  const lights: BakedLight[] = [];
  const interactables: Interactable[] = [];

  /* ---- the closed road, its gate, and the steps down ---- */

  const old = buildOldRoad(kit, lamps, lights);
  interactables.push(...old.interactables);

  /* ---- the strip ---- */

  const half = STRIP.width / 2;
  const along = (s: number, off = 0): [number, number] => at(...sp(s, off));
  const onField = (s: number, off: number): P3 => {
    const [x, z] = along(s, off);
    return { x, y: ground(x, z), z };
  };
  const BACK = 8;                                          // how far behind its head the packed snow begins
  const strip: P3[] = [];
  for (let s = -BACK; s <= STRIP.length + 0.1; s += 6.16) {
    const [x, z] = along(s);
    const [lx, lz] = along(s, -half);
    const [rx, rz] = along(s, half);
    strip.push({ x, y: Math.max(ground(x, z), ground(lx, lz), ground(rx, rz)) + 0.1, z });
  }
  // (laid in one even fall: no length of it lies below the line between its neighbours)
  for (let pass = 0; pass < 3; pass++) for (let i = 1; i < strip.length - 1; i++) strip[i].y = Math.max(strip[i].y, (strip[i - 1].y + strip[i + 1].y) / 2);
  hull.add(road, () => ribbon(road, strip, STRIP.width, PACKED));
  // Its sides: the packed snow stands proud of the field, most of all down the low side, and a bank
  // of snow slopes away from it all the way round, both ends included.
  hull.add(snow, () => {
    banks(snow, strip, STRIP.width, BANK, ground, 3);
    bankEnds(snow, strip, STRIP.width, BANK, ground, 3);
  }, true, false);
  /** the strip's surface, s metres down it and `off` to the left of its middle */
  const onStrip = (s: number, off = 0): P3 => {
    const k = Math.min(Math.max((s + BACK) / 6.16, 0), strip.length - 1.001);
    const i = Math.floor(k);
    const [x, z] = along(s, off);
    return { x, y: strip[i].y + (strip[i + 1].y - strip[i].y) * (k - i), z };
  };
  // the marks her skis have left down the middle of it, many times over
  for (const off of [-1.25, 1.25]) {
    for (let s = 2; s < STRIP.length - 4; s += 6) {
      const a = onStrip(s, off - 0.17), b = onStrip(s, off + 0.17), c = onStrip(s + 6, off + 0.17), d = onStrip(s + 6, off - 0.17);
      upQuad(snow.reset(), [a.x, a.y + 0.025, a.z], [b.x, b.y + 0.025, b.z], [c.x, c.y + 0.025, c.z], [d.x, d.y + 0.025, d.z], [0, 0, 0.3, 1], [0.5, 0.55, 0.72]);
    }
  }
  // a flare pot burning at every dozen paces down both edges, a pole with a rag at every other, two tall ones at the end
  const GAP = STRIP.length / 12;
  for (let i = 0; i <= 12; i++) {
    const s = i * GAP;
    for (const side of [-1, 1]) {
      const f = onStrip(s, side * (half + 0.35));
      f.y = Math.max(f.y, ground(f.x, f.z) + 0.02);
      bits.reset().translate(f.x, f.y - 0.06, f.z).prism(0.15, 0.12, 0.26, 6, { color: [0.2, 0.2, 0.24], colorTop: [0.34, 0.34, 0.4], capTop: true });
      bits.reset().translate(f.x, f.y + 0.2, f.z).prism(0.06, 0.02, 0.14, 4, { color: [1.9, 1.1, 0.35], colorTop: [1.9, 0.75, 0.2] });
      // (a naked flame, and meant to be seen from the air: it carries a long way)
      lamps.push({ at: { x: f.x, y: f.y + 0.36, z: f.z }, color: [1.9, 0.95, 0.34], size: 1.15, flame: 0.45 });
      lights.push({ pos: [f.x, f.y + 0.55, f.z], color: [1.3, 0.68, 0.3], range: 6.5 });
      if (i % 2 === 0 || i === 12) {
        const p = onStrip(s, side * (half + 1.1));
        p.y = ground(p.x, p.z);
        const h = i === 12 ? 3.2 : 2.1;
        bits.reset().translate(p.x, p.y - 0.4, p.z).box(0.07, h + 0.4, 0.07, STAKE);
        bits.reset().translate(p.x, p.y + h - 0.3, p.z).rotateY(DOWNWIND).translate(0, 0, 0.2).box(0.02, 0.2, 0.4, EMBER);
      }
    }
  }
  const plane = onStrip(4);

  /* ---- the yard: trodden snow from the foot of the steps to the hut, the fire, the fuel and the aeroplane ---- */

  const [hx0, hz0] = at(HUT[0], HUT[1]);
  const hutYaw = Math.atan2(Math.sin((HUT_FACES * Math.PI) / 180), -Math.cos((HUT_FACES * Math.PI) / 180));
  const [cs, sn] = [Math.cos(hutYaw), Math.sin(hutYaw)];
  /** a place given in the hut's own terms (x along its front, to the left of somebody coming out; z out from its middle) */
  const hutXZ = (x: number, z: number): [number, number] => [hx0 + x * cs + z * sn, hz0 - x * sn + z * cs];
  const FIRE: [number, number] = [3.0, 5.0];
  const POLE = along(5, -7.6);
  const FUEL = along(-6, -14);
  const [footX, footZ] = at(old.foot.t, old.foot.n);
  // (the ways he walks: where the snow is trodden darkest)
  const walks: [number, number, number, number][] = [
    [...hutXZ(-1.55, 2.2), footX, footZ],
    [...hutXZ(-1.55, 2.2), ...hutXZ(FIRE[0] - 0.8, FIRE[1] - 0.6)],
    [...hutXZ(FIRE[0], FIRE[1] + 1), ...along(1, -2.5)],
    [...hutXZ(FIRE[0], FIRE[1] + 1), POLE[0], POLE[1]],
    [footX, footZ, FUEL[0], FUEL[1] + 1.2],
    [FUEL[0], FUEL[1], ...along(3, -6.2)],
  ];
  const trodden = (x: number, z: number) => {
    let best = 9;
    for (const [ax, az, bx, bz] of walks) {
      const [dx, dz] = [bx - ax, bz - az];
      const k = Math.min(1, Math.max(0, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz)));
      best = Math.min(best, Math.hypot(x - ax - dx * k, z - az - dz * k));
    }
    return Math.exp(-((best / 1.5) ** 2));
  };
  const YS = { s0: -25, off0: -17.5, cell: 2, rows: 18, cols: 15 };
  const yard = Sheet.make(YS.rows, YS.cols, (r, c) => {
    const [s, off] = [YS.s0 + r * YS.cell, YS.off0 + c * YS.cell];
    const [x, z] = along(s, off);
    const edge = r === 0 || c === 0 || r === YS.rows - 1 || c === YS.cols - 1;
    // (it goes under the strip, and into the ground round its own edge)
    const sunk = edge || (s > -BACK - 1 && Math.abs(off) < half + 0.6);
    return [x, ground(x, z) + (sunk ? -0.16 : 0.06), z];
  });
  hull.add(snow, () => yard.draw(snow, (r, c) => {
    const p = yard.get(r, c);
    return mixc(mulc(BANK, 1.04), mulc(PACKED, 1.08), trodden(p[0], p[2]) * 0.8);
  }, 0.4), true, false);
  const yardY = (x: number, z: number) => ground(x, z);

  /* ---- the hut ---- */

  const [HL, HD, HH, RISE] = [5.0, 3.4, 2.3, 1.3];
  let fy = -Infinity;
  for (const [x, z] of [[-HL / 2, -HD / 2], [HL / 2, -HD / 2], [HL / 2, HD / 2], [-HL / 2, HD / 2], [0, 0]]) fy = Math.max(fy, ground(...hutXZ(x, z)));
  fy += 0.2;
  const inHut = (b: Builder) => b.reset().translate(hx0, fy, hz0).rotateY(hutYaw);
  /** a point of the hut, in the world */
  const hw = (p: V3): V3 => {
    const [x, z] = hutXZ(p[0], p[2]);
    return [x, fy + p[1], z];
  };
  // a footing of stone under it, level whatever the snow does
  hull.add(stone, () => inHut(stone).translate(0, -1.1, 0).box(HL + 0.24, 1.1, HD + 0.24, [0.4, 0.42, 0.5], [0.66, 0.68, 0.78], 0.4), false);
  // its walls: weatherboard, with lit windows where the bays of the texture have them
  const K = 0.4;
  const strip2 = (b: Builder, p0: V3, p1: V3, win: boolean) => {
    const w = Math.hypot(p1[0] - p0[0], p1[2] - p0[2]);
    const [u0, u1] = win ? [2 / 32, 14 / 32] : [0.52, 0.52 + w * K];
    b.quad(p0, p1, [p1[0], p1[1] + HH, p1[2]], [p0[0], p0[1] + HH, p0[2]], [u0, 0.02, u1, 0.02 + HH * K], WALL_A, WALL_A, WALL_B, WALL_B);
  };
  /** a wall from one corner to the next (as seen from outside, left to right): the widths of its bays, a window in those marked */
  const wall = (from: [number, number], to: [number, number], bays: [number, boolean][]) => {
    const len = Math.hypot(to[0] - from[0], to[1] - from[1]);
    let d = 0;
    for (const [w, win] of bays) {
      const p = (k: number): V3 => [from[0] + ((to[0] - from[0]) * k) / len, 0, from[1] + ((to[1] - from[1]) * k) / len];
      strip2(inHut(lit), p(d), p(d + w), win);
      d += w;
    }
  };
  const [X, Z] = [HL / 2, HD / 2];
  hull.add(lit, () => {
    wall([-X, Z], [X, Z], [[0.5, false], [0.9, false], [0.7, false], [0.94, true], [0.94, true], [1.02, false]]);                 // the front: door, then the window on the yard
    wall([X, Z], [X, -Z], [[1.13, false], [1.13, false], [1.14, false]]);                                                        // the weather end: blind
    wall([X, -Z], [-X, -Z], [[1, false], [1, false], [1, false], [1, false], [1, false]]);                                       // the back
    wall([-X, -Z], [-X, Z], [[1.23, false], [0.94, true], [1.23, false]]);                                                       // the end that looks up the steps
  }, false);
  for (const s of [-1, 1]) {
    // the gables
    inHut(lit).tri([s * X, HH, s * Z], [s * X, HH, -s * Z], [s * X, HH + RISE, 0], [0.52, 0.1], [0.98, 0.1], [0.75, 0.62], WALL_B, WALL_B, WALL_B);
    for (const sz of [-1, 1]) inHut(wood).translate(s * X, 0, sz * Z).box(0.1, HH, 0.1, BARK, TIMBER);
  }
  // the roof: boards, deep in snow, with ice along the eave over the door
  const [OE, OG, TH] = [0.48, 0.36, 0.3];
  const drop = (OE * RISE) / Z;
  for (const s of [-1, 1]) {
    const ridge = (x: number, lift = 0): V3 => [x, HH + RISE + lift, 0];
    const eave = (x: number, lift = 0): V3 => [x, HH - drop + lift, s * (Z + OE)];
    hull.add(wood, () => inHut(wood).quad(eave(-X - OG), eave(X + OG), ridge(X + OG), ridge(-X - OG), [0, 0, 3, 1], mulc(TIMBER, 0.7)), true, false);
    inHut(snow);
    const out: V3 = [0, 0.5, s];
    const top = (a: V3, b: V3, c: V3, d: V3, col: RGB, col2: RGB) => {
      // (each face of the snow, wound to be seen from outside whichever slope it is on)
      const n = [(b[1] - a[1]) * (c[2] - a[2]) - (b[2] - a[2]) * (c[1] - a[1]), (b[2] - a[2]) * (c[0] - a[0]) - (b[0] - a[0]) * (c[2] - a[2]), (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0])];
      if (n[0] * out[0] + n[1] * out[1] + n[2] * out[2] >= 0) snow.quad(a, b, c, d, [0, 0, 2, 1], col, col, col2, col2);
      else snow.quad(a, d, c, b, [0, 0, 2, 1], col, col2, col2, col);
    };
    const lip = TH * 0.72;
    top(eave(-X - OG, lip), eave(X + OG, lip), ridge(X + OG, TH), ridge(-X - OG, TH), [0.9, 0.95, 1.06], SNOW);
    top(eave(-X - OG, -0.04), eave(X + OG, -0.04), eave(X + OG, lip), eave(-X - OG, lip), [0.72, 0.78, 0.94], [0.9, 0.95, 1.06]);
    // (its two ends, over the gables)
    for (const e of [-1, 1]) {
      out[0] = e * 3;
      top(eave(e * (X + OG), -0.04), ridge(e * (X + OG), -0.04), ridge(e * (X + OG), TH), eave(e * (X + OG), lip), [0.78, 0.84, 0.98], [0.9, 0.95, 1.06]);
      out[0] = 0;
    }
    bar(wood, hw(eave(-X - OG, -0.07)), hw(eave(X + OG, -0.07)), 0.09, mulc(TIMBER, 0.8));
  }
  for (let i = 0; i < 9; i++) {
    const x = -2.5 + i * 0.62 + ((i * 7) % 3) * 0.08;
    inHut(snow).translate(x, HH - drop - 0.03, Z + OE - 0.03).rotateX(Math.PI).prism(0.04, 0, 0.22 + ((i * 5) % 4) * 0.09, 4, { color: SNOW, colorTop: [0.78, 0.92, 1.16] });
  }
  // the door, its frame, a step up to it; shutters and a sill to the window
  const DX = -1.55;
  inHut(wood).translate(DX, 0, Z + 0.03).box(0.86, 1.95, 0.06, DOOR, mulc(DOOR, 1.25), 1.4);
  for (const s of [-1, 1]) inHut(wood).translate(DX + s * 0.47, 0, Z + 0.04).box(0.08, 2.03, 0.09, TIMBER, [0.72, 0.56, 0.44]);
  inHut(wood).translate(DX, 1.95, Z + 0.04).box(1.02, 0.09, 0.09, [0.72, 0.56, 0.44]);
  inHut(bits).translate(DX + 0.3, 1.0, Z + 0.07).box(0.05, 0.12, 0.05, [0.9, 0.75, 0.4]);
  hull.add(stone, () => inHut(stone).translate(DX, -0.5, Z + 0.42).box(1.2, 0.46, 0.6, [0.4, 0.42, 0.5], [0.7, 0.72, 0.82], 0.6));
  inHut(snow).translate(DX + 0.42, -0.04, Z + 0.5).box(0.3, 0.06, 0.4, SNOW);
  for (const x of [-0.62, 1.7]) inHut(wood).translate(x, 0.74, Z + 0.035).box(0.4, 1.04, 0.045, [0.3, 0.42, 0.36], [0.4, 0.56, 0.48], 1.5);
  inHut(wood).translate(0.54, 0.66, Z + 0.07).box(2.0, 0.06, 0.16, [0.72, 0.56, 0.44]);
  inHut(snow).translate(0.54, 0.72, Z + 0.08).box(1.9, 0.05, 0.14, SNOW);
  // firewood under the eave, an axe in the block beside it; skis and a shovel stood by the door
  for (let r = 0; r < 3; r++) {
    for (let c = 0; c < 4 - (r % 2); c++) {
      const [x, y] = [2.02 + (c - 1.5 + (r % 2) * 0.5) * 0.235, 0.12 + r * 0.205];
      // (laid end on to the yard)
      inHut(wood).translate(x, y, Z + 0.06).rotateX(Math.PI / 2).prism(0.115, 0.11, 0.46 + ((r + c) % 2) * 0.05, 6, { color: BARK, colorTop: [0.78, 0.66, 0.52], capTop: true });
    }
  }
  inHut(snow).translate(2.02, 0.66, Z + 0.3).box(0.9, 0.07, 0.5, SNOW);
  hull.add(wood, () => inHut(wood).translate(2.02, -0.2, Z + 0.3).box(1.0, 0.82, 0.5, mulc(BARK, 0.5)), false);
  for (const [x, lean] of [[-2.28, 0.1], [-2.14, 0.13]]) inHut(bits).translate(x, -0.15, Z + 0.3).rotateX(-lean).box(0.09, 1.9, 0.028, mulc(EMBER, 0.7), EMBER);
  // (the shovel is stuck in the snow at the corner of the stack)
  inHut(bits).translate(1.32, -0.3, Z + 0.78).rotateZ(0.07).box(0.045, 1.45, 0.045, [0.5, 0.4, 0.3], [0.7, 0.56, 0.42]);
  inHut(bits).translate(1.32, -0.34, Z + 0.78).rotateZ(0.07).box(0.26, 0.34, 0.03, [0.34, 0.36, 0.44]);
  // the stovepipe, through the back of the roof near the weather end, with its cap
  const pipeAt: V3 = [1.45, HH + RISE * (1 - 0.8 / Z), -0.8];
  inHut(bits).translate(pipeAt[0], pipeAt[1] - 0.25, pipeAt[2]).prism(0.085, 0.085, 1.25, 6, { color: IRON, colorTop: [0.3, 0.3, 0.36] });
  inHut(bits).translate(pipeAt[0], pipeAt[1] + 1.06, pipeAt[2]).prism(0.2, 0.04, 0.13, 6, { color: IRON, colorTop: [0.3, 0.3, 0.36] });
  const [smx, smz] = hutXZ(pipeAt[0], pipeAt[2]);
  const smoke = { x: smx, y: fy + pipeAt[1] + 1.25, z: smz };
  // the lamp at the corner by the door, on its bracket (it is what somebody coming down the steps
  // makes for), and what the windows throw on the snow
  const [dlx, dlz] = hutXZ(-X - 0.2, Z + 0.34);
  bar(wood, hw([-X, 2.1, Z]), hw([-X - 0.24, 2.16, Z + 0.4]), 0.05, TIMBER);
  bar(bits, [dlx, fy + 2.14, dlz], [dlx, fy + 2.04, dlz], 0.014, IRON);
  const doorLamp = lantern(kit, lamps, lights, dlx, fy + 1.62, dlz, { s: 1.12, glow: 0.72, range: 7.5, light: [1.3, 0.78, 0.34], flame: 0.18, snow: false, yaw: hutYaw });
  for (const [x, z, size] of [[0.54, Z + 0.3, 1.25], [-X - 0.3, 0, 1.0]] as const) {
    const [wx, wz] = hutXZ(x, z);
    lamps.push({ at: { x: wx, y: fy + 1.24, z: wz }, color: [1.25, 0.78, 0.36], size, flame: 0.05 });
    const [ox, oz] = hutXZ(x * 1.25, z > 1 ? z + 0.8 : 0);
    lights.push({ pos: [ox, fy + 1.3, oz], color: [0.9, 0.55, 0.25], range: 6.5 });
  }

  /* ---- the fire barrel, and the bench by it ---- */

  const [bx, bz] = hutXZ(FIRE[0], FIRE[1]);
  const by = yardY(bx, bz) + 0.06;
  for (let i = 0; i < 3; i++) stone.reset().translate(bx + Math.sin(i * 2.1) * 0.24, by - 0.06, bz + Math.cos(i * 2.1) * 0.24).rotateY(i).box(0.22, 0.16, 0.16, [0.3, 0.3, 0.36], [0.5, 0.5, 0.58], 1.5);
  hull.add(bits, () => bits.reset().translate(bx, by + 0.08, bz).prism(0.29, 0.3, 0.86, 8, { color: [0.2, 0.1, 0.08], colorTop: [0.42, 0.2, 0.12] }), false);
  for (const hy of [0.34, 0.66]) bits.reset().translate(bx, by + hy, bz).prism(0.315, 0.315, 0.03, 8, { color: [0.16, 0.09, 0.08] });
  bits.reset().translate(bx, by + 0.62, bz).prism(0.285, 0.285, 0.1, 8, { color: [0.1, 0.05, 0.04], colorTop: [1.6, 0.6, 0.16], capTop: true });
  /** a piece of flame, or of lit glass: it shines whatever the light is */
  const glowQuad = (a: V3, b: V3, c: V3, d: V3) => {
    lit.reset().quad(a, b, c, d, GLASS);
    lit.quad(a, d, c, b, GLASS);
  };
  // (the holes punched round its foot, and the fire standing out of the top)
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2 + 0.39;
    const [ox, oz, tx, tz] = [Math.sin(a) * 0.305, Math.cos(a) * 0.305, Math.cos(a) * 0.045, -Math.sin(a) * 0.045];
    glowQuad([bx + ox - tx, by + 0.2, bz + oz - tz], [bx + ox + tx, by + 0.2, bz + oz + tz], [bx + ox + tx, by + 0.29, bz + oz + tz], [bx + ox - tx, by + 0.29, bz + oz - tz]);
  }
  for (let i = 0; i < 3; i++) {
    const a = i * 1.05 + 0.3;
    const [tx, tz] = [Math.sin(a) * 0.17, Math.cos(a) * 0.17];
    const h = 0.4 + i * 0.09;
    glowQuad([bx - tx, by + 0.86, bz - tz], [bx + tx, by + 0.86, bz + tz], [bx + tx * 0.2, by + 0.86 + h, bz + tz * 0.2], [bx - tx * 0.4, by + 0.86 + h * 0.7, bz - tz * 0.4]);
  }
  const fire = { x: bx, y: by + 1.12, z: bz };
  lamps.push({ at: fire, color: [1.7, 0.85, 0.3], size: 1.3, flame: 0.5 });
  lights.push({ pos: [bx, by + 1.3, bz], color: [1.7, 0.9, 0.38], range: 8.5 });
  // the bench: a split log on two short ones, on the hut's side of the fire, looking across it at the aeroplane
  const toPlane = Math.atan2(plane.x - bx, plane.z - bz);
  const [qx, qz] = [bx - Math.sin(toPlane) * 1.75, bz - Math.cos(toPlane) * 1.75];
  const qy = yardY(qx, qz) + 0.06;
  for (const s of [-0.6, 0.6]) {
    const [lx, lz] = [qx + Math.cos(toPlane) * s, qz - Math.sin(toPlane) * s];
    hull.add(wood, () => log(wood, [lx, qy - 0.1, lz], [lx, qy + 0.37, lz], 0.14, 0.13), false);
  }
  hull.add(wood, () => wood.reset().translate(qx, qy + 0.36, qz).rotateY(toPlane).box(1.7, 0.1, 0.36, TIMBER, [0.74, 0.6, 0.48], 1.2), false);
  // (a blanket folded on one end of it, and his flask on the snow beside)
  stone.reset().translate(qx + Math.cos(toPlane) * 0.52, qy + 0.46, qz - Math.sin(toPlane) * 0.52).rotateY(toPlane).box(0.44, 0.07, 0.34, [0.5, 0.2, 0.18], [0.7, 0.3, 0.24], 2);
  bits.reset().translate(qx - Math.cos(toPlane) * 1.05, qy - 0.02, qz + Math.sin(toPlane) * 1.05).prism(0.045, 0.045, 0.24, 6, { color: [0.2, 0.36, 0.3], colorTop: [0.3, 0.5, 0.42], capTop: true });
  const fireSeat: V3 = [qx - Math.cos(toPlane) * 0.2, qy + 0.46, qz + Math.sin(toPlane) * 0.2];
  interactables.push({
    id: 'fire-bench',
    label: 'Sit by the fire',
    center: new Vector3(fireSeat[0], fireSeat[1] + 0.15, fireSeat[2]),
    radius: 0.6,
    reach: 3.6,
    walkOnly: true,
    marker: false,
    hidden: () => engine.down,
    onClick: () => {
      engine.sit(fireSeat, (Math.atan2(plane.x - qx, -(plane.z - qz)) * 180) / Math.PI, -3);
      engine.audio.noise({ dur: 0.2, gain: 0.06, type: 'lowpass', f: [800, 300], attack: 0.04 });
    },
  });

  /* ---- the pilot: by his fire, on the far side of it from whoever comes down the steps ---- */

  const [kx, kz] = hutXZ(FIRE[0] + 1.05, FIRE[1] + 0.15);
  const ky = yardY(kx, kz) + 0.06;
  const pilot = new Figure(engine, PILOT);
  kit.root.add(pilot.object);
  pilot.object.position.set(kx, ky, kz);
  pilot.object.rotation.y = -Math.atan2(footX - kx, -(footZ - kz));
  pilot.pose = 'stand';
  kit.solid.circle(kx, kz, 0.26, ky - 0.5, ky + 1.9);
  const pilotHead = new Vector3(kx, ky + 1.95, kz);
  const pilotFace = new Vector3(kx, ky + 1.6, kz);
  const says = parseScript(PILOT_SAYS);
  const met = { greeted: false, talked: false, eye: new Vector3() };
  interactables.push({
    id: 'pilot',
    label: 'Talk to the pilot',
    center: pilotFace,
    radius: 0.5,
    anchor: pilotHead,
    reach: 4.2,
    walkOnly: true,
    marker: false,
    hidden: () => engine.talk.open,
    onClick: () => {
      if (engine.talk.open) return;
      engine.talk.begin({ name: 'The pilot', figure: pilot, voice: -7 }, says, met.talked ? 'again' : 'start');
      met.talked = true;
    },
  });

  /* ---- the aeroplane's stand: a wall of cut snow on the weather side, the lamp on its pole on the other ---- */

  const stripYaw = Math.atan2(along(1)[0] - along(0)[0], along(1)[1] - along(0)[1]);
  for (let i = 0; i < 12; i++) {
    const p = onField(-2.6 + i * 1.03, half + 0.9 + (i % 2) * 0.1);
    const h = 0.85 + ((i * 7) % 3) * 0.28 - (i === 0 || i === 11 ? 0.3 : 0);
    hull.add(snow, () => snow.reset().translate(p.x, p.y - 0.2, p.z).rotateY(stripYaw + (i % 3) * 0.05).box(0.5, h + 0.2, 0.99, [0.8, 0.86, 1.0], [1.0, 1.05, 1.16], 1), false);
  }
  const py = ground(POLE[0], POLE[1]);
  const POLE_H = 3.7;
  hull.add(wood, () => wood.reset().translate(POLE[0], py - 0.6, POLE[1]).prism(0.1, 0.07, POLE_H + 0.6, 6, { color: [0.5, 0.45, 0.45], colorTop: [0.76, 0.7, 0.7], vRepeat: 3 }), false);
  snow.reset().translate(POLE[0], py + POLE_H, POLE[1]).prism(0.08, 0.04, 0.06, 6, { color: SNOW, capTop: true });
  // (the lamp: a tin shade on an arm, turned on the aeroplane's nose)
  const toNose = Math.atan2(along(6.2)[0] - POLE[0], along(6.2)[1] - POLE[1]);
  const head: V3 = [POLE[0] + Math.sin(toNose) * 0.75, py + POLE_H - 0.42, POLE[1] + Math.cos(toNose) * 0.75];
  bar(bits, [POLE[0], py + POLE_H - 0.25, POLE[1]], [head[0], head[1] + 0.12, head[2]], 0.045, IRON);
  bits.reset().translate(head[0], head[1], head[2]).rotateY(toNose).rotateX(-0.5).prism(0.24, 0.07, 0.17, 8, { color: [0.24, 0.26, 0.32], colorTop: IRON });
  bits.reset().translate(head[0], head[1] - 0.03, head[2]).rotateY(toNose).rotateX(-0.5).prism(0.09, 0.09, 0.07, 6, { color: [1.9, 2.3, 2.9], colorTop: [1.9, 2.3, 2.9], capBottom: true });
  lamps.push({ at: { x: head[0], y: head[1] - 0.04, z: head[2] }, color: COLD, size: 1.0, flame: 0 });
  lights.push({ pos: [head[0] + Math.sin(toNose) * 1.2, head[1] - 0.5, head[2] + Math.cos(toNose) * 1.2], color: [0.72, 1.0, 1.55], range: 13 });

  // the string of small lamps from the hut's eave to that pole, by way of a tall stake in the yard
  {
    const [ex, ez] = hutXZ(X + OG - 0.05, Z + OE - 0.05);
    const [mx, mz] = [(ex + POLE[0]) / 2 + 0.6, (ez + POLE[1]) / 2 - 0.4];
    const my = yardY(mx, mz);
    hull.add(wood, () => log(wood, [mx, my - 0.5, mz], [mx, my + 3.15, mz], 0.06, 0.045), false);
    const pts: V3[] = [[ex, fy + HH - drop + 0.02, ez], [mx, my + 3.1, mz], [POLE[0], py + POLE_H - 0.6, POLE[1]]];
    for (let j = 0; j < 2; j++) {
      const [a, b] = [pts[j], pts[j + 1]];
      const SAG = 0.5;
      rope(wood, a, b, SAG, 0.02, [0.12, 0.12, 0.14], 6);
      for (let i = 1; i <= 4; i++) {
        const k = i / 5;
        const c: V3 = [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k - SAG * 4 * k * (1 - k) - 0.1, a[2] + (b[2] - a[2]) * k];
        bits.reset().translate(c[0], c[1] + 0.04, c[2]).box(0.035, 0.05, 0.035, IRON);
        glowQuad([c[0] - 0.035, c[1] - 0.04, c[2]], [c[0] + 0.035, c[1] - 0.04, c[2]], [c[0] + 0.035, c[1] + 0.04, c[2]], [c[0] - 0.035, c[1] + 0.04, c[2]]);
        glowQuad([c[0], c[1] - 0.04, c[2] - 0.035], [c[0], c[1] - 0.04, c[2] + 0.035], [c[0], c[1] + 0.04, c[2] + 0.035], [c[0], c[1] + 0.04, c[2] - 0.035]);
        lamps.push({ at: { x: c[0], y: c[1], z: c[2] }, color: [1.4, 0.9, 0.46], size: 0.2, flame: 0.06 });
        if (i % 2) lights.push({ pos: [c[0], c[1] - 0.2, c[2]], color: [0.6, 0.36, 0.17], range: 4.2 });
      }
    }
  }

  /* ---- fuel, out at the edge of the yard: drums on sleepers, a sheet over some, a lantern of their own ---- */

  {
    const [fx, fz] = FUEL;
    const fg = yardY(fx, fz) + 0.05;
    const place = (b: Builder) => b.reset().translate(fx, fg, fz).rotateY(stripYaw + 0.5);
    for (const z of [-0.45, 0.45]) hull.add(wood, () => place(wood).translate(0.2, -0.12, z).box(3.3, 0.2, 0.2, BARK, TIMBER, 1), false);
    const cols: RGB[] = [EMBER, [0.3, 0.42, 0.72], [0.72, 0.74, 0.8], EMBER, [0.3, 0.42, 0.72]];
    cols.forEach((col, i) => {
      const [lx, lz] = [-1.1 + i * 0.63, i % 2 ? 0.34 : -0.3];
      const [wx, wz] = [fx + lx * Math.cos(stripYaw + 0.5) + lz * Math.sin(stripYaw + 0.5), fz - lx * Math.sin(stripYaw + 0.5) + lz * Math.cos(stripYaw + 0.5)];
      drum(kit, wx, fg + 0.08, wz, col);
    });
    // (one standing apart with the pump in it, and a sheet thrown over the far three)
    const [ux, uz] = [fx + 2.5 * Math.cos(stripYaw + 0.5), fz - 2.5 * Math.sin(stripYaw + 0.5)];
    drum(kit, ux, yardY(ux, uz) + 0.02, uz, [0.5, 0.26, 0.14]);
    bits.reset().translate(ux, yardY(ux, uz) + 0.92, uz).box(0.07, 0.55, 0.07, [0.3, 0.32, 0.38]);
    bits.reset().translate(ux, yardY(ux, uz) + 1.42, uz).rotateY(0.6).translate(0.16, 0, 0).box(0.36, 0.05, 0.05, [0.3, 0.32, 0.38]);
    // (the stone's texture is a dark one: the sheet's colours are raised to suit)
    const sheet = mulc(CANVAS, 2);
    place(stone).quad([-0.2, 1.13, -0.75], [1.7, 1.13, -0.75], [1.7, 1.13, 0.8], [-0.2, 1.13, 0.8], [0, 0, 2, 2], sheet);
    place(stone).quad([-0.2, 1.13, 0.8], [1.7, 1.13, 0.8], [1.8, 0.18, 1.05], [-0.3, 0.18, 1.05], [0, 0, 2, 1], mulc(sheet, 0.8), mulc(sheet, 0.8), mulc(sheet, 0.6), mulc(sheet, 0.6));
    place(stone).quad([1.7, 1.13, -0.75], [1.7, 1.13, 0.8], [2.0, 0.3, 0.9], [2.0, 0.3, -0.85], [0, 0, 2, 1], mulc(sheet, 0.85), mulc(sheet, 0.85), mulc(sheet, 0.65), mulc(sheet, 0.65));
    place(snow).translate(0.75, 1.14, 0).box(1.5, 0.06, 1.2, SNOW);
    const [sx, sz] = [fx - 2.0 * Math.cos(stripYaw + 0.5), fz + 2.0 * Math.sin(stripYaw + 0.5)];
    lampStake(kit, lamps, lights, { x: sx, y: yardY(sx, sz), z: sz }, 1.75, Math.atan2(fx - sx, fz - sz), { glow: 0.55, range: 8.5 });
  }

  /* ---- the windsock: a tall pole on the open side, a lamp on it to see the sock by ---- */

  const sockAt = onField(-6, 14);
  hull.add(wood, () => wood.reset().translate(sockAt.x, sockAt.y - 0.5, sockAt.z).prism(0.09, 0.05, SOCK_H + 0.5, 5, { color: [0.55, 0.5, 0.5], colorTop: [0.8, 0.75, 0.75], vRepeat: 4 }), false);
  bits.reset().translate(sockAt.x, sockAt.y + SOCK_H - 0.02, sockAt.z).box(0.1, 0.12, 0.1, [0.3, 0.32, 0.38]);
  {
    const up = Math.atan2(-Math.sin(DOWNWIND), -Math.cos(DOWNWIND));
    const y = sockAt.y + SOCK_H - 1.25;
    const [ax, az] = [sockAt.x + Math.sin(up) * 0.5, sockAt.z + Math.cos(up) * 0.5];
    bar(bits, [sockAt.x, y + 0.5, sockAt.z], [ax, y + 0.52, az], 0.035, IRON);
    lantern(kit, lamps, lights, ax, y + 0.06, az, { s: 1.15, glow: 0.6, range: 7, snow: false });
    bar(bits, [ax, y + 0.5, az], [ax, y + 0.48, az], 0.014, IRON);
  }

  /* ---- her covers: one wing's still on her and the engine's quilt (hung on her in `attach`); the other wing's lying by its tip ---- */

  const heap = (b: Builder, x: number, y: number, z: number, turn: number) => {
    b.reset().translate(x, y, z).rotateY(turn);
    upQuad(b, [-1.2, 0.02, -0.5], [1.2, 0.02, -0.5], [1.1, 0.2, 0], [-1.1, 0.24, 0], [0, 0, 2, 1], mulc(CANVAS, 0.7), mulc(CANVAS, 0.7), CANVAS, CANVAS);
    upQuad(b, [-1.1, 0.24, 0], [1.1, 0.2, 0], [1.25, 0.02, 0.55], [-1.25, 0.02, 0.55], [0, 0, 2, 1], CANVAS, CANVAS, mulc(CANVAS, 0.75), mulc(CANVAS, 0.75));
    upQuad(b, [-0.7, 0.26, -0.2], [0.6, 0.24, -0.25], [0.7, 0.3, 0.2], [-0.6, 0.33, 0.24], [0, 0, 1, 1], mulc(CANVAS, 1.15));
  };
  {
    const p = onStrip(4.2, -(half - 0.4));
    heap(bits, p.x, p.y, p.z, stripYaw + 0.3);
  }
  const shed = new Builder();
  {
    const p = onStrip(3.4, half - 0.5);
    heap(shed, p.x, p.y, p.z, stripYaw - 0.2);
  }
  const canvasMat = psxMaterial(engine.shared, { map: kit.local.panel, vertexColors: true, twoSided: true });
  const shedMesh = new Mesh(shed.build(), canvasMat);
  shedMesh.frustumCulled = false;
  shedMesh.visible = false;
  kit.root.add(shedMesh);
  let covers: Mesh | null = null;
  let craft: Plane | null = null;
  let flown = false;

  /* ---- what goes on there ---- */

  const u = engine.shared;
  const mid = new Vector3(bx, by, bz);
  let wasShown = false;
  return {
    plane,
    heading: STRIP_HEADING,
    strip,
    lamps,
    lights,
    sock: { x: sockAt.x, y: sockAt.y + SOCK_H, z: sockAt.z },
    downwind: DOWNWIND,
    board: old.board,
    smoke,
    interactables,
    dispose: () => pilot.dispose(),
    attach(p) {
      craft = p;
      // (in her own space: nose down -Z, the left wing at -X)
      const c = new Builder();
      const quilt: RGB = [0.7, 0.26, 0.2];
      // (the engine's quilt: over the top of the cowl and down both flanks, open at the front for the propeller)
      const front: [number, number][] = [[-0.47, -0.4], [-0.48, -0.1], [-0.35, 0.14], [0.35, 0.14], [0.48, -0.1], [0.47, -0.4]];
      const back: [number, number][] = [[-0.62, -0.46], [-0.62, 0.0], [-0.48, 0.24], [0.48, 0.24], [0.62, 0.0], [0.62, -0.46]];
      for (let i = 0; i < 5; i++) c.quad([front[i][0], front[i][1], -2.7], [back[i][0], back[i][1], -1.5], [back[i + 1][0], back[i + 1][1], -1.5], [front[i + 1][0], front[i + 1][1], -2.7], [0, 0, 1, 1], i % 2 ? quilt : mulc(quilt, 0.82));
      // the wing's cover: over the top of it from root to tip, turned down over both edges
      const sec = (x: number): V3[] => {
        const t = (Math.abs(x) - 0.5) / 4.8;
        const [yu, th] = [0.74 + 0.16 * t, 0.17 - 0.06 * t];
        return [[x, yu - 0.05, -0.87], [x, yu + th * 0.6, -0.86], [x, yu + th + 0.035, -0.32], [x, yu + 0.07, 0.8], [x, yu - 0.08, 0.83]];
      };
      const xs = [-0.56, -2.1, -3.7, -5.36];
      for (let i = 0; i < 3; i++) {
        const [a, b] = [sec(xs[i]), sec(xs[i + 1])];
        for (let j = 0; j < 4; j++) c.quad(a[j], a[j + 1], b[j + 1], b[j], [0, 0, 1, 1], j === 1 || j === 2 ? CANVAS : mulc(CANVAS, 0.74), j === 1 || j === 2 ? mulc(CANVAS, 1.1) : mulc(CANVAS, 0.74));
      }
      covers = new Mesh(c.build(), canvasMat);
      covers.frustumCulled = false;
      p.o.object.add(covers);
    },
    update(dt, time, shown) {
      old.update(dt, time, shown);
      if (!shown && !wasShown) return;
      wasShown = shown;
      // her covers come off when somebody gets in (and lie by the wall after that)
      if (craft?.occupied) flown = true;
      if (covers) covers.visible = !flown;
      shedMesh.visible = flown;
      if (!shown || dt <= 0) return;
      const cam = engine.camera.position;
      const far = cam.distanceTo(mid);
      // the pilot: he looks at whoever comes near, and nods to them the first time
      const near = cam.distanceTo(pilotFace);
      pilot.gaze = near < 9 || engine.talk.open ? met.eye.copy(cam) : null;
      if (!met.greeted && near < 6.5 && engine.exploring) {
        met.greeted = true;
        pilot.emote('nod');
      }
      pilot.update(dt, time);
      pilot.headPos(pilotHead).y += 0.22;
      pilot.eyePos(pilotFace);
      // sparks off the fire, for anybody near enough to see them
      if (far < 70 && kit.rand() < dt * 3.2) {
        kit.puffs.spawn({ x: fire.x + (kit.rand() - 0.5) * 0.3, y: fire.y, z: fire.z + (kit.rand() - 0.5) * 0.3, vx: 0.5 + kit.rand() * 0.3, vy: 1.1 + kit.rand() * 0.9, vz: 0.2, life: 0.8 + kit.rand() * 0.7, size: 0.05, grow: 0.5, color: [1.9, 1.0, 0.35], fade: [1.2, 0.3, 0.1], alpha: 0.95, drag: 0.5, wander: 0.9 });
      }
      // Near to, the fire, the lamp on the pole and the lamp by the door are real lights: they fall
      // on the aeroplane and on whoever is about. (The bend's own lamps, which these are borrowed
      // from, are a hillside away and light nothing that can be seen from here.)
      if (far < 85) {
        const fl = 0.8 + 0.2 * Math.sin(time * 9.1) * Math.sin(time * 5.3 + 1);
        // (kept low: the snow they stand on has their light worked into it already)
        pointLight(u, 0, fire.x, fire.y + 0.1, fire.z, 7.5, 1.2 * fl, 0.62 * fl, 0.26 * fl);
        pointLight(u, 3, head[0], head[1] - 0.2, head[2], 16, 0.75, 1.05, 1.65);
        pointLight(u, 1, doorLamp.x, doorLamp.y, doorLamp.z, 5.5, 0.8, 0.46, 0.2);
      }
    },
    tick(dt, pl, v) {
      old.tick(dt, pl, v);
    },
    explore(on) {
      old.explore(on);
      if (on) return;
      flown = false;
      met.greeted = false;
    },
  };
}
