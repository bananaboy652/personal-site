import { type Approach, assemble, build, finish } from '../../engine/approach';
import { contact } from '../../engine/contact';
import { FLAP, drinkCan, empty, sip, vend } from './can';
import { Ropeway, span, stationStart } from '../../engine/ropeway';
import { PASS_LINE } from '../../engine/cable';
// THE SWITCHBACK
// A mountain road at night, in snow, at the outside of a hairpin. A small
// truck is pulled up in the lay-by with its hazard lamps going. Below, the
// same road zigzags down under its lamps to a town on a
// frozen river. Across the valley, through a gap in the ranges, stands the
// tower, its beam standing on the horizon.
//
// The level opens at blue hour with the bend empty. The truck drives in, the
// lamps come on from the valley upward, the town lights its windows, the snow
// begins and night settles.
//
// The tower keeps its own counsel. It flashes at the sleeper on
// occasion, and when the lighting fails up at the bend the dark
// works its way down to the river. Watch what comes back up.
//
// Step into the scene and it goes on past the frame: the truck can be driven,
// a loop bridge leads down from the far end of the lay-by to the road below,
// and the lights in the valley are a real town.
// The fox comes along, and knows somewhere worth
// seeing. Scrolling the page brings cloud up the valley and thickens the snow.
import {
  BufferGeometry,
  Float32BufferAttribute,
  Group,
  LineSegments,
  Mesh,
  PlaneGeometry,
  type ShaderMaterial,
  Vector3,
} from 'three';
import { type Atmos, dirFrom, pointLight, spotLight } from '../../engine/atmos';
import type { AudioSpec } from '../../engine/audio';
import { BaseLevel } from '../../engine/base';
import { type BakedLight, Builder } from '../../engine/builder';
import type { Engine, IntroKind, Level, Shot, Spot, Walk } from '../../engine/engine';
import { Forest } from '../../engine/forest';
import { Roofs } from '../../engine/roofs';
import { Shade } from '../../engine/shade';
import { Particles, precipitation } from '../../engine/fx';
import { type Hud, MUTED } from '../../engine/hud';
import { buildSock, DOWNWIND } from './airfield';
import { Outfield } from '../../engine/outfield';
import { ServiceLift, outerBay } from '../../engine/serviceLift';
import { FarTower, Gate, Radio } from '../../engine/kit';
import { type RGB, clamp, hex, lerp, noise2, rad, rng, scaleRGB, smooth } from '../../engine/math';
import { Mirror } from '../../engine/mirror';
import type { Player, Vehicle } from '../../engine/player';
import { cloudMaterial, customMaterial, psxMaterial, underCar } from '../../engine/shaders';
import { Sky } from '../../engine/sky';
import { Timeline, easeOut } from '../../engine/timeline';
import { Afield } from './afield';
import { Bus } from './bus';
import { Cutout } from './cutout';
import { SOCK, SOCK_H } from './airfield';
import { Dash } from './dash';
import { Drive } from './drive';
import { PASS_STOP as SHELTER, forecourt, layBy, shelter, waitAt } from './shelter';
import { lineFrame } from './station';
import { CIRCUIT, END } from './railway';
import { Passenger } from './passenger';
import { buildShrine, shrineCedars } from './gate';
import { buildFox, type Fox } from './fox';
import { EMBER, TRUCK, type Truck, buildPole, buildTruck, buildVending } from './props';
import { stairGap } from './springWalk';
import { Ground, Hull, type P3, benchNear, inGap } from './road';
import { spill } from './cascade';
import { Emitters, cascadeSound, lampBuzz, machineHum, sockFlap, wireSong } from './sound';
import { TRACE, onTrace } from './traverse';
import { galleryLink } from '../../engine/gallery';
import { PASS_GALLERY } from './avalanche';
import { SHED, way } from './alignment';
import { nOf, tOf, FLOOR, type RoadPoint, TRACK_N, at, backwoods, terrainStrips, descent, heightAt, plantPines, springGlade, polar, railLine, riverN } from './terrain';
import { type LocalTextures, paintLocal } from './textures';
import { OtherEnd, addCut, buildTunnel, concreteEcho, enclosed, inSummit, summitAbout, summitCut, summitTurn } from './tunnel';
import { MAIN_T, PLATFORM_Y, RUN_IN, RUN_OUT, STOP_T, type Spark, inCorridor, runTrain } from './town';

/** The sky and the light, plus what this world adds to them. */
interface Hour extends Atmos {
  stars: number;
  clouds: number;
  cloudLit: RGB;
  cloudShade: RGB;
  moonTint: RGB;
}

const k = (h: string, s = 1) => scaleRGB(hex(h), s);

const NIGHT: Hour = {
  zenith: k('#03050d'),
  mid: k('#0c1526'),
  horCool: k('#151e2e'),
  horWarm: k('#283952'),
  glowCore: k('#6e829e'),
  glowAz: 25.5,
  glowWidth: 3.2,
  fogDensity: 0.000273,
  fogMax: 0.9,
  mistTop: -30,
  mistRange: 52,
  mist: 0.5,
  ambient: k('#101624'),
  hemi: k('#1e2739', 0.76),
  sunAz: 25.5,
  sunEl: 24,
  sunCol: k('#99a8c5', 0.45),
  fillCol: k('#162134', 0.44),
  rim: k('#a8beda', 0.285),
  stars: 0.9,
  clouds: 0.8,
  cloudLit: k('#6f8fb8'),
  cloudShade: k('#0b1322'),
  moonTint: k('#e9f1ff'),
};

/** Blue hour: the opening starts here. */
const BLUE: Hour = {
  zenith: k('#122544'),
  mid: k('#2c4a78'),
  horCool: k('#5f7aa4'),
  horWarm: k('#c79a8c'),
  glowCore: k('#f2c9a8'),
  glowAz: 50,
  glowWidth: 2.4,
  fogDensity: 0.00026,
  fogMax: 0.9,
  mistTop: -30,
  mistRange: 52,
  mist: 0.6,
  ambient: k('#28364f'),
  hemi: k('#465c86', 0.8),
  sunAz: 50,
  sunEl: 8,
  sunCol: k('#c9a090', 0.45),
  fillCol: k('#3a4f7a', 0.5),
  rim: k('#ffd0b0', 0.3),
  stars: 0.1,
  clouds: 1,
  cloudLit: k('#d9a89a'),
  cloudShade: k('#2a3550'),
  moonTint: k('#e9f1ff', 0.55),
};

/** What scrolling down the page leads to: cloud filling the valley from the
 *  bottom up, until only the bend and the tower stand out of it, and the far
 *  ranges are islands. (Snow thickens with it: see update.) */
const CLOUD: Hour = {
  ...NIGHT,
  horWarm: k('#22364f'),
  glowCore: k('#6f8cab'),
  fogDensity: 0.001,
  mistTop: -8,
  mistRange: 52,
  mist: 0.97,
  ambient: k('#111a2c'),
  sunCol: k('#8fb0e6', 0.42),
  stars: 0.3,
  clouds: 1.15,
};

/** Leave the outside of the loop, the shrine's stage and the turn at
 * the head of its stair clear. Tree numbers shift whenever somebody
 * plants a new wood further down the valley. */
function clearPines(t: number, n: number) {
  if (t > 19 && t < 26 && n > 6 && n < 16) return true;
  if (t > 28 && t < 41 && n < -22 && n > -33) return true;
  if (t > 35.8 && t < 41.4 && n > -22 && n < -13) return true;
  const w = -7.6 - n;
  return w > 1 && Math.abs(t - 1.85 + 0.308 * w) < 3.85 + w * 0.118;
}

const MOON: [number, number, number] = [25.5, 19, 2.4];
const TOWER_AZ = 22;
const TOWER_AT = polar(TOWER_AZ, 5990);
/** the truck's parking place, and the way its nose points */
const PARK = polar(37, 18.3);
const PARK_HEADING = 157;
/** The driver backs in from the mouth of the loop. */
const ENTER: [number, number] = [18.64, 0.28];
const POLE = polar(39, 20.8);
const MACHINE = polar(44.9, 15.44);
/** (Back toward the rim of the lay-by: where it first stood, three paces nearer the bend, the truck drove
 *  straight through it on its way in.) */
/** the bearing of the board of arrows on the rim: the shelter's roof begins at about 52.4 and the machine ends at about 46.6 */
const CHEVRON_AZ = 49.5;
const CRATE = polar(37.5, 4.7);
const FOX_HOME = polar(29.0, 7.4);
const FOX_WAY: [number, number][] = [FOX_HOME, [6, -7.4], [11, -8], [16.5, -4], [23.8, 3.9]];
const BEND_LAMP: [number, number, number] = [1.6, 5.0, 0.3];
const WARM: RGB = [0.81, 0.74, 0.59];
const COOL: RGB = [0.36, 0.53, 0.64];
/** How far down the traffic mirror is tipped, radians: enough that it shows the bend and the spot the
 *  page looks from, and enough that somebody who walks up under it finds themselves in it. */
const MIRROR_TILT = 0.24;
/** where Will sits in the bed of the truck, and which way he faces, in the truck's own space as it is driven (see `cast`) */
const WILL: [number, number, number] = [-0.1, 0.305, 134];

const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));

/** How high the land lies as it is drawn, near one place: a look-up over the triangles of its mesh
 *  that come within `reach` of (cx, cz). Far from the bend those triangles are a dozen metres
 *  across, and what is built out there has to stand on them, not on the rule they were sampled from. */
function drawnLand(land: Mesh, cx: number, cz: number, reach: number): (x: number, z: number) => number {
  const p = land.geometry.attributes.position.array as ArrayLike<number>;
  // A contact patch in the gate yard only needs the triangles
  // directly below it. Include a sliver of overlap at cell boundaries.
  const cells = new Map<number, number[]>();
  const tile = (a: number) => Math.floor(a / 8);
  for (let i = 0; i < p.length; i += 9) {
    const x0 = Math.min(p[i], p[i + 3], p[i + 6]), x1 = Math.max(p[i], p[i + 3], p[i + 6]);
    const z0 = Math.min(p[i + 2], p[i + 5], p[i + 8]), z1 = Math.max(p[i + 2], p[i + 5], p[i + 8]);
    if (x1 < cx - reach || x0 > cx + reach || z1 < cz - reach || z0 > cz + reach) continue;
    for (let x = tile(x0 - 0.02); x <= tile(x1 + 0.02); x++) {
      for (let z = tile(z0 - 0.02); z <= tile(z1 + 0.02); z++) {
        const key = x * 65536 + z;
        const near = cells.get(key);
        if (near) near.push(i);
        else cells.set(key, [i]);
      }
    }
  }
  return (x, z) => {
    let best = -Infinity;
    const near = cells.get(tile(x) * 65536 + tile(z));
    if (!near) return heightAt(x, z);
    for (const i of near) {
      const [ax, az, bx, bz, qx, qz] = [p[i], p[i + 2], p[i + 3], p[i + 5], p[i + 6], p[i + 8]];
      const d = (bz - qz) * (ax - qx) + (qx - bx) * (az - qz);
      if (d === 0) continue;
      const u = ((bz - qz) * (x - qx) + (qx - bx) * (z - qz)) / d;
      const v = ((qz - az) * (x - qx) + (ax - qx) * (z - qz)) / d;
      if (u < -1e-4 || v < -1e-4 || u + v > 1 + 1e-4) continue;
      best = Math.max(best, u * p[i + 1] + v * p[i + 4] + (1 - u - v) * p[i + 7]);
    }
    return best > -Infinity ? best : heightAt(x, z);
  };
}

export default class Switchback extends BaseLevel<Hour> implements Level {
  readonly id = 'switchback';
  readonly title = 'Switchback';
  // yaw is an offset from the aim the engine works out for the view's centre
  // The lay-by seen from the spot where the visitor stands.
  shots: Record<string, Shot> = {
    home: { pos: [0, 1.9, 0], yaw: 0, pitch: 3, fov: 50 },
    games: { pos: [0, 1.94, 0], yaw: 0, pitch: 2, fov: 46 },
    media: { pos: [0, 1.9, 0], yaw: 0, pitch: 8.5, fov: 54 },
  };
  // An upright screen is a title screen: the page's name under the nav and everything below it clear.
  // The view is tilted up so that the moon hangs just under the name and the lay-by fills the foot of it.
  portraitShots: Record<string, Shot> = {
    home: { pos: [0, 1.9, 0], yaw: 0, pitch: 8, fov: 66 },
    // Half a pace up the bank to see past the rail. The angular
    // span runs from the stone gate to the outside of the machine.
    games: { pos: [0.08, 2.44, 0.886], yaw: 0, pitch: 11.67, fov: 66, minHorizontal: 45.26 },
    media: { pos: [0, 1.9, 0], yaw: 0, pitch: 10, fov: 68 },
  };
  // the view is composed around the gap between the tower and the truck
  focusAz = 27;
  portraitFocus = 0.4;
  // The vending machine holds the right-hand edge of the picture on any shape of window: the lamp, the
  // truck, the fox, the moon and the tower all fall to the left of it. Where the page's panels would
  // stand in front of the fox, the view turns a little further to bring it clear.
  anchor = { at: [MACHINE[0], 1, MACHINE[1]] as [number, number, number], x: 0.93, portraitX: 0.91, keep: [FOX_HOME[0], 0.4, FOX_HOME[1]] as [number, number, number], most: 0.975 };
  audio: AudioSpec = {
    root: 52,
    // E with no third, then up through A and B minor to D: open, a little lonely
    chords: [[0, 7, 14, 19], [-7, 5, 9, 14], [-5, 7, 10, 17], [-2, 5, 12, 14]],
    bar: 14,
    scale: [0, 2, 7, 9, 10, 14],
    motif: [[7, 2], [14, 2], [9, 3], [10, 5], [7, 6]],
    pad: { gain: 0.11, cutoff: 1150, detune: 6 },
    bell: { gain: 0.12, every: 9, ratio: 2, decay: 3.2, octave: 1, index: 1.1 },
    drone: { gain: 0.035, octave: -1 },
    reverb: { seconds: 6, wet: 0.5 },
    reflections: { amount: enclosed, impulse: concreteEcho },
    wow: 5,
    ambience: [
      { kind: 'wind', gain: 0.085, pitch: 250, gust: 0.6, level: (p) => 1 - 0.916 * enclosed(p) },
      { kind: 'idle', gain: 0.031, source: { at: () => this.truckPos, reach: 9 }, level: () => this.present && !this.engine.audio.inCar ? 1 : 0 },
      { kind: 'hum', gain: 0.018, freq: 60, source: { at: () => this.machinePos, reach: 8 }, level: () => this.machineK },
    ],
  };
  debug: [string, () => void][] = [
    ['Lights out', () => this.allLights(false)],
    ['Lights on', () => this.allLights(true)],
    ['Tower answers now', () => this.answer()],
    ['Send a train', () => (this.train.t = RUN_IN)],
    ['Fox: off you go', () => this.shooFox()],
    ['Sound the horn', () => this.honk()],
  ];

