// THE TOWN AT THE FOOT OF THE ROAD
// A hot-spring village at the end of a branch line, shut in by winter. From the
// bend it is a scatter of lights; every one of them turns out to be somebody's
// window, or a lamp on a pole in a street.
//
// HOW IT IS LAID OUT (t runs along the valley, n out across it; the river runs
// along t, the railway beyond it)
//   The pass road comes down to the valley floor and becomes MAIN STREET
//   (t = 110), which runs straight out to the river, over the BRIDGE, across
//   the station forecourt and over the line by a level crossing (station.ts).
//   Two streets cross it, both following the river as the first houses did:
//     UPPER STREET, a hundred and twenty metres back from the water, crossing
//       Main Street at the SQUARE (the post office stands there, and people stop to talk);
//     RIVER STREET, under the levee, crossing at the foot of the bridge.
//   Four LANES run between those two, and one of them goes on up the slope to
//   the last houses. The streets were there first and the houses came after:
//   each street finds its own way between the plots (see `route`), and every
//   house has a door on the side nearest a street and a trodden path to it.
//   The few lights that turn out to be in the middle of a street are that
//   street's lamps, on wire poles.
//   On Main Street between the square and the bridge the fronts are something:
//   the bath-house with its chimney, a shuttered shop, the bakery, and on the
//   corner by the bridge an eating place with its lamp lit. Between the eating
//   place and the block north of it a covered lane runs back (arcade.ts).
//
// The houses, the streets and the lamps are always there (the bend sees the
// same scatter of lights it always did: none of them has moved). What is only
// worth its triangles from near by is built when somebody comes near (the
// station's furniture, the inside of the train, the arcade).
import type { BakedLight } from '../../engine/builder';
import { Builder } from '../../engine/builder';
import { type RGB, rng } from '../../engine/math';
import type { Surface } from '../../engine/surface';
import { type Batch, Frame, type Garb, lantern, person, poleLamp, wires } from './make';
import { type Front, type House, paddock, pollard, stack, streetHouse, trimRoof, verge, wireStreet } from './village';
import { EMBER } from './props';
import { type Hull, type P3, ROAD, banks, nearest, ribbon } from './road';
import { D, FLOOR, N, at, nOf, riverN, tOf } from './terrain';

/** the main street runs straight out along n at this t */
export const MAIN_T = 110;
/** the river's ice, and the top of the bridge */
export const ICE_Y = FLOOR + 1.6;
export const BRIDGE_Y = ICE_Y + 2.7;
/** The railway runs on a low bank, clear of the river it has to cross further down: the top of its
 *  rails. The station's forecourt is made up to the same level, and its platform stands a step over a
 *  metre above that, level with a carriage's floor. */
export const RAIL_Y = FLOOR + 2.6;
export const PLATFORM_Y = RAIL_Y + 1.1;
/** the bridge, in n: foot of the near ramp, the two ends of the level deck, foot of the far ramp */
export const BRIDGE: [number, number, number, number] = [697, 717, 773, 793];
/** half the river's width */
export const RIVER_HALF = 26;
/** where the nose of the train stands when it is in */
export const STOP_T = 200;
// Both ends of the run are inside snow sheds, with a whole train to spare.
export const RUN_IN = -464;
export const RUN_OUT = 910;
/** the platform: from t0 to t1 along the line, between n0 (the town's side) and n1 (its edge) */
export const PLATFORM = { t0: 120, t1: 204, n0: 801.5, n1: 808.4 };
/** the made-up ground the station stands on, from the river wall to the line: t0 to t1 */
export const YARD = { t0: 86, t1: 212 };

/** a box's long (z) side along the mountainside (+t), or straight out across the valley (+n) */
export const YAW_T = Math.atan2(D[0], D[1]);
export const YAW_N = Math.atan2(N[0], N[1]);
export const SNOW: RGB = [1.02, 1.07, 1.18];
const WALL_A: RGB = [0.8, 0.82, 0.92];
const WALL_B: RGB = [1.05, 1.07, 1.16];
export const STONE_A: RGB = [0.55, 0.58, 0.68];
export const STONE_B: RGB = [0.8, 0.84, 0.94];
export const TIMBER: RGB = [0.5, 0.36, 0.3];
const STEEL: RGB = [0.4, 0.42, 0.5];
/** snow that feet have packed down: a path to a door */
export const PACKED: RGB = [0.56, 0.61, 0.78];
const LAMP: RGB = [0.74, 0.74, 0.75];

export interface Address {
  name: string;
  door: P3;
  /** the light in the windows when someone comes to the door */
  windows: P3[];
}

export interface TownLamp {
  at: P3;
  color: RGB;
  size: number;
  flame?: number;
}

/** A street, as its middle line: how wide it is, and what it is to a boot or a tyre. */
export interface Way {
  pts: P3[];
  half: number;
  is: Surface;
}

export interface Town {
  addresses: Address[];
  /** street lamps: lit only for somebody walking about, so the far view keeps its own scatter of lights */
  lamps: TownLamp[];
  /** what those lamps (and the ones that were always there) throw on the things round them */
  lights: BakedLight[];
  /** the middle of the square, where the lanterns go up from */
  square: P3;
  /** people you can say hello to, with what they say */
  folk: { at: P3; says: string[]; r: number }[];
  /** the door of the sorting office */
  depot: P3;
  /** the streets that are not the road down */
  ways: Way[];
  /** smoke comes out here: the bath-house chimney */
  smoke: P3;
  houses: House[];
}

export interface Kit {
  /** walls with windows that glow */
  lit: Builder;
  /** one for each address: windows to light when someone knocks */
  dark: Builder[];
  wood: Builder;
  stone: Builder;
  snow: Builder;
  bits: Builder;
  hull: Hull;
  /** never drawn: floor a little wider than a bridge's deck, so that a wheel which overhangs the edge
   *  (the parapet stops a truck's body, not its corners) still has something under it */
  ghost: Builder;
  /** the land as it is drawn */
  ground(x: number, z: number): number;
}

