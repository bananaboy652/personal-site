// THE SWITCHBACK, FURTHER AFIELD
// Everything that is only there for somebody who steps into the scene and goes
// somewhere: the loop bridge down from the lay-by, the road below made into
// something a truck can be driven on, the town at the bottom with three doors
// waiting on a parcel, the things that are not on the way to anywhere, and up
// the closed road the other way, the airfield (see airfield.ts).
// It all hangs on one group that is hidden unless somebody is walking about,
// and its lights are out then too: the framed view never sees any of it.
import { type Group, type Material, Mesh, type ShaderMaterial, Vector3 } from 'three';
import { person } from '../../cast/human';
import type { BakedLight } from '../../engine/builder';
import { Builder } from '../../engine/builder';
import { Deck, DeckShape } from '../../engine/deck';
import type { Engine, Interactable } from '../../engine/engine';
import { Figure } from '../../engine/figure';
import { G } from '../../engine/font';
import type { GlowBatch, Particles } from '../../engine/fx';
import { EMBER as HUD_EMBER, type Hud, INK, MUTED } from '../../engine/hud';
import type { FarTower, Gate } from '../../engine/kit';
import { type RGB, clamp, lerp, smooth } from '../../engine/math';
import { Plane } from '../../engine/plane';
import type { Player, Vehicle } from '../../engine/player';
import { psxMaterial } from '../../engine/shaders';
import { store } from '../../engine/store';
import type { Surface } from '../../engine/surface';
import type { Textures } from '../../engine/textures';
import { type Airfield, STRIP, buildAirfield, buildSock } from './airfield';
import type { Drive } from './drive';
import { Bath, bathNook } from './bath';
import { type Wreck, buildWreck } from './finds';
import type { Truck } from './props';
import { type Ground, Hull, LOOP_GATE_AZ, type P3, ROAD, ROAD_W, across, banks, benchPath, descentPath, inGap, loopEnds, loopPath, loopWorks, nearest, poles, ribbon } from './road';
import { Rail } from './ride';
import { Run } from './run';
import { Passage, type Shrine, buildShrine } from './shrine';
import { D, FLOOR, at, nOf, polar, railLine, riverN, tOf, springGlade } from './terrain';
import type { LocalTextures } from './textures';
import { BRIDGE, ICE_Y, MAIN_T, RIVER_HALF, type Spark, type Town, buildLevees } from './town';
import { Wayside, heapSites, ridgeBy } from './wayside';

export interface Ctx {
  engine: Engine;
  /** hung in the world, but only shown while somebody is walking about */
  root: Group;
  tex: Textures;
  local: LocalTextures;
  glows: GlowBatch;
  ground: Ground;
  /** the height of the land as it is drawn */
  floor(x: number, z: number): number;
  puffs: Particles;
  truck: Truck;
  drive: Drive;
  gate: Gate;
  /** where the gate stands (the middle of its threshold), and the way it faces */
  mouth: { x: number; y: number; z: number; fx: number; fz: number };
  /** the plough's way round the yard in front of the lower shrine, on the yard's own snow (see gate.ts) */
  loop: P3[];
  tower: FarTower;
  /** the lights of the far view: windows and street lamps, and the station yard's */
  sparks: Spark[];
  station: P3[];
  /** the lamps down the old road, as light to bake into what is built beside it */
  lamps: BakedLight[];
  /** where the train's nose is along the line, and whether one is passing */
  train(): { t: number; on: boolean };
  /** The night's one train, as the level keeps it: where its nose is along the line, how long until it
   *  comes again when it is away, how long it has still to stand at the platform, and whether it has
   *  left for good with somebody aboard (ride.ts). */
  line: { t: number; wait: number; dwell: number; gone: boolean };
  whistle(): void;
  rand(): number;
}

interface Lamp {
  id: number;
  color: RGB;
  /** how much it gutters, 0 for electric light */
  flame: number;
}

const BANK: RGB = [0.8, 0.86, 1.0];
const DECK: RGB = [0.36, 0.38, 0.47];
const WARM: RGB = [1.5, 0.9, 0.42];
const LANTERNS = 34;

/** where the town's streets come out into its main street (t, n): the plough leaves no ridge across them */
const MOUTHS: [number, number][] = [[MAIN_T, 2283], [MAIN_T, 2350.5]];

const v3 = (p: P3, lift = 0) => new Vector3(p.x, p.y + lift, p.z);

/** Who drives the plough: somebody from the road office in the town, in its orange jacket. */
const PLOUGHMAN = person(
  { id: 'ploughman', name: 'The plough driver', note: 'From the road office in the town: an orange work jacket, dark trousers, boots.', skin: '#e9bd9c', blush: '#dd9484', hair: '#26211f', eye: '#1f1819', lip: '#a85c55', shoe: '#1c1d22', sole: '#3b3d45', tab: '#e8793f', sock: '#20242c', head: 1.15, sweep: 1 },
  { tee: '#e0762c', mark: '#f4ead8', markShape: 'moon', sleeve: 2, loose: 1.2, cargo: '#27303e', belt: '#14181e', console: '#30323a' },
);

// What this world remembers between visits that is nobody's business but its
// own: 'round' once the three parcels have been delivered, 'shrine' once the
// old one has.
const kept = () => store.notes('switchback');
const keep = (what: string) => store.note('switchback', what);

export class Afield {
  readonly interactables: Interactable[] = [];
  readonly shrine: Shrine;
  /** the road down, as it is driven: from where the bench road runs into it to the foot of the bridge in the town */
  readonly road: P3[];
  /** how far down it the plough turns off into the yard in front of the lower shrine, at the top of its beat */
  top = 0;
  /** the loop bridge down from the lay-by, and the road from its foot to the old road */
  readonly loopWay: P3[];
  readonly benchWay: P3[];
  /** which of the three doors have had their parcel */
  readonly done = [false, false, false];
  /** the parcel in the wreck: 0 still there, 1 being carried, 2 left at the shrine */
  old = 0;
  /** the ski plane on the snowfield behind the spur (see airfield.ts): something else to drive */
  readonly plane: Plane;
  /** the round against the clock (see run.ts), and what is in the road to be driven at on the way (see wayside.ts) */
  readonly run: Run;
  private wayside: Wayside;

  private town: Town;
  /** the town, the station and the night train (ride.ts) */
  readonly rail: Rail;
  private airfield: Airfield;
  private sock: Mesh;
  private bath: Bath;
  private wreck: Wreck;
  private lamps: Lamp[] = [];
  private darkMats: ShaderMaterial[] = [];
  private warm = [0, 0, 0];
  private windows: number[][] = [];
  private still = [0, 0, 0];
  /** the shrine's three stones and the gate on its stage: a way to the other places (shrine.ts) */
  private passage: Passage;
  private hearth = 0;
  private hearthK = 0;
  private blinker = 0;
  private lanterns: { id: number; x: number; y: number; z: number; vy: number; seed: number; t: number }[] = [];
  private lanternT = -1;
  private manifest = 0;
  private atGate = false;
  private shown = false;
  /** what has been done here on earlier visits (see `kept`) */
  private memory = kept();
  /** how far along the road each of its points is; and how far round the yard each point of the plough's way there */
  private roadAt: number[] = [];
  private loopAt: number[] = [];
  private loop: P3[] = [];
  private plough: { mesh: Mesh; beacon: number; x: number; y: number; z: number; fx: number; fz: number; near: boolean; rumble: number; seen: number; pitch: number };
  /** what of the plough is solid to somebody on foot, and can be stood on and ridden (deck.ts) */
  readonly ploughDeck: Deck;
  /** whoever is at the plough's wheel: made the first time it comes near enough to see into its cab */
  private ploughman: Figure | null = null;
  /** the last spot the ground was asked about, and the answer (see `surface`) */
  private under = { x: 1e9, y: 0, z: 0, is: 'snow' as Surface };
  private boxes: [P3[], number, Surface, number, number, number, number][] = [];