  walk!: Walk;
  /** Will is in the back of the truck, out of the snow as far as that goes: sat on the quilt in the
   *  front left corner of the bed with his back to the big cushion there, facing the tail and turned
   *  a little toward the bend, so that the page's view has his face (and, from behind, whoever is
   *  driving is seen past him). He is the truck's own passenger: where it is driven, he goes. (In the
   *  truck's own space, as the engine drives it: its nose is -Z and its right-hand side, the one the
   *  bend sees, +X.) */
  cast!: { will: Spot };

  private local!: LocalTextures;
  private sky!: Sky;
  private tower!: FarTower;
  private outfield!: Outfield;
  private gate!: Gate;
  private radio!: Radio;
  private truck!: Truck;
  private foxModel!: Fox;
  private roofs = new Roofs();
  private bus?: Bus;
  private snow!: ReturnType<typeof precipitation>;
  /** a second, heavier fall that comes in as the page is scrolled */
  private heavy!: ReturnType<typeof precipitation>;
  private puffs!: Particles;

  // walking about
  private ground = new Ground();
  /** what is solid: handed to `ground` only when somebody first steps in (see buildWalk) */
  private solids: (() => void)[] = [];
  /** what the truck's model rides in: it is this that is driven (see Drive) */
  private carrier = new Group();
  private drive!: Drive;
  private passenger = new Passenger();
  private afield!: Afield;
  private lift?: Ropeway;
  private firs!: Forest;
  /** everything that is only there for somebody who has stepped in: hidden otherwise */
  private field = new Group();
  /** the traffic mirror on the pole: a real glass (see buildBend) */
  private mirror!: Mirror;
  private dash?: Dash;
  private deck!: Mesh;
  private baked: BakedLight[] = [];
  private sparks: Spark[] = [];
  private yard: P3[] = [];
  private mouth = { x: 0, y: 0, z: 0, fx: 0, fz: 1 };
  /** how high the land lies, as it is drawn, round the lower shrine (see drawnLand) */
  private drawn!: (x: number, z: number) => number;
  /** what is made solid only once the roads are laid: they are laid on the land as they find it (see buildBeyond) */
  private late: (() => void)[] = [];
  /** the lower shrine's lanterns, what their light is worked into, and how brightly they burn */
  private shrine = { lamps: [] as { id: number; seed: number }[], mats: [] as ShaderMaterial[], k: 1, halo: 0 };
  private flameMat!: ShaderMaterial;
  /** the summit tunnel's lamps (the one over its mouth first), what their light is worked into, and how brightly they burn */
  private summit = { lamps: [] as number[], mats: [] as ShaderMaterial[], k: 1 };
  /** the plough's way round the yard in front of the shrine (gate.ts), how far round it each point is, and how far down the road it turns off */
  private loop: P3[] = [];
  private loopAt: number[] = [];
  private top = 0;
  private safe = { x: 0, y: 0, z: 0, t: 0 };
  /** the fox, on foot: tagging along, leading the way up to the shrine, or settled there */
  private tag = { mode: 'home' as 'home' | 'tag' | 'lead' | 'shrine', leg: 0, wait: 0, moving: false, x: 0, y: 0, z: 0 };
  private r = rng(88);
  private veil!: ShaderMaterial;
  private frontMat!: ShaderMaterial;
  private tracks!: Mesh;
  private trackCount = 0;
  private cans: Mesh[] = [];
  private rings: ReturnType<typeof contact>[] = [];
  private canT: number[] = [];
  /** each can: 0 still in the machine, 1 lying where it rolled out to, 2 drunk and let go of */
  private canState = [0, 0, 0];
  /** the empty ones: how long until each leaves the hand, how it is moving, and whether it has come to rest */
  private empties = [0, 1, 2].map(() => ({ wait: 0, vx: 0, vy: 0, vz: 0, still: true }));
  /** seconds the "+1" has left in the frame */
  private plusOne = 0;

  // lights that can be switched
  private lights = { truck: true, lamp: true, machine: true };
  private stock = 3;
  private headK = 1;
  private lampK = 1;
  private machineK = 1;
  private flicker = 0;
  private starter = 0;
  private beams = 0;
  private hazT = 0;
  private hazOn = false;
  /** seconds for which every light at the bend has been out */
  private dark = 0;
  private darkK = 0;
  private relight = -1;
  /** how brightly the tower burns: fully, left to itself */
  private towerK = 1;
  /** the tower's own whims: whether a given train is one it answers (dice of its own) */
  private whim = rng(606);

  // the truck's arrival
  private present = true;
  private parked = true;
  private truckK = 1;
  private truckPos = new Vector3();
  private truckFwd = new Vector3();
  private truckSide = new Vector3();

  // the valley
  private lamps: { id: number; order: number }[] = [];
  private lampsOn = 999;
  private town: { id: number; color: RGB; order: number; hide: boolean }[] = [];
  private townOn = 1;
  private snowAmt = 1;
  private train = { t: 9999, wait: 7, dwell: 0, ids: [] as number[], pos: new Vector3(), flash: 0 };
  /** somebody else on the road below, going down to the town and coming back */
  private car = { s: 284, dir: 1, turn: -1, ids: [0, 0] };
  private road: RoadPoint[] = [];

  // the fox
  private fox = { state: 'sit' as 'sit' | 'leave' | 'away' | 'return', s: 0, yaw: 0, want: 0, pitch: 0, hold: 2, away: 0, pos: new Vector3(), len: 0 };

  private ids = { head: [0, 0], tail: [0, 0], blink: [0, 0, 0, 0], lamp: 0, bend: 0, machine: 0, sold: 0 };
  private lampPos = new Vector3();
  /** what goes on sounding where it stands: the machine, the lamp, the wires (see sound.ts) */
  private emitters!: Emitters;
  /** when the next far-off sound is due: a dog in the town, snow letting go of a branch */
  private far = { dog: 38, slump: 21 };
  private airR = rng(5150);
  private clock = 0;
  private service!: Cutout;
  private canopy!: ShaderMaterial;
  private feed = true;
  private machinePos = new Vector3();
  private machineFront = new Vector3();
  private mirrorPos = new Vector3();
  private lightsPos = new Vector3();
  private hornPos = new Vector3();
  private coolerPos = new Vector3();
  private tmp = new Vector3();
  private tmp2 = new Vector3();

  constructor(engine: Engine, approach?: Approach) {
    super(engine, 480);
    assemble(approach, this.prepare(engine, approach));
  }

  private *prepare(engine: Engine, approach?: Approach) {
    const shared = engine.shared;
    this.local = yield* paintLocal();
    for (const t of Object.values(this.local)) this.own(t);

    yield;
    this.sky = new Sky(shared, this.tex, { stars: 1300, band: 900, clouds: 7, cloudBand: [3, 11], seed: 23 });
    this.root.add(this.sky.group);
    this.buildVeil();
    yield;
    yield* this.buildLand();
    yield;
    this.buildValley();
    yield;
    this.buildSummit();
    this.buildBend();
    yield;
    this.buildTruck();
    this.cast = { will: { parent: this.carrier, at: [WILL[0], TRUCK.bedY, WILL[1]], yaw: WILL[2], pose: 'lounge', holding: 'handheld' } };
    this.buildFox();
    this.tower = new FarTower(engine, this.root, this.glows, { x: TOWER_AT[0], z: TOWER_AT[1], base: -150, solid: this.ground, scale: 2.3, fogScale: 0.45, metal: this.tex.metal, white: this.tex.white });

    yield;
    this.snow = precipitation(shared, 3600, { roofs: this.roofs, box: [44, 24, 44], velocity: [0.55, -1.25, 0.25], size: 0.07, drift: 0.35, color: [0.82, 0.88, 1] }, 41);
    this.heavy = precipitation(shared, 4200, { roofs: this.roofs, box: [38, 22, 38], velocity: [2.6, -2.4, 0.9], size: 0.095, drift: 0.6, color: [0.8, 0.86, 1] }, 77);
    this.heavy.object.visible = false;
    this.puffs = new Particles(shared, 96, 'alpha', 34, 1);
    this.root.add(this.snow.object, this.heavy.object, this.puffs.points);
    yield;
    this.buildWalk();
    if (approach) yield* this.buildBeyond();
    else this.ground.defer(() => finish(this.buildBeyond()), heightAt);

    // (the truck's own switches are out of reach from the driver's seat: the horn is Space twice)
    const atWheel = () => this.drive.vehicle.occupied;
    this.interactables.push(
      { id: 'lights', label: () => (this.lights.truck ? 'Switch the lights off' : 'Switch the lights on'), center: this.lightsPos, radius: 0.6, hidden: () => !this.parked || atWheel(), onClick: () => this.toggleTruck() },
      { id: 'horn', label: 'Sound the horn', center: this.hornPos, radius: 0.75, hidden: () => !this.parked || atWheel(), onClick: () => this.honk() },
      { id: 'cooler', label: 'Refill from the cooler', center: this.coolerPos, radius: 0.5, hidden: () => !this.parked || this.stock > 0 || atWheel(), onClick: () => this.restock() },
      { id: 'machine', label: () => (this.stock > 0 ? 'Buy a hot drink' : 'Sold out'), hidden: () => !this.feed, center: this.machinePos, radius: 0.95, onClick: () => this.vend() },
      // (a can that has rolled out and come to rest: looked at and used, it is drunk)
      ...this.cans.map((can, i) => ({ id: `can-${i}`, label: 'Drink', center: can.position, radius: 0.22, reach: 3.2, walkOnly: true, marker: false, hidden: () => !can.visible || this.canState[i] !== 1 || this.canT[i] < 0.7, onClick: () => this.drink(i) })),
      { id: 'lamp', label: () => (this.lights.lamp ? 'Put out the lamp' : 'Light the lamp'), frameOnly: true, center: this.lampPos, radius: 0.8, onClick: () => this.toggleLamp() },
      this.service.control(0, 'Street lights', () => this.toggleLamp()),
      this.service.control(1, 'Vending', () => {
        this.feed = !this.feed;
        if (this.feed) this.flicker = 0.78;
      }),
      { id: 'mirror', label: 'Look in the mirror', center: this.mirrorPos, radius: 0.5, reach: 60, onClick: () => this.look() },
      { id: 'fox', label: 'Say hello', center: this.fox.pos, radius: 0.42, marker: false, hidden: () => this.fox.state !== 'sit' || this.tag.mode === 'lead', onClick: () => this.shooFox() },
      { id: 'train', label: 'Wave at the train', center: this.train.pos, radius: 40, reach: 4000, hidden: () => this.train.t > RUN_OUT || (this.engine.exploring && this.train.pos.distanceTo(this.engine.camera.position) < 320), onClick: () => this.whistle() },
      this.radio.interactable,
      this.gate.interactable,
      { id: 'tower', label: 'Hail the tower', quiet: () => !!this.engine.player.flight.mode, center: this.tower.mid, radius: 170, reach: 1e5, marker: false, onClick: () => this.hail() },
      this.drive.vehicle.interactable,
    );
    if (approach) approach.applyLight = () => this.setAtmos(NIGHT);
    else this.setAtmos(NIGHT);
    this.placeTruck();
    this.emitters = this.own(
      new Emitters(this.engine.audio, [
        { at: spill, reach: 8, level: 0.22, on: () => 1, make: cascadeSound },
        { at: this.machinePos, reach: 7, level: 0.07, on: () => this.machineK, make: machineHum },
        { at: this.lampPos, reach: 9, level: 0.04, on: () => this.lampK, make: lampBuzz },
        // (the wind comes and goes; the wires run from the pole out over the valley)
        { at: { x: this.lampPos.x + 3, y: this.lampPos.y + 2.5, z: this.lampPos.z }, reach: 18, level: 0.055, on: () => 0.5 + 0.5 * Math.sin(this.clock * 0.21) * Math.sin(this.clock * 0.067 + 1), make: wireSong },
        // (the windsock up at the airfield: only there, like the airfield, for somebody out in the scene)
        { at: { x: at(SOCK[0], SOCK[1])[0], y: heightAt(...at(SOCK[0], SOCK[1])) + SOCK_H, z: at(SOCK[0], SOCK[1])[1] }, reach: 16, level: 0.09, on: () => (this.field.visible ? 0.75 + 0.25 * Math.sin(this.clock * 0.9) : 0), make: sockFlap },
      ]),
    );
  }

  /** Everything needed for stepping into the scene: what is solid, the truck
   *  as something to drive, and all that lies beyond the frame. */
  private buildWalk() {
    const e = this.engine;
    this.root.add(this.field);
    this.placeTruck();
    this.drive = new Drive(e, this.root, this.carrier, this.truck, this.local.snow, this.ground, () => this.honk(), this.puffs);
    this.drive.vehicle.interactable.hidden = () => !this.parked || !this.present;
    const [railX, railZ] = at(STOP_T - 56, TRACK_N - 3.6);
    const bay = outerBay('icefield', TOWER_AT, 2.3, -150, 104.042);
    this.outfield = new Outfield({
      e, bay, parent: this.root, tower: TOWER_AT, solid: this.ground, plane: () => this.afield.plane,
      tex: this.tex, topping: this.local.snow, windsock: buildSock, wind: DOWNWIND,
    });
    this.roofs.add([bay.at[0] - Math.sin(bay.angle) * 1.38, bay.at[1] + 1.31, bay.at[2] - Math.cos(bay.angle) * 1.38], [3.43, 3.53, 3.85], bay.angle);
    this.walk = {
      solid: this.ground,
      footing: () => this.afield?.rail.footing,
      services: [new ServiceLift(e, this.root, this.tex.white, bay)],
      links: [span(PASS_LINE, true), galleryLink(PASS_GALLERY, true), this.gate.skyline(this.id, this.root, [-20, 48, 18, 22])],
      arrivals: { lift: stationStart(PASS_LINE, true), sleeper: { pos: [railX, PLATFORM_Y + 0.03, railZ], yaw: 92, pitch: -4 } },
      eye: 1.86,
      vehicles: [this.drive.vehicle],
      // (the plough is somewhere to stand, and takes whoever stands on it along: it is moved before they are)
      decks: [],
      before: (dt) => {
        this.lift?.update(dt);
        this.bus?.update(dt);
        if (this.afield) {
          this.updateTrain(dt);
          this.afield.rail.before();
          this.updateCar(dt, e.time);
        }
      },
      tick: (dt, pl, v) => this.walkTick(dt, pl, v),
      // (everything but the bend itself is made when somebody first steps in: until then it is all snow)
      // (...and the summit tunnel's floor is dry road, whoever asks)
      surface: (x, z, y) => (inSummit(x, y, z) !== null ? 'road' : (this.afield?.surface(x, z, y) ?? 'snow')),
    };

  }