/** A light of the far view that is somebody's window (or, if `street`, a lamp). */
export interface Spark {
  x: number;
  y: number;
  z: number;
  street: boolean;
}

/** Is this spot on the main street, the bridge or the station yard (which are built by hand)? */
export function inCorridor(x: number, z: number) {
  const t = tOf(x, z);
  const n = nOf(x, z);
  return (Math.abs(t - MAIN_T) < 26 && n > 516 && n < 810) || (n > 780 && t > MAIN_T - 44 && t < MAIN_T + 110);
}

/** Main Street's own buildings: which side (-1 left), where along it, how wide a front, how deep, how
 *  high, and what it is. Every front stands eight metres back from the middle of the street. */
const FRONTS: [number, number, number, number, number, Front][] = [
  [-1, 552, 8, 7, 4.6, 'house'],
  [-1, 586, 8, 7, 4.6, 'no3'],
  [-1, 610, 9, 7, 5.2, 'house'],
  [-1, 644, 10, 8, 4.8, 'shut'],
  // (the two blocks the covered lane runs between: arcade.ts)
  [-1, 661.25, 10.5, 20, 5.4, 'north'],
  [-1, 676.75, 10.5, 20, 5.4, 'eat'],
  [1, 562, 7, 7, 4.4, 'house'],
  [1, 602, 13, 8, 5.4, 'post'],
  [1, 640, 12, 9, 5.2, 'bath'],
  [1, 673, 9, 7, 4.8, 'bakery'],
];
/** the covered lane: its middle in n, and from where to where in t (the mouth is on Main Street) */
export const ARCADE = { n: 669, t0: 82, t1: 102, wide: 5 };

type Rect = [number, number, number, number];

/** A street finding its way. It runs along u from u0 to u1; at each step its place across (v) is
 *  chosen near `nominal(u)`, keeping clear of every plot in `blocked` and never turning sharply. `pin`
 *  holds it to its line near given places: [u, within]. `put` turns (u, v) into (t, n). */
function route(u0: number, u1: number, nominal: (u: number) => number, put: (u: number, v: number) => [number, number], blocked: (t: number, n: number) => boolean, reach: number, pin: [number, number][] = []): [number, number][] {
  const STEP = 6;
  const us: number[] = [];
  for (let u = u0; u <= u1 + 1e-6; u += STEP) us.push(u);
  const offs: number[] = [];
  for (let o = -reach; o <= reach + 1e-6; o += 1.5) offs.push(o);
  let cost: number[] = [];
  const back: number[][] = [];
  us.forEach((u, i) => {
    const pinned = pin.some(([pu, pr]) => Math.abs(u - pu) < pr);
    const here = offs.map((o) => {
      const [t, n] = put(u, nominal(u) + o);
      return (blocked(t, n) ? 1e4 : 0) + Math.abs(o) * (pinned ? 60 : 0.35);
    });
    if (i === 0) {
      cost = here;
      return;
    }
    const next: number[] = [];
    const from: number[] = [];
    offs.forEach((o, j) => {
      let best = Infinity;
      let bj = j;
      offs.forEach((p, q) => {
        const turn = Math.abs(o - p) / STEP;
        if (turn > 0.5) return;
        const c = cost[q] + turn * turn * 90;
        if (c < best) [best, bj] = [c, q];
      });
      next.push(best + here[j]);
      from.push(bj);
    });
    cost = next;
    back.push(from);
  });
  let j = cost.indexOf(Math.min(...cost));
  const out: [number, number][] = [];
  for (let i = us.length - 1; i >= 0; i--) {
    out.unshift(put(us[i], nominal(us[i]) + offs[j]));
    if (i > 0) j = back[i - 1][j];
  }
  return out;
}

/** Where a line of [a, b] points is at a given a (it runs in a). */
function lineAt(pts: [number, number][], a: number, k = 0) {
  for (let i = 0; i < pts.length - 1; i++) {
    if (a <= pts[i + 1][k]) return pts[i][1 - k] + ((pts[i + 1][1 - k] - pts[i][1 - k]) * (a - pts[i][k])) / (pts[i + 1][k] - pts[i][k] || 1);
  }
  return pts[pts.length - 1][1 - k];
}

/** The part of such a line between two values of a, with a point exactly at each end. */
function cut(pts: [number, number][], a0: number, a1: number, k = 0): [number, number][] {
  const mk = (a: number): [number, number] => (k === 0 ? [a, lineAt(pts, a, k)] : [lineAt(pts, a, k), a]);
  return [mk(a0), ...pts.filter((p) => p[k] > a0 + 0.5 && p[k] < a1 - 0.5), mk(a1)];
}