  constructor(private c: Ctx) {
    const { engine, root, tex, local, glows, ground, floor } = c;
    const shared = engine.shared;
    const hull = new Hull();
    const roadB = new Builder();
    const snowB = new Builder();
    const conc = new Builder();
    const wood = new Builder();
    const bits = new Builder();
    const lit = new Builder();
    const dark = [new Builder(), new Builder(), new Builder()];
    // (what lies on the river's ice: see the valley floor, below)
    const frost = new Builder();
    // (never drawn: see Kit.ghost)
    const ghost = new Builder();
    // (never drawn either: what stops somebody at the shrine's rails and posts. See ShrineKit.fence.)
    const fence = new Builder();
    const lights: BakedLight[] = [...c.lamps];

    /* ---- the old road, made into something to drive on ---- */

    const road = (this.road = descentPath(floor, BRIDGE[0]));
    hull.add(roadB, () => ribbon(roadB, road, 7.6, ROAD));
    // (What the plough throws aside lies in a ridge along both edges, except where another road comes in,
    // at the two ends of it, where it meets things that are built, and at the corners where it has
    // pushed the lot straight on into a heap: see wayside.ts.)
    const heaps = heapSites(road);
    const windrow = (line: P3[], other: () => P3[] | null) => (p: P3) => {
      const o = other();
      const meets = o ? smooth(5.5, 10, nearest(o, p.x, p.z).d) : 1;
      const ends = smooth(6, 20, Math.min(Math.hypot(p.x - line[0].x, p.z - line[0].z), Math.hypot(p.x - line[line.length - 1].x, p.z - line[line.length - 1].z)));
      const mouth = Math.min(...MOUTHS.map(([t, n]) => smooth(4.5, 9, Math.hypot(p.x - at(t, n)[0], p.z - at(t, n)[1]))));
      return meets * ends * mouth * (line === road ? ridgeBy(heaps, p) : 1);
    };
    hull.add(snowB, () => banks(snowB, road, 7.6, BANK, floor, 3.8, windrow(road, () => c.loop)), true, false);
    poles(bits, road, 7.6, 58);
    // its lamps were only ever lights hanging in the air: give each a standard to hang from
    c.lamps.forEach((l, i) => {
      const [x, ly, z] = l.pos;
      const top = ly + 2.5;                                 // where its glow is
      const n = nearest(road, x, z);
      const [ax, az] = across(road, n.i);
      const side = i % 2 ? 1 : -1;
      const p = road[n.i];
      const [px, pz] = [lerp(p.x, road[n.i + 1].x, n.k) + ax * 4.5 * side, lerp(p.z, road[n.i + 1].z, n.k) + az * 4.5 * side];
      const reach = Math.hypot(x - px, z - pz);
      const steel: RGB = [0.36, 0.38, 0.46];
      hull.add(conc, () => conc.reset().translate(px, n.y - 2.4, pz).box(0.2, top - n.y + 2.6, 0.2, steel), false);
      conc.reset().translate(px, top + 0.14, pz).rotateY(Math.atan2(x - px, z - pz)).translate(0, 0, reach / 2).box(0.1, 0.1, reach + 0.3, steel);
      conc.reset().translate(x, top + 0.02, z).box(0.42, 0.12, 0.42, [0.26, 0.28, 0.34]);
    });

    /* ---- the loop bridge down from the lay-by, and the road along the bench ---- */

    const [ex, ez] = at(47, 26);
    const landing = Math.max(floor(ex, ez), floor(ex + D[0] * 2.7, ez + D[1] * 2.7), floor(ex - D[0] * 2.7, ez - D[1] * 2.7)) + 0.45;
    // (it sets off clear of the snow that is heaped along the rim)
    const rim = Math.max(...[20.3, 20.9, 21.4, 21.8, 22.2].map((r) => floor(...polar(LOOP_GATE_AZ, r)))) + 0.2;
    const loop = loopPath(rim, landing);
    this.loopWay = loop.pts;
    hull.add(roadB, () => ribbon(roadB, loop.pts, ROAD_W, DECK));
    ribbon(ghost, loop.pts, ROAD_W + 1.6, DECK);
    const works = loopWorks(conc, snowB, hull, loop, floor);
    for (const l of works.lamps) {
      lights.push({ pos: [l.x, l.y + 0.3, l.z], color: [1.7, 1.0, 0.45], range: 9 });
      this.lamp(l, [1.2, 0.72, 0.32], 0.5);
    }
    // its parapets are carried round to the two ends of the guard rail, and end in posts
    {
      const line = railLine(2);
      const first = line.findIndex(([x, z]) => inGap(x, z));
      let last = first;
      while (inGap(line[last + 1][0], line[last + 1][1])) last++;
      const [ax, az] = across(loop.pts, 0);
      const p0 = loop.pts[0];
      const h = ROAD_W / 2 + 0.16;
      const cA: RGB = [0.62, 0.65, 0.74];
      const cB: RGB = [0.86, 0.89, 0.98];
      // The run-in from the lay-by: the road's surface carried back onto the lay-by's own packed snow
      // and lost in it. Where it meets the deck it is the deck's colour; over a few lengths back, and
      // out to either side, it pales to the lay-by's, so that there is no edge to it anywhere. (It was
      // one dark slab, square at every corner.) The middle of it is the ramp that feet and wheels climb.
      {
        const w = ROAD_W / 2;
        const LAY: RGB = [0.69, 0.74, 0.9];
        const back = [0, 1.2, 3.2, 5.8];                       // metres back the way the bridge has come
        const tone: RGB[] = [DECK, [0.46, 0.49, 0.62], [0.6, 0.65, 0.8], LAY];
        const far = (s: number) => floor(p0.x + ax * w * s - az * 3.2, p0.z + az * w * s + ax * 3.2) + 0.03;
        const at0 = (s: number, k: number): [number, number, number] => {
          const [x, z] = [p0.x + ax * w * s - az * back[k], p0.z + az * w * s + ax * back[k]];
          const g = floor(x, z) + (Math.abs(s) > 1 ? 0.02 : 0.03);
          // (down from the deck to the lay-by in one even fall, and on the lay-by's own surface after that)
          return [x, k === 0 ? (Math.abs(s) > 1 ? g : p0.y) : back[k] < 3.2 && Math.abs(s) <= 1 ? Math.max(g, lerp(p0.y, far(s), back[k] / 3.2)) : g, z];
        };
        const out = 1 + 1.5 / w;
        for (let k = 0; k + 1 < back.length; k++) {
          hull.add(roadB, () => roadB.reset().quad(at0(-1, k + 1), at0(1, k + 1), at0(1, k), at0(-1, k), [0, k * 0.4, 1, k * 0.4 + 0.4], tone[k + 1], tone[k + 1], tone[k], tone[k]));
          // (beside it, from where the parapets' piers are passed: thinning out sideways to nothing)
          if (k > 0) {
            roadB.reset().quad(at0(1, k + 1), at0(out, k + 1), at0(out, k), at0(1, k), [0, 0, 0.4, 0.4], tone[k + 1], LAY, LAY, tone[k]);
            roadB.reset().quad(at0(-out, k + 1), at0(-1, k + 1), at0(-1, k), at0(-out, k), [0, 0, 0.4, 0.4], LAY, tone[k + 1], tone[k], LAY);
          }
        }
      }
      const wing = (fx: number, fz: number, tx: number, tz: number) => {
        const len = Math.hypot(tx - fx, tz - fz);
        const y = Math.min(floor(fx, fz), floor(tx, tz)) - 0.4;
        const place = (b: Builder) => b.reset().translate(fx, y, fz).rotateY(Math.atan2(tx - fx, tz - fz)).translate(0, 0, len / 2);
        hull.add(conc, () => place(conc).box(0.36, 1.3, len + 0.3, cA, cB, 0.3), false);
        place(snowB).translate(0, 1.3, 0).box(0.42, 0.1, len + 0.3, [1.02, 1.07, 1.18]);
      };
      wing(p0.x - ax * h, p0.z - az * h, line[first - 1][0], line[first - 1][1]);
      wing(p0.x + ax * h, p0.z + az * h, line[last + 1][0], line[last + 1][1]);
      // a sign for the way down: white on blue, an arrow and three roofs
      const [bx, bz] = [p0.x - ax * (h + 1.3), p0.z - az * (h + 1.3)];
      const by = floor(bx, bz);
      const yaw = Math.atan2(-bx, -bz) + 0.5;
      conc.reset().translate(bx, by - 0.3, bz).box(0.1, 3.0, 0.1, [0.72, 0.76, 0.86]);
      const board = (dx: number, dy: number, w: number, hh: number, col: RGB, out = 0.05) => bits.reset().translate(bx, by + 1.75 + dy, bz).rotateY(yaw).translate(dx, 0, out).box(w, hh, 0.03, col);
      board(0, 0, 1.3, 0.9, [1.1, 1.1, 1.15], 0.03);
      board(0, 0.05, 1.2, 0.8, [0.2, 0.36, 0.85]);
      for (const [dx, w] of [[-0.36, 0.2], [-0.1, 0.26], [0.2, 0.2]] as const) board(dx, 0.14, w, 0.2 + w * 0.5, [1.1, 1.1, 1.15], 0.07);
      board(0.05, 0.6, 0.7, 0.06, [1.1, 1.1, 1.15], 0.07);
      board(0.36, 0.52, 0.12, 0.2, [1.1, 1.1, 1.15], 0.07);
    }
    // (it runs straight on into the road down: the two are one road, end to end)
    const bench = (this.benchWay = benchPath(floor, loop.exit.y, (x, z) => nearest(road, x, z).y));
    hull.add(roadB, () => ribbon(roadB, bench, ROAD_W, ROAD));
    // (no ridge where the bath's nook opens off it: see bath.ts)
    const rowed = windrow(bench, () => road);
    hull.add(snowB, () => banks(snowB, bench, ROAD_W, BANK, floor, 3.2, (p) => rowed(p) * bathNook(p.x, p.z)), true, false);
    poles(bits, bench, ROAD_W, 15);
    // (and the loop is built into the ground at both its ends: abutment, piers, wing walls, banked snow)
    loopEnds(conc, snowB, hull, loop, bench, floor);

    /* ---- the valley floor: the river's banks, the town, the station ---- */

    buildLevees(snowB, hull, floor);
    // The river's ice, walked or driven out onto, is a great flat thing with nothing on it: give it
    // what ice has. Snow the wind has combed into long drifts down the river, and the pale lines
    // where it has cracked and healed. (Laid a finger's breadth above it; none of it is solid.)
    {
      const r = c.rand;
      const lay = (t: number, n: number, len: number, wide: number, turn: number, col: RGB, lift: number) => {
        const [x, z] = at(t, n);
        frost.reset().translate(x, ICE_Y + lift, z).rotateY(Math.atan2(D[0], D[1]) + turn);
        const [h, l] = [wide / 2, len / 2];
        // (a lozenge: drifts and cracks both taper)
        frost.quad([-h, 0, 0], [0, 0, l], [h, 0, 0], [0, 0, -l], [0, 0, 1, len / 3], col);
      };
      for (let i = 0; i < 150; i++) {
        const t = MAIN_T - 190 + r() * 420;
        const off = (r() * 2 - 1) * (RIVER_HALF - 5);
        const k = 0.78 + r() * 0.3;
        lay(t, riverN(t) + off, 5 + r() * 16, 0.7 + r() * 2.4, (r() - 0.5) * 0.3, [0.8 * k, 0.86 * k, 1.02 * k], 0.03);
      }
      for (let i = 0; i < 60; i++) {
        const t = MAIN_T - 190 + r() * 420;
        const off = (r() * 2 - 1) * (RIVER_HALF - 4);
        lay(t, riverN(t) + off, 8 + r() * 26, 0.12 + r() * 0.1, (r() - 0.5) * 2.6, [0.62, 0.72, 0.92], 0.045);
      }
    }
    const kit = { lit, dark, wood, stone: conc, snow: snowB, bits, hull, ghost, ground: floor };
    // (the town, the station and the night train are built and run by the railway: ride.ts)
    this.rail = new Rail(c, kit);
    const town = (this.town = this.rail.town);
    lights.push(...town.lights);
    for (const l of town.lamps) this.lamp(l.at, l.color, l.size);

    /* ---- off the road ---- */

    this.bath = new Bath({ engine, root, tex, glows, drive: c.drive, bench }, kit);
    lights.push(...this.bath.lights);
    this.wreck = buildWreck(kit);
    this.blinker = glows.add(this.wreck.blinker.x, this.wreck.blinker.y, this.wreck.blinker.z, 0.75, [0, 0, 0]);
    // (The shrine stands on the land as it is drawn, steep or not: its stair goes up the face of the cutting.)
    const drawn = (x: number, z: number) => {
      const y = ground.surface(x, z);
      return y > -1e8 ? y : floor(x, z);
    };
    const shrine = (this.shrine = buildShrine({ ...kit, fence, ground: drawn }));
    lights.push(...shrine.lights);
    for (const l of shrine.lamps) this.lamp(l.at, l.color, l.size, l.flame);
    this.hearth = glows.add(shrine.hearth.x, shrine.hearth.y, shrine.hearth.z, 0.8, [0, 0, 0]);
    this.passage = new Passage({ engine, root, noise: tex.fogNoise, glows, gate: c.gate, mouth: c.mouth, hail: () => c.tower.flash(), say: (lines, seconds) => this.say(lines, seconds), rand: c.rand }, shrine);

    /* ---- the glade where the spring was: boulders and brush among the young pines (the pines are the level's: see springGlade) ---- */

    {
      const glade = springGlade(drawn);
      const ROCK_A: RGB = [0.3, 0.32, 0.4];
      const ROCK_B: RGB = [0.6, 0.64, 0.76];
      for (const q of glade.rocks) {
        // a boulder half in the ground, snow on its shoulders; as solid as it looks
        conc.reset().translate(q.x, q.y + q.r * 0.18, q.z).rotateY(q.turn).blob(q.r, { seed: Math.round(q.x * 7 + q.z * 13), jitter: 0.2, detail: 1, squash: [1.25, 0.72, 1], color: ROCK_A, colorTop: ROCK_B, uvScale: 1.4 });
        snowB.reset().translate(q.x, q.y + q.r * 0.6, q.z).rotateY(q.turn).blob(q.r * 0.8, { seed: Math.round(q.x * 3 + q.z * 5), jitter: 0.14, detail: 1, squash: [1.2, 0.34, 1], color: [0.9, 0.95, 1.06], colorTop: [1.02, 1.07, 1.18], uvScale: 1.2 });
        ground.circle(q.x, q.z, q.r * 0.95, q.y - 1, q.y + q.r * 0.75);
      }
      const TWIG: RGB = [0.3, 0.24, 0.19];
      for (const q of glade.brush) {
        // a few bare stems standing out of the snow, leaning apart, with snow caught in the fork of them
        for (let k = 0; k < 4; k++) {
          const a = q.turn + k * 1.7;
          wood.reset().translate(q.x + Math.cos(a) * 0.07 * q.s, q.y - 0.1, q.z + Math.sin(a) * 0.07 * q.s).rotateY(-a).rotateZ(-0.22 - 0.16 * (k % 2)).prism(0.018, 0.008, (0.55 + 0.25 * ((k * 7) % 3)) * q.s, 4, { color: TWIG, colorTop: [0.42, 0.34, 0.27] });
        }
        snowB.reset().translate(q.x, q.y + 0.02, q.z).rotateY(q.turn).blob(0.2 * q.s, { seed: Math.round(q.x * 11 + q.z * 17), jitter: 0.16, detail: 0, squash: [1.3, 0.42, 1.1], color: [0.9, 0.95, 1.06], colorTop: [1.02, 1.07, 1.18], uvScale: 2 });
      }
    }

    /* ---- up the closed road: the airfield ---- */

    const field = (this.airfield = buildAirfield({ lit, wood, stone: conc, snow: snowB, bits, road: roadB, hull, ground: floor, engine, root, tex, local, glows, puffs: c.puffs, solid: ground, rand: c.rand }));
    lights.push(...field.lights);
    for (const l of field.lamps) this.lamp(l.at, l.color, l.size, l.flame);

    /* ---- into the world ---- */

    for (const b of [roadB, snowB, conc, wood, bits, lit, ...dark]) b.bake(lights);
    const add = (b: Builder, mat: Material) => {
      const mesh = new Mesh(b.build(), mat);
      mesh.frustumCulled = false;
      root.add(mesh);
      hull.commit(ground, b, mesh.geometry);
      return mesh;
    };
    add(roadB, psxMaterial(shared, { map: local.snow, vertexColors: true, baked: true, texFade: [80, 300] }));
    add(snowB, psxMaterial(shared, { map: local.snow, vertexColors: true, baked: true, texFade: [60, 240] }));
    {
      // The drifts and the cracks lie a finger's breadth over the ice. From a height, or a long way off,
      // that is less than the depth buffer can tell apart, and they flickered against it: so they are
      // drawn a hair nearer than they are.
      const mat = psxMaterial(shared, { map: local.snow, vertexColors: true, baked: true, texFade: [60, 240] });
      mat.polygonOffset = true;
      mat.polygonOffsetFactor = -1;
      mat.polygonOffsetUnits = -8;
      frost.bake(lights);
      add(frost, mat);
    }
    add(conc, psxMaterial(shared, { map: local.concrete, vertexColors: true, baked: true, twoSided: true, texFade: [140, 420] }));
    add(wood, psxMaterial(shared, { map: tex.wood, vertexColors: true, baked: true, twoSided: true }));
    add(bits, psxMaterial(shared, { map: local.panel, vertexColors: true, baked: true }));
    add(lit, psxMaterial(shared, { map: local.house, vertexColors: true, baked: true, emissive: [1.2, 0.8, 0.4] }));
    dark.forEach((b, i) => {
      const mat = psxMaterial(shared, { map: local.house, vertexColors: true, baked: true, emissive: [0.02, 0.03, 0.05] });
      add(b, mat);
      this.darkMats.push(mat);
      this.windows.push(town.addresses[i].windows.map((w) => glows.add(w.x, w.y, w.z, 1.5, [0, 0, 0])));
    });
    ground.add(new Mesh(ghost.build()), { wall: false });
    ground.add(new Mesh(fence.build()), { floor: false });
    // the windsock, on its own so that it can stream and snap; and the plane, on the strip (which is solid by now)
    this.sock = new Mesh(buildSock().build(), psxMaterial(shared, { map: local.panel, vertexColors: true, twoSided: true }));
    this.sock.frustumCulled = false;
    this.sock.position.set(field.sock.x, field.sock.y - 0.3, field.sock.z);
    root.add(this.sock);
    this.plane = new Plane(engine, { parent: root, gear: 'skis', at: [field.plane.x, field.plane.y, field.plane.z], heading: field.heading, body: '#e0642f', trim: '#f4ead8', label: 'Pilot' });
    field.attach(this.plane);
    for (let i = 0; i < LANTERNS; i++) this.lanterns.push({ id: glows.add(0, FLOOR - 80, 0, 0.8, [0, 0, 0]), x: 0, y: 0, z: 0, vy: 0, seed: c.rand(), t: -1 });

    // The other lights on the road: from the bend they could be anybody's. Met
    // on the road it is the plough, going up and down all night to keep it open.
    let along = 0;
    road.forEach((p, i) => this.roadAt.push((along += i ? Math.hypot(p.x - road[i - 1].x, p.z - road[i - 1].z) : 0)));
    // At the top of its beat it turns round in the yard in front of the lower shrine: where on the
    // road it leaves it for the yard, and its way round (which begins and ends on the road itself).
    {
      const n = nearest(road, c.loop[0].x, c.loop[0].z);
      this.top = lerp(this.roadAt[n.i], this.roadAt[n.i + 1], n.k);
      this.loop = c.loop.map((p) => ({ x: p.x, y: Math.max(p.y, floor(p.x, p.z)), z: p.z }));
      let round = 0;
      this.loop.forEach((p, i) => this.loopAt.push((round += i ? Math.hypot(p.x - this.loop[i - 1].x, p.z - this.loop[i - 1].z) : 0)));
    }
    const pb = new Builder();
    const yellow: RGB = [1.0, 0.66, 0.2];
    const steel: RGB = [0.34, 0.36, 0.44];
    pb.reset().translate(0, 0.5, -0.5).box(2.0, 0.9, 4.4, [0.7, 0.45, 0.14], yellow, 0.5);
    // Its cab is sills, four posts and a roof, open where the glass is, so that whoever is driving it
    // can be seen (see `ploughman`): inside, a dashboard, a wheel on the right, the back of a seat.
    const cab: RGB = [0.75, 0.48, 0.16];
    for (const [x, z, w, d] of [[0, 1.52, 1.9, 0.06], [0, -0.02, 1.9, 0.06], [-0.92, 0.75, 0.06, 1.6], [0.92, 0.75, 0.06, 1.6]]) pb.reset().translate(x, 1.4, z).box(w, 0.36, d, cab, yellow, 0.5);
    for (const [x, z] of [[-0.9, 1.5], [0.9, 1.5], [-0.9, 0], [0.9, 0]]) pb.reset().translate(x, 1.76, z).box(0.09, 0.56, 0.09, cab);
    pb.reset().translate(0, 2.3, 0.75).box(1.9, 0.1, 1.6, cab, yellow, 0.5);
    pb.reset().translate(0, 1.4, 1.3).box(1.78, 0.3, 0.36, [0.1, 0.11, 0.14]);
    pb.reset().translate(-0.42, 1.66, 0.84).rotateX(1.15).translate(0, -0.015, 0).prism(0.17, 0.17, 0.03, 10, { color: [0.08, 0.08, 0.1], capTop: true, capBottom: true });
    pb.reset().translate(-0.42, 1.4, 0.13).box(0.5, 0.66, 0.1, [0.14, 0.15, 0.2]);
    pb.reset().translate(0, 1.4, -1.4).box(1.8, 0.9, 2.3, steel, [0.56, 0.6, 0.7], 0.5);
    pb.reset().translate(0, 0.05, 2.3).rotateY(0.32).box(3.3, 1.0, 0.14, steel, [0.7, 0.74, 0.84], 0.5);
    for (const [wx, wz] of [[-0.95, 1.0], [0.95, 1.0], [-0.95, -1.7], [0.95, -1.7]]) pb.reset().translate(wx, 0.5, wz).rotateZ(Math.PI / 2).translate(0, -0.15, 0).prism(0.5, 0.5, 0.3, 8, { color: [0.08, 0.08, 0.1], capTop: true, capBottom: true });
    pb.reset().translate(0, 2.4, 0.75).box(0.3, 0.2, 0.3, [1.6, 0.8, 0.2]);
    // Across its back, a tailboard at the height of a high step, and a step on the back of the hopper
    // above it: where the gritter's mate rides, and the way up onto it for anybody else.
    pb.reset().translate(0, 0.78, -2.98).box(1.7, 0.12, 0.56, steel, [0.62, 0.66, 0.76], 0.5);
    for (const x of [-0.74, 0.74]) pb.reset().translate(x, 0.5, -2.78).box(0.09, 0.3, 0.14, steel);
    pb.reset().translate(0, 1.52, -2.775).box(1.0, 0.08, 0.45, steel, [0.62, 0.66, 0.76], 0.5);
    for (const x of [-0.46, 0.46]) pb.reset().translate(x, 0.9, -2.97).box(0.05, 0.62, 0.05, steel);
    const pm = new Mesh(pb.build(), psxMaterial(shared, { map: local.panel, vertexColors: true }));
    pm.frustumCulled = false;
    pm.visible = false;
    root.add(pm);
    this.plough = { mesh: pm, beacon: glows.add(0, FLOOR - 80, 0, 1.3, [0, 0, 0]), x: 0, y: FLOOR - 80, z: 0, fx: 0, fz: 1, near: false, rumble: 0, seen: -1, pitch: 0 };
    // What of it is solid, in its own space (its nose is its +z): its body, the hopper behind the cab
    // (whose top is carried on to the cab's back, so that nobody goes down the crack between them),
    // the cab and its roof, the tailboard and the step, and the blade with the top of it to stand on.
    {
      const [bx, bz] = [1.65 * Math.cos(0.32), 1.65 * Math.sin(0.32)];
      const [nx, nz] = [Math.sin(0.32) * 0.16, Math.cos(0.32) * 0.16];
      this.ploughDeck = new Deck(
        pm,
        new DeckShape()
          .box(-1.0, 1.0, -2.7, 1.7, 0.25, 1.4)
          .box(-0.9, 0.9, -2.55, -0.05, 1.4, 2.3)
          .box(-0.95, 0.95, -0.05, 1.55, 1.4, 2.3, false)
          .floor(-0.95, 0.95, -0.05, 1.55, 2.4)
          .box(-0.85, 0.85, -3.26, -2.7, 0.5, 0.9)
          .floor(-0.5, 0.5, -3.0, -2.55, 1.6)
          .wall(bx, 2.3 - bz, -bx, 2.3 + bz, 0.05, 1.05)
          .face([bx - nx, 1.05, 2.3 - bz - nz], [-bx - nx, 1.05, 2.3 + bz - nz], [-bx + nx, 1.05, 2.3 + bz + nz], [bx + nx, 1.05, 2.3 - bz + nz])
          .build(),
        'metal',
      );
    }

    // what each way is to a wheel or a boot (see `surface`), and the box it lies in
    const boxed = (pts: P3[], half: number, is: Surface) => {
      let [x0, z0, x1, z1] = [Infinity, Infinity, -Infinity, -Infinity];
      for (const p of pts) {
        x0 = Math.min(x0, p.x);
        z0 = Math.min(z0, p.z);
        x1 = Math.max(x1, p.x);
        z1 = Math.max(z1, p.z);
      }
      this.boxes.push([pts, half, is, x0 - half, z0 - half, x1 + half, z1 + half]);
    };
    boxed(loop.pts, ROAD_W / 2 + 0.3, 'concrete');
    boxed(bench, ROAD_W / 2 + 0.2, 'gravel');
    boxed(road, 3.9, 'gravel');
    for (const w of town.ways) boxed(w.pts, w.half, w.is);
    for (const b of shrine.boards) boxed(b.line, b.half, 'wood');
    // (the strip is snow like the field round it, but packed: said here so that it is plain what it is)
    boxed(field.strip, STRIP.width / 2 + 0.4, 'snow');

    // The round against the clock, and what there is in the road to drive at on the way down. A truck
    // that is to go again is set down in the lay-by a few lengths short of the bridge, pointing down it.
    {
      const [l0, l1] = [loop.pts[0], loop.pts[1]];
      const ll = Math.hypot(l1.x - l0.x, l1.z - l0.z);
      const [sx, sz] = [l0.x - ((l1.x - l0.x) / ll) * 8, l0.z - ((l1.z - l0.z) / ll) * 8];
      const start = { x: sx, y: floor(sx, sz), z: sz, heading: (Math.atan2(l1.x - l0.x, -(l1.z - l0.z)) * 180) / Math.PI };
      this.run = new Run({ engine, truck: c.drive.vehicle, loop: loop.pts, start, wayside: () => this.wayside });
      this.wayside = new Wayside({ engine, root, local, glows, ground, puffs: c.puffs, road, heaps, lamps: c.lamps, on: this.run.on });
      this.interactables.push(...this.wayside.interactables);
    }

    this.things();
    this.interactables.push(...this.rail.interactables);
  }