  private *buildBeyond() {
    const e = this.engine;
    for (const add of this.solids) {
      yield;
      add();
    }
    this.solids = [];
    // the land as it is drawn (where it is too steep to stand on, as it is described)
    const floor = (x: number, z: number) => {
      const y = this.ground.floor(x, z);
      return y > -1e8 ? y : heightAt(x, z);
    };
    yield;
    this.lift = yield* build(parts => new Ropeway(e, this.root, this.tex, this.walk, this.interactables, PASS_LINE, true, floor, parts));
    this.lift.show(e.exploring);
    this.lift.shelter(this.roofs);
    yield;
    this.afield = yield* build(parts => new Afield({
      roofs: this.roofs,
      engine: e,
      root: this.field,
      tex: this.tex,
      local: this.local,
      glows: this.glows,
      ground: this.ground,
      floor,
      puffs: this.puffs,
      drive: this.drive,
      gate: this.gate,
      mouth: this.mouth,
      loop: this.loop,
      tower: this.tower,
      sparks: this.sparks,
      station: this.yard,
      lamps: this.baked,
      train: () => ({ t: this.train.t, on: this.train.t <= RUN_OUT }),
      line: this.train,
      whistle: () => this.whistle(),
      // (dice of its own: nothing out there may change what happens at the bend)
      rand: rng(907),
    }, parts));
    yield;
    // (the shrine and its yard: the yard lies against the road, which had to be laid first)
    for (const add of this.late) add();
    this.late = [];
    this.interactables.push(...this.afield.interactables);
    // the ski plane up at the airfield is something else that can be driven
    this.walk.vehicles?.push(this.afield.plane);
    this.walk.decks?.push(this.afield.ploughDeck, this.afield.rail.deck, this.afield.rail.latch);
  }

  /** Somebody stepped into the scene, or back out to the page. */
  explore(on: boolean) {
    this.ground.ensure();
    this.afield.explore(on);
    this.lift?.show(on);
    if (on) {
      const pl = this.engine.player;
      this.safe = { x: pl.x, y: pl.y, z: pl.z, t: 0 };
      if (this.fox.state === 'sit') this.tag.mode = 'tag';
      return;
    }
    this.bus?.reset();
    // back as it was framed: the tracks swept, the fox on its seat
    this.drive.reset();
    this.passenger = new Passenger();
    this.tag.mode = 'home';
    this.tag.moving = false;
    if (this.fox.state === 'sit') this.seatFox();
    this.placeTruck();
  }

  /** Scrolling down the page: cloud comes up the valley and the snow sets in. */
  scroll(t: number) {
    this.drift = CLOUD;
    this.driftK = smooth(0.03, 0.9, t);
  }

  subtitle = () => 'The snow line';

  /* ---- the opening ---- */

  intro(kind: IntroKind) {
    const e = this.engine;
    this.timeline = null;
    this.rest();
    if (kind === 'none') return;
    const home = e.portrait ? this.portraitShots.games : this.shots.games;
    // (the camera never leaves the spot the visitor stands on, so it can only rise a hand's breadth)
    const lifted = (dPitch: number, dFov: number, dy: number): Shot => ({ pos: [home.pos[0], home.pos[1] + dy, home.pos[2]], yaw: home.yaw, pitch: home.pitch + dPitch, fov: home.fov + dFov, minHorizontal: home.minHorizontal });
    e.setFade(1);
    const t = (this.timeline = new Timeline());
    if (kind === 'quick') {
      void e.fadeTo(0, 1.2);
      e.cut(lifted(2.5, 4, 0.08));
      e.moveTo(e.shotName, 3.2, easeOut);
      t.at(0.9, () => e.hud.title(this.title, this.subtitle()));
      t.at(2.6, () => e.hud.nudge(4));
      return;
    }
    // Blue hour, the bend empty, no snow yet, nothing lit but the drinks machine.
    this.setAtmos(BLUE);
    this.present = false;
    this.parked = false;
    this.truckK = 0;
    this.lights.lamp = false;
    this.lampK = 0;
    this.headK = 0;
    this.lampsOn = 0;
    this.shrine.k = this.summit.k = 0;
    this.townOn = 0;
    this.snowAmt = 0;
    this.trackCount = 0;
    this.towerK = 0.06;
    this.tower.awake = 0.06;
    this.train.t = 9999;
    this.train.wait = 99;
    this.placeTruck();
    void e.fadeTo(0, 1.5);
    e.cut(lifted(4.5, 7, 0.12));
    e.moveTo(e.shotName, 11, easeOut);
    t.at(1.3, () => this.blendTo(NIGHT, 7.6));
    t.at(1.5, () => this.arrive());
    t.span(1.8, 5.6, (kk) => {
      this.present = true;
      this.truckK = easeOut(kk);
    });
    t.at(5.75, () => this.park());
    t.span(3.2, 8.2, (kk) => (this.lampsOn = kk * (this.lamps.length + 1)));
    t.span(5.6, 9.2, (kk) => (this.townOn = kk));
    t.at(6.5, () => this.toggleLamp(true));
    t.span(6.8, 10.6, (kk) => (this.snowAmt = kk));
    t.at(8.6, () => (this.train.t = RUN_IN));
    t.span(9.2, 11.6, (kk) => (this.towerK = lerp(0.06, 1, kk)));
    t.at(10.3, () => e.hud.title(this.title, this.subtitle()));
    t.at(12.9, () => e.hud.nudge(4.5));
  }

  /** Everything as it is once the opening has run. */
  private rest() {
    this.setAtmos(NIGHT);
    this.feed = this.lights.truck = this.lights.lamp = this.lights.machine = true;
    this.stock = 3;
    this.headK = this.lampK = this.machineK = 1;
    this.present = this.parked = true;
    this.truckK = 1;
    for (const w of this.truck.wheels) w.rotation.set(0, 0, 0);
    this.lampsOn = 999;
    this.townOn = 1;
    this.snowAmt = 1;
    this.trackCount = Infinity;
    this.flicker = this.starter = 0;
    this.dark = this.darkK = 0;
    this.relight = -1;
    this.towerK = 1;
    this.tower.awake = this.towerK;
    this.train.t = 9999;
    this.train.wait = 7;
    for (const c of this.cans) c.visible = false;
    this.canState.fill(0);
    this.placeTruck();
  }

  /** Now and then, something a long way off: a dog in the town, snow letting go of a branch. */
  private airs(dt: number) {
    const a = this.engine.audio;
    if (dt <= 0 || this.timeline || !a.running) return;
    const r = this.airR;
    if ((this.far.dog -= dt) <= 0) {
      this.far.dog = 45 + r() * 70;
      const barks = 2 + Math.floor(r() * 2);
      for (let i = 0; i < barks; i++) {
        const at = i * (0.27 + r() * 0.08);
        a.noise({ dur: 0.07, gain: 0.04, type: 'bandpass', f: [650, 430], q: 3, at, pan: -0.35, send: 0.9 });
        a.tone({ f: [520, 330], dur: 0.07, type: 'sawtooth', gain: 0.022, lp: 1200, at, pan: -0.35, send: 0.9 });
      }
    }
    if ((this.far.slump -= dt) <= 0) {
      this.far.slump = 30 + r() * 55;
      const pan = r() * 1.6 - 0.8;
      a.noise({ dur: 0.4, gain: 0.07, type: 'lowpass', f: [380, 160], attack: 0.06, pan, send: 0.3 });
      a.noise({ dur: 0.5, gain: 0.025, type: 'bandpass', f: 3200, q: 0.7, attack: 0.12, at: 0.05, pan, send: 0.3 });
    }
  }

  /* ---- things you can do ---- */

  private click(f: number, gain = 0.07) {
    this.engine.audio.noise({ dur: 0.014, gain, f, q: 3.5, pan: 0.25 });
  }

  toggleTruck() {
    this.lights.truck = !this.lights.truck;
    // a stalk on the column, and the relay behind the dash
    this.click(this.lights.truck ? 2400 : 1500, 0.16);
    this.engine.audio.noise({ dur: 0.03, gain: 0.12, type: 'lowpass', f: 420, at: 0.03, pan: 0.25 });
    if (this.lights.truck) this.hazT = 0;
  }

  toggleLamp(on = !this.lights.lamp) {
    this.lights.lamp = on;
    const a = this.engine.audio;
    // the switch, and (lighting) the starter ticking before it catches
    this.click(900, 0.18);
    a.noise({ dur: 0.04, gain: 0.1, type: 'lowpass', f: 360, at: 0.01, pan: 0.25 });
    if (on) {
      this.starter = 1;
      for (const at of [0.08, 0.19, 0.27]) a.noise({ dur: 0.012, gain: 0.07, f: 3400, q: 5, at, pan: 0.25, send: 0.2 });
      a.tone({ f: [110, 120], dur: 0.7, type: 'sawtooth', gain: 0.045, lp: 600, attack: 0.1, at: 0.25, send: 0.3 });
    }
  }

  honk() {
    this.passenger.honk();
    const a = this.engine.audio;
    for (const at of [0, 0.3]) {
      a.tone({ f: 415, dur: 0.18, type: 'square', gain: 0.1, at, lp: 1900, pan: 0.25, send: 0.5 });
      a.tone({ f: 523, dur: 0.18, type: 'square', gain: 0.09, at, lp: 1900, pan: 0.25, send: 0.5 });
      a.tone({ f: 207, dur: 0.18, type: 'sawtooth', gain: 0.04, at, lp: 700, pan: 0.25, send: 0.5 });
    }
    this.beams = 1;
  }

  vend() {
    const a = this.engine.audio;
    if (!this.feed) return;
    if (this.stock <= 0 || !this.lights.machine) {
      a.ui('deny');
      this.engine.hud.toast('Sold out', 1.8);
      return;
    }
    const i = 3 - this.stock;
    this.stock--;
    this.flicker = Math.max(this.flicker, 0.5);
    vend(a, i, this.engine.camera, this.machinePos);
    const can = this.cans[i];
    if (can) {
      can.visible = false;
      can.rotation.order = 'YXZ';
      this.canT[i] = -FLAP;
      this.canState[i] = 1;
    }
    if (this.stock === 0) {
      // the last one: the machine has nothing left to light up for
      this.lights.machine = false;
      a.tone({ f: [300, 90], dur: 0.5, type: 'sawtooth', gain: 0.03, lp: 600, at: 0.7, send: 0.3 });
    }
  }

  /** A spare case in the back of the truck. */
  restock() {
    this.stock = 3;
    this.lights.machine = true;
    this.flicker = 1;
    for (const c of this.cans) c.visible = false;
    this.canState.fill(0);
    const a = this.engine.audio;
    a.noise({ dur: 0.1, gain: 0.12, type: 'lowpass', f: 500, pan: 0.3 });
    [0, 7, 12, 14].forEach((s, i) => a.chime(s, { at: 0.25 + i * 0.1, gain: 0.09 }));
  }

  /** A can is drunk the way one is in Half-Life: looked at, used, gone. No menu and nothing to watch:
   *  the ring pull, three swallows, a small "+1" in the corner of the frame, and the empty can let go
   *  of, to land by whoever drank it and roll (see updateCans). The machine's stock is not this
   *  one's business: it ran down when the can was bought. */
  drink(i: number) {
    if (this.canState[i] !== 1) return;
    const a = this.engine.audio;
    this.canState[i] = 2;
    this.cans[i].visible = false;
    Object.assign(this.empties[i], { wait: 0.7, still: false });
    sip(a);
    this.plusOne = 1.8;
  }

  /** Look closely into the traffic mirror from wherever you are standing. It is a real glass (see
   *  buildBend): what it shows is the bend, the truck, and whoever is looking into it. */
  look() {
    const e = this.engine;
    const m = this.mirrorPos;
    // (the page looks from where its view is taken, whichever way the pointer has it leaning)
    const from = e.exploring ? e.camera.position.toArray() : (e.portrait ? this.portraitShots[e.shotName] ?? this.portraitShots.home : this.shots[e.shotName] ?? this.shots.home).pos;
    const d = Math.hypot(m.x - from[0], m.y - from[1], m.z - from[2]);
    // (close enough that the glass fills the view: on an upright screen it is the width that it has to fit)
    const fit = Math.min(1, e.camera.aspect * 0.92);
    const fov = clamp((Math.atan(0.6 / (Math.max(d, 1) * fit)) * 360) / Math.PI, 3.2, 40);
    // The eye is simply brought in on it, from where it is, and stays on it: nothing is drawn round
    // the view and the pointer does not look about (see Engine.enterScope: a plain look).
    const shot: Shot = { pos: [from[0], from[1], from[2]], look: [m.x, m.y, m.z], yaw: 0, pitch: 0, fov };
    e.enterScope(shot, { plain: true });
    // (on foot there is no framed view to travel from)
    if (e.exploring) e.cut(shot);
  }

  shooFox() {
    if (this.fox.state !== 'sit') return;
    const a = this.engine.audio;
    // a yip and a half, with breath in it
    a.tone({ f: [880, 1320], dur: 0.07, gain: 0.1, pan: 0.1, send: 0.4 });
    a.tone({ f: [990, 1480], dur: 0.09, gain: 0.09, at: 0.12, pan: 0.1, send: 0.4 });
    for (const at of [0, 0.12]) a.noise({ dur: 0.06, gain: 0.04, f: [1900, 2800], q: 1.5, at, pan: 0.1, send: 0.4 });
    if (this.engine.exploring) {
      // on foot it does not run off: it has somewhere to show you
      if (this.tag.mode === 'shrine' || this.tag.mode === 'lead') return;
      this.tag.mode = 'lead';
      this.tag.leg = 0;
      this.tag.wait = 0;
      return;
    }
    this.fox.state = 'leave';
    this.fox.s = 0;
  }

  whistle() {
    const a = this.engine.audio;
    for (const at of [0, 0.55]) {
      a.tone({ f: a.hz(7, 1), dur: at ? 0.9 : 0.35, type: 'triangle', gain: 0.035, at, attack: 0.05, lp: 1400, send: 1 });
      a.tone({ f: a.hz(10, 1), dur: at ? 0.9 : 0.35, type: 'triangle', gain: 0.03, at, attack: 0.05, lp: 1400, send: 1 });
    }
    this.train.flash = 1;
  }

  hail() {
    const a = this.engine.audio;
    a.tone({ f: a.hz(-12), dur: 1.1, type: 'triangle', gain: 0.06, attack: 0.08, lp: 700, send: 0.8 });
    this.tower.flash();
  }