export function* buildTown(kit: Kit, sparks: Spark[], k: Batch): Generator<void, Town> {
  const { dark, wood, stone, snow, bits, hull, ghost, ground } = kit;
  const lamps: TownLamp[] = [];
  const lights: BakedLight[] = [];
  const folk: Town['folk'] = [];
  const addresses: Address[] = [];
  const ways: Way[] = [];
  const r = rng(77);
  /** something that lights what is round it: said to both lots of builders (the old ones and the new) */
  const shine = (p: P3, color: RGB, range: number) => {
    const l: BakedLight = { pos: [p.x, p.y, p.z], color, range };
    lights.push(l);
    k.lights.push(l);
  };

  const houses: House[] = [];

  /* ---- houses ---- */

  /** A roof under snow: ridge along x (the long side of a house built w wide). Boards under it, so
   *  that the eaves are something from below. */
  const roof = (x: number, top: number, z: number, yaw: number, w: number, d: number, pitch = Math.min(0.34, 2.7 / d)) => {
    const ex = w / 2 + 0.45;
    const ez = d / 2 + 0.6;
    const rise = d * pitch;
    const drop = -0.6 * pitch * 2 - 0.02;
    trimRoof(k, new Frame(x, top, z, yaw), ex, ez, rise, drop);
    const eave: RGB = [0.9, 0.95, 1.06];
    for (const skin of [snow, k.col]) {
      skin.reset().translate(x, top + 0.07, z).rotateY(yaw);
      skin.quad([-ex, drop, ez], [ex, drop, ez], [ex, rise, 0], [-ex, rise, 0], [0, 0, w / 4, 1], eave, eave, SNOW, SNOW);
      skin.quad([ex, drop, -ez], [-ex, drop, -ez], [-ex, rise, 0], [ex, rise, 0], [0, 0, w / 4, 1], eave, eave, SNOW, SNOW);
    }
    // (the boards under it: drawn a hair further off than they are, so that from far off the snow always lies on them)
    const under = k.on('under').reset().translate(x, top, z).rotateY(yaw);
    under.quad([-ex, drop, ez], [ex, drop, ez], [ex, rise, 0], [-ex, rise, 0], [0, 0, w / 2, 2], [1.0, 0.8, 0.66]);
    under.quad([ex, drop, -ez], [-ex, drop, -ez], [-ex, rise, 0], [ex, rise, 0], [0, 0, w / 2, 2], [1.0, 0.8, 0.66]);
    wood.reset().translate(x, top, z).rotateY(yaw);
    wood.tri([w / 2, 0, d / 2], [w / 2, 0, -d / 2], [w / 2, rise, 0], [0, 0], [1, 0], [0.5, 1], TIMBER);
    wood.tri([-w / 2, 0, -d / 2], [-w / 2, 0, d / 2], [-w / 2, rise, 0], [0, 0], [1, 0], [0.5, 1], TIMBER);
  };
  /** A house: four walls and a roof under snow. `yaw` turns its front (+z). A tall one is an inn: it
   *  has a second roof round it half way up, as they do. Returns its floor level. */
  const house = (b: Builder, x: number, z: number, yaw: number, w: number, d: number, h: number, tall = false) => {
    const y = ground(x, z) - 0.4;
    const faded: RGB = h > 5 ? [1.29, 1.26, 1.23] : [0.91, 0.88, 0.84];
    b.reset().translate(x, y, z).rotateY(yaw).box(w, h + 0.4, d, faded, WALL_A, 0.28);
    k.col.reset().translate(x, y, z).rotateY(yaw).box(w, h + 0.4, d);
    roof(x, y + h + 0.4, z, yaw, w, d);
    if (tall) {
      // the pent roof: a skirt of boards under snow, all the way round
      const ym = y + 0.4 + Math.round((h * 0.5) / 4) * 4 - 0.35;
      const [ix, iz, ox, oz] = [w / 2, d / 2, w / 2 + 0.8, d / 2 + 0.8];
      const ring: [number, number, number, number][] = [[-1, 1, 1, 1], [1, 1, 1, -1], [1, -1, -1, -1], [-1, -1, -1, 1]];
      for (const [ax, az, bx, bz] of ring) {
        for (const [bd, lift, c] of [[k.on('under'), 0, [1.0, 0.8, 0.66] as RGB], [snow, 0.06, SNOW]] as [Builder, number, RGB][]) {
          bd.reset().translate(x, ym + lift, z).rotateY(yaw);
          bd.quad([ax * ox, -0.32, az * oz], [bx * ox, -0.32, bz * oz], [bx * ix, 0.12, bz * iz], [ax * ix, 0.12, az * iz], [0, 0, 2, 0.4], c);
        }
      }
    }
    return y + 0.4;
  };
  /** A door in a wall, on its step: the wall's middle is (x, z), it faces (fx, fz), and the door is `along` it from the middle. */
  const door = (x: number, y: number, z: number, fx: number, fz: number, along: number, c: RGB = [0.42, 0.3, 0.26]) => {
    const yaw = Math.atan2(fx, fz);
    const [dx, dz] = [x - fz * along, z + fx * along];
    wood.reset().translate(dx + fx * 0.04, y, dz + fz * 0.04).rotateY(yaw).box(1.0, 2.0, 0.08, c);
    wood.reset().translate(dx + fx * 0.05, y + 2.0, dz + fz * 0.05).rotateY(yaw).box(1.24, 0.1, 0.1, TIMBER);
    hull.add(stone, () => stone.reset().translate(dx + fx * 0.55, y - 0.3, dz + fz * 0.55).rotateY(yaw).box(1.6, 0.46, 1.0, STONE_A, STONE_B, 0.4));
    return { x: dx + fx * 1.05, y: y + 0.16, z: dz + fz * 1.05 };
  };
  /** A lamp on a steel post, with a lantern for a head. `arm` reaches sideways (along t) to where the light hangs. */
  const lampPost = (x: number, z: number, height: number, color: RGB, glow: boolean, arm = 0) => {
    const [px, pz] = [x + D[0] * arm, z + D[1] * arm];
    const y = ground(px, pz);
    hull.add(stone, () => stone.reset().translate(px, y - 0.3, pz).box(0.16, height + 0.5, 0.16, STEEL), false);
    if (arm) stone.reset().translate(px, y + height + 0.1, pz).rotateY(YAW_T).translate(0, 0, -arm / 2).box(0.08, 0.08, Math.abs(arm), STEEL);
    lantern(k, (b) => b.reset().translate(x, y + height - 0.45, z), 0.5, [color[0] * 1.3, color[1] * 1.3, color[2] * 1.3]);
    if (glow) lamps.push({ at: { x, y: y + height - 0.2, z }, color, size: 1.5 });
    shine({ x, y: y + height - 0.4, z }, [color[0] * 1.5, color[1] * 1.5, color[2] * 1.5], 17);
  };

  /* ---- the main street: its own buildings down both sides, lamps between ---- */

  const fronts = FRONTS.map(([side, n, w, d, h, kind]) => {
    const b = k.on('siding');
    const [x, z] = at(MAIN_T + side * (8 + d / 2), n);
    const yaw = side < 0 ? YAW_T : YAW_T + Math.PI;
    const y = house(b, x, z, yaw, w, d, h);
    const building = { x, y, z, w, d, h, yaw, kind };
    houses.push(building);
    streetHouse(k, building, kind === 'no3' ? dark[0] : kind === 'bakery' ? dark[1] : undefined);
    const [fx, fz] = [Math.sin(yaw), Math.cos(yaw)];
    /** somewhere on its front: `along` the street from its middle (toward the river on the left side), `up` from its floor, `out` from the wall */
    const face = (bd: Builder, along: number, up: number, out: number) => bd.reset().translate(x + fx * (d / 2 + out), y + up, z + fz * (d / 2 + out)).rotateY(yaw).translate(along, 0, 0);
    return { side, n, w, d, h, kind, x, y, z, yaw, fx, fz, face };
  });
  const front = (kind: Front) => fronts.find((f) => f.kind === kind)!;
  for (const f of fronts) {
    if (f.kind === 'north' || f.kind === 'eat') continue;
    const at0 = door(f.x + f.fx * (f.d / 2), f.y, f.z + f.fz * (f.d / 2), f.fx, f.fz, f.kind === 'post' || f.kind === 'bath' ? 0 : 1.6);
    if (f.kind !== 'no3' && f.kind !== 'bakery') continue;
    // a letter box on a post by the road, its flag up
    const kx = f.x + f.fx * (f.d / 2 + 3.6);
    const kz = f.z + f.fz * (f.d / 2 + 3.6);
    const ky = ground(kx, kz);
    wood.reset().translate(kx, ky - 0.3, kz).box(0.1, 1.3, 0.1, [0.6, 0.55, 0.5]);
    bits.reset().translate(kx, ky + 1.0, kz).rotateY(f.yaw).box(0.3, 0.26, 0.5, [0.75, 0.78, 0.88]);
    bits.reset().translate(kx, ky + 1.1, kz).rotateY(f.yaw).translate(0.18, 0, 0).box(0.04, 0.3, 0.16, EMBER);
    addresses.push({
      name: f.kind === 'no3' ? 'No. 3' : 'The bakery',
      door: { x: at0.x, y: at0.y + 0.04, z: at0.z },
      windows: [-1, 1].map((q) => ({ x: f.x + f.fx * (f.d / 2 + 0.3) - f.fz * q * f.w * 0.27, y: f.y + 2.2, z: f.z + f.fz * (f.d / 2 + 0.3) + f.fx * q * f.w * 0.27 })),
    });
  }
  // The post office, which is also the sorting office: the company's stripe, its
  // sign, a roller door for the trucks, a bench for the drivers, and a pillar box by the kerb.
  const dp = front('post');
  // A weathered enamel plate bearing the two strokes of the postal mark.
  dp.face(bits, -0.93, 1.63, 0.095).box(0.45, 0.53, 0.055, [0.87, 0.85, 0.78]);
  for (const y of [1.91, 2.02]) dp.face(bits, -0.93, y, 0.13).box(0.31, 0.053, 0.022, EMBER);
  dp.face(bits, -0.93, 1.73, 0.13).box(0.053, 0.18, 0.022, EMBER);
  dp.face(k.on('shutter'), 3.6, 0, 0.05).box(3.6, 2.9, 0.08, [0.55, 0.57, 0.66]);
  hull.add(wood, () => dp.face(wood, -5.6, 0, 1.0).box(1.6, 0.5, 0.5, [0.8, 0.7, 0.6]));
  {
    const [x, z] = at(MAIN_T + 5.0, 597);
    const y = ground(x, z);
    const red: RGB = [0.95, 0.2, 0.16];
    hull.add(bits, () => bits.reset().translate(x, y - 0.2, z).prism(0.24, 0.24, 1.25, 8, { color: [0.6, 0.12, 0.1], colorTop: red }), false);
    bits.reset().translate(x, y + 1.05, z).prism(0.3, 0.26, 0.09, 8, { color: red, capBottom: true });
    bits.reset().translate(x, y + 1.14, z).prism(0.26, 0.08, 0.12, 8, { color: red });
    snow.reset().translate(x, y + 1.22, z).prism(0.2, 0.05, 0.1, 6, { color: SNOW, capTop: true });
    bits.reset().translate(x, y + 0.78, z).rotateY(YAW_T + Math.PI).translate(0, 0, 0.24).box(0.2, 0.035, 0.02, [0.05, 0.05, 0.06]);
  }
  // The bath-house: a wide front with a curtain in its door and a lamp either side, shut for the
  // night, and behind it the chimney of its boiler, which is never let go out.
  const bath = front('bath');
  for (let i = -1; i <= 1; i++) bath.face(k.on('cloth'), i * 0.42, 1.25, 0.14).box(0.4, 0.8, 0.02, [0.2, 0.32, 0.62], [0.26, 0.4, 0.75]);
  for (const s of [-1.5, 1.5]) {
    lantern(k, (b) => bath.face(b, s, 2.0, 0.3), 0.36);
    bath.face(k.on('panel'), s, 2.36, 0.15).box(0.04, 0.04, 0.3, [0.24, 0.25, 0.3]);
    const p = { x: bath.x + bath.fx * (bath.d / 2 + 0.3) - bath.fz * s, y: bath.y + 2.15, z: bath.z + bath.fz * (bath.d / 2 + 0.3) + bath.fx * s };
    shine(p, [0.71, 0.61, 0.43], 4.2);
    lamps.push({ at: p, color: LAMP, size: 0.6 });
  }
  const [chx, chz] = at(MAIN_T + 20.2, 643);
  const chy = ground(chx, chz);
  stack(k, chx, chy, chz);
  hull.add(stone, () => stone.reset().translate(chx, chy - 0.4, chz).prism(0.85, 0.5, 14.4, 8, { color: [0.6, 0.42, 0.4], colorTop: [0.8, 0.6, 0.56], uRepeat: 2, vRepeat: 8 }), false);
  stone.reset().translate(chx, chy + 14, chz).prism(0.62, 0.62, 0.35, 8, { color: [0.36, 0.3, 0.3], capTop: true });
  hull.add(stone, () => stone.reset().translate(chx, chy - 0.4, chz).box(2.4, 2.6, 2.4, [0.6, 0.42, 0.4], [0.8, 0.6, 0.56], 0.4));
  // The shop that is shut, and the two long blocks: shutters down along the street. The corner by the
  // bridge is the eating place with paper screens and a short curtain over the door.
  const shut = (f: (typeof fronts)[number], from: number, to: number) => {
    for (let a = from; a < to - 0.5; a += 3.2) f.face(k.on('shutter'), a + 1.5, 0.05, 0.05).box(2.9, 2.6, 0.06, [0.5, 0.53, 0.62]);
  };
  shut(front('shut'), -4.8, 4.8);
  shut(front('north'), -4.9, 4.9);
  const eat = front('eat');
  eat.face(k.on('paper'), -2.9, 0.9, 0.05).box(3.4, 1.5, 0.05, [1, 1, 1]);
  eat.face(k.on('paper'), 2.6, 0.2, 0.05).box(1.5, 2.0, 0.05, [1, 1, 1]);
  eat.face(k.on('wood'), 2.6, 2.2, 0.09).box(1.9, 0.12, 0.14, TIMBER);
  for (let i = -1; i <= 1; i++) eat.face(k.on('cloth'), 2.6 + i * 0.5, 1.5, 0.16).box(0.47, 0.72, 0.02, [0.5, 0.16, 0.14], [0.66, 0.2, 0.17]);
  lantern(k, (b) => eat.face(b, 4.3, 1.5, 0.34), 0.5, [0.82, 0.41, 0.25]);
  eat.face(k.on('panel'), 4.3, 2.0, 0.17).box(0.04, 0.04, 0.34, [0.24, 0.25, 0.3]);
  {
    const p = { x: eat.x + eat.fx * (eat.d / 2 + 0.6) - eat.fz * 1.2, y: eat.y + 1.8, z: eat.z + eat.fz * (eat.d / 2 + 0.6) + eat.fx * 1.2 };
    shine(p, [0.81, 0.68, 0.51], 6.2);
    lamps.push({ at: { x: p.x - eat.fz * 3.1, y: p.y - 0.1, z: p.z + eat.fx * 3.1 }, color: [0.7, 0.45, 0.27], size: 0.74, flame: 0.12 });
    hull.add(wood, () => eat.face(wood, 0.4, 0, 0.5).box(0.7, 1.0, 0.08, [0.3, 0.24, 0.22]));
  }
  wireStreet(k, MAIN_T, houses);
  verge(k, MAIN_T);
  for (const n of [553, 596, 646, 680]) {
    const [x, z] = at(MAIN_T + (n % 4 === 0 ? -5.4 : 5.4), n);
    lampPost(x, z, 4.8, LAMP, true);
  }

  /* ---- everybody else: a house under every light of the far view ---- */

  interface Plot { s: Spark; t: number; n: number; x: number; z: number; w: number; d: number; h: number; yaw: number }
  yield;
  const plots: Plot[] = [];
  /** lights that are not a window in a house of their own */
  const loose: Spark[] = [];
  const placed: [number, number, number][] = [];
  for (const s of sparks) {
    if (inCorridor(s.x, s.z)) continue;
    if (s.street) {
      lampPost(s.x, s.z, s.y - ground(s.x, s.z) + 0.25, [0.8, 1.15, 1.45], false);
      continue;
    }
    // the light is a window in the wall that looks up the mountain
    const w = 7 + r() * 4;
    const d = 6 + r() * 3;
    const x = s.x + N[0] * (d / 2 + 0.3);
    const z = s.z + N[1] * (d / 2 + 0.3);
    const h = Math.max(3.4, s.y - ground(x, z) + 1.3);
    // (two lights close together: the second is no window of the first one's house)
    if (placed.some(([px, pz, pr]) => Math.hypot(px - x, pz - z) < pr + Math.max(w, d) * 0.55)) {
      loose.push(s);
      continue;
    }
    placed.push([x, z, Math.max(w, d) * 0.55]);
    plots.push({ s, t: tOf(x, z), n: nOf(x, z), x, z, w, d, h, yaw: YAW_N + Math.PI + (r() - 0.5) * 0.3 });
  }

  /* ---- the streets, finding their way between the plots ---- */

  const rects: Rect[] = [...plots.map((p): Rect => [p.t, p.n, p.w, p.d]), ...fronts.map((f): Rect => [MAIN_T + f.side * (8 + f.d / 2), f.n, f.d, f.w])];
  const inPlot = (t: number, n: number, margin: number) => rects.some(([ht, hn, w, d]) => Math.abs(t - ht) < w / 2 + margin && Math.abs(n - hn) < d / 2 + margin);
  const along = (u: number, v: number): [number, number] => [u, v];
  const across = (u: number, v: number): [number, number] => [v, u];
  const riverLine = (t: number) => riverN(t) - 47.5 - 7 * Math.exp(-(((t - MAIN_T) / 45) ** 2));
  const riverSt = route(-164, 444, riverLine, along, (t, n) => inPlot(t, n, 3.4), 12, [[MAIN_T, 26]]);
  const upperSt = route(-96, 348, (t) => riverN(t) - 121.6, along, (t, n) => inPlot(t, n, 3.4), 14, [[MAIN_T, 26]]);
  const lay = (line: [number, number][], half: number, lift: number): Way => {
    const pts = line.map(([t, n]) => {
      const [x, z] = at(t, n);
      return { x, y: ground(x, z) + lift, z };
    });
    ribbon(k.col, pts, half * 2, ROAD);
    ribbon(k.on('road'), pts, half * 2, ROAD);
    banks(k.on('snow'), pts, half * 2, [0.8, 0.86, 1.0], ground, 1.7, () => 0.45);
    const way: Way = { pts, half: half + 0.2, is: 'gravel' };
    ways.push(way);
    return way;
  };
  const edge = 3.8;                                           // half the main street
  const streets = [
    lay(cut(riverSt, -164, MAIN_T - edge), 2.5, 0.11),
    lay(cut(riverSt, MAIN_T + edge, 444), 2.5, 0.11),
    lay(cut(upperSt, -96, MAIN_T - edge), 2.5, 0.11),
    lay(cut(upperSt, MAIN_T + edge, 348), 2.5, 0.11),
  ];
  for (const tc of [-17, 44, 220, 328]) {
    const up = lineAt(upperSt, tc);
    const down = lineAt(riverSt, tc);
    // (one of them goes on up the slope past the upper street, to the last houses)
    const lane = route(tc === 220 ? 546 : up, down, () => tc, across, (t, n) => inPlot(t, n, 2.9), 13);
    if (tc === 220) streets.push(lay(cut(lane, 546, lineAt(upperSt, lineAt(lane, up, 1)) - 2.5, 1), 2, 0.1));
    streets.push(lay(cut(lane, lineAt(upperSt, lineAt(lane, up, 1)) + 2.5, lineAt(riverSt, lineAt(lane, down, 1)) - 2.5, 1), 2, 0.1));
  }
  /** the nearest place on any street (or the main one) to a spot */
  const toStreet = (x: number, z: number) => {
    let best = { x: 0, y: 0, z: 0, d: Infinity };
    for (const w of ways) {
      const q = nearest(w.pts, x, z);
      if (q.d >= best.d) continue;
      const [a, b] = [w.pts[q.i], w.pts[q.i + 1]];
      best = { x: a.x + (b.x - a.x) * q.k, y: q.y, z: a.z + (b.z - a.z) * q.k, d: q.d };
    }
    const [t, n] = [tOf(x, z), nOf(x, z)];
    if (n > 530 && n < BRIDGE[0] && Math.abs(t - MAIN_T) < best.d) {
      const [mx, mz] = at(MAIN_T + Math.sign(t - MAIN_T) * edge, n);
      best = { x: mx, y: ground(mx, mz) + 0.1, z: mz, d: Math.abs(t - MAIN_T) - edge };
    }
    return best;
  };

  for (const p of plots) {
    yield;
    // (a plot that a street could not get round gives way to it: its light is that street's lamp)
    if (ways.some((w) => nearest(w.pts, p.x, p.z).d < w.half + Math.max(p.w, p.d) * 0.5 + 0.3 && w.pts.some((q) => Math.abs(tOf(q.x, q.z) - p.t) < p.w / 2 + w.half + 0.4 && Math.abs(nOf(q.x, q.z) - p.n) < p.d / 2 + w.half + 0.4))) {
      loose.push(p.s);
      continue;
    }
    const y = house(k.on('siding'), p.x, p.z, p.yaw, p.w, p.d, p.h, p.h > 7.5);
    const houseAt = { ...p, y, kind: 'outlying' as const };
    houses.push(houseAt);
    streetHouse(k, houseAt);
    // its door is in the wall that looks at the nearest street, and a path is trodden from it
    const st = toStreet(p.x, p.z);
    const [c, s] = [Math.cos(p.yaw), Math.sin(p.yaw)];
    const lx = (st.x - p.x) * c - (st.z - p.z) * s;
    const lz = (st.x - p.x) * s + (st.z - p.z) * c;
    const sideways = Math.abs(lx) / p.w > Math.abs(lz) / p.d;
    const [ox, oz] = sideways ? [Math.sign(lx), 0] : [0, Math.sign(lz) || 1];
    const [fx, fz] = [ox * c + oz * s, -ox * s + oz * c];
    const half = sideways ? p.w / 2 : p.d / 2;
    // (in the wall with the lit window, the door stands to one side of it)
    const out = door(p.x + fx * half, y, p.z + fz * half, fx, fz, !sideways && oz > 0 ? (lx > 0 ? -1 : 1) * Math.min(2.1, p.w / 2 - 1) : 0);
    const to = toStreet(out.x, out.z);
    const len = Math.hypot(to.x - out.x, to.z - out.z);
    if (len < 1.5 || len > 46) continue;
    const clear = [0.3, 0.5, 0.7, 0.9].every((q) => !inPlot(tOf(out.x + (to.x - out.x) * q, out.z + (to.z - out.z) * q), nOf(out.x + (to.x - out.x) * q, out.z + (to.z - out.z) * q), 0.2));
    if (!clear) continue;
    const path: P3[] = [];
    const parts = Math.max(1, Math.round(len / 7));
    for (let i = 0; i <= parts; i++) {
      const [px, pz] = [out.x + ((to.x - out.x) * i) / parts, out.z + ((to.z - out.z) * i) / parts];
      path.push({ x: px, y: ground(px, pz) + 0.07, z: pz });
    }
    ribbon(k.on('road'), path, 1.3, PACKED);
  }

  /* ---- lamps on wire poles down the streets, and the lights that stand in them ---- */

  const poles: P3[] = [];
  const pole = (x: number, z: number, yaw: number, height: number, glow: boolean) => {
    const y = ground(x, z);
    const p = poleLamp(k, x, y, z, yaw, height);
    k.fence.reset().translate(x, y, z).box(0.24, 2.4, 0.24);
    shine(p.lamp, [LAMP[0] * 1.5, LAMP[1] * 1.5, LAMP[2] * 1.5], 15);
    if (glow) lamps.push({ at: p.lamp, color: LAMP, size: 1.3 });
    poles.push(p.top);
    return p;
  };
  yield;
  for (const w of streets) {
    let gone = 26;
    let side = 1;
    let last: P3 | null = null;
    for (let i = 1; i < w.pts.length - 1; i++) {
      const [a, b] = [w.pts[i - 1], w.pts[i]];
      gone += Math.hypot(b.x - a.x, b.z - a.z);
      if (gone < 42) continue;
      const len = Math.hypot(b.x - a.x, b.z - a.z) || 1;
      const [ax, az] = [-(b.z - a.z) / len, (b.x - a.x) / len];
      const off = w.half + 0.9;
      const [x, z] = [b.x + ax * off * side, b.z + az * off * side];
      if (inPlot(tOf(x, z), nOf(x, z), 1.2) || Math.abs(tOf(x, z) - MAIN_T) < 12) continue;
      gone = 0;
      const p = pole(x, z, Math.atan2(-ax * side, -az * side), 4.7, true);
      if (last) wires(k, last, p.top);
      last = p.top;
      side = -side;
    }
  }
  for (const s of loose) {
    // (its lantern hangs exactly where the light always was, out toward the nearest street)
    const st = toStreet(s.x, s.z);
    const yaw = st.d < 30 ? Math.atan2(st.x - s.x, st.z - s.z) : YAW_N + Math.PI;
    const [x, z] = [s.x - Math.sin(yaw) * 1.1, s.z - Math.cos(yaw) * 1.1];
    if (inPlot(tOf(x, z), nOf(x, z), 0.3)) continue;
    pole(x, z, yaw, s.y - ground(x, z) - 0.16, false);
  }

  // Boundaries of the plots, deliberately interrupted by the lanes
  // and along the river. Keep the side entrance to the arcade open.
  const occupied: [number, number, number][] = [];
  const free = (t: number, n: number, gap: number) => {
    if (Math.abs(t - MAIN_T) < 9 || inPlot(t, n, gap + 0.87) || n > riverN(t) - 32) return false;
    if (t < MAIN_T && t > 63 && n > 661 && n < 676) return false;
    const [x, z] = at(t, n);
    return !ways.some(w => nearest(w.pts, x, z).d < w.half + gap + 1) &&
      !occupied.some(([u, v, a]) => Math.hypot(u - t, v - n) < gap + a);
  };
  const frame = (t: number, n: number, a: number) => {
    const [x, z] = at(t, n);
    return new Frame(x, ground(x, z), z, a);
  };
  const rr = rng(663);
  for (let i = 0; i < 156; i++) {
    if (i % 12 === 0) yield;
    const t = MAIN_T + (rr() + rr() - 1) * 168;
    const n = 549 + rr() * 162;
    if (!free(t, n, 1.7)) continue;
    if (i % 2 === 0) {
      const len = 4 + Math.floor(rr() * 5);
      const a = rr() < 0.5 ? Math.PI / 2 : 0;
      const row = Array.from({ length: len }, (_, j) => [t + (2 * j - len + 1) * 1.05 * Math.cos(a), n + (2 * j - len + 1) * 1.05 * Math.sin(a)] as [number, number]);
      if (!row.every(([u, v]) => free(u, v, 1.18))) continue;
      paddock(k, frame(t, n, a + YAW_N + Math.PI), len);
      for (const [u, v] of row) occupied.push([u, v, 1.2]);
    } else {
      pollard(k, frame(t, n, rr() * 6), 3.7 + 4.6 * rr(), i * 621);
      occupied.push([t, n, 3.8]);
    }
  }

  /* ---- the square, and who stands about in it ---- */

  const [qx, qz] = at(MAIN_T + 2, 623);
  const square = { x: qx, y: ground(qx, qz), z: qz };
  const stand = (t: number, n: number, facing: number, garb: Garb, says: string[]) => {
    const [x, z] = at(t, n);
    const y = ground(x, z) - 0.02;
    person(k, (b) => b.reset().translate(x, y, z).rotateY(facing), garb);
    const size = garb.size ?? 1;
    folk.push({ at: { x, y: y + 1.45 * size, z }, says, r: 0.45 * size });
  };
  stand(MAIN_T + 6.4, 608, YAW_T + Math.PI + 0.4, { coat: [0.3, 0.42, 0.4], legs: [0.2, 0.22, 0.28], scarf: [0.2, 0.62, 0.6], wool: [0.5, 0.2, 0.2] }, ['"I can hear the river under the ice."']);
  stand(MAIN_T + 7.3, 610.3, YAW_T + Math.PI + 0.9, { coat: [0.75, 0.5, 0.2], legs: [0.25, 0.27, 0.36], scarf: [0.85, 0.3, 0.25], wool: [0.9, 0.86, 0.7], size: 0.62 }, ['"Are you the one from the top?"']);
  stand(MAIN_T - 6.2, 636, YAW_T - 0.5, { coat: [0.34, 0.34, 0.5], legs: [0.2, 0.2, 0.24], scarf: [0.3, 0.4, 0.85], hair: [0.7, 0.7, 0.74], size: 0.96 }, ['"The tower blinks at us, you know."']);

  /* ---- the bridge: up, over the ice on its piers, and down onto the station's forecourt ---- */

  yield;
  const [b0, b1, b2, b3] = BRIDGE;
  const half = 3.4;
  const deck = (n0: number, y0: number, n1: number, y1: number) => {
    const [ax, az] = at(MAIN_T - half, n0);
    const [bx, bz] = at(MAIN_T + half, n0);
    const [cx, cz] = at(MAIN_T + half, n1);
    const [dx, dz] = at(MAIN_T - half, n1);
    hull.add(stone, () => stone.reset().quad([ax, y0, az], [bx, y0, bz], [cx, y1, cz], [dx, y1, dz], [0, 0, 1, Math.abs(n1 - n0) / 7], [0.4, 0.43, 0.54]));
    const wide = (t: number, n: number, y: number): [number, number, number] => {
      const [x, z] = at(t, n);
      return [x, y, z];
    };
    ghost.reset().quad(wide(MAIN_T - half - 0.8, n0, y0), wide(MAIN_T + half + 0.8, n0, y0), wide(MAIN_T + half + 0.8, n1, y1), wide(MAIN_T - half - 0.8, n1, y1));
    // and a wall down each side, following the slope
    const rise = y1 - y0;
    for (const s of [-1, 1]) {
      // The exit from the station loop opens onto the last two
      // metres of the ramp, one kerb above the forecourt.
      const len = Math.hypot(n1 - n0, rise) - (s === 1 && n1 === b3 ? 2.04 : 0);
      const [x, z] = at(MAIN_T + s * (half + 0.18), n0);
      const place = (b: Builder) => b.reset().translate(x, y0, z).rotateY(YAW_N).rotateX(-Math.atan2(rise, n1 - n0));
      hull.add(stone, () => place(stone).translate(0, -0.5, len / 2).box(0.36, 1.35, len, STONE_A, STONE_B, 0.3), false);
      place(snow).translate(0, 0.85, len / 2).box(0.42, 0.1, len, SNOW);
    }
    // What is under it. The road was a sheet with a wall along each edge: from the ice it was not
    // there at all, and its two ramps stood in the air over the river's banks. So: the underside of
    // the slab, level with the foot of those walls; and under each ramp the abutment it stands on,
    // a wall under either parapet down into the bank and one across where the ramp ends over it.
    stone.reset().quad(wide(MAIN_T - half, n0, y0 - 0.5), wide(MAIN_T - half, n1, y1 - 0.5), wide(MAIN_T + half, n1, y1 - 0.5), wide(MAIN_T + half, n0, y0 - 0.5), [0, 0, 1, Math.abs(n1 - n0) / 7], STONE_A);
    if (y0 === y1) return;
    const under = (t: number, n: number) => ground(...at(t, n)) - 0.7;
    const o = half + 0.36;
    hull.add(
      stone,
      () => {
        for (const s of [-1, 1]) {
          const t = MAIN_T + s * o;
          const q: [number, number, number][] = [wide(t, n0, under(t, n0)), wide(t, n1, under(t, n1)), wide(t, n1, y1 - 0.5), wide(t, n0, y0 - 0.5)];
          // (wound to look out from the bridge, whichever side of it this is and whichever way the ramp runs)
          if (s * (n1 - n0) > 0) stone.reset().quad(q[0], q[1], q[2], q[3], [0, 0, Math.abs(n1 - n0) / 4, 1], STONE_A, STONE_A, STONE_B, STONE_B);
          else stone.reset().quad(q[1], q[0], q[3], q[2], [0, 0, Math.abs(n1 - n0) / 4, 1], STONE_A, STONE_A, STONE_B, STONE_B);
        }
        // the high end, across: it looks out over the river
        const [nh, yh, toward] = y1 > y0 ? [n1, y1, n1 - n0] : [n0, y0, n0 - n1];
        const e: [number, number, number][] = [wide(MAIN_T - o, nh, under(MAIN_T - o, nh)), wide(MAIN_T + o, nh, under(MAIN_T + o, nh)), wide(MAIN_T + o, nh, yh - 0.5), wide(MAIN_T - o, nh, yh - 0.5)];
        if (toward < 0) stone.reset().quad(e[0], e[1], e[2], e[3], [0, 0, 2, 1], STONE_A, STONE_A, STONE_B, STONE_B);
        else stone.reset().quad(e[1], e[0], e[3], e[2], [0, 0, 2, 1], STONE_A, STONE_A, STONE_B, STONE_B);
      },
      false,
    );
  };
  const [fx0, fz0] = at(MAIN_T, b0);
  deck(b0, ground(fx0, fz0) + 0.14, b1, BRIDGE_Y);
  deck(b1, BRIDGE_Y, b2, BRIDGE_Y);
  deck(b2, BRIDGE_Y, b3, RAIL_Y + 0.03);
  for (let n = b1 + 2; n <= b2 - 2 + 0.1; n += (b2 - b1 - 4) / 4) {
    for (const s of [-1, 1]) {
      const [x, z] = at(MAIN_T + s * 2.5, n);
      hull.add(stone, () => stone.reset().translate(x, FLOOR - 1, z).box(0.8, BRIDGE_Y - FLOOR + 0.7, 0.8, STONE_A, STONE_B, 0.3), false);
    }
    const [x, z] = at(MAIN_T, n);
    stone.reset().translate(x, BRIDGE_Y - 0.75, z).rotateY(YAW_T).box(0.8, 0.5, half * 2 + 0.8, STONE_A, STONE_B, 0.3);
  }
  {
    const [x, z] = at(MAIN_T - 4.6, b1 - 3);
    lampPost(x, z, 5.6, LAMP, true);
  }

  const dpDoor = { x: dp.x + dp.fx * (dp.d / 2 + 0.8), y: dp.y + 1.2, z: dp.z + dp.fz * (dp.d / 2 + 0.8) };
  return { addresses, lamps, lights, square, folk, houses, depot: dpDoor, ways, smoke: { x: chx, y: chy + 14.5, z: chz } };
}