  /** What the ground is made of at a spot, for somebody whose feet or wheels are at height y there.
   *  The roads are kept open by the plough: grit on packed snow, which to a tyre and to the ear is
   *  nearer gravel than tarmac. The loop bridge, the bridge in the town and the platform are bare
   *  concrete and stone, the river is ice, the shrine's stair is timber, and everything else is
   *  snow. (The summit tunnel's floor is dry road: the level says so itself.) */
  surface(x: number, z: number, y: number): Surface {
    // (asked every frame by whatever is being driven: nearly the same spot has the same answer)
    const k = this.under;
    if (Math.abs(x - k.x) < 0.25 && Math.abs(z - k.z) < 0.25 && Math.abs(y - k.y) < 0.4) return k.is;
    k.x = x;
    k.y = y;
    k.z = z;
    return (k.is = this.groundAt(x, z, y));
  }

  private groundAt(x: number, z: number, y: number): Surface {
    // (the station's boards and stone, and the floor of the train wherever it is)
    const own = this.rail.surfaceAt(x, z, y);
    if (own) return own;
    if (y < FLOOR + 12) {
      const t = tOf(x, z);
      const n = nOf(x, z);
      if (Math.abs(t - MAIN_T) < 3.7 && n > BRIDGE[0] && n < BRIDGE[3] && y > ICE_Y + 0.7) return 'concrete';
      if (Math.abs(n - riverN(t)) < RIVER_HALF && Math.abs(y - ICE_Y) < 0.6) return 'ice';
    }
    for (const [pts, half, is, x0, z0, x1, z1] of this.boxes) {
      if (x < x0 || x > x1 || z < z0 || z > z1) continue;
      // (by height as well as place: the loop bridge passes over itself, and over the road)
      for (let i = 0; i < pts.length - 1; i++) {
        const a = pts[i], b = pts[i + 1];
        if (Math.abs((a.y + b.y) / 2 - y) > 1.8) continue;
        const dx = b.x - a.x, dz = b.z - a.z;
        const k = clamp(((x - a.x) * dx + (z - a.z) * dz) / (dx * dx + dz * dz));
        if (Math.hypot(x - a.x - dx * k, z - a.z - dz * k) > half) continue;
        return is;
      }
    }
    return 'snow';
  }