  private allLights(on: boolean) {
    this.feed = this.lights.truck = this.lights.lamp = on;
    if (on) this.restock();
    else {
      this.stock = 0;
      this.lights.machine = false;
    }
  }

  /** The tower has seen the dark bend, and answers it. */
  private answer() {
    const a = this.engine.audio;
    this.tower.flash();
    this.relight = 9;
    a.tone({ f: [a.hz(-24), a.hz(-12)], dur: 2.4, type: 'sine', gain: 0.13, attack: 0.9, send: 0.9 });
    [0, 7, 14, 19].forEach((s, i) => a.chime(s, { at: 0.6 + i * 0.24, gain: 0.1, decay: 4 }));
    this.engine.people.towerAnswers();
  }

  /** The tower answering something of its own accord (a train's lights going by under it): the same
   *  three slow pulses, and from this far off only the ghost of a sound. */
  private stir() {
    const a = this.engine.audio;
    this.tower.flash();
    a.tone({ f: [a.hz(-24), a.hz(-12)], dur: 3.2, type: 'sine', gain: 0.045, attack: 1.4, send: 1 });
    a.chime(7, { at: 1.1, gain: 0.03, decay: 5, octave: -1 });
  }

  /* ---- the truck coming in ---- */

  private arrive() {
    const a = this.engine.audio;
    this.lights.truck = true;
    a.noise({ dur: 3.6, gain: 0.07, type: 'lowpass', f: [240, 120], attack: 1.6, pan: 0.5, send: 0.2 });
    a.noise({ dur: 2.2, gain: 0.03, f: [900, 500], q: 0.8, attack: 1.2, at: 1.2, pan: 0.4 });
  }

  private park() {
    const a = this.engine.audio;
    this.parked = true;
    this.hazT = 0;
    a.noise({ dur: 0.12, gain: 0.08, f: 1200, q: 2, pan: 0.3 });
    a.tone({ f: [180, 120], dur: 0.2, type: 'sawtooth', gain: 0.03, lp: 500, pan: 0.3 });
  }

  /** Where the truck is along its way in: a curve from the road to its place. */
  private truckAt(kk: number, out: Vector3, fwd: Vector3) {
    const h0 = rad(-25);
    const h1 = rad(PARK_HEADING - 180);
    const [ax, az] = ENTER;
    const [bx, bz] = PARK;
    const c1x = ax + Math.sin(h0) * 5.5;
    const c1z = az - Math.cos(h0) * 5.5;
    const c2x = bx - Math.sin(h1) * 4.5;
    const c2z = bz + Math.cos(h1) * 4.5;
    const u = 1 - kk;
    const x = u * u * u * ax + 3 * u * u * kk * c1x + 3 * u * kk * kk * c2x + kk * kk * kk * bx;
    const z = u * u * u * az + 3 * u * u * kk * c1z + 3 * u * kk * kk * c2z + kk * kk * kk * bz;
    const dx = 3 * u * u * (c1x - ax) + 6 * u * kk * (c2x - c1x) + 3 * kk * kk * (bx - c2x);
    const dz = 3 * u * u * (c1z - az) + 6 * u * kk * (c2z - c1z) + 3 * kk * kk * (bz - c2z);
    out.set(x, heightAt(x, z), z);
    fwd.set(-dx, 0, -dz).normalize();
  }

  private placeTruck() {
    const g = this.carrier;
    g.visible = this.present;
    const v = this.drive?.vehicle;
    if (v && this.engine.exploring && this.drive.away) {
      // somebody has got in: it is wherever they have taken it
      const hr = rad(v.heading);
      this.truckPos.set(v.x, v.y, v.z);
      this.truckFwd.set(Math.sin(hr), 0, -Math.cos(hr));
    } else {
      this.truckAt(this.truckK, this.truckPos, this.truckFwd);
      // (as it pulls in, its wheels go round)
      const rolled = this.truckPos.distanceTo(g.position);
      if (rolled > 1e-4 && rolled < 2) for (const w of this.truck.wheels) w.rotation.x -= rolled / 0.27;
      g.position.copy(this.truckPos);
      g.rotation.set(0, Math.atan2(this.truckFwd.x, this.truckFwd.z) + Math.PI, 0);
      g.updateMatrixWorld(true);
    }
    this.truckSide.set(this.truckFwd.z, 0, -this.truckFwd.x);          // its right-hand side
    // (its lights are found at its tail: the front of the bed is somebody's seat)
    this.lightsPos.copy(this.truckPos).addScaledVector(this.truckFwd, -1.3).setY(this.truckPos.y + 0.55);
    this.hornPos.copy(this.truckPos).addScaledVector(this.truckFwd, 1.0).setY(this.truckPos.y + 1.3);
    this.coolerPos.copy(this.truckPos).addScaledVector(this.truckFwd, -1.25).setY(this.truckPos.y + 1.0);
  }

  /* ---- construction ---- */

  /** A thin cloud drawn across the moon. */
  private buildVeil() {
    this.veil = cloudMaterial(this.engine.shared, this.tex.clouds[1]);
    this.veil.uniforms.uCloudAmount.value = 0.34;
    const card = new Mesh(new PlaneGeometry(1500, 300), this.veil);
    card.position.copy(dirFrom(MOON[0] + 1.2, MOON[1] - 0.9)).multiplyScalar(7500);
    card.lookAt(0, card.position.y, 0);
    card.rotation.z += 0.05;
    card.renderOrder = -58;
    card.frustumCulled = false;
    this.root.add(card);
  }

  private *buildLand() {
    const shared = this.engine.shared;
    // (the summit tunnel's mouth is cut out of it, out of the picture and out of what is solid: see tunnel.ts)
    const cut = summitCut();
    const shade = this.own(new Shade(-246, -320, 616, 484));
    const land = this.add(yield* terrainStrips(), psxMaterial(shared, { shade, wideGround: true, roadShade: true, map: this.local.snow, vertexColors: true, texFade: [50, 220], hole: cut }));
    this.solids.push(() => addCut(this.ground, land, cut));
    this.drawn = drawnLand(land, ...at(14, 109), 117);

    yield;
    const snowline = drawnLand(land, ...at(105, 862), 400);
    const shoulder = drawnLand(land, ...at(145, 117), 133);
    const uphill = drawnLand(land, ...at(23, -38), 102);
    const pines = plantPines().filter(({ x, z }) => !clearPines(tOf(x, z), nOf(x, z)));
    for (const t of pines) {
      const n = nOf(t.x, t.z), u = tOf(t.x, t.z);
      // Trees stand on the triangles the traveller sees. The difference
      // from the survey can be several metres on the steep shoulder.
      if (n < -9 && u > -53 && u < 68 && n > -86) t.y = uphill(t.x, t.z) - 0.5;
      else if (n < 249 && u > 48 && u < 254) t.y = shoulder(t.x, t.z) - 0.375;
      else if (n < 210 && n > -6 && u > -69 && u < 51) t.y = this.drawn(t.x, t.z) - 0.375;
    }
    const trees = [
      ...backwoods(snowline), ...pines,
      ...shrineCedars(this.drawn), ...springGlade(this.drawn).pines,
    ].filter(({ x, z }) => benchNear(x, z) > 4.38 && !PASS_LINE.clear(x, z) && !onTrace(tOf(x, z), nOf(x, z), 3.28));
    for (const t of trees) shade.tree(t.x, t.z, t.h * t.w);
    for (const [x, z] of [POLE, CRATE, MACHINE]) shade.press(x, z, 1.36, 1.34, 0.87);
    shade.press(...MACHINE, 2.21, 1.55, 0.77, -rad(44.9));
    shade.press(...SHELTER, 3.25, 2.27, 0.88, -rad(55.45));
    for (const [x, z] of railLine(2)) if (!inGap(x, z)) shade.press(x, z, 0.71, 0.71, 0.48);
    const [x, , z] = PASS_LINE.point(2.63, 0, 284);
    shade.press(x, z, 6.4, 9, 0.74, PASS_LINE.yaw);
    for (let i = 1; i < TRACE.length; i++) {
      const [t, n] = TRACE[i - 1], [a, b] = TRACE[i];
      const steps = Math.ceil(Math.hypot(t - a, n - b) * 0.62);
      for (let j = 0; j < steps; j++) {
        shade.press(...at(lerp(t, a, j / steps), lerp(n, b, j / steps)), 2.73, 2.73, i === 1 ? 0.117 : 0.408);
      }
    }
    // (a trunk is something to walk into; the boughs are not)
    this.solids.push(() => {
      for (const t of trees) this.ground.circle(t.x, t.z, Math.max(0.3, t.h * t.w * 0.022), t.y - 1, t.y + t.h * 0.5);
    });
    yield;
    this.firs = new Forest(this.root, shared, this.tex, this.local, trees);
  }

  /** Everything below: the road down, its lamps, the shrine at its head, the river, the town, the railway. */
  private buildValley() {
    const shared = this.engine.shared;
    // the road, as a ribbon lying on the apron, with a lamp every so often
    const pts = descent(12);
    this.road = pts;
    this.car.ids = [this.glows.add(0, FLOOR - 60, 0, 2.1, [0, 0, 0]), this.glows.add(0, FLOOR - 60, 0, 1.4, [0, 0, 0])];
    const total = pts[pts.length - 1].s;
    const baked: BakedLight[] = [];
    // Space them farther apart on the open run below the bridge.
    let next = 0;
    for (const p of pts) {
      if (p.s < next || (p.s > way[SHED.begin].s - 5 && p.s < way[SHED.end].s + 5)) continue;
      next = p.s + 46 + (p.s > 760 ? 21 : 0);
      baked.push({ pos: [p.x, p.y + 4, p.z], color: [1.08, 1.06, 1.14], range: 15 });
      // they come on from the bottom of the valley upward
      this.lamps.push({ id: this.glows.add(p.x, p.y + 6.5, p.z, 2.6, [0, 0, 0]), order: 1 + ((total - p.s) / total) * 40 });
    }
    this.lamps.sort((a, b) => a.order - b.order).forEach((l, i) => (l.order = i + 1));
    const deck = new Builder();
    const road: RGB = [0.3, 0.33, 0.44];
    for (let i = 0; i < pts.length - 1; i++) {
      const a = pts[i];
      const b = pts[i + 1];
      const len = Math.hypot(b.x - a.x, b.z - a.z);
      const nx = (-(b.z - a.z) / len) * 3.6;
      const nz = ((b.x - a.x) / len) * 3.6;
      deck.quad([a.x - nx, a.y, a.z - nz], [a.x + nx, a.y, a.z + nz], [b.x + nx, b.y, b.z + nz], [b.x - nx, b.y, b.z - nz], [0, 0, 1, len / 7], road);
    }
    deck.bake(baked);
    // (for somebody driving it there is a better-fitting one: see afield.ts)
    this.deck = this.add(deck, psxMaterial(shared, { map: this.local.snow, vertexColors: true, baked: true, texFade: [80, 300] }));
    this.baked = baked;

    // The lower shrine, which is this world's gate, and the yard in front of it where the plough
    // turns round (gate.ts). Its lanterns and its own light show at any hour, from any distance.
    const [stone, rock, wood, snow, flames] = [new Builder(), new Builder(), new Builder(), new Builder(), new Builder()];
    const hull = new Hull();
    const place = buildShrine({ stone, rock, wood, snow, flames, hull, land: this.drawn });
    const made: [Builder, Mesh][] = [];
    for (const [b, map] of [[stone, this.tex.stone], [rock, this.tex.rock], [wood, this.tex.wood], [snow, this.local.snow]] as const) {
      const mat = psxMaterial(shared, { map, vertexColors: true, baked: true, fogScale: 0.8, texFade: [90, 320] });
      b.bake(place.lights);
      made.push([b, this.add(b, mat)]);
      this.shrine.mats.push(mat);
    }
    this.flameMat = psxMaterial(shared, { map: this.tex.white, lit: false, vertexColors: true });
    this.add(flames, this.flameMat);
    this.late.push(() => {
      for (const [b, mesh] of made) hull.commit(this.ground, b, mesh.geometry);
      for (const q of place.floors) {
        this.ground.triangle(...q[0], ...q[1], ...q[2], true, false);
        this.ground.triangle(...q[0], ...q[2], ...q[3], true, false);
      }
    });
    const g = place.gate;
    this.gate = new Gate(this.engine, this.root, this.glows, { x: g.x, y: g.y, z: g.z, width: g.width, height: g.height, yaw: g.yaw, noise: this.tex.fogNoise });
    // You can still take the gate from the page. On foot it belongs
    // to the shrine, out of reach when looking past it across the garden.
    Object.assign(this.mouth, { x: g.x, y: g.y, z: g.z, fx: g.fx, fz: g.fz });
    this.shrine.halo = this.glows.add(g.x, g.y + g.height * 0.5, g.z, 4.6, [0.07, 0.3, 0.36]);
    for (const [x, y, z] of place.flames) this.shrine.lamps.push({ id: this.glows.add(x, y, z, 0.8, [0, 0, 0]), seed: x * 7 + z });
    // the plough's way round the yard, and where on the road it turns off into it (see updateCar)
    this.loop = place.loop;
    let round = 0;
    this.loop.forEach((q, i) => this.loopAt.push((round += i ? Math.hypot(q.x - this.loop[i - 1].x, q.z - this.loop[i - 1].z) : 0)));
    for (let i = 0, best = Infinity; i < 6; i++) {
      const [a, b, q] = [pts[i], pts[i + 1], this.loop[0]];
      const kk = clamp(((q.x - a.x) * (b.x - a.x) + (q.z - a.z) * (b.z - a.z)) / ((b.x - a.x) ** 2 + (b.z - a.z) ** 2));
      const d = Math.hypot(q.x - lerp(a.x, b.x, kk), q.z - lerp(a.z, b.z, kk));
      if (d < best) [best, this.top] = [d, lerp(a.s, b.s, kk)];
    }

    // the river, frozen: a pale band along the valley floor
    const ice = new Builder();
    for (let t = -1700; t < 2700; t += 70) {
      const [ax, az] = at(t, riverN(t) - 26);
      const [bx, bz] = at(t, riverN(t) + 26);
      const [cx, cz] = at(t + 70, riverN(t + 70) + 26);
      const [dx, dz] = at(t + 70, riverN(t + 70) - 26);
      ice.quad([ax, FLOOR + 1.6, az], [dx, FLOOR + 1.6, dz], [cx, FLOOR + 1.6, cz], [bx, FLOOR + 1.6, bz]);
    }
    const river = this.add(ice, psxMaterial(shared, { map: this.tex.white, lit: false, tint: [0.13, 0.19, 0.31] }));
    this.solids.push(() => this.ground.add(river, { wall: false }));

    // the town: windows along the near bank, a few cold street lamps, the station
    const r = rng(1905);
    for (let i = 0; i < 52; i++) {
      const street = i % 8 === 0;
      // thickest round the middle of the town, thinning along the bank either way
      const tt = MAIN_T + (r() + r() + r() - 1.5) * 201;
      const nn = riverN(tt) - 36 - r() * r() * 126;
      const [x, z] = at(tt, nn);
      const warm = r();
      const color: RGB = street ? [0.55, 0.8, 1.0] : warm > 0.58 ? [0.86, 0.68 + r() * 0.12, 0.48] : [0.47, 0.56, 0.65];
      const y = FLOOR + 2.4 + r() * 4;
      const size = street ? 2.4 : 1.2 + r() * 1.1;
      // (each of these turns out to be somebody's window, or a lamp on a post: the ones where
      // the main street is built by hand go out while somebody is down there)
      this.sparks.push({ x, y, z, street });
      this.town.push({ id: this.glows.add(x, y, z, size, [0, 0, 0]), color, order: r(), hide: inCorridor(x, z) });
    }
    for (let i = 0; i < 6; i++) {
      const [x, z] = at(MAIN_T + i * 16, TRACK_N - 14);
      this.yard.push({ x, y: FLOOR + 6, z });
      this.town.push({ id: this.glows.add(x, FLOOR + 6, z, 1.58, [0, 0, 0]), color: [0.61, 0.66, 0.65], order: 0.2 + i * 0.1, hide: false });
    }
    // the train: a row of lit windows
    for (let i = 0; i < 8; i++) this.train.ids.push(this.glows.add(0, FLOOR - 50, 0, i === 0 ? 3.0 : 1.6, [0, 0, 0]));
  }