/** The night's one train, along the line (`t` is where its nose is). It comes in under the tower, draws
 *  up with its nose at STOP_T, stands there a while with its windows lit, and goes on down the valley.
 *  `held`: somebody is out in the scene, and it waits at the platform for as long as they like. */
export function runTrain(tr: { t: number; dwell: number }, dt: number, held: boolean, station = STOP_T) {
  if (tr.t < station) {
    tr.t = Math.min(station, tr.t + Math.min(29, Math.sqrt(2.4 * (station - tr.t)) + 0.21) * dt);
    if (tr.t >= station) tr.dwell = 24;
  } else if (tr.t === station) {
    if (!held && (tr.dwell -= dt) <= 0) tr.t += 0.02;
  } else tr.t += Math.min(29, Math.sqrt(1.82 * (tr.t - station)) + 0.41) * dt;
}

/** Snow banked up to the river's ice along both sides, so that the ice lies in
 *  the land instead of hanging over it, and can be driven onto anywhere. */
export function buildLevees(snow: Builder, hull: Hull, ground: (x: number, z: number) => number) {
  const c: RGB = [0.86, 0.91, 1.04];
  for (let t = -1700; t < 2700; t += 70) {
    for (const s of [-1, 1]) {
      const edge = (tt: number): [number, number, number] => {
        const [x, z] = at(tt, riverN(tt) + s * RIVER_HALF);
        return [x, ICE_Y + 0.02, z];
      };
      const foot = (tt: number): [number, number, number] => {
        const [x, z] = at(tt, riverN(tt) + s * (RIVER_HALF + 13));
        return [x, Math.min(ICE_Y - 0.4, ground(x, z) - 0.25), z];
      };
      hull.add(snow, () => (s < 0 ? snow.reset().quad(foot(t), edge(t), edge(t + 70), foot(t + 70), [0, 0, 3, 16], c) : snow.reset().quad(edge(t), foot(t), foot(t + 70), edge(t + 70), [0, 0, 3, 16], c)), true, false);
    }
  }
}