  private lamp(at0: P3, color: RGB, size: number, flame = 0) {
    this.lamps.push({ id: this.c.glows.add(at0.x, at0.y, at0.z, size, [0, 0, 0]), color, flame });
  }

  get delivered() {
    return this.done.filter(Boolean).length;
  }

  /* ---- things you can do out there ---- */

  private say(lines: string[], seconds = 5) {
    for (const l of lines) this.c.engine.hud.toast(l, seconds);
  }

  private things() {
    const a = this.c.engine.audio;
    const hello = (pitch: number) => {
      a.tone({ f: [pitch, pitch * 1.25], dur: 0.09, type: 'triangle', gain: 0.05, send: 0.3 });
      a.tone({ f: [pitch * 1.2, pitch * 1.5], dur: 0.12, type: 'triangle', gain: 0.045, at: 0.12, send: 0.3 });
    };
    const town = this.town;
    town.folk.forEach((f, i) => {
      this.interactables.push({ id: `folk-${i}`, label: 'Say hello', center: v3(f.at), radius: f.r + 0.3, walkOnly: true, marker: false, onClick: () => {
          hello(300 + i * 70);
          this.say(f.says);
        },
      });
    });
    town.addresses.forEach((ad, i) => {
      this.interactables.push({
        id: `door-${i}`,
        label: () => (this.done[i] ? ad.name : `${ad.name}: waiting on a parcel`),
        center: v3(ad.door, 0.9),
        radius: 1.2,
        reach: 10,
        walkOnly: true,
        marker: false,
        onClick: () => this.knock(i),
      });
    });
    this.interactables.push(
      { id: 'depot', label: 'The depot', center: v3(town.depot), radius: 1.4, walkOnly: true, marker: false, onClick: () => this.depot() },
      ...this.bath.interactables,
      { id: 'wreck', label: () => (this.old ? 'The old truck' : 'Look in the cab'), center: v3(this.wreck.cab), radius: 1.0, reach: 6, walkOnly: true, marker: false, onClick: () => this.search() },
      { id: 'notice', label: 'Read the notice', center: v3(this.shrine.notice), radius: 0.6, walkOnly: true, marker: false, onClick: () => this.readNotice() },
      { id: 'bell', label: 'Ring the bell', center: v3(this.shrine.bell), radius: 0.45, walkOnly: true, marker: false, onClick: () => this.ring() },
      { id: 'offering', label: () => (this.old === 1 ? 'Leave the old parcel' : 'The offering box'), center: v3(this.shrine.box), radius: 0.6, walkOnly: true, marker: false, onClick: () => this.offer() },
      { id: 'hearth', label: 'The little house', center: v3(this.shrine.hearth), radius: 0.5, walkOnly: true, marker: false, onClick: () => this.readHearth() },
    );
    const e = this.c.engine;
    const bench = this.shrine.bench;
    this.interactables.push(...this.passage.interactables, {
      id: 'bench',
      label: 'Sit and look out',
      center: v3(bench.at, 0.1),
      radius: 0.65,
      reach: 3.4,
      walkOnly: true,
      marker: false,
      hidden: () => e.down || e.carried,
      onClick: () => {
        e.sit([bench.at.x, bench.at.y, bench.at.z], bench.yaw, bench.pitch);
        a.noise({ dur: 0.22, gain: 0.07, type: 'lowpass', f: [900, 300], attack: 0.04 });
      },
    });
    const field = this.airfield;
    this.interactables.push(
      { id: 'airfield-board', label: 'Read the board', center: v3(field.board), radius: 0.6, reach: 7, walkOnly: true, marker: false, onClick: () => this.readBoard() },
      ...field.interactables,
      this.plane.interactable,
    );
  }