  /** The summit tunnel at the far end of the shelf road, where the road comes into the valley (tunnel.ts). */
  private buildSummit() {
    const shared = this.engine.shared;
    const [concrete, lining, snow, flames] = [new Builder(), new Builder(), new Builder(), new Builder()];
    const hull = new Hull();
    const tar = new Builder(), letters = new Builder();
    const tunnel = buildTunnel({ roofs: this.roofs, concrete, lining, tar, letters, snow, flames, hull });
    tar.bake(tunnel.inside);
    letters.bake(tunnel.outside);
    concrete.bake(tunnel.outside);
    snow.bake(tunnel.outside);
    lining.bake(tunnel.inside);
    const mats = [
      psxMaterial(shared, { map: this.local.concrete, vertexColors: true, baked: true, twoSided: true, texFade: [140, 420] }),
      // (the bore is under a roof: its own lamps light it, and the headlamps of whatever is driven into it)
      psxMaterial(shared, { map: this.local.concrete, vertexColors: true, baked: true, indoors: true }),
      psxMaterial(shared, { map: this.local.snow, vertexColors: true, baked: true }),
      psxMaterial(shared, { map: this.tex.white, lit: false, vertexColors: true }),
    ];
    mats.push(psxMaterial(shared, { map: this.local.grit, roadShade: true, vertexColors: true, baked: true, indoors: true }),
      psxMaterial(shared, { map: this.local.font, vertexColors: true, baked: true, cut: true }));
    const made = [concrete, lining, snow, flames, tar, letters].map((b, i): [Builder, Mesh] => [b, this.add(b, mats[i])]);
    this.solids.push(() => {
      for (const [b, mesh] of made) hull.commit(this.ground, b, mesh.geometry);
    });
    this.own(new OtherEnd(this.engine, this.root));
    this.summit.mats = mats;
    this.summit.lamps = tunnel.lamps.map((l) => this.glows.add(l.at[0], l.at[1], l.at[2], l.size, [0, 0, 0]));
  }

  /** everything that is just snow lying on something, gathered into one mesh */
  private snowCaps = new Builder();

  /** The verge and the lay-by: rail, pole, lamps, machine, shelter, mirror, and who stands where you stand. */
  private buildBend() {
    const shared = this.engine.shared;
    const body = new Builder();
    const wood = new Builder();
    const snow = this.snowCaps;
    const railB = new Builder();
    const ground = (x: number, z: number) => heightAt(x, z);

    // the guard rail: posts, a pressed-steel beam, snow lying along the top
    const line = railLine(2);
    const post: RGB = [0.72, 0.76, 0.86];
    line.forEach(([x, z], i) => {
      const y = ground(x, z) - 0.25;
      // (a few posts at the far end of the rim, out of the picture, are left out: the loop bridge goes through there)
      const pass = (a: number, b: number) => Math.abs(tOf(a, b) - 71.12) < 0.65;
      const open = inGap(x, z) || pass(x, z);
      if (!open) {
        body.reset().translate(x, y, z).box(0.1, 1.06, 0.1, post);
        if (i % 3 === 0) body.reset().translate(x, y + 0.86, z).box(0.12, 0.08, 0.12, EMBER);
      }
      const nx = line[i + 1];
      if (!nx || open || inGap(nx[0], nx[1]) || pass(...nx)) return;
      if (stairGap((x + nx[0]) / 2, (z + nx[1]) / 2)) return;
      const y2 = ground(nx[0], nx[1]) - 0.25;
      const len = Math.hypot(nx[0] - x, nx[1] - z);
      railB.quad([x, y + 0.5, z], [nx[0], y2 + 0.5, nx[1]], [nx[0], y2 + 0.79, nx[1]], [x, y + 0.79, z], [0, 0, 1, 1]);
      const ox = (-(nx[1] - z) / len) * 0.07;
      const oz = ((nx[0] - x) / len) * 0.07;
      snow.reset().quad([x - ox, y + 0.79, z - oz], [x + ox, y + 0.79, z + oz], [nx[0] + ox, y2 + 0.79, nx[1] + oz], [nx[0] - ox, y2 + 0.79, nx[1] - oz], [0, 0, 0.2, len / 3], [1.05, 1.1, 1.2]);
      // what stops a truck (the beam as drawn is too slight to count): on foot it can be vaulted
      this.solids.push(() => {
        this.ground.triangle(x, y, z, nx[0], y2, nx[1], nx[0], y2 + 1.2, nx[1], false);
        this.ground.triangle(x, y, z, nx[0], y2 + 1.2, nx[1], x, y + 1.2, z, false);
      });
    });

    // the lighting column behind the truck
    const [px, pz] = POLE;
    const toYou = Math.atan2(-px, -pz);
    const pole = buildPole(wood, body, px, ground(px, pz), pz, toYou + 0.5);
    this.lampPos.copy(pole.lamp);
    this.service = new Cutout(this.engine, this.root, body, this.local.enamel, px, ground(px, pz), pz, toYou);
    this.ids.lamp = this.glows.add(pole.lamp.x, pole.lamp.y - 0.05, pole.lamp.z, 1.1, [0, 0, 0]);
    // and the lamp of the bend itself, behind your shoulder
    const [bx, by, bz] = BEND_LAMP;
    body.reset().translate(2.5, ground(2.5, 1.5) - 0.2, 1.5).box(0.14, 5.4, 0.14, [0.34, 0.36, 0.44]);
    body.reset().translate(2.5, by + 0.1, 1.5).rotateY(Math.atan2(bx - 2.5, bz - 1.5)).translate(0, 0, 0.7).box(0.07, 0.07, 1.4, [0.34, 0.36, 0.44]);
    body.reset().translate(bx, by, bz).box(0.3, 0.14, 0.5, [0.38, 0.4, 0.48]);
    this.ids.bend = this.glows.add(bx, by - 0.05, bz, 0.9, [0, 0, 0]);
    // the wires run on along the road to the next pole, and a service line drops to the shelter
    const [rx, rz] = at(46, 2.6);
    wood.reset().translate(rx, ground(rx, rz) - 0.3, rz).prism(0.14, 0.1, 8.6, 6, { color: [0.55, 0.5, 0.5], colorTop: [0.8, 0.75, 0.75], vRepeat: 6 });
    this.buildWires([new Vector3(rx, ground(rx, rz) + 7.9, rz), pole.top], 3);
    this.buildWires([new Vector3(pole.top.x, pole.top.y - 0.7, pole.top.z), new Vector3(SHELTER[0], ground(SHELTER[0], SHELTER[1]) + 2.5, SHELTER[1])], 1);

    // the drinks machine, and the shelter beside it
    const [mx, mz] = MACHINE;
    const my = ground(mx, mz) - 0.05;
    const mYaw = Math.atan2(-mx, -mz) + 0.12;
    const front = new Builder();
    buildVending(body, front, snow, mx, my, mz, mYaw);
    this.machinePos.set(mx, my + 1.0, mz);
    this.machineFront.set(mx + Math.sin(mYaw) * 1.0, my + 1.2, mz + Math.cos(mYaw) * 1.0);
    this.frontMat = psxMaterial(shared, { map: this.local.vending, lit: false, tint: [1.2, 1.2, 1.2] });
    this.add(front, this.frontMat);
    const fwd = new Vector3(Math.sin(mYaw), 0, Math.cos(mYaw));
    this.ids.machine = this.glows.add(mx + fwd.x * 0.5, my + 1.15, mz + fwd.z * 0.5, 1.5, [0, 0, 0]);
    this.ids.sold = this.glows.add(mx + fwd.x * 0.4 + fwd.z * 0.28, my + 0.62, mz + fwd.z * 0.4 - fwd.x * 0.28, 0.1, [0, 0, 0]);
    const glass = new Builder(), names = new Builder();
    const tube = new Builder();
    shelter(layBy(), body, wood, snow, glass, names, true, tube);
    this.canopy = psxMaterial(shared, { map: this.tex.white, lit: false, vertexColors: true });
    this.add(tube, this.canopy);
    this.add(glass, psxMaterial(shared, { map: this.tex.white, lit: false, vertexColors: true, blend: 'alpha', alpha: 0.18, twoSided: true }));
    this.add(names, psxMaterial(shared, { map: this.local.font, vertexColors: true, cut: true }));
    // Survey and build the bus only when someone sits at one of the two stops.
    const wait = (top: boolean) => {
      this.bus ??= this.own(new Bus(this.engine, this.field, this.ground, this.afield, this.roofs, this.interactables));
      this.bus.wait(top);
    };
    this.interactables.push(
      waitAt(layBy(), this.roofs, this.engine, 'pass-bench', () => wait(true)),
      waitAt(forecourt(lineFrame()), this.roofs, this.engine, 'station-bench', () => wait(false)),
    );
    // cans, for when somebody buys one
    const cols: RGB[] = [[0.85, 0.3, 0.25], EMBER, [0.3, 0.7, 0.68]];
    cols.forEach((col, i) => {
      const cb = drinkCan(col);
      const can = this.add(cb, psxMaterial(shared, { map: this.tex.white, vertexColors: true, tint: [1.6, 1.6, 1.6] }));
      can.visible = false;
      can.userData = { from: new Vector3(mx + fwd.x * 0.42, my + 0.16, mz + fwd.z * 0.42), to: new Vector3(mx + fwd.x * (0.85 + i * 0.16) + fwd.z * (0.25 - i * 0.26), 0, mz + fwd.z * (0.85 + i * 0.16) - fwd.x * (0.25 - i * 0.26)), yaw: mYaw + 0.36 - 0.31 * i };
      const shade = contact(0.127, 0.076, 0.86);
      shade.visible = false;
      this.root.add(shade);
      this.rings.push(shade);
      this.cans.push(can);
      this.canT.push(9);
    });

    // The traffic mirror, bracketed off the same pole so that drivers can see round the bend. Its rim
    // is painted; its glass is a real one (engine/mirror.ts), tipped down toward the lay-by like any
    // road mirror: from the page's view it holds the truck from above, the lay-by and whoever stands
    // at the bend, and somebody who walks up under it finds themselves in it with the road behind.
    const qy = ground(px, pz) + 3.6;
    const qx = px + Math.sin(toYou - 0.5) * 0.7;
    const qz = pz + Math.cos(toYou - 0.5) * 0.7;
    body.reset().translate(px, qy - 0.02, pz).rotateY(toYou - 0.5).translate(0, 0, 0.35).box(0.05, 0.05, 0.7, [0.95, 0.5, 0.28]);
    body.reset().translate(qx, qy + 0.5, qz).rotateY(toYou).translate(0, 0, -0.06).box(1.0, 0.06, 0.3, [0.95, 0.5, 0.28]);
    const rim = new Builder();
    rim.translate(qx, qy, qz).rotateY(toYou).rotateX(MIRROR_TILT).quad([-0.5, -0.5, 0.07], [0.5, -0.5, 0.07], [0.5, 0.5, 0.07], [-0.5, 0.5, 0.07]);
    this.add(rim, psxMaterial(shared, { map: this.local.mirror, lit: false, cut: true, tint: [1.15, 1.15, 1.15] }));
    // (the way the glass faces, and its middle: a finger's breadth behind the rim)
    const facing: [number, number, number] = [Math.sin(toYou) * Math.cos(MIRROR_TILT), -Math.sin(MIRROR_TILT), Math.cos(toYou) * Math.cos(MIRROR_TILT)];
    this.mirror = new Mirror(this.engine, { at: [qx + facing[0] * 0.055, qy + facing[1] * 0.055, qz + facing[2] * 0.055], facing, radius: 0.415, size: 512, range: 80 });
    this.root.add(this.mirror.mesh);
    this.mirrorPos.set(qx, qy, qz);

    // a crate by the rail with the radio on it, where the driver has been sitting
    const [cx, cz] = CRATE;
    const cy = ground(cx, cz) - 0.04;
    wood.reset().translate(cx, cy, cz).rotateY(0.5).box(0.66, 0.46, 0.5, [0.75, 0.68, 0.6], [1, 0.92, 0.8], 2);
    snow.reset().translate(cx - 0.9, cy - 0.1, cz - 0.3).blob(0.42, { seed: 61, jitter: 0.12, detail: 0, squash: [1.2, 0.5, 1], color: [0.95, 1, 1.1], colorTop: [1.08, 1.12, 1.22], uvScale: 1.2 });
    this.radio = new Radio(this.engine, this.root, this.glows, { x: cx, y: cy + 0.46, z: cz, yaw: Math.atan2(-cx, -cz) + 0.25, scale: 1.1 });

    // a board of arrows on the far rim, for anyone coming round the bend too fast. It stands free on
    // the open stretch of rail between the machine and the shelter: clear of the shelter's wall (it
    // used to run through it, and its black end showed inside), and clear of the machine as the bend sees it
    const chev = new Builder();
    const [ax, az] = polar(CHEVRON_AZ, 21.2);
    const ay = ground(ax, az) - 0.1;
    const aYaw = Math.atan2(-ax, -az);
    for (const s of [-0.5, 0.5]) body.reset().translate(ax, ay, az).rotateY(aYaw).translate(s, 0, -0.04).box(0.07, 1.5, 0.07, post);
    // (its picture is the whole board, edge to edge, and does not repeat: asked for twice over, the far half came out black)
    chev.translate(ax, ay + 0.85, az).rotateY(aYaw).quad([-0.75, 0, 0], [0.75, 0, 0], [0.75, 0.62, 0], [-0.75, 0.62, 0], [0, 0, 1, 1]);
    this.add(chev, psxMaterial(shared, { map: this.local.chevron, twoSided: true }));

    // the posts, the machine, the shelter, the poles and the crate are all things to walk into
    const bodyMesh = this.add(body, psxMaterial(shared, { map: this.local.panel, vertexColors: true }));
    const woodMesh = this.add(wood, psxMaterial(shared, { map: this.tex.wood, vertexColors: true }));
    this.solids.push(() => this.ground.add(bodyMesh).add(woodMesh));
    this.add(snow, psxMaterial(shared, { map: this.local.snow, vertexColors: true }));
    this.add(railB, psxMaterial(shared, { map: this.local.rail, twoSided: true }));

    // the tracks the truck leaves, drawn in as it comes
    const tr = new Builder();
    const p = new Vector3();
    const f = new Vector3();
    const packed: RGB = [0.52, 0.57, 0.72];
    let prev: [number, number, number, number, number, number, number, number] | null = null;
    for (let i = 0; i <= 44; i++) {
      this.truckAt(i / 44, p, f);
      const sx2 = f.z;
      const sz2 = -f.x;
      const cur: [number, number, number, number, number, number, number, number] = [0, 0, 0, 0, 0, 0, 0, 0];
      [-0.76, -0.5, 0.5, 0.76].forEach((o, j) => {
        cur[j * 2] = p.x + sx2 * o;
        cur[j * 2 + 1] = p.z + sz2 * o;
      });
      if (prev) {
        for (const j of [0, 4]) {
          const y = (x: number, z: number) => heightAt(x, z) + 0.09;
          tr.quad([prev[j], y(prev[j], prev[j + 1]), prev[j + 1]], [prev[j + 2], y(prev[j + 2], prev[j + 3]), prev[j + 3]], [cur[j + 2], y(cur[j + 2], cur[j + 3]), cur[j + 3]], [cur[j], y(cur[j], cur[j + 1]), cur[j + 1]], [0, 0, 1, 1], packed);
          tr.quad([cur[j], y(cur[j], cur[j + 1]), cur[j + 1]], [cur[j + 2], y(cur[j + 2], cur[j + 3]), cur[j + 3]], [prev[j + 2], y(prev[j + 2], prev[j + 3]), prev[j + 3]], [prev[j], y(prev[j], prev[j + 1]), prev[j + 1]], [0, 0, 1, 1], packed);
        }
      }
      prev = cur;
    }
    this.tracks = this.add(tr, psxMaterial(shared, { map: this.local.snow, roadShade: true, vertexColors: true }));
  }