  private readBoard() {
    this.c.engine.audio.noise({ dur: 0.014, gain: 0.05, f: 2000, q: 3.5 });
    this.say(['"Road closed for the winter."', '"Airfield: follow the lamps down."'], 6);
  }

  private depot() {
    this.manifest = 8;
    this.c.engine.audio.noise({ dur: 0.05, gain: 0.08, f: 500, q: 2 });
    // (somebody who has done the round before is known here)
    if (this.memory.includes('round') && this.delivered < 3) this.say(['"You again. Same three as ever:"', '"No. 3, the bakery, the station."']);
    else this.say(['"Last round of the night:"', '"No. 3, the bakery, the station."']);
  }

  private readNotice() {
    this.c.engine.audio.noise({ dur: 0.014, gain: 0.05, f: 2000, q: 3.5 });
    this.say(['"To the shrine. Mind the steps."', '"If lost, follow the fox."']);
  }

  /** Somebody is at a door. If the truck is outside, that is the parcel. */
  private knock(i: number) {
    const a = this.c.engine.audio;
    const ad = this.town.addresses[i];
    for (const at0 of [0, 0.16]) a.tone({ f: [190, 150], dur: 0.06, gain: 0.07, at: at0, lp: 600 });
    if (this.done[i]) return this.say([`${ad.name}: all is well`], 3);
    const v = this.c.drive.vehicle;
    if (Math.hypot(v.x - ad.stop.x, v.z - ad.stop.z) < 16) return this.deliver(i);
    this.say([`${ad.name}: nobody answers`, 'The parcel is on the truck'], 4);
  }

  deliver(i: number) {
    if (this.done[i]) return;
    const e = this.c.engine;
    const a = e.audio;
    const ad = this.town.addresses[i];
    this.done[i] = true;
    const n = this.delivered;
    this.c.truck.parcels.forEach((p, k) => (p.visible = k >= n));
    this.manifest = 9;
    this.run.drop(ad.name, 3 - n);
    // a knock, the door, and the lights coming on
    for (const at0 of [0, 0.16]) a.tone({ f: [190, 150], dur: 0.06, gain: 0.07, at: at0, lp: 600 });
    a.noise({ dur: 0.12, gain: 0.1, type: 'lowpass', f: 500, at: 0.5 });
    [0, 7, 12, 14 + i * 2].forEach((s, k) => a.chime(s, { at: 0.75 + k * 0.11, gain: 0.09 }));
    e.hud.toast(`${ad.name}:`, 6);
    e.hud.toast(ad.thanks, 6);
    if (n < 3) e.hud.toast(n === 2 ? 'One to go' : 'Two to go', 6);
    else this.lastOne();
  }

  /** The round is done: the town lets its lanterns go, and the tower sees them. */
  private lastOne() {
    const e = this.c.engine;
    const a = e.audio;
    this.lanternT = 0;
    keep('round');
    this.memory = kept();
    // (on the clock, the run has already said so, and what the time was)
    if (this.run.state !== 'done') e.hud.toast('The round is done', 6);
    [0, 2, 7, 9, 14, 12, 19].forEach((s, k) => a.chime(s, { at: 1.6 + k * 0.42, gain: 0.08, decay: 4.5 }));
    a.tone({ f: [a.hz(-12), a.hz(0)], dur: 3.2, type: 'sine', gain: 0.07, attack: 1.4, at: 1.2, send: 0.9 });
  }

  private search() {
    const a = this.c.engine.audio;
    a.noise({ dur: 0.2, gain: 0.07, f: [700, 300], q: 1.2 });
    a.tone({ f: [140, 90], dur: 0.25, type: 'sawtooth', gain: 0.025, lp: 400, at: 0.1 });
    if (this.old === 1) return this.say(['Its last parcel is under your arm', 'Label: "The shrine, above the bend"'], 5);
    if (this.old) return this.say(['The same truck as yours, years older', 'Somebody took the bend too fast'], 5);
    this.old = 1;
    this.manifest = 12;
    this.say(['A delivery note, years old:', '"Three places. Three parcels."', '"One tower."'], 7);
    a.chime(-5, { at: 0.5, gain: 0.08, decay: 3 });
  }

  private ring() {
    const a = this.c.engine.audio;
    a.noise({ dur: 0.03, gain: 0.07, f: 900, q: 2 });
    a.chime(7, { gain: 0.14, decay: 6, octave: -1 });
    a.chime(14, { gain: 0.05, decay: 5, at: 0.02 });
    this.hearthK = Math.max(this.hearthK, 0.6);
  }

  private offer() {
    const a = this.c.engine.audio;
    if (this.old !== 1) {
      a.noise({ dur: 0.03, gain: 0.06, f: 1400, q: 2 });
      if (this.old === 2) return this.say(['The parcel is theirs now']);
      // (nothing to leave: what it is waiting for is on the slip stuck to it, and where that went)
      this.passage.shout('The box is owed one parcel.', 'It is below the bend.');
      return this.say(['A delivery slip, years old:', '"One parcel. Truck left the road."'], 6);
    }
    this.old = 2;
    this.manifest = 0;
    this.hearthK = 1.6;
    keep('shrine');
    this.memory = kept();
    a.noise({ dur: 0.1, gain: 0.1, type: 'lowpass', f: 420 });
    this.ring();
    [0, 7, 9, 14].forEach((s, k) => a.chime(s, { at: 0.5 + k * 0.2, gain: 0.08, decay: 4 }));
    this.say(['Delivered. Some years late.', 'The little house is warm inside'], 6);
    this.c.tower.flash();
  }

  private readHearth() {
    this.c.engine.audio.noise({ dur: 0.014, gain: 0.05, f: 2000, q: 3.5 });
    const home = this.old === 2 || this.memory.includes('shrine');
    this.say([`${G.rune(5)}  Three places, one way round`, home ? 'A light is on inside' : 'Its doors are shut. Nobody home'], 6);
  }

  /* ---- every frame ---- */