  /** Three wires from pole to pole, sagging. */
  private buildWires(tops: Vector3[], strands: number) {
    const pos: number[] = [];
    for (let i = 0; i < tops.length - 1; i++) {
      const a = tops[i];
      const b = tops[i + 1];
      const len = a.distanceTo(b);
      const side = new Vector3(-(b.z - a.z), 0, b.x - a.x).normalize();
      for (const o of strands === 1 ? [0] : [-0.7, 0, 0.7]) {
        const SEG = 8;
        for (let s = 0; s < SEG; s++) {
          for (const u of [s / SEG, (s + 1) / SEG]) {
            const sag = Math.min(len * 0.035, 6) * 4 * u * (1 - u);
            pos.push(lerp(a.x, b.x, u) + side.x * o, lerp(a.y, b.y, u) - sag, lerp(a.z, b.z, u) + side.z * o);
          }
        }
      }
    }
    const g = new BufferGeometry();
    g.setAttribute('position', new Float32BufferAttribute(pos, 3));
    const mat = customMaterial(this.engine.shared, {
      vertex: /* glsl */ `
        varying vec4 vFog;
        void main() {
          vec4 wp = modelMatrix * vec4(position, 1.0);
          vec3 toV = wp.xyz - cameraPosition;
          vFog = vec4(fogColor(toV), fogAmount(wp.xyz, length(toV)));
          gl_Position = psxSnap(projectionMatrix * viewMatrix * wp);
        }`,
      fragment: /* glsl */ `
        varying vec4 vFog;
        void main() { gl_FragColor = vec4(mix(vec3(0.015, 0.02, 0.035), vFog.rgb, vFog.a), 1.0); }`,
    });
    const lines = new LineSegments(g, mat);
    lines.frustumCulled = false;
    this.root.add(lines);
  }

  private buildTruck() {
    this.truck = buildTruck(this.engine.shared, { panel: this.local.panel, white: this.tex.white });
    for (const t of this.truck.textures) this.own(t);
    // The model's nose points down its own +z; things that are driven point down -z.
    // So it rides, turned about, in a carrier, and it is the carrier that is moved.
    this.truck.group.rotation.y = Math.PI;
    this.carrier.add(this.truck.group);
    this.roofs.add([0, 1.09, -0.94], [1.45, 1.53, 1.29], 0, this.carrier);
    this.root.add(this.carrier);
    this.ids.head = [this.glows.add(0, 0, 0, 0.55, [0, 0, 0]), this.glows.add(0, 0, 0, 0.55, [0, 0, 0])];
    this.ids.tail = [this.glows.add(0, 0, 0, 0.3, [0, 0, 0]), this.glows.add(0, 0, 0, 0.3, [0, 0, 0])];
    this.ids.blink = [0, 1, 2, 3].map(() => this.glows.add(0, 0, 0, 0.42, [0, 0, 0]));
  }

  private buildFox() {
    this.foxModel = buildFox(this.engine.shared, this.tex.white);
    this.root.add(this.foxModel.group);
    let len = 0;
    for (let i = 0; i < FOX_WAY.length - 1; i++) len += Math.hypot(FOX_WAY[i + 1][0] - FOX_WAY[i][0], FOX_WAY[i + 1][1] - FOX_WAY[i][1]);
    this.fox.len = len;
    this.seatFox();
  }

  /* ---- per frame ---- */

  glimpse(eye: Vector3) {
    this.firs.update(eye);
    this.tower.update(0, this.engine.time);
    this.glows.commit();
  }

  protected applyExtras(a: Hour) {
    this.sky.setStars(a.stars);
    this.sky.setClouds(a.cloudLit, a.cloudShade, a.clouds);
    this.sky.setMoon(MOON[0], MOON[1], MOON[2], a.moonTint, [0.25, 0.3, 0.92]);
    const v = this.veil.uniforms;
    // a pale wisp, not a dark bar: its shaded side is only a little dimmer than its lit one
    (v.uCloudLit.value as Vector3).set(a.cloudLit[0] * 1.5, a.cloudLit[1] * 1.5, a.cloudLit[2] * 1.5);
    (v.uCloudShade.value as Vector3).set(a.cloudLit[0] * 0.95, a.cloudLit[1] * 0.95, a.cloudLit[2] * 0.95);
  }

  update(dt: number, time: number) {
    this.advance(dt);
    this.clock = time;
    this.firs.update(this.engine.camera.position);
    this.emitters.update(this.engine.camera);
    this.airs(dt);
    const u = this.engine.shared;
    const still = !this.engine.settings.motion;
    const ease = (v: number, to: number, rate: number) => (still ? to : v + (to - v) * (1 - Math.exp(-dt * rate)));

    const e = this.engine;
    const walking = e.exploring;
    const atWheel = walking && this.drive.vehicle.occupied;
    // what lies beyond the frame is only drawn for somebody out in it (or flying about to look)
    // What lies beyond the lay-by is in the page's view as it is for somebody out in it: nothing is put
    // into the picture as they step in. (It is made here the first time round, before a frame is drawn.)
    const beyond = true;
    this.ground.ensure();
    this.field.visible = beyond;
    this.deck.visible = !beyond;

    this.placeTruck();
    underCar(u, this.carrier, 0.74, 1.72);
    this.passenger.update(dt, e, this.drive.vehicle);
    // (looked into closely, the mirror is kept up to the moment)
    this.mirror.far = e.inScope ? 24 : 8;
    this.tracks.geometry.setDrawRange(0, Number.isFinite(this.trackCount) ? this.trackCount : Infinity);
    if (!this.parked) this.trackCount = Math.floor(this.truckK * 44) * 24;

    // levels of the three lights, easing toward what their switches say
    this.flicker = Math.max(0, this.flicker - dt * 1.6);
    this.starter = Math.max(0, this.starter - dt * 1.6);
    const fl = this.starter > 0 ? (noise2(time * 34, 3.3, 5) > 0.42 ? 1 : 0.25) : 1;
    const truckOn = this.present && this.lights.truck;
    this.headK = ease(this.headK, truckOn ? 1 : 0, 9);
    this.lampK = ease(this.lampK, this.lights.lamp ? 1 : 0, 6);
    this.machineK = ease(this.machineK, this.lights.machine && this.feed ? 1 : 0, 7);
    this.service.set(0, this.lights.lamp);
    this.service.set(1, this.feed);
    (this.canopy.uniforms.uTint.value as Vector3).setScalar(0.085 + 0.68 * fl * this.lampK);
    this.beams = Math.max(0, this.beams - dt * 1.6);
    const high = this.beams > 0 ? (Math.sin(this.beams * 21) > -0.2 ? 1.5 : 0) : 0;

    // hazard lamps: on, off, on, off, with the relay ticking (not while it is being driven)
    let haz = 0;
    if (truckOn && this.parked && !atWheel) {
      this.hazT += dt;
      const on = this.hazT % 0.86 < 0.43;
      // (the relay is a small sound: it does not carry to somebody who has walked off)
      if (on !== this.hazOn && dt > 0 && this.truckPos.distanceTo(e.camera.position) < 30) this.click(on ? 2600 : 1900, 0.035);
      this.hazOn = on;
      haz = on ? 1 : 0;
    }

    // the truck: lamps, lenses, the beam, the dome light, exhaust
    const T = this.truck;
    const g = T.group;
    const lamp = fl * this.lampK;
    const hk = this.headK * (1 + high);
    T.lampsFront.forEach((p, i) => {
      const w = this.tmp.copy(p).applyMatrix4(g.matrixWorld);
      this.glows.setPos(this.ids.head[i], w.x, w.y, w.z);
      // The reflector faces forwards. Looking across the bonnet
      // you catch only the small amber glow through the lens.
      const incidence = this.tmp2.copy(e.camera.position).sub(w).normalize().dot(this.truckFwd);
      const glare = hk * (0.115 + 0.84 * smooth(0.16, 0.86, incidence));
      this.glows.setColor(this.ids.head[i], 1.36 * glare, 1.14 * glare, 0.84 * glare);
    });
    T.lampsRear.forEach((p, i) => {
      const w = this.tmp.copy(p).applyMatrix4(g.matrixWorld);
      this.glows.setPos(this.ids.tail[i], w.x, w.y, w.z);
      this.glows.setColor(this.ids.tail[i], 1.1 * this.headK, 0.1 * this.headK, 0.06 * this.headK);
    });
    T.blinkers.forEach((p, i) => {
      const w = this.tmp.copy(p).applyMatrix4(g.matrixWorld);
      this.glows.setPos(this.ids.blink[i], w.x, w.y, w.z);
      this.glows.setColor(this.ids.blink[i], 1.5 * haz, 0.7 * haz, 0.14 * haz);
    });
    (T.head.uniforms.uTint.value as Vector3).set(0.12 + 1.3 * hk, 0.12 + 1.2 * hk, 0.14 + 0.95 * hk);
    (T.tail.uniforms.uTint.value as Vector3).set(0.16 + 0.9 * this.headK, 0.02 + 0.06 * this.headK, 0.02 + 0.04 * this.headK);
    (T.blink.uniforms.uTint.value as Vector3).set(0.2 + 1.2 * haz, 0.1 + 0.55 * haz, 0.03 + 0.1 * haz);
    const dome = this.present ? 0.2 + 0.5 * this.headK : 0;
    (T.cab.uniforms.uTint.value as Vector3).set(dome, dome * 0.92, dome * 0.82);
    (T.cabin.uniforms.uTint.value as Vector3).set(dome * 1.5, dome * 1.38, dome * 1.23);
    // an empty cab's windows are bright panes; with somebody at the wheel they are openings, and the
    // inside (and whoever is in it) is what is seen
    T.windows.visible = !this.drive.vehicle.occupied;
    T.inside.visible = this.drive.vehicle.occupied;
    if (T.inside.visible) {
      this.dash ??= this.own(new Dash(e, T));
      this.dash.tick(dt, this.drive.vehicle);
    }
    T.cones.uniforms.uAlpha.value = 0.075 * hk;
    // Aim from the actual lenses. The beam rides the springs over a
    // crest. Under cover it reaches further, with a little red spill
    // behind the tailgate where the road goes dark.
    const nose = this.tmp.set(0, 0.78, 1.68).applyMatrix4(g.matrixWorld);
    const aim = this.tmp2.set(0, -0.053, 1).transformDirection(g.matrixWorld);
    const cover = enclosed(this.truckPos);
    const light = hk * (1 + 0.922 * cover);
    spotLight(u, 0, nose, aim, 16 + 8 * cover, 27 + 17 * cover, 2.3 * light, 2.1 * light, 1.7 * light);
    const flank = this.tmp.copy(this.truckPos).addScaledVector(this.truckSide, 1.5 * (1 - cover))
      .addScaledVector(this.truckFwd, -2.24 * cover).setY(this.truckPos.y + 0.7);
    pointLight(u, 2, flank.x, flank.y, flank.z, 6.8 - 1.69 * cover, 0.63 * haz + 0.48 * cover * this.headK,
      0.28 * haz + 0.036 * cover * this.headK, 0.08 * haz + 0.015 * cover * this.headK);
    // (it smokes more when it is being made to work)
    if (this.present && dt > 0 && this.r() < dt * (2.4 + (atWheel ? Math.abs(this.drive.vehicle.throttle) * 9 : 0))) {
      const x = this.tmp.copy(T.exhaust).applyMatrix4(g.matrixWorld);
      this.puffs.spawn({ x: x.x, y: x.y, z: x.z, vx: -this.truckFwd.x * 0.5 + 0.1, vy: 0.35 + this.r() * 0.2, vz: -this.truckFwd.z * 0.5, life: 2.2 + this.r() * 1.4, size: 0.2, grow: 4, color: [0.5, 0.52, 0.6], fade: [0.25, 0.28, 0.36], alpha: 0.2, drag: 0.5, wander: 0.2 });
    }

    // the street lamps: the one on the pole and the one behind your shoulder
    pointLight(u, 0, this.lampPos.x, this.lampPos.y - 0.2, this.lampPos.z, 17, WARM[0] * lamp, WARM[1] * lamp, WARM[2] * lamp);
    pointLight(u, 3, BEND_LAMP[0], BEND_LAMP[1] - 0.2, BEND_LAMP[2], 12, 0.82 * lamp, 0.72 * lamp, 0.58 * lamp);
    this.glows.setColor(this.ids.lamp, 0.91 * lamp, 0.81 * lamp, 0.66 * lamp);
    this.glows.setColor(this.ids.bend, 0.91 * lamp, 0.81 * lamp, 0.66 * lamp);

    // the drinks machine
    const mk = this.machineK * (this.flicker > 0 && this.lights.machine && noise2(time * 27, 4.7, 8) < 0.41 ? 0.32 : 1);
    (this.frontMat.uniforms.uTint.value as Vector3).setScalar(0.06 + 0.89 * mk);
    pointLight(u, 1, this.machineFront.x, this.machineFront.y, this.machineFront.z, 7.5, COOL[0] * mk, COOL[1] * mk, COOL[2] * mk);
    this.glows.setColor(this.ids.machine, 0.3 * mk, 0.52 * mk, 0.6 * mk);
    const sold = this.feed && this.stock <= 0 ? 0.6 + 0.4 * Math.sin(time * 5) : 0;
    this.glows.setColor(this.ids.sold, 1.6 * sold, 0.12 * sold, 0.08 * sold);
    this.updateCans(dt);

    // every light at the bend out: the dark the tower is waiting for
    // (a truck that has been driven off down the road is not a light at the bend, whatever its lamps are doing)
    const gone = this.truckPos.distanceToSquared(this.tmp.set(PARK[0], 0, PARK[1])) > 60 * 60;
    const allOut = this.parked && (!this.lights.truck || gone) && !this.lights.lamp && (!this.lights.machine || !this.feed);
    this.dark = allOut ? this.dark + dt : 0;
    this.darkK = ease(this.darkK, allOut ? 1 : 0, 0.7);
    if (allOut && this.dark >= 4 && this.dark - dt < 4 && this.relight < 0) this.answer();
    if (this.relight >= 0) this.relight -= dt;
    this.sky.setStars(Math.min(1.5, this.now.stars * (1 + 0.6 * this.darkK)));
    this.tower.awake = ease(this.tower.awake, this.towerK, 0.7);
    this.tower.update(dt, time);
    this.outfield.update(time);

    // the valley: lamps down the road, the town, the train
    // One by one the road lights go out down the valley. After
    // the flash at the far end they light from the bottom up. The
    // switches at the lay-by stay exactly as you left them.
    for (const l of this.lamps) {
      const k = l.order / this.lamps.length;
      const black = smooth(0, 0.21, this.dark - (1 - k) * 3.57);
      const age = 9 - this.relight - k * 3.1;
      const returned = this.relight >= 0 ? smooth(0.35, 0.54, age) : Number(this.dark >= 4);
      const on = clamp(this.lampsOn - l.order) * (1 - black * (1 - returned));
      const pulse = returned * (1 - smooth(0.58, 1.26, age));
      this.glows.setColor(l.id, (0.65 + 0.28 * pulse) * on, (0.66 + 0.91 * pulse) * on, (0.71 + 1.28 * pulse) * on);
      this.glows.setSize(l.id, 2.6 + 3.1 * pulse);
    }
    for (const w of this.town) {
      const on = w.hide && beyond ? 0 : clamp((this.townOn - w.order * 0.8) * 5) * (0.9 + 0.1 * noise2(time * 0.7, w.order * 91, 3));
      this.glows.setColor(w.id, w.color[0] * on, w.color[1] * on, w.color[2] * on);
    }
    // the lower shrine's lanterns are lit with the first of the valley's lamps
    const sh = this.shrine;
    sh.k = ease(sh.k, this.lampsOn > 3 ? 1 : 0, 2.5);
    // (from the bend a flame is less than a pixel: its glow is drawn the larger, the further off it is
    // seen from, and so is the gate's own light, the one cool thing at the end of a warm line)
    const away = clamp(Math.hypot(e.camera.position.x - this.mouth.x, e.camera.position.z - this.mouth.z) / 170);
    const far = 0.72 * (1 + 1.3 * away);
    this.glows.setSize(sh.halo, 4.6 * (1 + 0.8 * away));
    this.glows.setColor(sh.halo, 0.07 * (1 + away), 0.21 * (1 + away), 0.31 * (1 + away));
    for (const l of sh.lamps) {
      const f = sh.k * (0.82 + 0.18 * Math.sin(time * 9 + l.seed) * Math.sin(time * 5.3 + l.seed * 2));
      this.glows.setColor(l.id, 0.92 * f, 0.72 * f, 0.45 * f);
      this.glows.setSize(l.id, far);
    }
    for (const m of sh.mats) m.uniforms.uBaked.value = sh.k;
    (this.flameMat.uniforms.uTint.value as Vector3).setScalar(0.05 + 0.95 * sh.k);
    // the summit tunnel's lamps come on with the last of the valley's
    const su = this.summit;
    su.k = ease(su.k, this.lampsOn > this.lamps.length ? 1 : 0, 2.5);
    su.lamps.forEach((id, i) => this.glows.setColor(id, (i ? 1.0 : 1.4) * su.k, (i ? 0.56 : 0.8) * su.k, (i ? 0.2 : 0.3) * su.k));
    su.mats.forEach((m, i) => (i !== 3 ? (m.uniforms.uBaked.value = su.k) : (m.uniforms.uTint.value as Vector3).setScalar(0.04 + 0.96 * su.k)));
    // Someone standing on a roof has already moved with it in Walk.before.
    if (!this.engine.exploring || !this.afield) {
      this.updateTrain(dt);
      this.updateCar(dt, time);
    }
    if (walking && this.tag.mode === 'home' && this.fox.state === 'sit') this.tag.mode = 'tag';
    if (walking && this.tag.mode !== 'home') this.updateFoxAfoot(dt, time);
    else this.updateFox(dt, time);
    this.foxModel.animate(e, dt, time, () => {
      const g = this.foxModel.group.position;
      return this.afield?.surface(g.x, g.z, g.y) === 'wood';
    });
    this.afield?.update(dt, time, beyond);

    // the page scrolled down: the snow sets in with the cloud
    const storm = this.scrolled;
    this.heavy.object.visible = storm > 0.02;
    this.roofs.update(e.camera.position);
    this.heavy.material.uniforms.uAmount.value = storm * this.snowAmt;
    this.snow.material.uniforms.uAmount.value = this.snowAmt;
    this.gate.energy = this.tower.awake > 0.6 ? 0.25 : 0;
    this.gate.update(dt, time);
    this.radio.update(dt, time);
    this.sky.update(dt);
    this.puffs.update(dt, time);
    this.glows.commit();
  }

  private updateCans(dt: number) {
    this.plusOne = Math.max(0, this.plusOne - dt);
    this.cans.forEach((can, i) => {
      const shadow = this.rings[i];
      shadow.visible = false;
      if (this.canState[i] === 2) {
        this.updateEmpty(dt, can, this.empties[i]);
        const p = can.position;
        if (!can.visible || this.ground.floor(p.x, p.z, p.y + 0.04) < p.y - 0.055) return;
        shadow.visible = true;
        shadow.position.set(p.x, p.y - 0.031, p.z);
        shadow.rotation.y = can.rotation.y;
        return;
      }
      if (this.canState[i] !== 1) return;
      if (this.canT[i] >= 0.7) {
        shadow.visible = can.visible;
        return;
      }
      const t = (this.canT[i] += dt);
      if (t < 0) return;
      can.visible = true;
      const { from, to, yaw } = can.userData as { from: Vector3; to: Vector3; yaw: number };
      const k = clamp(t / 0.7);
      const roll = 1 - (1 - k) ** 2;
      const x = lerp(from.x, to.x, roll);
      const z = lerp(from.z, to.z, roll);
      const y0 = heightAt(x, z);
      const g = this.ground.floor(x, z, y0 + 0.065);
      const floor = (g > y0 - 0.15 ? g : y0) + 0.032;
      const h = from.y - floor;
      const y = t < 0.148 ? h * (1 - (t / 0.148) ** 2) : Math.max(0, 0.032 * (1 - ((t - 0.206) / 0.058) ** 2));
      can.position.set(x, floor + y, z);
      can.rotation.set(roll * Math.hypot(from.x - to.x, from.z - to.z) / 0.034, yaw, 0);
      shadow.visible = true;
      shadow.position.set(x, floor - 0.027, z);
      shadow.rotation.y = yaw;
      shadow.material.opacity = 0.86 / (1 + y * 13);
    });
  }

  /** An empty can: it leaves the hand of whoever drank it at the hip, a step ahead of them, falls,
   *  rings on whatever it lands on and rolls until it stops (down the fall of the ground, if there is
   *  any). It can be kicked along afterwards (see walkTick). */
  private updateEmpty(dt: number, can: Mesh, m: { wait: number; vx: number; vy: number; vz: number; still: boolean }) {
    const e = this.engine;
    if (m.wait > 0) {
      if ((m.wait -= dt) > 0) return;
      const pl = e.player;
      const yaw = rad(pl.yaw);
      const [fx, fz] = [Math.sin(yaw), -Math.cos(yaw)];
      can.position.set(pl.x + fx * 0.5 - fz * 0.22, pl.y + 0.95, pl.z + fz * 0.5 + fx * 0.22);
      can.rotation.order = 'YXZ';
      can.visible = true;
      Object.assign(m, { vx: pl.vx + fx * 0.9, vy: 0.3, vz: pl.vz + fz * 0.9, still: false });
    }
    if (m.still || dt <= 0) return;
    const p = can.position;
    m.vy -= 20 * dt;
    p.x += m.vx * dt;
    p.y += m.vy * dt;
    p.z += m.vz * dt;
    const floor = (x: number, z: number) => {
      const y = this.ground.floor(x, z, p.y + 0.6);
      return y > -1e8 ? y : heightAt(x, z);
    };
    const g = floor(p.x, p.z) + 0.036;
    const speed = Math.hypot(m.vx, m.vz);
    if (p.y > g) {
      // in the air it goes end over end
      can.rotation.z += 11 * dt;
      return;
    }
    p.y = g;
    if (m.vy < -1.2) {
      empty(e.audio, e.camera, p, -m.vy);
      m.vy *= -0.36;
      m.vx *= 0.75;
      m.vz *= 0.75;
      return;
    }
    // on its side, rolling: the ground's own fall carries it, and the snow stops it (on anything but a real slope)
    m.vy = 0;
    const d = 0.12;
    const [gx, gz] = [(floor(p.x + d, p.z) - floor(p.x - d, p.z)) / (2 * d), (floor(p.x, p.z + d) - floor(p.x, p.z - d)) / (2 * d)];
    m.vx -= gx * 9 * dt;
    m.vz -= gz * 9 * dt;
    const drag = Math.max(0, 1 - 2.2 * dt);
    m.vx *= drag;
    m.vz *= drag;
    if (speed > 0.3 || Math.hypot(gx, gz) > 0.12) can.rotation.set(can.rotation.x + (speed / 0.034) * dt, Math.atan2(m.vx, m.vz), 0);
    else m.still = true;
  }

  private updateTrain(dt: number) {
    const tr = this.train;
    // From the bend we only see a train now and again. On foot it
    // keeps running round the headland, held at the platform while
    // someone is in the valley, free to come back for a swimmer.
    const out = this.engine.exploring || this.engine.free.on;
    const loop = out && tr.t <= END;
    if (tr.t > RUN_OUT && !loop) {
      if (out) tr.wait = 0;
      tr.wait -= dt;
      if (tr.wait <= 0) {
        tr.wait = 40 + this.r() * 30;
        tr.t = RUN_IN;
        if (this.r() < 0.6) {
          const a = this.engine.audio;
          a.tone({ f: a.hz(7, 0), dur: 1.3, type: 'triangle', gain: 0.022, attack: 0.2, lp: 900, at: 1.5, pan: -0.3, send: 1 });
          a.tone({ f: a.hz(10, 0), dur: 1.3, type: 'triangle', gain: 0.018, attack: 0.2, lp: 900, at: 1.5, pan: -0.3, send: 1 });
        }
      }
    } else {
      const was = tr.t;
      // (it draws up at the station, stands a while, and goes on: town.ts)
      const stop = this.afield?.rail.stationAt(dt) ?? STOP_T;
      runTrain(tr, dt, out && (stop !== STOP_T || !this.afield?.rail.atSea), stop);
      if (loop && tr.t >= END) tr.t -= CIRCUIT;
      // Its lit windows are going by under the tower: more often than not, the tower answers them.
      // (Nobody is told, and it is not on any clock but the railway's.)
      if (was < 144 && tr.t >= 144 && !this.timeline && this.whim() < 0.6) this.stir();
    }
    tr.flash = Math.max(0, tr.flash - dt * 1.2);
    const lit = tr.t <= RUN_OUT ? 1 : 0;
    tr.ids.forEach((id, i) => {
      const [x, z] = at(tr.t - i * 10.5, TRACK_N);
      this.glows.setPos(id, x, FLOOR + 5, z);
      // (They are what its windows look like from the bend. Stood beside it, or in it, its windows are
      // there to be seen, and these would only be a haze in the air: they go out as the eye comes near.)
      const cam = this.engine.camera.position;
      const b = lit * (i === 0 ? 1.5 : 1 + tr.flash * 1.5) * smooth(60, 170, Math.hypot(cam.x - x, cam.z - z, cam.y - FLOOR - 5));
      if (i === 0) this.glows.setColor(id, 1.3 * b, 1.25 * b, 1.1 * b);
      else this.glows.setColor(id, 1.15 * b, 0.82 * b, 0.42 * b);
    });
    const [mx, mz] = at(tr.t - 37, TRACK_N);
    tr.pos.set(mx, FLOOR + 5, mz);
  }