  /** While somebody is walking or driving about. */
  tick(dt: number, pl: Player, v: Vehicle | null) {
    const c = this.c;
    this.airfield.tick(dt, pl, v);
    const x = v ? v.x : pl.x;
    const y = v ? v.y : pl.y;
    const z = v ? v.z : pl.z;
    this.manifest = Math.max(0, this.manifest - dt);
    this.passage.tick(dt, pl);
    this.bath.tick(dt, pl, v);

    // into the light between the gate's two posts, from either side: it leads on to the next place round
    const m = c.mouth;
    const gd = Math.hypot(x - m.x, z - m.z);
    const through = (x - m.x) * m.fx + (z - m.z) * m.fz;
    const across = (x - m.x) * m.fz - (z - m.z) * m.fx;
    if (Math.abs(through) < 1.3 && Math.abs(across) < 2.9 && Math.abs(y - m.y) < 4 && !this.atGate) {
      this.atGate = true;
      c.gate.open();
    } else if (gd > 11) this.atGate = false;

    // the truck standing outside a door that is waiting: that is a delivery
    const t = c.drive.vehicle;
    if (c.drive.away) {
      this.town.addresses.forEach((ad, i) => {
        if (this.done[i]) return;
        const near = Math.hypot(t.x - ad.stop.x, t.z - ad.stop.z) < 11.5 && Math.abs(t.speed) < 1.3 && !t.airborne;
        this.still[i] = near ? this.still[i] + dt : 0;
        if (this.still[i] > 0.45) this.deliver(i);
      });
      // and, the round done, standing outside the depot it came from: load up and go again
      const d = this.town.depot;
      if (this.run.over && v === t && Math.hypot(t.x - d.x, t.z - d.z) < 13 && Math.abs(t.speed) < 1.3 && !t.airborne) this.again();
    }
    this.wayside.tick(dt, pl, v, this.plough);
    this.run.tick(dt, v);

    // The plough is as solid as it looks, and can be heard coming. (To somebody on foot it is a deck:
    // walked into, jumped onto, and ridden. See ploughDeck. Something driven is shouldered aside.)
    const pl0 = this.plough;
    const pd = Math.hypot(x - pl0.x, z - pl0.z);
    if (v && pd < 2.7 && pd > 0.01 && Math.abs(y - pl0.y) < 3) {
      const k = (2.7 - pd) / pd;
      v.x += (x - pl0.x) * k;
      v.z += (z - pl0.z) * k;
      v.slow(0.7);
    }
    if (pl0.near && (pl0.rumble -= dt) <= 0) {
      pl0.rumble = 0.24;
      const k = clamp(1 - pd / 90) ** 2;
      c.engine.audio.noise({ dur: 0.3, gain: 0.07 * k, type: 'lowpass', f: 160, attack: 0.06 });
      if (c.rand() < 0.25) c.engine.audio.noise({ dur: 0.12, gain: 0.03 * k, f: 1900, q: 1.2 });
    }

    // the railway: who is aboard, and what the train does about anybody on the line
    this.rail.tick(dt, pl, v);
  }

  /** Every frame, whether anybody is out there or not. `shown` is whether any of it is being drawn. */
  update(dt: number, time: number, shown: boolean) {
    const c = this.c;
    const g = c.glows;
    if (!shown && !this.shown) return;
    this.shown = shown;
    this.wayside.update(time, shown);
    // The plough's driver: there once the plough has come near enough for anybody to see into its
    // cab, and worked out only while it is. (On the right, hips on the seat, facing the way the
    // plough does: its nose is its own +Z, a figure's is its -Z.)
    const cab = shown && this.plough.mesh.visible && this.plough.near;
    if (cab && !this.ploughman) {
      const f = (this.ploughman = new Figure(c.engine, PLOUGHMAN));
      f.pose = 'ride';
      f.motion.grip = 'wheel';
      f.motion.headroom = 0.92;
      f.object.position.set(-0.42, 1.36, 0.42);
      f.object.rotation.y = Math.PI;
      this.plough.mesh.add(f.object);
    }
    if (this.ploughman) {
      this.ploughman.object.visible = cab;
      if (cab) this.ploughman.update(dt, time);
    }
    const on = shown ? 1 : 0;
    if (!shown) {
      this.plough.mesh.visible = false;
      g.setColor(this.plough.beacon, 0, 0, 0);
    }
    const cam = c.engine.camera.position;

    for (const l of this.lamps) {
      const f = on * (l.flame ? 1 - l.flame + l.flame * (0.6 + 0.4 * Math.sin(time * 9 + l.id) * Math.sin(time * 5.3 + l.id * 2)) : 1);
      g.setColor(l.id, l.color[0] * f, l.color[1] * f, l.color[2] * f);
    }
    // the three doors: dark until the parcel comes, then lit like their neighbours
    this.darkMats.forEach((mat, i) => {
      const w = (this.warm[i] += ((this.done[i] ? 1 : 0) - this.warm[i]) * Math.min(1, dt * 1.6));
      (mat.uniforms.uEmissive.value as Vector3).set(lerp(0.02, 1.25, w), lerp(0.03, 0.84, w), lerp(0.05, 0.42, w));
      for (const id of this.windows[i]) g.setColor(id, WARM[0] * w * on * 0.7, WARM[1] * w * on * 0.7, WARM[2] * w * on * 0.7);
    });
    // the shrine's stones and its gate (shrine.ts); the little house behind them is lit once the
    // parcel that was owed it has been left (and for a while after the bell is rung)
    this.passage.update(dt, time, on);
    this.hearthK = Math.max(this.old === 2 || this.memory.includes('shrine') ? 0.8 : 0, this.hearthK - dt * 0.5);
    const hk = this.hearthK * on * (0.85 + 0.15 * Math.sin(time * 7));
    g.setColor(this.hearth, 1.5 * hk, 0.85 * hk, 0.36 * hk);
    // the wreck's one indicator, in time with nothing
    const bl = on * (Math.floor(time / 0.61) % 2 ? 0.55 : 0.03);
    g.setColor(this.blinker, 1.5 * bl, 0.7 * bl, 0.14 * bl);
    this.bath.update(dt, time, shown);

    // the windsock streams downwind and never hangs still; smoke goes the same way from the hut's stove
    const af = this.airfield;
    af.update(dt, time, shown);
    this.sock.rotation.set(0.1 + 0.05 * Math.sin(time * 2.3) + 0.03 * Math.sin(time * 7.1), af.downwind + 0.13 * Math.sin(time * 1.1) + 0.05 * Math.sin(time * 5.3 + 1), 0, 'YXZ');
    if (shown && dt > 0 && Math.hypot(cam.x - af.smoke.x, cam.z - af.smoke.z) < 260 && c.rand() < dt * 3) {
      c.puffs.spawn({ x: af.smoke.x, y: af.smoke.y, z: af.smoke.z, vx: 0.7, vy: 0.5 + c.rand() * 0.3, vz: 0.3, life: 3 + c.rand() * 1.5, size: 0.22, grow: 5, color: [0.62, 0.64, 0.72], fade: [0.34, 0.38, 0.48], alpha: 0.22, drag: 0.4, wander: 0.25 });
    }

    this.updateLanterns(dt, time, on);
    this.rail.update(dt, time, shown);
  }