  /** A pair of headlamps working its way down the zigzag and back up again: the plough. At the top
   *  of its beat it swings off the road into the yard in front of the lower shrine, comes round and
   *  goes back down; at the bottom it turns in the town. It is never anywhere but on the road or in
   *  the yard. */
  private updateCar(dt: number, time: number) {
    const c = this.car;
    const pts = this.road;
    const total = pts[pts.length - 1].s;
    const e = this.engine;
    // Met on the road it is a thing with a shape (see afield.ts), which keeps to the road as it is
    // driven and waits for anybody in its way.
    const met = e.exploring || e.free.on;
    const p = met ? this.afield.ploughAt(c.s, c.dir, c.turn, time, e.exploring ? (e.explore.vehicle ?? e.player) : null) : null;
    const top = met ? this.afield.top : this.top;
    const round = this.loopAt[this.loopAt.length - 1];
    const step = p?.wait ? 0 : dt * (e.exploring ? 15 : 21);
    if (c.turn >= 0) {
      if ((c.turn += step) >= round) Object.assign(c, { turn: -1, dir: 1, s: top });
    } else {
      c.s += step * c.dir;
      if (c.s > total - 40) c.dir = -1;
      if (c.dir < 0 && c.s <= top) Object.assign(c, { s: top, turn: 0 });
    }
    if (p) {
      this.glows.setPos(c.ids[0], p.head.x, p.head.y, p.head.z);
      this.glows.setColor(c.ids[0], 1.25, 1.2, 1.0);
      this.glows.setPos(c.ids[1], p.tail.x, p.tail.y, p.tail.z);
      this.glows.setColor(c.ids[1], 0.95, 0.1, 0.07);
      return;
    }
    // From the bend it is two lamps. Where the one `back` metres behind its nose is: on the road, or
    // (as it turns in, and as it leaves) still on its way round the yard.
    const place = (back: number, id: number, r: number, g: number, b: number) => {
      let line: P3[] = pts;
      let s = c.s - back * c.dir;
      if (c.turn >= 0) s = c.turn >= back ? c.turn - back : top + back - c.turn;
      else if (c.dir > 0 && s < top) s = round - (top - s);
      if (c.turn >= back || (c.turn < 0 && c.dir > 0 && c.s - back < top)) line = this.loop;
      const at0 = (i: number) => (line === pts ? pts[i].s : this.loopAt[i]);
      let i = 1;
      while (i < line.length - 1 && at0(i) < s) i++;
      const a = line[i - 1];
      const q = line[i];
      const kk = clamp((s - at0(i - 1)) / Math.max(at0(i) - at0(i - 1), 0.001));
      this.glows.setPos(id, lerp(a.x, q.x, kk), lerp(a.y, q.y, kk) + 1.2, lerp(a.z, q.z, kk));
      this.glows.setColor(id, r, g, b);
    };
    place(0, c.ids[0], 1.25, 1.2, 1.0);
    place(7, c.ids[1], 0.95, 0.1, 0.07);
  }

  /** Put the fox back on its seat at the corner of the lay-by, looking out over the valley. */
  private seatFox() {
    const f = this.fox;
    const m = this.foxModel;
    f.pos.set(FOX_HOME[0], heightAt(FOX_HOME[0], FOX_HOME[1]) + 0.3, FOX_HOME[1]);
    m.group.position.set(FOX_HOME[0], heightAt(FOX_HOME[0], FOX_HOME[1]) - 0.02, FOX_HOME[1]);
    m.group.rotation.set(0, Math.PI - rad(4), 0);
    m.sit.visible = true;
    m.run.visible = false;
    m.group.visible = true;
    m.head.position.set(0, 0.49, 0.1);
  }

  private updateFox(dt: number, time: number) {
    const f = this.fox;
    const m = this.foxModel;
    const e = this.engine;
    if (f.state === 'sit') {
      // it watches the pointer; left alone it watches the valley, and now and then the road
      const ray = this.tmp2;
      if (e.pointerRay(ray) && !e.inScope) {
        const d = this.tmp.copy(f.pos).sub(e.camera.position).length();
        const p = ray.multiplyScalar(d).add(e.camera.position);
        if (this.tmp.copy(p).sub(f.pos).length() > 0.5) {
          f.want = clamp(Math.round(wrap(Math.atan2(p.x - f.pos.x, p.z - f.pos.z) - m.group.rotation.y) / 0.28) * 0.28, -2.1, 2.1);
          f.pitch = clamp((f.pos.y + 0.2 - p.y) * 0.25, -0.45, 0.3);
        }
        f.hold = 1.6;
      } else {
        f.hold -= dt;
        if (f.hold <= 0) {
          f.hold = 1.6 + this.r() * 3.6;
          f.want = this.r() < 0.5 ? 0 : (Math.round(this.r() * 8) - 4) * 0.28;
          f.pitch = 0;
        }
      }
      f.yaw += (f.want - f.yaw) * (1 - Math.exp(-dt * 12));
      m.head.rotation.set(f.pitch, f.yaw, Math.sin(time * 0.6) * 0.04);
      return;
    }
    if (f.state === 'away') {
      f.away -= dt;
      if (f.away <= 0) {
        f.state = 'return';
        f.s = f.len;
        m.group.visible = true;
      }
      return;
    }
    // trotting along the lay-by, out to the road or back from it
    const dir = f.state === 'leave' ? 1 : -1;
    f.s += dir * dt * 5.2;
    if (m.sit.visible) {
      m.sit.visible = false;
      m.run.visible = true;
      m.head.position.set(0, 0.38, 0.27);
      m.head.rotation.set(0, 0, 0);
    }
    if (dir > 0 && f.s >= f.len) {
      f.state = 'away';
      f.away = 9 + this.r() * 6;
      m.group.visible = false;
      return;
    }
    if (dir < 0 && f.s <= 0) {
      f.state = 'sit';
      f.hold = 0.5;
      this.seatFox();
      return;
    }
    let s = f.s;
    for (let i = 0; i < FOX_WAY.length - 1; i++) {
      const [ax, az] = FOX_WAY[i];
      const [bx, bz] = FOX_WAY[i + 1];
      const len = Math.hypot(bx - ax, bz - az);
      if (s <= len || i === FOX_WAY.length - 2) {
        const kk = clamp(s / len);
        const x = lerp(ax, bx, kk);
        const z = lerp(az, bz, kk);
        m.group.position.set(x, heightAt(x, z), z);
        m.group.rotation.set(0, Math.atan2((bx - ax) * dir, (bz - az) * dir), 0);
        f.pos.set(x, heightAt(x, z) + 0.3, z);
        break;
      }
      s -= len;
    }
  }

  /* ---- out in the scene ---- */

  /** Every frame while somebody is out in the scene, on foot or at the wheel. */
  private walkTick(dt: number, pl: Player, v: Vehicle | null) {
    const e = this.engine;
    const t = this.drive.vehicle;
    const driving = v === t;
    this.throughSummit(pl, v);
    this.drive.tick(dt, driving);
    this.afield.tick(dt, pl, v);
    if (v && !driving) return;                              // (in the plane: none of what follows is theirs)
    if (driving) {
      this.lights.truck = true;
      return;
    }
    // (The truck is in the way like anything else, and so is the plane's body: each has a deck, which
    // is what stops whoever walks into it, and what they stand on if they jump up onto it. See deck.ts.)
    // an empty can underfoot is kicked along
    const pace = Math.hypot(pl.vx, pl.vz);
    this.cans.forEach((can, i) => {
      const m = this.empties[i];
      if (this.canState[i] !== 2 || m.wait > 0 || pace < 0.8 || Math.abs(pl.y - can.position.y) > 0.4 || Math.hypot(pl.x - can.position.x, pl.z - can.position.z) > 0.32) return;
      if (m.vx * pl.vx + m.vz * pl.vz > pace * pace) return;                    // (it is already going faster than they are)
      Object.assign(m, { vx: pl.vx * 1.5, vy: 1 + pace * 0.22, vz: pl.vz * 1.5, still: false });
      empty(e.audio, e.camera, can.position, pace * 1.5);
    });
    // (falling out of the world is not the end of anything: back to the last place stood on)
    const s = this.safe;
    if (pl.onGround && pl.y > FLOOR - 6) {
      s.t += dt;
      if (s.t > 0.8) Object.assign(s, { x: pl.x, y: pl.y, z: pl.z, t: 0 });
    }
    if (pl.y < FLOOR - 40) pl.place(s.x, s.y + 0.5, s.z, pl.yaw);
  }

  /** The summit tunnel turns about its middle whoever goes on past it (tunnel.ts): the walker, or what
   *  they are driving, with their speed and the way they face. The fox, if it is at their heels in
   *  there, is turned about with them, so that it is still at their heels. */
  private throughSummit(pl: Player, v: Vehicle | null) {
    const b = v ?? pl;
    const to = summitTurn(b.x, b.y, b.z);
    if (!to) return;
    [b.x, b.z] = to;
    b.vx = -b.vx;
    b.vz = -b.vz;
    if (v) {
      v.heading += 180;
      v.camYaw += 180;
      // The vehicle has already written this frame's pose. The camera
      // in the cab needs the new one before it looks out of the glass.
      v.sync();
      pl.x = v.x;
      pl.z = v.z;
      pl.yaw += 180;
    } else {
      pl.yaw += 180;
      this.engine.turnLine(summitAbout);
    }
    const fox = this.foxModel.group;
    if (inSummit(fox.position.x, fox.position.y, fox.position.z) === null) return;
    [fox.position.x, fox.position.z] = summitAbout(fox.position.x, fox.position.z);
    fox.rotation.y += Math.PI;
    this.fox.pos.set(fox.position.x, fox.position.y + 0.3, fox.position.z);
  }

  /** The fox when somebody is on foot. It tags along at a few paces, sits when
   *  they stop, and watches them. Spoken to, it sets off for the shrine up the
   *  mountain, waiting at each turn of the way for whoever it is leading. */
  private updateFoxAfoot(dt: number, time: number) {
    const f = this.fox;
    const m = this.foxModel;
    if (f.state !== 'sit') {
      // (it had already gone off on business of its own)
      this.updateFox(dt, time);
      return;
    }
    const tg = this.tag;
    const e = this.engine;
    const pl = e.player;
    const g = m.group.position;
    const riding = !!e.explore.vehicle;
    const toYou = Math.hypot(pl.x - g.x, pl.z - g.z);
    let tx = g.x;
    let tz = g.z;
    let stop = 0.3;
    let speed = 5.4;
    if (tg.mode === 'tag') {
      if (!riding && toYou < 70 && Math.abs(pl.y - g.y) < 14) {
        if (toYou > 4.6) [tx, tz, stop, speed] = [pl.x, pl.z, 2.7, toYou > 11 ? 8.6 : 5.4];
      } else {
        // left behind (nothing on four legs keeps up with a truck): back to its seat
        [tx, tz] = FOX_HOME;
        if (Math.hypot(tx - g.x, tz - g.z) < 0.4) {
          if (tg.moving || Math.abs(g.x - FOX_HOME[0]) > 0.01) this.seatFox();
          tg.moving = false;
          this.watch(dt, time);
          return;
        }
      }
    } else if (tg.mode === 'lead') {
      const way = this.afield.shrine.way;
      const p = way[tg.leg];
      // The outer kerb of the winding stair is the long way round, but
      // it keeps the path someone following the fox takes clear of the post.
      const turning = tg.leg >= way.length - 6 && tg.leg < way.length - 2;
      const close = turning || (tg.leg > 0 && tg.leg < 8);
      stop = turning ? 0.115 : 0.3;
      [tx, tz, speed] = [p.x, p.z, tg.leg === 0 ? 6.4 : close ? 3.47 : 4.84];
      if (Math.hypot(p.x - g.x, p.z - g.z) < stop + 0.075) {
        if (tg.leg === way.length - 1) {
          tg.mode = 'shrine';
          m.group.rotation.set(0, this.afield.shrine.seatYaw, 0);
        } else if (toYou < (tg.leg === 0 ? 4.53 : turning ? 1.57 : close ? 1.88 : 3.54)
          && Math.abs(pl.y - g.y) < (turning ? 1.63 : close ? 1.2 : 2.8)) {
          tg.leg++;
          tg.wait = 0;
        } else if ((tg.wait += dt) > 45) tg.mode = 'tag';               // nobody is coming
      }
    }
    const dx = tx - g.x;
    const dz = tz - g.z;
    const d = Math.hypot(dx, dz);
    let moving = false;
    if (d > stop) {
      const step = Math.min(speed * dt, d - stop * 0.8);
      const p = { x: g.x + (dx / d) * step, z: g.z + (dz / d) * step };
      // (tree trunks are in its way; rails and fences it slips under)
      this.ground.push(p, g.y, 0.2, []);
      // (it will not jump off anything)
      const y = this.ground.floor(p.x, p.z, g.y + 1.3);
      if (y > g.y - 2.4) {
        g.set(p.x, y, p.z);
        m.group.rotation.set(0, Math.atan2(dx, dz), 0);
        moving = true;
      }
    }
    if (moving !== tg.moving) {
      tg.moving = moving;
      m.sit.visible = !moving;
      m.run.visible = moving;
      m.head.position.set(0, moving ? 0.38 : 0.49, moving ? 0.27 : 0.1);
      m.head.rotation.set(0, 0, 0);
    }
    if (!moving) this.watch(dt, time);
    f.pos.set(g.x, g.y + 0.3, g.z);
  }

  /** Sitting, the fox keeps its eyes on whoever is about. */
  private watch(dt: number, time: number) {
    const f = this.fox;
    const m = this.foxModel;
    const cam = this.engine.camera.position;
    const g = m.group;
    const want = wrap(Math.atan2(cam.x - g.position.x, cam.z - g.position.z) - g.rotation.y);
    // it turns its head as far as a head goes, and after that shuffles round
    if (Math.abs(want) > 1.9 && this.tag.mode !== 'shrine') g.rotation.y += Math.sign(want) * dt * 2.5;
    f.yaw += (clamp(want, -2.1, 2.1) - f.yaw) * (1 - Math.exp(-dt * 10));
    f.pitch = clamp((g.position.y + 0.5 - cam.y) * 0.22, -0.45, 0.3);
    m.head.rotation.set(f.pitch, f.yaw, Math.sin(time * 0.6) * 0.04);
    f.pos.set(g.position.x, g.position.y + 0.3, g.position.z);
  }

  hud(hud: Hud) {
    if (this.plusOne > 0 && this.engine.exploring && !hud.menu) {
      // what a can was worth, the way an old shooter says it: small, in the corner, and soon gone
      const u = hud.unit;
      const k = this.plusOne / 1.8;
      hud.text('+1', Math.round(hud.safe.x0 * hud.w + 8 * u), Math.round(hud.safe.y1 * hud.h - (22 + (1 - k) * 5) * u), [1, 0.64, 0.1, Math.min(1, k * 4)], 2);
    }
    this.afield?.hud(hud);
    this.radio.hud(hud);
    if (this.engine.inScope) {
      const msg = this.engine.touch ? 'Tap to step back' : 'Click to step back';
      hud.text(msg, Math.round(hud.w / 2 - hud.measure(msg) / 2), Math.round(hud.h * 0.9), MUTED);
    }
  }

  dispose() {
    super.dispose();
    this.radio.dispose();
    this.mirror.dispose();
    this.afield?.dispose();
    this.lift?.dispose();
  }
}