  private updateLanterns(dt: number, time: number, on: number) {
    const c = this.c;
    const g = c.glows;
    if (this.lanternT < 0) return;
    this.lanternT += dt;
    const sq = this.town.square;
    let alive = false;
    this.lanterns.forEach((l, i) => {
      const start = 1.2 + i * 0.22;
      if (l.t < 0 && this.lanternT >= start) {
        // let go from somewhere along the street, by whoever lives there
        const a = l.seed * Math.PI * 2;
        const d = 3 + ((l.seed * 97) % 1) * 30;
        Object.assign(l, { t: 0, x: sq.x + Math.sin(a) * d * 0.5, y: sq.y + 1.4, z: sq.z + Math.cos(a) * d, vy: 1.1 + ((l.seed * 31) % 1) * 0.9 });
        if (i % 3 === 0) c.engine.audio.chime([0, 7, 9, 14, 12][i % 5], { gain: 0.035, decay: 3 });
      }
      if (l.t < 0) {
        alive = alive || this.lanternT < start;
        return;
      }
      l.t += dt;
      l.y += l.vy * dt * (1 - 0.35 * clamp(l.t / 60));
      l.x += (0.55 + Math.sin(time * 0.31 + l.seed * 20) * 0.5) * dt;
      l.z += Math.cos(time * 0.27 + l.seed * 31) * 0.35 * dt;
      const k = clamp(l.t / 2) * clamp((95 - l.t) / 12) * on * (0.8 + 0.2 * Math.sin(time * 6 + l.seed * 40));
      if (l.t < 95) alive = true;
      g.setPos(l.id, l.x, l.y, l.z);
      g.setSize(l.id, 0.75 + 0.3 * clamp(l.t / 20));
      g.setColor(l.id, 1.6 * k, 0.8 * k, 0.3 * k);
    });
    // a while after they are up, the tower lets the town know it has seen them
    if (this.lanternT > 14 && this.lanternT - dt <= 14) {
      c.tower.flash();
      c.engine.hud.toast('The tower has seen them', 6);
    }
    if (!alive) this.lanternT = -1;
  }

  /** Put the plough `s` metres down the road, heading down (dir 1) or back up; or, if `turn` is not
   *  less than nothing, that many metres round the yard at the top of its beat.
   *  Returns where its lamps go, and whether somebody is in its way (it waits). */
  ploughAt(s: number, dir: number, turn: number, time: number, who: P3 | null): { head: P3; tail: P3; wait: boolean } {
    const yard = turn >= 0;
    const road = yard ? this.loop : this.road;
    const at0 = yard ? this.loopAt : this.roadAt;
    const end = at0[at0.length - 1];
    if (yard) dir = 1;
    s = yard ? clamp(turn, 0.01, end) : clamp(s, 2, end - 2);
    let i = 1;
    while (i < road.length - 1 && at0[i] < s) i++;
    const a = road[i - 1];
    const b = road[i];
    const k = clamp((s - at0[i - 1]) / Math.max(at0[i] - at0[i - 1], 0.001));
    const len = Math.hypot(b.x - a.x, b.z - a.z) || 1;
    const p = this.plough;
    // Which way the road runs here. It comes round to that over a moment, as a thing with a wheelbase
    // does: turned to each new length of road all at once, it threw whoever was stood on it about.
    // (Going back the way it came, at either end of its beat, it is simply turned about.)
    const [wx, wz] = [((b.x - a.x) / len) * dir, ((b.z - a.z) / len) * dir];
    const since = time - p.seen;
    p.seen = time;
    const ease = since > 0 && since < 0.2 && p.mesh.visible && p.fx * wx + p.fz * wz > 0.2 ? 1 - Math.exp(-since * 7) : 1;
    const [ex, ez] = [p.fx + (wx - p.fx) * ease, p.fz + (wz - p.fz) * ease];
    const el = Math.hypot(ex, ez) || 1;
    p.fx = ex / el;
    p.fz = ez / el;
    p.pitch += (Math.asin(clamp(((a.y - b.y) * dir) / len, -0.6, 0.6)) - p.pitch) * ease;
    // it keeps to its own side of the road (the yard it has to itself: it comes off its side as it
    // turns in, and is back on it as it leaves)
    const side = yard ? 1.7 * Math.max(0, 1 - s / 9, 1 - (end - s) / 9) : 1.7;
    p.x = lerp(a.x, b.x, k) - p.fz * side;
    p.y = lerp(a.y, b.y, k);
    p.z = lerp(a.z, b.z, k) + p.fx * side;
    const m = p.mesh;
    const cam = this.c.engine.camera.position;
    const d = Math.hypot(cam.x - p.x, cam.z - p.z);
    m.visible = d < 520;
    m.position.set(p.x, p.y, p.z);
    m.rotation.set(p.pitch, Math.atan2(p.fx, p.fz), 0, 'YXZ');
    const blink = Math.floor(time * 3) % 2 ? 1 : 0.1;
    this.c.glows.setPos(p.beacon, p.x, p.y + 2.75, p.z);
    this.c.glows.setColor(p.beacon, 1.6 * blink, 0.75 * blink, 0.15 * blink);
    p.near = d < 90;
    const ahead = who ? (who.x - p.x) * p.fx + (who.z - p.z) * p.fz : -1;
    const abeam = who ? Math.abs((who.x - p.x) * p.fz - (who.z - p.z) * p.fx) : 0;
    // (somebody who has climbed onto it is not in its way: it takes them with it)
    const aboard = !!who && ahead > -3.6 && ahead < 3.2 && abeam < 1.9 && who.y > p.y + 0.4;
    const wait = !!who && !aboard && ahead > -1 && ahead < 26 && abeam < 6 && Math.abs(who.y - p.y) < 5;
    return { head: { x: p.x + p.fx * 2.4, y: p.y + 1.1, z: p.z + p.fz * 2.4 }, tail: { x: p.x - p.fx * 2.8, y: p.y + 1.1, z: p.z - p.fz * 2.8 }, wait };
  }

  /** The round is done and the truck is back at the depot: the same three parcels are on it again
   *  (they always are), the three doors go dark and wait for them, and the plough tows the truck up
   *  to the top of the road. */
  private again() {
    this.done.fill(false);
    this.still.fill(0);
    for (const p of this.c.truck.parcels) p.visible = true;
    this.manifest = 10;
    this.run.again();
  }

  /** Somebody has stepped in, or back out: on the way out everything is as it was found. */
  explore(on: boolean) {
    this.rail.explore(on);
    this.manifest = on ? 0 : this.manifest;
    this.passage.explore(on);
    this.run.explore();
    this.bath.explore(on);
    this.airfield.explore(on);
    if (on) return;
    this.done.fill(false);
    this.still.fill(0);
    this.warm.fill(0);
    this.old = 0;
    this.manifest = 0;
    this.atGate = false;
    this.hearthK = 0;
    this.lanternT = -1;
    for (const l of this.lanterns) {
      l.t = -1;
      this.c.glows.setColor(l.id, 0, 0, 0);
    }
    for (const p of this.c.truck.parcels) p.visible = true;
    this.plough.mesh.visible = false;
    this.plough.near = false;
    this.c.glows.setColor(this.plough.beacon, 0, 0, 0);
  }

  /** Remind whoever is driving what is on the truck. */
  showManifest(seconds: number) {
    this.manifest = Math.max(this.manifest, seconds);
  }

  hud(hud: Hud) {
    this.rail.hud(hud);
    const e = this.c.engine;
    this.passage.hud(hud);
    if (!e.exploring || hud.menu || e.inScope) return;
    // (what the run has to say is for whoever is looking, in the truck or out of it)
    this.run.hud(hud);
    // (it is the truck's sheet: at its wheel it is always up, on foot when there is reason, in the plane never)
    const v = e.explore.vehicle;
    if (v ? v !== this.c.drive.vehicle : this.manifest <= 0) return;
    // the delivery sheet, in the corner
    const u = hud.unit;
    const x = Math.round(hud.safe.x0 * hud.w + 7 * u);
    // (on a narrow frame, below where the messages come up)
    let y = Math.round(hud.safe.y0 * hud.h + (hud.w < 340 * u ? 56 : 6) * u);
    hud.text('Last delivery', x, y, HUD_EMBER);
    y += 11 * u;
    this.town.addresses.forEach((ad, i) => {
      hud.text(`${this.done[i] ? G.dot : G.ring} ${ad.name}`, x, y, this.done[i] ? MUTED : INK);
      y += 10 * u;
    });
    if (this.old === 1) {
      hud.text(`${G.hollow} The shrine, above the bend`, x, y, INK);
      y += 10 * u;
    }
    // and under it, the clock
    this.run.sheet(hud, x, y + 3 * u);
  }
}
