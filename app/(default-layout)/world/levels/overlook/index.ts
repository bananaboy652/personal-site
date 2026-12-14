// THE OVERLOOK
// A camp at the top of a cliff. Below: a valley, a lamp-lit trail, a pier and
// a boat. Out to sea: a ruined arch with something alight in it, and far
// beyond it a tower with a broken ring turning round it.
//
// The level opens in the afternoon and runs the day out: the sun goes, the
// lamps come on down the valley, the moon comes up behind the tower, and the
// tower wakes and throws its beam. That lit night is where it rests. The sky
// is one turning sky (heavens.ts): the moon and the stars go round together.
//
// It is built as a level, not a backdrop: real geometry on a real height
// function, lights and things you can act on registered with the engine.
import { type Approach, assemble, build, finish } from '../../engine/approach';
import {
  BufferAttribute,
  BufferGeometry,
  Color,
  DynamicDrawUsage,
  Float32BufferAttribute,
  Group,
  InstancedMesh,
  Matrix4,
  Mesh,
  type Object3D,
  Points,
  Quaternion,
  type ShaderMaterial,
  Vector3,
} from 'three';
import { applyAtmos, bearing, blend, dirFrom, pointLight } from '../../engine/atmos';
import type { AudioSpec } from '../../engine/audio';
import { Builder, type V3 } from '../../engine/builder';
import { BAY_LINE } from '../../engine/cable';
import { Ropeway, span, stationStart } from '../../engine/ropeway';
import { Deck } from '../../engine/deck';
import type { Engine, Interactable, IntroKind, Level, Shot, Walk } from '../../engine/engine';
import { FlameBatch, GlowBatch, Particles } from '../../engine/fx';
import { hearing } from '../../engine/hearing';
import { Watch } from './signal';
import { Detail } from '../../engine/detail';
import { islet } from './islets';
import { Haul } from './haul';
import { underfoot } from './incline';
import { tender } from './tender';
import { Wash } from './wash';
import { G } from '../../engine/font';
import type { Hud } from '../../engine/hud';
import { EMBER as HUD_EMBER, MUTED } from '../../engine/hud';
import { ServiceLift } from '../../engine/serviceLift';
import { Gate, Radio } from '../../engine/kit';
import { Vehicle } from '../../engine/player';
import { type RGB, TAU, clamp, hex, lerp, mixRGB, noise2, rad, rng, scaleRGB, smooth } from '../../engine/math';
import { psxMaterial, ripple, starMaterial, swellAt, underCar, waterMaterial } from '../../engine/shaders';
import { Solid } from '../../engine/solid';
import type { Surface } from '../../engine/surface';
import { Sky } from '../../engine/sky';
import { type Textures, createTextures } from '../../engine/textures';
import { Timeline, easeOut } from '../../engine/timeline';
import { WORLDS } from '../../engine/worlds';
import { Afield } from './afield';
import { Forest } from '../../engine/forest';
import { Stand } from '../../engine/visibility';
import { slate } from '../../engine/strata';
import { Derrick } from './derrick';
import { Breakwater, OUTLET } from './breakwater';
import { buildTailrace, channel, runoff, tailrace } from '../../engine/tailrace';
import { Reflection } from '../../engine/reflection';
import { Tide } from './tide';
import { seaStacks } from './stacks';
import { bracken, hillTrail } from './trail';
import { Shade } from '../../engine/shade';
import { charts } from '../../engine/spruce';
import { Explore, buildTelescope, cabinShell, candleAt } from './explore';
import { EASE, HASTE, HOURS, Heavens, MOON_SIZE, onward } from './heavens';
import { TOWER, TOWER_BASE, TOWER_H, buildCollar, buildShaft, innerBays, keepLevels, shaftHoles } from './keep';
import { MOODS, MOOD_ORDER, type Mood } from './moods';
import { Pickup } from './pickup';
import { boughTexture, buildPine } from './pines';
import { MOTOR_PATH, UPPER_PATH, PATH, ROAD, ROPE_WAY, ROPE_WAY0, SEA, TOP_WAY, type Tree, brinkZ, brinkZ0, buildSea, terrainStrips, groundAt, heightAt, plantPines, seaCorners } from './terrain';
import { clearWays, laid, layWay, offWay, rounded } from './ways';

// The fire stands a good two metres back from the edge of the cliff (it used to sit right on the lip).
const FIRE: [number, number] = [4.25, -8.95];
const LANTERN: [number, number] = [-6.3, -8.5];
/** how big the glow of the candle in the cabin's window is drawn from far off: its radius, in metres */
const CANDLE_FAR = 1.4;
// on the log by the fire
const RADIO: [number, number] = [FIRE[0] + 1.3, FIRE[1] - 1.15];
/** The log by the fire. It is thick enough to sit against as well as on: its left-hand end (as the
 *  camp's own view has it) is where it always was, and it runs a little further to the right than it
 *  did. `r` is its radius; `from` and `to` are how far its ends are from the radio's old place along
 *  it; `turn` is how it lies (radians about Y). */
const LOG = { r: 0.26, from: -0.9, to: 1.4, turn: -0.7 };
/** along the log, toward its right-hand end; and square out from it on the fire's side (which is the side the camp's view sees) */
const LOG_ALONG: [number, number] = [Math.cos(LOG.turn), -Math.sin(LOG.turn)];
const LOG_OUT: [number, number] = [Math.sin(LOG.turn), Math.cos(LOG.turn)];
/** Where Will sits: on the grass with his back against the log near its right-hand end, a console on
 *  his knees, turned a little toward the fire. [x, z] of the ground under his seat, and the way he faces. */
const WILL: [number, number] = [RADIO[0] + LOG_ALONG[0] * 0.92 + LOG_OUT[0] * (LOG.r + 0.25), RADIO[1] + LOG_ALONG[1] * 0.92 + LOG_OUT[1] * (LOG.r + 0.25)];
const WILL_YAW = -122;
// Where the fire and the log were when the rocks and the grass were scattered. They are still scattered
// by these, so that moving the fire has not shuffled every stone and tuft on the cliff top.
const FIRE0: [number, number] = [3.9, -8.9];
const RADIO0: [number, number] = [FIRE0[0] + 1.5, FIRE0[1] - 0.9];
const SCOPE: [number, number] = [5.3, -14.7];
const SNAG: [number, number] = [8.1, -15.4];
const ARCH: [number, number] = [70, -600];
/** how long the tower holds its ring closed, and how long the signs of the three places stand over it, seconds */
const RING_HOLDS = 30;
const RUNES_STAND = 12;
/** The Lamplighter: the figure the tower draws in the stars, as [bearing, elevation] with the sky at rest. */
const FIGURE: [number, number][] = [[3.5, 18.5], [7, 22], [11, 20.5], [12.5, 25], [8.5, 26.5], [16, 19]];
const EMBER: RGB = hex('#e8793f');
const collarR = (t: number) => lerp(22, 8.5, t) * 1.9;
/** where the pickup is parked, and the way it faces (degrees, like a walker's yaw): backed in under the
 *  pines with its nose to the track out, so that setting off forwards is setting off along the track
 *  (the other way round, the first press of the pedal went through the camp and off the cliff) */
const PICKUP: [number, number, number] = [15.5, -7.0, 148];
/** how many pines were placed by hand to frame the view (the first ones plantPines() returns) */
const FRAMING = 13;

/** The whale: how long it is (metres), how long it is at the surface (seconds), and how far it swims in that time. */
const WHALE = { len: 30, time: 12, run: 30 };
/** Its body, from the tip of its jaw to the root of its fluke: [how far along, half its width, half its
 *  height], in lengths. A humpback's proportions, more or less: deep in the chest, and tapering a long
 *  way to a narrow stock. */
const WHALE_BODY: [number, number, number][] = [[0, 0.008, 0.01], [0.035, 0.045, 0.04], [0.11, 0.078, 0.07], [0.24, 0.098, 0.09], [0.4, 0.096, 0.093], [0.55, 0.08, 0.082], [0.7, 0.054, 0.062], [0.82, 0.031, 0.043], [0.92, 0.017, 0.03], [0.975, 0.011, 0.02]];
/** How high its back stands above its middle line, `z` metres forward of its middle. */
function whaleBack(z: number) {
  const t = 0.5 - z / WHALE.len;
  let i = 1;
  while (i < WHALE_BODY.length - 1 && WHALE_BODY[i][0] < t) i++;
  const [a, b] = [WHALE_BODY[i - 1], WHALE_BODY[i]];
  return lerp(a[2], b[2], clamp((t - a[0]) / (b[0] - a[0]))) * WHALE.len * (t < 0.3 ? 0.86 : 1);
}

export default class Overlook implements Level {
  readonly id = 'overlook';
  readonly title = 'Overlook';
  interactables: Interactable[] = [];
  // yaw here is an offset from the aim the engine works out for the tower
  shots: Record<string, Shot> = {
    home: { pos: [0, 2.3, 0], yaw: 0, pitch: 4, fov: 50 },
    games: { pos: [-0.4, 2.6, 0.2], yaw: 0, pitch: 3, fov: 45 },
    media: { pos: [0.3, 2.3, 0], yaw: 0, pitch: 9, fov: 54 },
  };
  // a phone held upright sees a tall, narrow slice: stand back and to the
  // right so the tower, the gate and the fire all fall inside it
  portraitShots: Record<string, Shot> = {
    home: { pos: [1.6, 2.6, 2.4], yaw: 0, pitch: 11.6, fov: 67 },
    games: { pos: [1.6, 2.8, 2.4], yaw: 0, pitch: 5, fov: 62 },
    media: { pos: [1.6, 2.6, 2.4], yaw: 0, pitch: 8, fov: 66 },
  };
  focusAz = bearing(TOWER[0], TOWER[1]);
  portraitFocus = 0.42;
  // the pine at the right of the camp holds the right edge of the picture, whatever the shape of the
  // window: the fire, the tent, the pier, the bay and the tower all fall to the left of it
  anchor = { at: [13.6, 8, -13.2] as [number, number, number], x: 0.95, portraitX: 1.09, keep: [TOWER[0], TOWER_BASE + 170, TOWER[1]] as [number, number, number], most: 1.07 };
  audio: AudioSpec = {
    root: 50,
    // D minor with the ninth on top, then down through B flat and F to C
    chords: [[0, 7, 15, 26], [-4, 3, 10, 17], [-9, -2, 7, 16], [-2, 5, 14, 19]],
    bar: 15,
    scale: [0, 3, 5, 7, 10, 14],
    motif: [[7, 3], [10, 2], [14, 5], [12, 6]],
    pad: { gain: 0.1, cutoff: 1250, detune: 7 },
    bell: { gain: 0.13, every: 8, ratio: 3.5, decay: 3.6, octave: 1, index: 1.3 },
    drone: { gain: 0.04, octave: -1 },
    reverb: { seconds: 6.5, wet: 0.55 },
    wow: 6,
    ambience: [
      ...runoff(OUTLET),
      { kind: 'wind', gain: 0.1, pitch: 420 },
      { kind: 'sea', gain: 0.164, period: 10, level: ({ y }) => 1 / (1 + ((y - SEA) / 45) ** 2) },
      { kind: 'fire', gain: 0.168, rate: 5, source: { at: () => this.firePos, reach: 13 }, level: () => this.fireLit * (1 + 0.29 * this.heat) },
      { kind: 'insects', gain: 0.022, level: ({ y }) => 1 - smooth(9, 42, Math.abs(y)) },
    ],
  };
  // Will is at the fire: sat on the grass with his back to the log, at its right-hand end, playing something
  cast = { will: { at: [WILL[0], heightAt(WILL[0], WILL[1]), WILL[1]] as [number, number, number], yaw: WILL_YAW, pose: 'lounge' as const, holding: 'handheld' as const } };
  moods: [string, string][] = MOOD_ORDER.map((id) => [id, MOODS[id].label]);
  mood = 'night';
  onMood: ((name: string) => void) | null = null;
  debug: [string, () => void][] = [
    ['Wake the tower', () => this.wake()],
    ['Let it sleep', () => this.sleep()],
    ['Close the ring', () => this.acknowledge()],
    ['Close the ring', () => this.closeRing()],
    ['Let a day go by', () => this.turnDay()],
    ['Something surfaces', () => (this.whaleIn = 0)],
  ];

  private tex!: Textures;
  private root = new Group();
  private sky!: Sky;
  private glows!: GlowBatch;
  private flames!: FlameBatch;
  private embers!: Particles;
  private smoke!: Particles;
  private motes!: Particles;
  private streaks!: Particles;
  private spindrift!: Particles;
  private radio!: Radio;
  private gate!: Gate;
  private r = rng(77);
  private timeline: Timeline | null = null;

  private from: Mood = MOODS.night;
  private to: Mood = MOODS.night;
  private moodT = 1;
  private moodDur = 5;
  private now: Mood = MOODS.night;

  // handles on things that change over time
  private tide = new Tide();
  private reflection!: Reflection;
  private waterMat!: ShaderMaterial;
  mistLayer!: NonNullable<Level['mistLayer']>;
  private beamMat!: ShaderMaterial;
  /** the tower's plating, and how dark it has gone (1 as the weather lights it, next to nothing for somebody inside it) */
  private towerMat!: ShaderMaterial;
  private towerDim = 1;
  /** the tower; where in it the two triangles with doorways in them begin; and the same two with the doorways cut */
  private tower!: Mesh;
  private towerWhole = 0;
  private towerCut!: Mesh;
  private ring!: Object3D;
  private ringTilt!: Object3D;
  private mendMat!: ShaderMaterial;
  /** The ring whole again, for a while: 1 while the tower holds it closed. `mend` follows it. */
  private whole = 0;
  private mend = 0;
  /** seconds it has left to stay whole */
  private held = 0;
  private runesT = 0;
  private topPos = new Vector3();
  private boat!: Object3D;
  private birds!: { mesh: Mesh; pos: Float32Array; list: { r: number; h: number; ph: number; sp: number; flap: number }[] };
  private owl!: { head: Object3D; pos: Vector3; facing: number; yaw: number; want: number; spin: number; blink: number; hold: number; eyes: number[] };
  private moonIt!: Interactable;
  /** the boulders scattered on the land: where each is, and how big */
  private boulders: [number, number, number][] = [];
  /** the turning of the sky: where the moon and the stars are */
  private heavens = new Heavens();
  /** the constellation's stars as they stand with the sky at rest */
  private figLocal: Vector3[] = [];
  /** the stars that are under the horizon when the sky is at rest, and come round as it turns */
  private underStars!: ShaderMaterial;
  private underPoints!: Points;
  /** a day being let go by: the hours still to come, in order */
  private lap: string[] = [];

  private firePos = new Vector3();
  private fireGlow = 0;
  private flameIds: number[] = [];
  private lamps: { id: number; color: RGB; order: number }[] = [];
  /** the candle in the cabin's window: its glow (one of the lamps), and where it burns */
  private candle = { glow: 0, at: new Vector3() };
  private lanternGlow = 0;
  private beaconGlow = 0;
  private keeperGlow = 0;
  private ringGlows: { id: number; local: Vector3 }[] = [];
  private shaftGlows: { id: number; ph: number }[] = [];

  /** 0 = cold ashes, 1 = burning */
  private fireLit = 1;
  private heat = 1;
  /** how many of the lamps have come on (they light in order, nearest first) */
  private lampsOn = 99;
  private beaconOn = true;
  /** the tower has answered; `a` follows it smoothly */
  private awake = 1;
  private a = 1;
  private wakeT = 99;
  private pulse = 0;
  private keeper = new Watch();
  private beacon = 0;
  private hail = 0;
  private meteorIn = 3;
  private meteor: { p: Vector3; v: Vector3; life: number } | null = null;
  private towerDir = new Vector3();
  private tmp = new Vector3();
  private tmp2 = new Vector3();
  private at = { x: 0, y: 0 };
  // walking about: what is solid, and the boat that can be taken out
  walk!: Walk;
  private solid = new Solid();
  private boatV!: Vehicle;
  private seaWall!: Breakwater;
  private crane!: Derrick;
  private haul!: Haul;
  private isles = new Detail();
  private washes!: Wash[];
  private tender!: ReturnType<typeof tender>;
  private boatBoards!: Mesh;
  /** the boat's lantern: its glow, where it hangs in the boat's own space, and its place in the order the lamps come on */
  private boatLamp = 0;
  private boatLampAt = new Vector3();
  private boatLampOrder = 0;
  private boatMat!: ShaderMaterial;
  private seaCell: number[] = [];
  /** the mood before scrolling is taken into account, and how far the page has turned the hour on */
  private base: Mood = MOODS.night;
  private scrollK = 0;
  private scrollGate = 1;
  private scrollDone = -1;
  private starFlash: number[] = [0, 0, 0, 0, 0, 0];
  private starGlows: number[] = [];
  // something large that lives in the bay, and comes up now and then
  private whale!: Mesh;
  private whaleT = -1;
  private whaleIn = 38;
  private whalePos = new Vector3();
  private whaleNext: Vector3 | null = null;
  private whaleYaw = 0;
  /** whether it has blown, and whether its fluke has been heard going under, this time up */
  private whaleBlown = false;
  private whaleSlapped = false;
  // what is only found on foot (see explore.ts)
  private extra!: Explore;
  private pierEnd = { x: 0, z: 0, dx: 0, dz: 1 };
  private owlHoot = 0;
  /** where the pointer last pointed, and how long it has been still (the owl loses interest in a still one) */
  private owlRay = new Vector3();
  private owlStill = 9;
  private boughTex = boughTexture();
  private popIn = 3;
  private owlIdle = 22;
  private windIn = 5;
  private pickup!: Pickup;
  private afield!: Afield;
  private lift?: Ropeway;
  private pines!: Tree[];
  private forest!: Forest;
  private foliage = charts(false);
  private fern = bracken();
  private slate = slate();
  private shade = new Shade(-270, -238, 458, 551);

  constructor(private engine: Engine, approach?: Approach) {
    assemble(approach, this.prepare(engine, approach));
  }

  private *prepare(engine: Engine, approach?: Approach) {
    const shared = engine.shared;
    this.tex = createTextures();
    this.mistLayer = { kind: 'coast', y: SEA + 8, tint: new Vector3(), clouds: this.tex.fogNoise };
    this.glows = new GlowBatch(shared, 216);
    this.flames = new FlameBatch(shared, this.tex.waterNoise, 16);
    this.embers = new Particles(shared, 200, 'add', 3, 0.5);
    this.smoke = new Particles(shared, 40, 'alpha', 44, 1);
    this.motes = new Particles(shared, 40, 'add', 3, 0.5);
    this.streaks = new Particles(shared, 260, 'add', 2, 0);
    this.spindrift = new Particles(shared, 168, 'alpha', 19);
    this.root.add(this.spindrift.points);
    this.firePos.set(FIRE[0], heightAt(FIRE[0], FIRE[1]), FIRE[1]);

    yield;
    this.sky = new Sky(shared, this.tex, {
      figure: { stars: FIGURE, links: [[0, 1], [1, 2], [2, 3], [3, 4], [4, 1], [2, 5]] },
      aurora: true,
      stars: 2350, band: 1250, clouds: 14, cloudBand: [1, 9.5],
    });
    this.figLocal = FIGURE.map(([az, el]) => dirFrom(az, el));
    this.buildUnderStars();
    this.root.add(this.sky.group);
    yield;
    yield* this.buildLand();
    yield;
    this.buildCamp();
    yield;
    this.buildValley();
    yield;
    hillTrail(this.root, engine.shared, this.solid, this.shade, this.tex, this.slate, this.fern);
    yield;
    const stacks = seaStacks(this.root, engine.shared, this.solid, this.shade, this.slate);
    this.reflection.reflect(stacks);
    for (const rock of stacks) this.tide.trace(rock.geometry);
    this.reflection.reflect(this.seaWall.reflect);
    this.reflection.follow(this.crane.root);
    for (const piece of this.seaWall.reflect) {
      piece.updateWorldMatrix(true, false);
      this.tide.trace(piece.geometry, piece.matrixWorld);
    }
    this.tide.finish();
    yield;
    this.buildArch();
    this.buildTower();
    this.buildBirds();
    this.buildDeep();
    this.root.add(this.flames.mesh, this.glows.mesh, this.embers.points, this.smoke.points, this.motes.points, this.streaks.points);
    engine.scene.add(this.root);

    this.moonIt = { id: 'moon', label: 'Let a day go by', dir: this.sky.moonDir, angle: rad(Math.max(MOON_SIZE * 1.25, 2.6)), hidden: () => this.heavens.moonEl < 1 || this.lap.length > 0, onClick: () => this.turnDay() };
    this.interactables.push(
      { id: 'fire', label: 'Stoke the fire', center: this.firePos.clone().add(new Vector3(0, 0.45, 0)), radius: 0.85, onClick: () => this.stoke() },
      this.radio.interactable,
      { id: 'scope', label: 'Look through the telescope', center: new Vector3(SCOPE[0], heightAt(SCOPE[0], SCOPE[1]) + 1.2, SCOPE[1]), radius: 0.9, onClick: () => this.look() },
      { id: 'owl', label: 'Say hello', center: this.owl.pos, radius: 0.55, marker: false, onClick: () => this.hoot() },
      this.gate.interactable,
      // the figure in the stars: each of its stars rings a note of the tune the music keeps coming back to
      ...this.sky.figure.map((dir, i): Interactable => ({ id: `star${i}`, label: 'The Lamplighter', dir, angle: rad(1.3), marker: false, hidden: () => this.now.stars < 0.4, onClick: () => this.touchStar(i) })),
      this.moonIt,
      { id: 'tower', label: 'Hail the tower', quiet: () => !!this.engine.player.flight.mode, dir: this.towerDir, angle: rad(2.6), onClick: () => this.hailTower() },
    );
    this.interactables.push(this.boatV.interactable);
    if (approach) approach.applyLight = () => this.applyMood(this.now);
    else this.applyMood(this.now);
    yield;
    this.extra = yield* build(parts => new Explore({
      engine,
      root: this.root,
      tex: this.tex,
      glows: this.glows,
      flames: this.flames,
      solid: this.solid,
      shade: this.shade,
      spray: this.streaks,
      gate: this.gate,
      boat: this.boatV,
      fire: this.firePos,
      lantern: new Vector3(LANTERN[0], 0, LANTERN[1]),
      arch: { x: ARCH[0], z: ARCH[1], yaw: -Math.atan2(ARCH[0], -ARCH[1]), base: SEA + 7 },
      tower: { x: TOWER[0], z: TOWER[1] },
      pierEnd: this.pierEnd,
      ripple: (x, z, strength) => ripple(this.waterMat, this.engine.time, x, z, strength),
      surface: (x, z, yaw) => {
        this.whaleNext = new Vector3(x, SEA, z);
        this.whaleYaw = yaw;
        this.whaleIn = 0;
      },
      surfaced: () => this.whaleT >= 0,
      // (the lamps in the tower have lined up for somebody: it answers as it does the fire)
      answer: () => this.acknowledge(),
      signal: () => this.signal(),
      lampCurrent: () => Math.max(this.beacon * 0.678, smooth(0, 0.72, this.hail)),
      // (called on from the stones on the beach: it is hailed, and it answers there and then)
      hail: () => this.acknowledge(),
      rand: this.r,
      light: () => this.now,
      hour: () => this.mood,
      // (somebody has slept through to another hour: it is that hour at once, and any day being let go by is over)
      wakeAt: (name) => {
        this.lap.length = 0;
        this.setMood(name, 0);
      },
    }, parts));
    const lanternAt = new Vector3(LANTERN[0] + 0.4, heightAt(LANTERN[0], LANTERN[1]) + 1.8, LANTERN[1] + 0.25);
    this.interactables.push(...this.extra.interactables, {
      id: 'lantern',
      label: () => (this.extra.lantern ? 'Put out the lantern' : 'Light the lantern'),
      center: lanternAt,
      radius: 0.45,
      reach: 4,
      walkOnly: true,
      marker: false,
      onClick: () => {
        this.extra.lantern = this.extra.lantern ? 0 : 1;
        this.signal();
        const audio = this.engine.audio;
        if (this.extra.lantern) {
          audio.noise({ dur: 0.03, gain: 0.16, f: 3200, q: 2 });
          audio.noise({ dur: 0.3, gain: 0.13, type: 'lowpass', f: [1400, 300], attack: 0.03, at: 0.03 });
        } else audio.tone({ f: [500, 260], dur: 0.1, type: 'triangle', gain: 0.12, lp: 900 });
      },
    });
    // an old pickup under the pines at the back of the camp, off to the right of anything the page's view takes in
    this.pickup = new Pickup(engine, this.root, this.tex, this.glows, PICKUP[0], heightAt(PICKUP[0], PICKUP[1]), PICKUP[1], PICKUP[2]);
    this.interactables.push(this.pickup.vehicle.interactable);
    // the floatplane, kept round the point under the cliff (see dock.ts)
    this.interactables.push(this.extra.dock.plane.interactable);
    // what the far places look like from close to: built when somebody comes near, and not before
    const shed = this.extra.dock.shed;
    this.boatV.cradle = shed.deck;
    this.tender = tender(engine, this.tex, this.extra.quay, (x, z) => this.seaAt(x, z));
    const { launch } = this.tender;
    this.root.add(launch.o.object);
    this.interactables.push(launch.interactable);
    this.reflection.follow(launch.o.object);
    launch.cradle = shed.deck;
    this.washes = [
      new Wash(engine.shared, this.tex.waterNoise, launch, 0.957, 2.2),
      new Wash(engine.shared, this.tex.waterNoise, this.boatV, 1.08, 2.84),
      new Wash(engine.shared, this.tex.waterNoise, this.extra.dock.plane, 1.193, 2.6),
    ];
    for (const wash of this.washes) this.root.add(wash.mesh);
    this.reflection.follow(shed.root);
    this.reflection.reflect(this.extra.dock.piles);
    this.reflection.follow(this.extra.dock.plane.o.object);
    yield;
    this.afield = new Afield({ engine, root: this.root, tex: this.tex, solid: this.solid, fire: FIRE, arch: ARCH, tower: TOWER, quay: this.extra.quay, pierEnd: this.pierEnd, clear: [[PICKUP[0], PICKUP[1], 3.4], [6.9, -11.7, 3.2], [WILL[0], WILL[1], 1.8]], rocks: this.boulders, shoreWay: this.extra.dock.route });
    this.haul = new Haul(engine, this.tex, this.interactables);
    this.root.add(this.haul.root);
    this.walk = {
      solid: this.solid,
      water: SEA,
      updraft: (x, y, z) => this.seaWall.air(x, y, z),
      swell: (x, z) => this.seaAt(x, z),
      services: innerBays(this.extra.keep.levels).map(b => new ServiceLift(engine, this.root, this.tex.white, b)),
      links: [span(BAY_LINE, false), tailrace(OUTLET, true), this.gate.skyline(this.id, this.root, [-26, 52, 84, 7])],
      arrivals: { lift: stationStart(BAY_LINE, false) },
      decks: [shed.deck, ...this.crane.decks],
      before: (dt) => {
        this.lift?.update(dt);
        this.crane.tick(dt);
        shed.update(dt);
        this.haul.update(dt, this.walk);
      },
      surface: (x, z, y) => this.surfaceAt(x, z, y),
      vehicles: [this.boatV, launch, this.pickup.vehicle, this.extra.dock.plane],
      tick: (dt, player, vehicle) => {
        this.extra.tick(dt, player, vehicle);
        this.pickup.tick(dt, vehicle === this.pickup.vehicle);
        // Horns carry across the water.
        if (vehicle && engine.controls.horn && !engine.hud.menu && !engine.talk.open) this.signal();
      },
    };
    if (approach) {
      yield;
      yield* this.joinPass();
    }
  }

  /** What is underfoot (or under a wheel) at a spot: boards, plate, or one of the kinds of land. */
  private surfaceAt(x: number, z: number, y: number): Surface {
    const built = channel(OUTLET, x, y, z) ?? this.extra.built(x, z, y) ?? (this.haul?.root.visible && underfoot(TOWER, x, z, y));
    if (built) return built;
    const g = heightAt(x, z);
    // standing well clear of the land, on something that is not boards: a boulder, a sea stack, an island, the arch
    if (y > g + 0.35) return 'rock';
    if (y < SEA - 0.25) return 'water';
    // (the path along the shore is cobbled)
    if (this.extra.dock.cobbled(x, z)) return 'rock';
    if (this.extra.trestle.track(x, z)) return 'dirt';
    return groundAt(x, z, FIRE);
  }

  private *joinPass() {
    buildTailrace(this.engine, this.root, this.tex, this.solid, OUTLET, true);
    yield;
    this.lift = yield* build(parts => new Ropeway(this.engine, this.root, this.tex, this.walk, this.interactables,
      BAY_LINE, false, (x, z) => this.solid.floor(x, z, heightAt(x, z) + 19), parts));
  }

  explore(on: boolean) {
    if (on && !this.lift) finish(this.joinPass());
    this.lift?.show(on);
    this.extra.explore(on);
    if (!on) {
      this.extra.dock.shed.reset();
      this.crane.offshore();
      this.haul.reset();
      for (const wash of this.washes) wash.reset();
      this.pickup.reset();
      this.isles.reset();
      this.afield.reset();
    }
  }

  /** Scrolling the page turns the hour on: by the foot of the page the night has passed. */
  scroll(t: number) {
    this.scrollK = smooth(0.03, 0.92, t);
  }

  subtitle = () => this.now.label;

  /** The tower closes its ring. The missing pieces come back as light, the ring levels out and runs
   *  true, the beam whitens, and the signs of the three places stand over it; it holds, and lets go.
   *  It does this for somebody who has called on it (see acknowledge), and never by itself. */
  closeRing() {
    if (this.whole) return;
    const audio = this.engine.audio;
    this.wake();
    this.whole = 1;
    this.held = RING_HOLDS;
    this.pulse = 1;
    this.runesT = RUNES_STAND;
    audio.tone({ f: [audio.hz(-24), audio.hz(-12)], dur: 3, type: 'sine', gain: 0.14, attack: 1.2, send: 1 });
    [0, 7, 12, 14, 19, 24, 26].forEach((n, i) => audio.chime(n, { at: 1.3 + i * 0.2, gain: 0.11, decay: 5 }));
  }

  /* ---- the opening ---- */

  intro(kind: IntroKind) {
    const e = this.engine;
    const home = e.portrait ? this.portraitShots.home : this.shots.home;
    const nudged = (dPitch: number, dFov: number, dy: number, dz: number, dYaw = 0): Shot => ({
      pos: [home.pos[0] - 0.3, home.pos[1] + dy, home.pos[2] + dz],
      yaw: home.yaw + dYaw,
      pitch: home.pitch + dPitch,
      fov: home.fov + dFov,
    });
    this.timeline = null;
    this.lap.length = 0;
    if (kind !== 'full') {
      // already night, the tower already lit, the moon where it rests
      this.setState(MOODS.night, 1);
      this.mood = 'night';
      this.heavens.at('night');
      if (kind === 'none') return;
      e.setFade(1);
      void e.fadeTo(0, 1.2);
      e.cut(nudged(2.5, 4, 0.2, 0.6));
      e.moveTo(e.shotName, 3.2, easeOut);
      this.a = 0.25;
      const t = (this.timeline = new Timeline());
      t.at(0.9, () => e.hud.title(this.title, this.now.label));
      t.at(2.6, () => e.hud.nudge(4));
      return;
    }

    // The long way round: afternoon, with the moon not yet up. The hours are run through at one steady
    // rate from first to last (see heavens.ts): the stars come out already wheeling, the moon comes over
    // the horizon at a slant behind the tower and climbs to its place without hurrying or dawdling, and
    // only in the last couple of degrees does the sky ease back to its own pace.
    const N = MOODS.night;
    const day = MOODS.day;
    const dusk = MOODS.dusk;
    const SETTLES = 9.4;                               // seconds in: when the easing-in begins
    const RUN = EASE + HASTE * SETTLES;                // degrees the sky turns in the opening
    this.setState(day, 0);
    this.mood = 'night';
    this.heavens.at('night', RUN);
    this.fireLit = 0;
    this.lampsOn = 0;
    this.beaconOn = false;
    e.setFade(1);
    void e.fadeTo(0, 1.5);
    e.cut(nudged(4, 7, 0.6, 1.6, -3));
    e.moveTo(e.shotName, 10.5, easeOut);

    const t = (this.timeline = new Timeline());
    t.span(0, SETTLES, (k) => (this.heavens.turn = lerp(-RUN, -EASE, k)));
    t.at(SETTLES, () => this.heavens.arrive(0));
    t.at(1.9, () => this.blendTo(dusk, 3.9));
    t.span(3.7, 5.0, (k) => {
      // the fire catches
      if (this.fireLit === 0 && k > 0) this.whoomp();
      this.fireLit = Math.max(this.fireLit, k);
    });
    t.span(4.3, 6.6, (k) => (this.lampsOn = k * (this.lamps.length + 1)));
    t.at(5.6, () => this.blendTo(N, 4.6));
    t.at(7.6, () => (this.beaconOn = true));
    t.at(9.7, () => this.wake());
    t.at(10.4, () => e.hud.title(this.title, N.label));
    t.at(13.2, () => e.hud.nudge(4.5));
  }

  hurry() {
    if (this.timeline) this.timeline.speed = 6;
  }

  /** Put everything where it would be with `mood` up and the tower awake or not. */
  private setState(mood: Mood, awake: number) {
    this.from = this.to = this.now = this.base = mood;
    this.moodT = 1;
    this.scrollDone = -1;
    this.applyMood(mood);
    this.awake = this.a = awake;
    this.wakeT = awake ? 99 : 0;
    this.fireLit = 1;
    this.lampsOn = 99;
    this.beaconOn = true;
  }

  /* ---- options ---- */

  setMood(name: string, seconds = 5) {
    const next = MOODS[name];
    if (!next) return;
    this.mood = name;
    const over = this.engine.settings.motion ? seconds : 0;
    this.blendTo(next, over);
    // the sky turns on to that hour (never back), and is there when the light is
    this.heavens.go(name, over);
    this.onMood?.(name);
  }

  private blendTo(next: Mood, seconds: number) {
    this.from = this.base;
    this.to = next;
    this.moodDur = Math.max(seconds, 0.001);
    this.moodT = seconds > 0 ? 0 : 1;
    this.scrollDone = -1;
    if (seconds <= 0) this.base = next;
  }

  /** Let a day go by: the night passes, the day comes and goes, and the moon comes up again behind the
   *  tower. The sky goes once round, an hour of the level at a time, and ends where it rests. */
  turnDay() {
    if (this.lap.length) return;
    const audio = this.engine.audio;
    [0, 7, 14].forEach((s, i) => audio.chime(s, { at: i * 0.14, gain: 0.1 }));
    const from = MOOD_ORDER.indexOf(this.mood);
    // every hour after this one, round to night again
    for (let i = 1; i <= MOOD_ORDER.length; i++) {
      const name = MOOD_ORDER[(from + i) % MOOD_ORDER.length];
      this.lap.push(name);
      if (name === 'night') break;
    }
    this.nextHour();
  }

  /** The next hour of a day that is being let go by. */
  private nextHour() {
    const name = this.lap[0];
    if (!name) return;
    // (the moon's coming up is the thing to see: it is given the time the opening gives it)
    this.setMood(name, name === 'night' ? 6.5 : 5);
    this.engine.hud.toast(MOODS[name].label, 2.6);
  }

  /* ---- things you can do ---- */

  private whoomp() {
    const audio = this.engine.audio;
    audio.noise({ dur: 0.7, gain: 0.14, type: 'lowpass', f: [900, 180], attack: 0.04, send: 0.3 });
    for (let i = 0; i < 10; i++) this.ember(1.3);
  }

  stoke() {
    const audio = this.engine.audio;
    this.fireLit = 1;
    this.heat = Math.min(this.heat + 0.55, 2);
    for (let i = 0; i < 16; i++) this.ember(1.5);
    for (let i = 0; i < 2; i++) this.puff();
    audio.noise({ dur: 0.45, gain: 0.1, f: [500, 1700], q: 0.8, attack: 0.03, send: 0.2 });
    for (let i = 0; i < 4; i++) audio.noise({ dur: 0.02, gain: 0.16, f: 1500 + Math.random() * 3000, q: 3, at: 0.05 + Math.random() * 0.35 });
    this.signal();
  }

  private signal() {
    if (this.keeper.signal()) this.acknowledge();
  }

  /** The tower wakes: beam, aurora, the figure in the stars. */
  wake() {
    if (this.awake) return;
    this.awake = 1;
    this.wakeT = 0;
    this.pulse = 0.5;
    const audio = this.engine.audio;
    audio.tone({ f: [audio.hz(-24), audio.hz(-12)], dur: 2.4, type: 'sine', gain: 0.14, attack: 0.9, send: 0.9 });
    [0, 7, 14, 15, 19].forEach((s, i) => audio.chime(s, { at: 0.5 + i * 0.22, gain: 0.11, decay: 4 }));
  }

  sleep() {
    this.awake = 0;
  }

  /** Answer the keeper, from anywhere in the bay or in person. */
  acknowledge() {
    this.hail = 1;
    this.engine.people.towerAnswers();
    if (this.whole) return;
    // (the owl looks round at it too, if it has nothing else on its mind)
    const o = this.owl;
    const rel = Math.atan2(TOWER[0] - o.pos.x, TOWER[1] - o.pos.z) - o.facing;
    o.want = clamp(Math.round(Math.atan2(Math.sin(rel), Math.cos(rel)) / 0.3) * 0.3, -2.9, 2.9);
    o.hold = 5;
    this.closeRing();
  }

  hailTower() {
    this.signal();
    const audio = this.engine.audio;
    audio.tone({ f: [424, 459], dur: 0.254, type: 'triangle', gain: 0.077, attack: 0.061, lp: 781, send: 0.48 });
    audio.noise({ f: 2408, q: 3.51, dur: 0.331, gain: 0.073, attack: 0.061, send: 0.2 });
  }

  private reply() {
    this.hail = 1;
    const audio = this.engine.audio;
    const { pan, gain } = hearing(this.engine.camera, this.topPos, 3290);
    const hz = audio.hz(7);
    // A reed, just off its fifth. The breath gets back a little
    // after the light, with the same delay on every note.
    const at = 0.132;
    audio.tone({ f: [hz * 0.992, hz], dur: 0.323, type: 'triangle', gain: 0.179 * gain, attack: 0.04, lp: 876, pan, at, send: 0.753 });
    audio.tone({ f: hz * 1.505, dur: 0.244, type: 'sine', gain: 0.094 * gain, attack: 0.031, pan, at: at + 0.021, send: 0.841 });
    audio.tone({ f: [hz * 3.03, hz * 2.98], dur: 0.105, type: 'sine', gain: 0.04 * gain, attack: 0.01, pan, at, send: 0.7 });
    audio.noise({ f: hz * 3.998, q: 19, dur: 0.58, gain: 0.029 * gain, attack: 0.112, pan, at, send: 0.675 });
  }

  /** Through the telescope: the upper works of the tower, close. */
  look() {
    // stand just past the end of the tube, so the telescope itself is not in the way
    const d = this.tmp.set(TOWER[0] - SCOPE[0], 0, TOWER[1] - SCOPE[1]).normalize();
    const y = heightAt(SCOPE[0], SCOPE[1]) + 1.9;
    const shot: Shot = { pos: [SCOPE[0] + d.x * 1.6, y, SCOPE[1] + d.z * 1.6], look: [TOWER[0], TOWER_BASE + TOWER_H * 0.66, TOWER[1]], yaw: 0, pitch: 0, fov: 10.5 };
    this.engine.enterScope(shot);
    if (this.engine.exploring) this.engine.cut(shot);        // on foot there is no framed view to travel from
    // brass sliding in brass, and the click of the eyepiece
    const audio = this.engine.audio;
    audio.noise({ dur: 0.22, gain: 0.1, type: 'bandpass', f: [900, 2600], q: 2.2, attack: 0.05 });
    audio.tone({ f: [1150, 1500], dur: 0.05, type: 'triangle', gain: 0.1, at: 0.2 });
  }

  /** A star of the constellation, touched. */
  touchStar(i: number) {
    const notes = [7, 10, 14, 12, 19, 5];
    this.engine.audio.chime(notes[i % notes.length], { gain: 0.14, decay: 4 });
    this.starFlash[i] = 1;
  }

  hoot() {
    const audio = this.engine.audio;
    const o = this.owl;
    o.spin = TAU;
    for (const at of [0, 0.42]) audio.tone({ f: [at ? 370 : 392, at ? 322 : 349], dur: at ? 0.42 : 0.24, type: 'sine', gain: 0.16, at, attack: 0.04, vib: [5, 14], lp: 1100, pan: 0.3, send: 0.6 });
  }

  /* ---- construction ---- */

  private *buildLand() {
    const shared = this.engine.shared;
    const terrain = new Mesh(yield* terrainStrips(FIRE), psxMaterial(shared, { map: this.tex.ground, shade: this.shade, roadShade: true, vertexColors: true, texFade: [70, 300] }));
    terrain.frustumCulled = false;
    this.root.add(terrain);
    this.solid.add(terrain);

    yield;
    this.tide.trace(terrain.geometry);
    // Close to the water, let the land interrupt the reflected sky.
    // No second draw when on the hill or well outside the cove.
    this.reflection = new Reflection(this.engine, SEA, 292, 172, 24, (p, look) => {
      if (look.y > 0.83 || p.y > SEA + 41) return 0;
      const d = Math.min(Math.hypot(p.x - 73, p.z + 129), Math.hypot(p.x + 82, p.z + 309) * 1.55);
      return (1 - smooth(179, 242, d)) * (1 - smooth(18, 41, p.y - SEA));
    });
    this.waterMat = waterMaterial(shared, this.tex.waterNoise, {
      shore: { ...this.tide.uniforms, ...this.reflection.uniforms },
    });
    const sea = new Mesh(buildSea(), this.waterMat);
    sea.frustumCulled = false;
    // (drawn after everything else that is solid, and after the lid over the boat's hull, which is what
    // keeps it out of the boat: see buildBoat)
    sea.renderOrder = 2;
    this.root.add(sea);

    // Keep the hand-placed pines and the precise silhouette that
    // frames the fire. Out on the hill use the same forest renderer
    // as the pass, with the needles bare.
    yield;
    this.seaWall = yield* build(parts => new Breakwater(this.engine, this.root, this.tex, this.slate, this.solid, this.glows, this.interactables, parts));
    yield;
    this.crane = new Derrick(this.engine, this.seaWall.root, this.tex, this.solid, this.interactables);
    this.crane.offshore();
    yield;
    const trees = this.pines = plantPines().concat(this.seaWall.pines());
    trees.forEach((t, i) => {
      const near = i < FRAMING;
      if (!near) {
        const y = this.solid.surface(t.x, t.z);
        if (isFinite(y)) t.y = y - 0.37;
      }
      const radius = Math.max(0.241, t.h * t.w * (near ? 0.034 : 0.022));
      this.solid.circle(t.x, t.z, radius, t.y - 1, t.y + t.h * 0.53);
      this.shade.tree(t.x, t.z, t.h * t.w);
    });
    this.shade.press(-41.94, 45.8, 6.1, 9.56, 0.73, BAY_LINE.yaw);
    this.forest = new Forest(this.root, shared, this.tex, this.foliage, trees.slice(FRAMING));
    const barkMat = psxMaterial(shared, { map: this.tex.bark, vertexColors: true, wind: [0.2, 1.1, 1] });
    const crownMat = psxMaterial(shared, { map: this.tex.needles, vertexColors: true, cut: true, twoSided: true, wind: [0.2, 1.1, 1], texFade: [120, 420] });
    const pine = buildPine();
    const CAP = FRAMING;
    const nearTrunk = new InstancedMesh(pine.trunk, barkMat, CAP);
    const nearBoughs = new InstancedMesh(pine.boughs, psxMaterial(shared, { map: this.boughTex, vertexColors: true, cut: true, twoSided: true, wind: [0.2, 1.1, 1], texFade: [160, 460] }), CAP);
    const nearHeart = new InstancedMesh(pine.heart, crownMat, CAP);
    const m = new Matrix4();
    const q = new Quaternion();
    const up = new Vector3(0, 1, 0);
    const c = new Color();
    for (let i = 0; i < FRAMING; i++) {
      const t = trees[i];
      q.setFromAxisAngle(up, t.rot);
      m.compose(new Vector3(t.x, t.y, t.z), q, new Vector3(t.h * t.w, t.h, t.h * t.w));
      for (const mesh of [nearTrunk, nearBoughs, nearHeart]) mesh.setMatrixAt(i, m);
      nearBoughs.setColorAt(i, c.setRGB(...t.tint));
      nearHeart.setColorAt(i, c);
    }
    for (const pines of [nearTrunk, nearBoughs, nearHeart]) this.root.add(new Stand(pines));

    // rocks: along the cliff edge, tumbled at its foot, and standing in the sea
    const rock = new Builder();
    const r = rng(303);
    const stoneA: RGB = [0.8, 0.78, 0.8];
    const stoneB: RGB = [1.05, 1.03, 1.03];
    const boulder = (x: number, z: number, size: number, sink = 0.35, squash: [number, number, number] = [1, 0.7, 1]) => {
      const turn = r() * TAU;
      const seed = Math.floor(r() * 1e6);
      // (none lies in the road or in a path: its dice are thrown all the same, so the rest are where they were)
      if (Math.min(offWay(ROAD, x, z), offWay(ROPE_WAY, x, z), offWay(ROPE_WAY0, x, z)) < size * 1.25 + 1.3 || offWay(TOP_WAY, x, z) < size * 1.25 + 0.7) return;
      if (z > -4 && Math.min(offWay(UPPER_PATH, x, z), offWay(MOTOR_PATH, x, z)) < size + 1.33) return;
      this.boulders.push([x, z, size]);
      this.shade.press(x, z, size * 1.6, size * 1.71, 0.62);
      rock.reset().translate(x, heightAt(x, z) - size * sink, z).rotateY(turn);
      rock.blob(size, { seed, jitter: 0.28, detail: size > 2 ? 1 : 0, squash, color: stoneA, colorTop: stoneB, uvScale: 0.4 });
    };
    for (let i = 0; i < 26; i++) {
      const x = -22 + r() * 54;
      const z = brinkZ0(x) + 0.3 + r() * 1.4;
      if (Math.hypot(x, z) > 7 && Math.hypot(x - RADIO0[0], z - RADIO0[1]) > 1.6) {
        const size = 0.3 + r() * 0.75;
        // (not in the fire, and not where somebody sits)
        if (Math.hypot(x - FIRE[0], z - FIRE[1]) > 1.3 + size && Math.hypot(x - RADIO[0], z - RADIO[1]) > 1.3 + size) boulder(x, z, size);
        else {
          r();
          r();
        }
      }
    }
    for (let i = 0; i < 60; i++) {
      const x = -120 + r() * 200;
      boulder(x, brinkZ0(x) - 13 - r() * 22, 0.9 + r() * r() * 3.4, 0.3);
    }
    // sea stacks: crags built from a few leaning, tapering blocks
    for (const [x, z, h, w] of [[-150, -430, 34, 12], [182, -352, 44, 12], [206, -380, 24, 9], [-60, -700, 52, 16], [118, -905, 62, 18]] as const) {
      let y = SEA - 4;
      let rr = w;
      let [ox, oz] = [0, 0];
      const parts = 4;
      for (let i = 0; i < parts; i++) {
        const segH = ((h + 4) / parts) * (0.8 + r() * 0.4);
        const top = i === parts - 1 ? rr * 0.14 : rr * (0.6 + r() * 0.2);
        rock.reset().translate(x + ox, y, z + oz).rotateY(r() * TAU).rotateZ((r() - 0.5) * 0.14);
        // (several turns of the texture round it: from the camp it is too far off for the texture to show, and
        // from a boat alongside it should not be one smear)
        rock.prism(rr, top, segH, 5 + Math.floor(r() * 2), { color: [0.6, 0.58, 0.68], colorTop: [0.95, 0.92, 1], uRepeat: Math.max(2, Math.round((rr * 6.3) / 5)), vRepeat: Math.max(1, Math.round(segH / 5)), capTop: true });
        y += segH * 0.95;
        rr = top * 1.06;
        ox += (r() - 0.5) * w * 0.3;
        oz += (r() - 0.5) * w * 0.3;
      }
    }
    const rocks = new Mesh(rock.build(), psxMaterial(shared, { map: this.tex.rock, vertexColors: true, texFade: [150, 500] }));
    rocks.frustumCulled = false;
    this.root.add(rocks);
    this.solid.add(rocks);
    this.tide.trace(rocks.geometry);
    const isles = { shared, slate: this.slate, tex: this.tex, solid: this.solid, root: this.root, detail: this.isles };
    islet({ ...isles, at: ARCH, keep: false });
    islet({ ...isles, at: TOWER, keep: true });

    // grass tufts on the top, thickest near the edge
    const tuft = new Builder();
    for (let i = 0; i < 420; i++) {
      const a = r() * TAU;
      const d = 6 + r() * 24;
      const x = Math.sin(a) * d;
      const z = -Math.cos(a) * d * 0.8;
      if (z < brinkZ0(x) + 0.3 || Math.hypot(x - FIRE0[0], z - FIRE0[1]) < 2.2 || Math.hypot(x - RADIO0[0], z - RADIO0[1]) < 1) continue;
      const s = 0.3 + r() * 0.35;
      const k = 0.5 + r() * 0.4;
      tuft.reset().translate(x, heightAt(x, z) - 0.03, z).rotateY(r() * TAU);
      // (nothing grows in the fire, under the log, or up through the pickup)
      if (Math.hypot(x - FIRE[0], z - FIRE[1]) < 1.9 || Math.hypot(x - RADIO[0], z - RADIO[1]) < 1 || Math.hypot(x - PICKUP[0], z - PICKUP[1]) < 2.9) continue;
      // (nor where Will sits against the log, his feet toward the fire and his tail out beside him)
      if (Math.hypot(x - WILL[0], z - WILL[1]) < 1.7) continue;
      // (nor up through a boulder)
      if (this.boulders.some(([bx, bz, size]) => Math.hypot(x - bx, z - bz) < size * 1.25 + s * 0.6)) continue;
      // (nor in the path at the head of the stair)
      if (offWay(TOP_WAY, x, z) < 1 || offWay(UPPER_PATH, x, z) < 1.5 || offWay(MOTOR_PATH, x, z) < 1.9) continue;
      for (let j = 0; j < 2; j++) {
        tuft.rotateY(Math.PI / 2);
        tuft.quad([-s, 0, 0], [s, 0, 0], [s, s * 1.3, 0], [-s, s * 1.3, 0], [0, 0, 1, 1], [k, k, k * 0.9]);
      }
    }
    const tufts = new Mesh(tuft.build(), psxMaterial(shared, { map: this.tex.tuft, vertexColors: true, cut: true, twoSided: true, wind: [0.07, 2.2, 1], windUv: true }));
    tufts.frustumCulled = false;
    this.root.add(tufts);
  }

  private buildCamp() {
    const shared = this.engine.shared;
    const [fx, fz] = FIRE;
    const fy = this.firePos.y;
    const rock = new Builder();
    const wood = new Builder();
    const cloth = new Builder();
    const r = rng(404);

    // the fire: a ring of stones, a few logs laid low, and two soft flames
    for (let i = 0; i < 9; i++) {
      const a = (i / 9) * TAU + r() * 0.3;
      rock.reset().translate(fx + Math.cos(a) * 0.66, fy + 0.02, fz + Math.sin(a) * 0.66).rotateY(r() * TAU);
      rock.blob(0.16 + r() * 0.07, { seed: i + 40, jitter: 0.25, detail: 0, squash: [1, 0.75, 1], color: [0.7, 0.68, 0.74], colorTop: [1, 1, 1], uvScale: 1.5 });
    }
    for (let i = 0; i < 4; i++) {
      wood.reset().translate(fx, fy + 0.04, fz).rotateY((i / 4) * TAU + 0.4).translate(0.4, 0, 0).rotateZ(1.22);
      wood.prism(0.07, 0.055, 0.62, 5, { color: [0.42, 0.34, 0.32], colorTop: [0.8, 0.7, 0.65], uRepeat: 1, vRepeat: 2, capTop: true });
    }
    this.flameIds = [this.flames.add(fx, fy + 0.05, fz, 1.15, 1.55, 1), this.flames.add(fx + 0.12, fy + 0.05, fz + 0.1, 0.62, 1.0, 1)];
    this.fireGlow = this.glows.add(fx, fy + 0.6, fz, 2.4, EMBER);

    // somewhere to sit, or to sit against, and the radio left on it: a length of trunk with the stub of
    // a branch on it and its bark split along the top
    const logY = fy + LOG.r - 0.035;
    wood.reset().translate(RADIO[0], logY, RADIO[1]).rotateY(LOG.turn).rotateZ(Math.PI / 2).translate(0, -LOG.to, 0);
    wood.prism(LOG.r - 0.02, LOG.r, LOG.to - LOG.from, 8, { color: [0.6, 0.55, 0.52], colorTop: [0.8, 0.75, 0.7], uRepeat: 3, vRepeat: 3, capTop: true, capBottom: true });
    this.radio = new Radio(this.engine, this.root, this.glows, { x: RADIO[0] - 0.2, y: logY + LOG.r - 0.02, z: RADIO[1] - 0.17, yaw: -0.7, scale: 1.15 });

    // the tent, open toward the fire
    const [tx, tz] = [6.9, -11.7];
    const ty = heightAt(tx, tz);
    const face = Math.atan2(fx - tx, fz - tz);
    cloth.reset().translate(tx, ty, tz).rotateY(face);
    const [hw, hh, len] = [1.25, 1.5, 2.9];
    const lit: RGB = [1.05, 1, 0.95];
    const dim: RGB = [0.7, 0.66, 0.66];
    cloth.quad([hw, 0, 0], [hw, 0, -len], [0, hh, -len], [0, hh, 0], [0, 0, 2, 1], dim, dim, lit, lit);
    cloth.quad([-hw, 0, -len], [-hw, 0, 0], [0, hh, 0], [0, hh, -len], [0, 0, 2, 1], dim, dim, lit, lit);
    cloth.tri([hw, 0, -len], [-hw, 0, -len], [0, hh, -len], [0, 0], [1.6, 0], [0.8, 1], dim, dim, lit);
    cloth.tri([hw, 0, 0], [0.5, 0, 0], [0, hh, 0], [0, 0], [0.5, 0], [0.8, 1], dim, dim, lit);
    cloth.tri([-0.5, 0, 0], [-hw, 0, 0], [0, hh, 0], [1.1, 0], [1.6, 0], [0.8, 1], dim, dim, lit);
    wood.reset().translate(tx, ty, tz).rotateY(face).translate(0, 0, 0.02);
    wood.box(0.06, hh + 0.12, 0.06, [0.7, 0.65, 0.6]);

    // a telescope at the tip of the spur, trained on the tower
    const [sx, sz] = SCOPE;
    const sy = heightAt(sx, sz);
    const aim = Math.atan2(TOWER[0] - sx, -(TOWER[1] - sz));
    const scope = new Builder();
    buildTelescope(wood, scope, sx, sy, sz, aim, 0.2);

    // a lantern on a post at the head of the trail down
    const [lx, lz] = LANTERN;
    const ly = heightAt(lx, lz);
    wood.reset().translate(lx, ly, lz).box(0.12, 2.2, 0.12, [0.7, 0.65, 0.6]);
    wood.reset().translate(lx, ly + 2.05, lz).rotateY(0.6).translate(0.28, 0, 0).box(0.56, 0.08, 0.08, [0.7, 0.65, 0.6]);
    this.lanternGlow = this.glows.add(lx + 0.4, ly + 1.82, lz + 0.25, 0.75, [0, 0, 0]);
    // the lantern itself, hung from the arm: a ring to hang it by, a cap, four bars and a foot
    const iron: RGB = [0.3, 0.28, 0.3];
    const [hx, hy, hz] = [lx + 0.4, ly + 1.82, lz + 0.25];
    wood.reset().translate(hx, hy + 0.2, hz).box(0.02, 0.16, 0.02, iron);
    wood.reset().translate(hx, hy + 0.1, hz).rotateY(Math.PI / 4).prism(0.17, 0.03, 0.11, 4, { color: iron, colorTop: [0.46, 0.44, 0.46], capBottom: true });
    for (const [cx, cz] of [[-0.08, -0.08], [0.08, -0.08], [-0.08, 0.08], [0.08, 0.08]]) wood.reset().translate(hx + cx, hy - 0.14, hz + cz).box(0.022, 0.25, 0.022, iron);
    wood.reset().translate(hx, hy - 0.17, hz).box(0.2, 0.035, 0.2, iron);

    // a dead tree at the back of the spur, and who lives in it
    const [nx, nz] = SNAG;
    const ny = heightAt(nx, nz) - 0.2;
    const dead: RGB = [0.5, 0.47, 0.5];
    const deadTop: RGB = [0.78, 0.75, 0.8];
    // (it leans a little: LEAN is that lean, and the owl's perch is worked out from it)
    const LEAN = 0.05;
    const SNAG_H = 3.7;
    wood.reset().translate(nx, ny, nz).rotateZ(LEAN).prism(0.2, 0.13, SNAG_H, 5, { color: dead, colorTop: deadTop, uRepeat: 2, vRepeat: 5, capTop: true });
    // the top is where it snapped: a few splinters stand up round the back of the break
    for (const [a, h, lean] of [[2.2, 0.34, 0.16], [3.3, 0.22, 0.1], [4.3, 0.28, 0.2]] as const) {
      wood.reset().translate(nx, ny, nz).rotateZ(LEAN).translate(Math.cos(a) * 0.09, SNAG_H - 0.05, Math.sin(a) * 0.09).rotateY(-a).rotateZ(-lean).prism(0.035, 0.006, h, 3, { color: dead, colorTop: deadTop });
    }
    wood.reset().translate(nx, ny + 2.1, nz).rotateY(0.5).rotateZ(-1.0).prism(0.07, 0.02, 1.5, 4, { color: dead, colorTop: deadTop, vRepeat: 2 });
    wood.reset().translate(nx, ny + 2.8, nz).rotateY(2.9).rotateZ(-0.8).prism(0.06, 0.02, 1.1, 4, { color: dead, colorTop: deadTop, vRepeat: 2 });
    wood.reset().translate(nx, ny + 1.3, nz).rotateY(4.2).rotateZ(-1.15).prism(0.05, 0.015, 0.9, 4, { color: dead, colorTop: deadTop, vRepeat: 2 });
    this.buildOwl(nx - Math.sin(LEAN) * SNAG_H, ny + Math.cos(LEAN) * SNAG_H, nz);

    const add = (b: Builder, mat: ShaderMaterial, solid = true) => {
      if (!b.triangles) return;
      const mesh = new Mesh(b.build(), mat);
      mesh.frustumCulled = false;
      this.root.add(mesh);
      if (solid) this.solid.add(mesh);
    };
    add(rock, psxMaterial(shared, { map: this.tex.rock, vertexColors: true }));
    add(wood, psxMaterial(shared, { map: this.tex.wood, vertexColors: true }));
    add(cloth, psxMaterial(shared, { map: this.tex.canvas, vertexColors: true, twoSided: true }), false);      // you can walk into the tent
    add(scope, psxMaterial(shared, { map: this.tex.metal, vertexColors: true }), false);
  }

  /** An owl on the dead tree. Its head follows the pointer; it blinks. */
  private buildOwl(x: number, y: number, z: number) {
    const mat = psxMaterial(this.engine.shared, { map: this.tex.bark, vertexColors: true, tint: [1.25, 1.2, 1.3] });
    const facing = Math.atan2(-x, -z);                       // toward where you stand
    const body = new Builder();
    body.translate(x, y, z).rotateY(facing);
    body.prism(0.15, 0.2, 0.34, 6, { color: [0.75, 0.7, 0.7], colorTop: [1, 0.95, 0.95], uRepeat: 2, vRepeat: 1, capBottom: true, capTop: true });
    body.push().translate(0, 0.02, -0.14).rotateX(-2.5).prism(0.1, 0.03, 0.3, 4, { color: [0.6, 0.56, 0.58] }).pop();          // tail
    for (const side of [-1, 1]) body.push().translate(side * 0.055, -0.005, 0.1).rotateX(1.25).prism(0.03, 0.012, 0.09, 3, { color: [1.5, 1.15, 0.6] }).pop();   // feet, gripping the edge
    const bodyMesh = new Mesh(body.build(), mat);
    bodyMesh.frustumCulled = false;
    const head = new Builder();
    head.blob(0.2, { seed: 3, jitter: 0.06, detail: 0, squash: [1, 0.82, 0.9], color: [0.85, 0.8, 0.8], colorTop: [1.1, 1.05, 1.05], uvScale: 3 });
    for (const side of [-1, 1]) head.push().translate(side * 0.11, 0.1, 0).rotateZ(-side * 0.35).prism(0.045, 0, 0.14, 3, { color: [0.8, 0.75, 0.75] }).pop();     // ear tufts
    head.push().translate(0, -0.03, 0.17).rotateX(1.9).prism(0.03, 0, 0.07, 3, { color: [1.6, 1.2, 0.6] }).pop();                                            // beak
    const headMesh = new Mesh(head.build(), mat);
    headMesh.position.set(x, y + 0.45, z);
    headMesh.rotation.y = facing;
    headMesh.frustumCulled = false;
    this.root.add(bodyMesh, headMesh);
    const eyes = [this.glows.add(x, y, z, 0.05, [0, 0, 0]), this.glows.add(x, y, z, 0.05, [0, 0, 0])];
    this.owl = { head: headMesh, pos: new Vector3(x, y + 0.3, z), facing, yaw: 0, want: 0, spin: 0, blink: 2, hold: 0, eyes };
  }

  private buildValley() {
    const shared = this.engine.shared;
    const wood = new Builder();
    const lamp = scaleRGB(hex('#ffb060'), 1.3);
    const addLamp = (x: number, y: number, z: number, size: number, color: RGB) => this.lamps.push({ id: this.glows.add(x, y, z, size, [0, 0, 0]), color, order: this.lamps.length + 1 });
    // (each lamp is a lantern on the head of its post: a cage, a cap, and the light inside. `k` is its size: 1 on the
    // road; `turn` is the way it is turned, for a post that stands square to something that is not square to the map)
    const lantern = (x: number, y: number, z: number, k = 1, turn = 0) => {
      wood.reset().translate(x, y - 0.26 * k, z).rotateY(turn).box(0.34 * k, 0.05 * k, 0.34 * k, [0.34, 0.32, 0.34]);
      for (const [cx, cz] of [[-0.13, -0.13], [0.13, -0.13], [-0.13, 0.13], [0.13, 0.13]]) wood.reset().translate(x, y - 0.22 * k, z).rotateY(turn).translate(cx * k, 0, cz * k).box(0.035 * k, 0.42 * k, 0.035 * k, [0.3, 0.28, 0.3]);
      wood.reset().translate(x, y + 0.2 * k, z).rotateY(turn + Math.PI / 4).prism(0.3 * k, 0.04 * k, 0.2 * k, 4, { color: [0.34, 0.32, 0.34], colorTop: [0.5, 0.47, 0.48], capBottom: true });
    };
    const post = (x: number, z: number) => {
      const y = heightAt(x, z);
      wood.reset().translate(x, y, z).box(0.2, 2.86, 0.2, [0.6, 0.55, 0.5]);
      lantern(x, y + 3.1, z);
      addLamp(x, y + 3.1, z, 2.3, lamp);
    };
    // The ways about the valley, worn into the land (ways.ts): the road from the foot of the stair to
    // the pier, and a way along the foot of the cliff to the rope. And at the head of the stair, a few
    // yards of path toward the lantern.
    {
      clearWays();
      const ways = new Builder();
      const over = new Builder();
      const ground = (x: number, z: number) => {
        const g = this.solid.floor(x, z, heightAt(x, z) + 1.5);
        return g > -1e8 ? g : heightAt(x, z);
      };
      layWay(ways, rounded(UPPER_PATH, 0.72), { half: 0.707, ground, fire: FIRE, seed: 44, fadeIn: 1.5, wear: 0.96, gravel: true });
      layWay(over, rounded(MOTOR_PATH), { half: 0.934, ground, fire: FIRE, seed: 59, fadeIn: 0.6, fadeOut: 2.4, wear: 0.83, gravel: true });
      layWay(ways, ROAD, { half: 1.15, ground, fire: FIRE, seed: 1, fadeOut: 4 });
      layWay(ways, TOP_WAY, { half: 0.55, ground, fire: FIRE, seed: 3, fadeOut: 3 });
      // (The way to the rope leaves the road, and for its first few strides lies on it. It is laid over
      // the road and fades into it: two sheets in the one plane, as they were, flickered where they met.)
      layWay(over, ROPE_WAY, { half: 0.62, ground, fire: FIRE, seed: 2, fadeOut: 1 });
      // (drawn a hair nearer than they lie, and what lies on another a hair nearer again: see ways.ts)
      for (const [b, by] of [[ways, 1.5], [over, 2.5]] as const) {
        const mesh = new Mesh(b.build(), laid(psxMaterial(shared, { map: this.tex.ground, shade: this.shade, roadShade: true, vertexColors: true, twoSided: true, texFade: [70, 300] }), by));
        mesh.frustumCulled = false;
        this.root.add(mesh);
      }
    }
    // The road is lit from the foot of the stair: a lamp where the ways part, and on down it. (They come
    // on in the order they are made, so the first to light are these, nearest the cliff.)
    post(-12.9, -34.2);
    post(-16.6, -45.6);
    post(PATH[1][0] + 1.6, PATH[1][1]);
    PATH.slice(2, -1).forEach(([x, z]) => post(x + 1.6, z));
    // The trail ends where the pier leaves the shore, and the last of its lamps is the first of the pier's
    // three: each stands on the pier's own boards, hard against their eastern edge, in line with the piles
    // and square to them, on a block as if bolted down. (This one used to stand on the beach, as the road's
    // do, and came up through the boards; the other two stood a third of the way across them, and the one
    // at the end stood beyond the end, on nothing. It is made here, in its turn, because the lamps come on
    // in the order they are made.)
    const [px, pz] = PATH[PATH.length - 1];
    const heading = Math.atan2(0.6, -0.8);
    const LEN = 40;
    const end = new Vector3(Math.sin(heading), 0, Math.cos(heading));
    const pierLamp = (along: number, size: number) => {
      const [x, z] = [px + end.x * along - end.z * 1.58, pz + end.z * along + end.x * 1.58];
      wood.reset().translate(x, SEA + 1.5, z).rotateY(heading).box(0.36, 0.07, 0.36, [0.5, 0.46, 0.42]);
      wood.reset().translate(x, SEA + 1.5, z).rotateY(heading).box(0.2, 2.76, 0.2, [0.6, 0.55, 0.5]);
      lantern(x, SEA + 4.5, z, 1, heading);
      addLamp(x, SEA + 4.5, z, size, lamp);
    };
    pierLamp(0.75, 2.3);
    // and the way to the rope by two low lanterns on stakes, each at the side of it: one half way along, one where the rope's end lies
    for (const [x, z] of [[-8.9, -28.1], [-2.9, brinkZ(-1.5) - 16.1]] as const) {
      const y = heightAt(x, z);
      wood.reset().translate(x, y - 0.15, z).box(0.11, 1.2, 0.11, [0.6, 0.55, 0.5]);
      lantern(x, y + 1.19, z, 0.62);
      addLamp(x, y + 1.19, z, 1.25, lamp);
    }
    // a cabin by the shore with a light left on
    const [hx, hz] = [-5, -183];
    const hy = heightAt(hx, hz) - 0.3;
    cabinShell(wood);                              // four walls and a doorway: it can be gone into
    wood.reset().translate(hx, hy + 3.4, hz).rotateY(0.25 + Math.PI / 4).prism(5.6, 0, 2.6, 4, { color: [0.5, 0.45, 0.45], colorTop: [0.7, 0.65, 0.65], uRepeat: 4, vRepeat: 1 });
    // (the light left on is a candle end on the sill of its window: see update for how big its glow is drawn)
    const pane = candleAt();
    addLamp(pane.x, pane.y, pane.z, CANDLE_FAR, scaleRGB(hex('#ffc070'), 1.1));
    this.candle = { glow: this.lamps[this.lamps.length - 1].id, at: pane };
    // the pier, running out into the bay
    wood.reset().translate(px, SEA + 1.2, pz).rotateY(heading).translate(0, 0, LEN / 2);
    wood.box(3.6, 0.3, LEN, [0.8, 0.75, 0.7], [1, 0.95, 0.9], 0.3);
    for (let i = 0; i <= 5; i++) {
      for (const side of [-1.6, 1.6]) {
        wood.reset().translate(px, SEA - 2, pz).rotateY(heading).translate(side, 0, (i / 5) * LEN);
        wood.box(0.35, 4.2, 0.35, [0.55, 0.5, 0.45]);
      }
    }
    this.pierEnd = { x: px + end.x * LEN, z: pz + end.z * LEN, dx: end.x, dz: end.z };
    // (its other two lamps: half way out, and at the end, just short of the corner pile)
    pierLamp(LEN * 0.5, 1.7);
    pierLamp(LEN - 0.7, 1.7);
    const mesh = new Mesh(wood.build(), psxMaterial(shared, { map: this.tex.wood, vertexColors: true }));
    mesh.frustumCulled = false;
    this.root.add(mesh);
    this.solid.add(mesh);

    this.reflection.reflect([mesh]);
    this.buildBoat(heading, addLamp);
    this.reflection.follow(this.boat);
  }

  /** How high the sea stands at a place at this moment, as it is drawn. The swell is the water shader's:
   *  it is worked out at the corners of the sea's sheet and the sheet is flat between them (seaCorners). */
  private seaAt(x: number, z: number): number {
    const c = seaCorners(x, z, this.seaCell);
    const mat = this.waterMat;
    const eye = this.engine.camera.position;
    return SEA + swellAt(mat, c[0], c[1], eye) * c[2] + swellAt(mat, c[3], c[4], eye) * c[5] + swellAt(mat, c[6], c[7], eye) * c[8];
  }

  /** The boat tied up at the pier's end: a small open skiff with an outboard on her transom, somebody's,
   *  kept ready to go. `heading` is the way the pier runs (a turn about Y). Her own front is her +Z, and
   *  her starboard side her -X. */
  private buildBoat(heading: number, addLamp: (x: number, y: number, z: number, size: number, color: RGB) => void) {
    const shared = this.engine.shared;
    interface Station { z: number; wg: number; yg: number; wb: number; yb: number }
    // Her lines, as stations from the transom to the stem. At each: half her beam at the gunwale and how
    // high the gunwale is; half her beam at the turn of the bottom and how high the bottom is. She has
    // a little sheer, a square stern and a sharp bow, and is as long and as wide as the box she replaced.
    const ST: Station[] = [
      { z: -2.95, wg: 0.9, yg: 0.86, wb: 0.58, yb: 0.05 },
      { z: -1.4, wg: 1.2, yg: 0.82, wb: 0.8, yb: 0 },
      { z: 0.5, wg: 1.22, yg: 0.84, wb: 0.8, yb: 0 },
      { z: 1.9, wg: 0.9, yg: 0.93, wb: 0.5, yb: 0.06 },
      { z: 3.0, wg: 0.06, yg: 1.08, wb: 0.04, yb: 0.36 },
    ];
    /** her section at any place along her */
    const at = (z: number): Station => {
      let i = 0;
      while (i < ST.length - 2 && ST[i + 1].z < z) i++;
      const [a, b] = [ST[i], ST[i + 1]];
      const t = clamp((z - a.z) / (b.z - a.z));
      return { z, wg: lerp(a.wg, b.wg, t), yg: lerp(a.yg, b.yg, t), wb: lerp(a.wb, b.wb, t), yb: lerp(a.yb, b.yb, t) };
    };
    /** half the width of her inside at a height, at a place along her */
    const beam = (z: number, y: number) => {
      const st = at(z);
      return lerp(st.wb, st.wg, clamp((y - st.yb) / (st.yg - st.yb)));
    };
    /** a four-cornered piece wound to look toward `out`, its grain running from p to q; shaded from `c` along p-q to `c2` along e-r */
    const plank = (b: Builder, p: V3, q: V3, r: V3, e: V3, out: V3, c: RGB, c2: RGB = c, strakes = 1) => {
      const [ux, uy, uz] = [q[0] - p[0], q[1] - p[1], q[2] - p[2]];
      const [vx, vy, vz] = [e[0] - p[0], e[1] - p[1], e[2] - p[2]];
      const u0 = p[2] * 0.3;
      const u1 = u0 + Math.hypot(ux, uy, uz) * 0.3;
      b.reset();
      if ((uy * vz - uz * vy) * out[0] + (uz * vx - ux * vz) * out[1] + (ux * vy - uy * vx) * out[2] >= 0) b.quad(p, q, r, e, [u0, 0, u1, strakes], c, c, c2, c2);
      else b.quad(q, p, e, r, [u1, 0, u0, strakes], c, c, c2, c2);
    };
    /** a length of timber (or of anything) from one point to another */
    const spar = (b: Builder, p: V3, q: V3, w: number, d: number, c: RGB, c2: RGB = c) => {
      const [dx, dy, dz] = [q[0] - p[0], q[1] - p[1], q[2] - p[2]];
      const len = Math.hypot(dx, dy, dz);
      b.reset().translate(p[0], p[1], p[2]).rotateY(Math.atan2(dx, dz)).rotateX(Math.acos(dy / len)).box(w, len, d, c, c2, 1);
    };
    const WOOD: RGB = [0.62, 0.56, 0.5];
    const WOOD_HI: RGB = [1, 0.95, 0.9];
    // (her top strake is painted: a sea green that has seen some weather)
    const PAINT: RGB = [0.5, 0.92, 0.95];
    const PAINT_HI: RGB = [0.66, 1.2, 1.22];
    const IRON: RGB = [0.3, 0.3, 0.33];
    const ROPE: RGB = [0.95, 0.84, 0.62];
    const ROPE_HI: RGB = [1.15, 1.02, 0.78];
    const chine = (st: Station, side: number): V3 => [side * st.wb, st.yb, st.z];
    const rail = (st: Station, side: number): V3 => [side * st.wg, st.yg, st.z];
    const wale = (st: Station, side: number): V3 => [side * lerp(st.wb, st.wg, 0.62), lerp(st.yb, st.yg, 0.62), st.z];

    /* ---- the hull, her rail, and the lantern at her bow: what the camp's own view sees of her ---- */
    const hull = new Builder();
    for (let i = 0; i + 1 < ST.length; i++) {
      const [a, b] = [ST[i], ST[i + 1]];
      for (const side of [-1, 1]) {
        plank(hull, chine(a, side), chine(b, side), wale(b, side), wale(a, side), [side, 0, 0], WOOD, [0.86, 0.8, 0.74], 2);
        plank(hull, wale(a, side), wale(b, side), rail(b, side), rail(a, side), [side, 0, 0], PAINT, PAINT_HI, 1);
        spar(hull, [side * (a.wg + 0.01), a.yg, a.z], [side * (b.wg + 0.01), b.yg, b.z], 0.09, 0.05, [0.8, 0.74, 0.66], WOOD_HI);
      }
      plank(hull, chine(a, -1), chine(b, -1), chine(b, 1), chine(a, 1), [0, -1, 0], [0.5, 0.45, 0.4]);
    }
    // the transom, with a capping along its top; and the stem
    const [stern, stem] = [ST[0], ST[ST.length - 1]];
    plank(hull, chine(stern, 1), chine(stern, -1), rail(stern, -1), rail(stern, 1), [0, 0, -1], WOOD, WOOD_HI, 2);
    spar(hull, [-stern.wg - 0.05, stern.yg, stern.z], [stern.wg + 0.05, stern.yg, stern.z], 0.09, 0.05, [0.8, 0.74, 0.66], WOOD_HI);
    plank(hull, chine(stem, -1), chine(stem, 1), rail(stem, 1), rail(stem, -1), [0, 0, 1], WOOD, WOOD_HI);
    // a scrap of deck in her bows, and stepped through it a short staff with a crook at its head: her
    // lantern hangs from that at the height of the face of somebody stood in her
    const fore = at(2.1);
    plank(hull, [fore.wg - 0.02, fore.yg - 0.03, 2.1], [-fore.wg + 0.02, fore.yg - 0.03, 2.1], [-stem.wg, stem.yg - 0.03, stem.z], [stem.wg, stem.yg - 0.03, stem.z], [0, 1, 0], [0.74, 0.68, 0.6], WOOD_HI, 2);
    spar(hull, [-fore.wg + 0.02, fore.yg - 0.02, 2.1], [fore.wg - 0.02, fore.yg - 0.02, 2.1], 0.06, 0.07, WOOD, WOOD_HI);
    const [sx, sz] = [0, 2.48];
    hull.reset().translate(sx, 0.4, sz).box(0.07, 1.82, 0.07, [0.56, 0.5, 0.44], [0.8, 0.74, 0.66], 1);
    spar(hull, [sx, 2.17, sz + 0.04], [sx, 2.26, sz - 0.46], 0.045, 0.045, [0.66, 0.6, 0.54], [0.8, 0.74, 0.66]);
    spar(hull, [sx, 1.86, sz], [sx, 2.2, sz - 0.26], 0.03, 0.03, IRON);
    const lamp: V3 = [sx, 1.86, sz - 0.42];
    this.boatLampAt.set(lamp[0], lamp[1], lamp[2]);
    // (the lantern: a ring to hang by, a cap, four bars, a base, and the flame in the middle of it)
    hull.reset().translate(lamp[0], lamp[1] + 0.2, lamp[2]).box(0.02, 0.19, 0.02, IRON);
    hull.reset().translate(lamp[0], lamp[1] + 0.1, lamp[2]).rotateY(Math.PI / 4).prism(0.17, 0.03, 0.11, 4, { color: [0.34, 0.32, 0.34], colorTop: [0.5, 0.47, 0.48], capBottom: true });
    for (const [cx, cz] of [[-0.075, -0.075], [0.075, -0.075], [-0.075, 0.075], [0.075, 0.075]]) hull.reset().translate(lamp[0] + cx, lamp[1] - 0.13, lamp[2] + cz).box(0.02, 0.24, 0.02, [0.3, 0.28, 0.3]);
    hull.reset().translate(lamp[0], lamp[1] - 0.16, lamp[2]).box(0.2, 0.03, 0.2, [0.34, 0.32, 0.34]);
    hull.reset().translate(lamp[0], lamp[1] - 0.12, lamp[2]).box(0.09, 0.15, 0.09, [2.6, 1.9, 0.9]);
    // Her lantern lights her own boards. It goes where she goes, so the light is worked out once, here, in
    // her own space, and the level turns it up and down with the lamp and with the hour (see update).
    const glow = [{ pos: lamp, color: [1.5, 1.0, 0.52] as RGB, range: 7.5 }];
    hull.bake(glow);
    this.boatMat = psxMaterial(shared, { map: this.tex.wood, vertexColors: true, twoSided: true, baked: true });
    const boat = new Mesh(hull.build(), this.boatMat);
    // She lies alongside the end of the pier, on its west side, her bow to the open bay and her starboard
    // side to the piles: clear of the pier's edge by the thickness of a fender, and of nothing overhead.
    const [dx, dz] = [this.pierEnd.dx, this.pierEnd.dz];
    const off = 1.8 + 1.22 + 0.22;
    boat.position.set(this.pierEnd.x - dx * 1.1 + dz * off, SEA - 0.22, this.pierEnd.z - dz * 1.1 - dx * off);
    boat.rotation.y = heading + 0.05;
    boat.frustumCulled = false;
    this.boat = boat;
    this.root.add(boat);

    /* ---- what is in her: only there for somebody on foot, who looks down into her ---- */
    const boards = new Builder();
    const SOLE = 0.3;
    const sole = [-2.9, -1.4, 0.5, 1.9, 2.3];
    const DECK_A: RGB = [0.5, 0.46, 0.42];
    const DECK_B: RGB = [0.72, 0.68, 0.62];
    for (let i = 0; i + 1 < sole.length; i++) {
      const [za, zb] = [sole[i], sole[i + 1]];
      const [wa, wb] = [beam(za, SOLE) - 0.02, beam(zb, SOLE) - 0.02];
      plank(boards, [wa, SOLE, za], [wb, SOLE, zb], [-wb, SOLE, zb], [-wa, SOLE, za], [0, 1, 0], DECK_B, DECK_A, 1.6);
    }
    // her ribs, between the thwarts
    for (const z of [-2.45, -1.1, 0.25, 1.65]) {
      const st = at(z);
      for (const side of [-1, 1]) spar(boards, [side * (st.wb - 0.02), st.yb + 0.03, z], [side * (st.wg - 0.05), st.yg - 0.05, z], 0.05, 0.035, [0.5, 0.45, 0.4], [0.7, 0.64, 0.58]);
    }
    // three thwarts: the helmsman's in the stern, with a folded coat on it for a cushion, one amidships and one forward
    const THWARTS: [number, number][] = [[-1.95, 0.36], [-0.5, 0.3], [1.15, 0.3]];
    for (const [z, d] of THWARTS) boards.reset().translate(0, 0.5, z).box(beam(z, 0.53) * 2 - 0.02, 0.06, d, [0.7, 0.65, 0.6], [0.92, 0.87, 0.8], 0.5);
    boards.reset().translate(-0.3, 0.56, -1.95).box(0.42, 0.035, 0.32, [0.3, 0.36, 0.42], [0.4, 0.48, 0.54], 2);
    // a small outboard clamped to the transom, and a can of fuel for it under the helmsman's elbow
    boards.reset().translate(0, 0.46, -3.06).box(0.2, 0.4, 0.2, IRON, [0.4, 0.42, 0.46], 2);
    boards.reset().translate(0, 0.62, -3.3).box(0.3, 0.44, 0.36, [0.3, 0.32, 0.36], [0.44, 0.47, 0.52], 2);
    boards.reset().translate(0, -0.3, -3.42).box(0.08, 0.95, 0.1, [0.3, 0.32, 0.36]);
    // its tiller comes forward and to port, to the hand of whoever sits on that thwart, with a grip on the end of it
    boards.reset().translate(0, 0.96, -3.18).rotateY(0.25).rotateX(1.6).prism(0.03, 0.022, 0.86, 5, { color: [0.3, 0.3, 0.33], colorTop: [0.36, 0.36, 0.4] });
    boards.reset().translate(0, 0.96, -3.18).rotateY(0.25).rotateX(1.6).translate(0, 0.74, 0).prism(0.034, 0.034, 0.14, 5, { color: [0.16, 0.16, 0.18], capTop: true });
    boards.reset().translate(0.6, SOLE, -2.5).box(0.24, 0.3, 0.16, [1.0, 0.3, 0.2], [1.2, 0.4, 0.26], 2);
    // What makes her somebody's. A blanket folded on the middle thwart; a crate and a tin pail on the
    // boards; a coil of line in the bows; a pair of oars along the port side, for the day the motor
    // will not start; and two fenders over the side she lies to the pier by.
    boards.reset().translate(0.42, 0.56, -0.5).rotateY(0.08).box(0.52, 0.06, 0.27, [0.78, 0.3, 0.22], [0.98, 0.4, 0.28], 3);
    boards.reset().translate(0.44, 0.62, -0.5).rotateY(0.08).box(0.46, 0.05, 0.25, [0.9, 0.78, 0.56], [1.1, 0.98, 0.74], 3);
    boards.reset().translate(0.44, 0.67, -0.5).rotateY(0.08).box(0.47, 0.012, 0.07, [0.78, 0.3, 0.22]);
    const CRATE: [number, number, number, number, number, number] = [-0.42, 0.32, 0.5, 0.3, 0.4, 0.1];
    boards.reset().translate(CRATE[0], SOLE, CRATE[1]).rotateY(CRATE[5]).box(CRATE[2], CRATE[3], CRATE[4], [0.74, 0.66, 0.54], [1.0, 0.92, 0.78], 1.6);
    boards.reset().translate(CRATE[0], SOLE + CRATE[3], CRATE[1]).rotateY(CRATE[5]).box(CRATE[2] + 0.03, 0.025, CRATE[4] + 0.03, [0.6, 0.53, 0.44], [0.8, 0.72, 0.6], 1.6);
    // (The pail's bottom is a finger's breadth up inside it, as a pail's is. It was in the plane of the
    // boards the pail stands on, and the two flickered through each other.)
    boards.reset().translate(0.1, SOLE, 0.62).prism(0.11, 0.14, 0.24, 7, { color: [0.6, 0.64, 0.72], colorTop: [0.85, 0.9, 1.0] });
    boards.reset().translate(0.1, SOLE + 0.022, 0.62).prism(0.108, 0.108, 0.006, 7, { color: [0.3, 0.33, 0.4], colorTop: [0.44, 0.48, 0.56], capTop: true });
    for (let i = 0; i < 3; i++) boards.reset().translate(0.24, SOLE + i * 0.05, 1.72).rotateY(i * 0.5).prism(0.25 - i * 0.04, 0.25 - i * 0.04, 0.05, 7, { color: ROPE, colorTop: ROPE_HI, capTop: true });
    for (const x of [0.66, 0.78]) {
      boards.reset().translate(x, 0.585, -1.0).rotateX(Math.PI / 2).prism(0.022, 0.022, 2.3, 5, { color: [0.8, 0.72, 0.6], colorTop: [1.0, 0.92, 0.78] });
      boards.reset().translate(x, 0.575, 1.25).box(0.13, 0.02, 0.55, [0.8, 0.72, 0.6], [1.0, 0.92, 0.78], 2);
    }
    for (const z of [-0.75, 0.95]) {
      const st = at(z);
      boards.reset().translate(-st.wg - 0.1, st.yg - 0.42, z).prism(0.085, 0.085, 0.34, 6, { color: [0.95, 0.93, 0.85], colorTop: [1.2, 1.18, 1.08], capTop: true, capBottom: true });
      spar(boards, [-st.wg - 0.1, st.yg - 0.08, z], [-st.wg + 0.02, st.yg + 0.04, z], 0.02, 0.02, ROPE);
    }
    boards.bake(glow);
    this.boatBoards = new Mesh(boards.build(), boat.material);
    this.boatBoards.frustumCulled = false;
    boat.add(this.boatBoards);

    // A lid over her, at the gunwale, that draws nothing and is only written to the depth of the picture,
    // after everything in her and before the sea: the sea is then behind it wherever her inside shows,
    // however she is heeling and whatever the swell is doing, and is never seen in her.
    const lid = new Builder();
    for (let i = 0; i + 1 < ST.length; i++) {
      const [a, b] = [ST[i], ST[i + 1]];
      plank(lid, [a.wg, a.yg - 0.03, a.z], [b.wg, b.yg - 0.03, b.z], [-b.wg, b.yg - 0.03, b.z], [-a.wg, a.yg - 0.03, a.z], [0, 1, 0], WOOD);
    }
    const lidMat = psxMaterial(shared, { map: this.tex.wood, twoSided: true });
    lidMat.colorWrite = false;
    const lidMesh = new Mesh(lid.build(), lidMat);
    lidMesh.frustumCulled = false;
    lidMesh.renderOrder = 1;
    boat.add(lidMesh);

    // What of her can be stood on (deck.ts): her boards, her thwarts, the crate and the deck in her bows.
    // And her sides, which keep whoever is stood in her in (a jump clears them, and the deck in her bows
    // is above them) and keep a swimmer out: they are taken a little higher than they are drawn, so that
    // nobody stood on a thwart walks through the top of one, and a long way down, to stop a swimmer.
    const stand = new Builder();
    for (let i = 0; i + 1 < sole.length; i++) {
      const [za, zb] = [sole[i], sole[i + 1]];
      const [wa, wb] = [beam(za, SOLE) - 0.02, beam(zb, SOLE) - 0.02];
      plank(stand, [wa, SOLE, za], [wb, SOLE, zb], [-wb, SOLE, zb], [-wa, SOLE, za], [0, 1, 0], WOOD);
    }
    for (const [z, d] of THWARTS) stand.reset().translate(0, SOLE, z).box(beam(z, 0.53) * 2 - 0.02, 0.26, d);
    stand.reset().translate(CRATE[0], SOLE, CRATE[1]).rotateY(CRATE[5]).box(CRATE[2], CRATE[3], CRATE[4]);
    plank(stand, [fore.wg, fore.yg - 0.03, 2.1], [-fore.wg, fore.yg - 0.03, 2.1], [-stem.wg, stem.yg - 0.03, stem.z], [stem.wg, stem.yg - 0.03, stem.z], [0, 1, 0], WOOD);
    for (let i = 0; i + 1 < ST.length; i++) {
      const [a, b] = [ST[i], ST[i + 1]];
      for (const side of [-1, 1]) plank(stand, [side * a.wg, -0.9, a.z], [side * b.wg, -0.9, b.z], [side * b.wg, b.yg + 0.3, b.z], [side * a.wg, a.yg + 0.3, a.z], [side, 0, 0], WOOD);
    }
    plank(stand, [-stern.wg, -0.9, stern.z], [stern.wg, -0.9, stern.z], [stern.wg, stern.yg + 0.3, stern.z], [-stern.wg, stern.yg + 0.3, stern.z], [0, 0, -1], WOOD);
    const deck = new Deck(boat, stand.build(), 'wood');
    deck.solid.circle(sx, sz, 0.07, 0.4, 2.3);

    boat.updateMatrixWorld(true);
    const hung = this.boatLampAt.clone().applyMatrix4(boat.matrixWorld);
    addLamp(hung.x, hung.y, hung.z, 1.1, scaleRGB(hex('#ffd28a'), 0.8));
    const light = this.lamps[this.lamps.length - 1];
    this.boatLamp = light.id;
    this.boatLampOrder = light.order;
    // (The eye of whoever has the tiller: they sit on the stern thwart, to starboard, their hips 0.62 m
    // under this and their left hand on the tiller. Getting out leaves them stood on her boards, just
    // forward of that thwart, wherever she is and whether or not she has stopped.)
    this.boatV = new Vehicle(this.engine, {
      object: boat,
      kind: 'boat',
      label: 'Sail',
      half: [1.25, 2.95],
      forward: Math.PI,
      maxSpeed: 13,
      chase: [9, 3.6],
      seat: [-0.3, 1.2, -1.95],
      // (the grip on the end of her tiller, for their left hand)
      helm: { at: [0.21, 0.94, -2.34] },
      draft: 0.22,
      swell: (x, z) => this.seaAt(x, z),
      out: [0.1, SOLE + 0.01, -1.2],
    });
    this.boatV.deck = deck;
  }

  /** The ruined arch out in the bay: this world's gate. */
  private buildArch() {
    const shared = this.engine.shared;
    const stone = new Builder();
    const face = -Math.atan2(ARCH[0], -ARCH[1]);
    const base = SEA + 7;
    const cA: RGB = [0.7, 0.68, 0.76];
    const cB: RGB = [1, 0.98, 1.02];
    const at = () => stone.reset().translate(ARCH[0], base, ARCH[1]).rotateY(face);
    at().translate(-15, 0, 0).box(9, 46, 9, cA, cB, 0.06);
    at().translate(15, 0, 0).rotateZ(-0.02).box(9, 43, 9, cA, cB, 0.06);
    at().translate(1, 45, 0).rotateZ(0.045).box(48, 8, 10, cB, cB, 0.06);
    at().translate(33, 0, 4).rotateZ(0.06).box(7, 15, 7, cA, cB, 0.06);
    at().translate(-31, -2, -6).rotateZ(0.5).rotateY(0.4).box(8, 8, 15, cA, cB, 0.06);
    const arch = new Mesh(stone.build(), psxMaterial(shared, { map: this.tex.stone, vertexColors: true, texFade: [200, 700], fogScale: 0.75 }));
    arch.frustumCulled = false;
    this.root.add(arch);
    this.solid.add(arch);
    this.gate = new Gate(this.engine, this.root, this.glows, { x: ARCH[0], y: base, z: ARCH[1], width: 21, height: 44, yaw: face, noise: this.tex.fogNoise });
  }

  private buildTower() {
    const shared = this.engine.shared;
    const [tx, tz] = TOWER;
    const metal = new Builder();
    const cA: RGB = [0.8, 0.82, 0.9];
    const cB: RGB = [1.15, 1.15, 1.25];
    const at = () => metal.reset().translate(tx, TOWER_BASE, tz);
    const radiusAt = (t: number) => lerp(22, 8.5, t);
    // The shaft is the eight-sided column it always was, triangle for triangle, but that two doorways are
    // cut in its skin: one behind the door at its foot, one out onto the first gallery (see keep.ts).
    const holes = shaftHoles(keepLevels(this.solid));
    at();
    buildShaft(metal, cA, cB, holes, 'rest');
    for (const t of [0.3, 0.56, 0.8]) {
      const rr = collarR(t);
      at().translate(0, TOWER_H * t, 0);
      // (the lowest collar's top is that gallery; it and its underside are rings, so the shaft is open inside it)
      if (t === 0.3) buildCollar(metal, rr, rr * 0.85, 10, cA, cB, 16.25, 15.9);
      else metal.prism(rr, rr * 0.85, 10, 8, { color: cA, colorTop: cB, uRepeat: 8, vRepeat: 1, capTop: true, capBottom: true, twist: 0.5 });
    }
    for (let i = 0; i < 4; i++) at().rotateY((i / 4) * TAU + 0.4).translate(30, -6, 0).rotateZ(0.2).box(7, 96, 26, cA, cB, 0.05);
    at().translate(0, TOWER_H, 0).prism(2.4, 0.6, 66, 4, { color: cB, colorTop: cB });
    const mat = psxMaterial(shared, { map: this.tex.metal, vertexColors: true, emissive: scaleRGB(hex('#ffd9a0'), 1.1), texFade: [5000, 6000], fogScale: 0.55 });
    // What is solid is the tower with its doorways in it; what is drawn is the tower as it always was,
    // with the two triangles the doorways are in put last, so that they can be left out and the cut ones
    // drawn in their place for somebody at its foot (see keep.ts: from far off the cut ones take the haze wrongly).
    const cut = new Builder();
    cut.translate(tx, TOWER_BASE, tz);
    buildShaft(cut, cA, cB, holes, 'cut');
    this.towerCut = new Mesh(cut.build(), mat);
    this.towerCut.frustumCulled = false;
    this.towerCut.visible = false;
    this.root.add(this.towerCut);
    const body = new Mesh(metal.build());
    this.solid.add(body).add(this.towerCut);
    body.geometry.dispose();
    this.towerWhole = metal.triangles * 3;
    at();
    buildShaft(metal, cA, cB, holes, 'whole');
    const tower = new Mesh(metal.build(), mat);
    tower.frustumCulled = false;
    this.tower = tower;
    this.towerMat = mat;
    this.root.add(tower);

    // the ring: broken, tilted, still turning
    const ringB = new Builder();
    const SEG = 14;
    const R = 96;
    for (let i = 0; i < SEG; i++) {
      if (i === 3 || i === 4 || i === 9) continue;
      ringB.reset().rotateY((i / SEG) * TAU).translate(R, -5, 0).box(10, 10, 2 * R * Math.sin(Math.PI / SEG) * 1.03, cA, cB, 0.05);
    }
    const ringMesh = new Mesh(ringB.build(), mat);
    ringMesh.frustumCulled = false;
    // the missing pieces, made of light: they show while the tower holds its ring closed
    const mendB = new Builder();
    for (const i of [3, 4, 9]) mendB.reset().rotateY((i / SEG) * TAU).translate(R, -5, 0).box(10, 10, 2 * R * Math.sin(Math.PI / SEG) * 1.03, [1, 1, 1]);
    this.mendMat = psxMaterial(shared, { map: this.tex.white, lit: false, blend: 'add', twoSided: true, alpha: 0, tint: [0.7, 1.2, 1.35], fogScale: 0.3 });
    const mendMesh = new Mesh(mendB.build(), this.mendMat);
    mendMesh.frustumCulled = false;
    mendMesh.renderOrder = 13;
    ringMesh.add(mendMesh);
    const tilt = new Group();
    tilt.position.set(tx, TOWER_BASE + TOWER_H * 0.64, tz);
    tilt.rotation.set(0.3, 0, 0.17);
    tilt.add(ringMesh);
    this.ring = ringMesh;
    this.ringTilt = tilt;
    this.topPos.set(tx, TOWER_BASE + TOWER_H + 150, tz);
    this.root.add(tilt);
    for (const i of [0, 2, 6, 8, 11]) {
      const a = (i / SEG) * TAU;
      const local = new Vector3(Math.cos(a) * (R + 7), 0, -Math.sin(a) * (R + 7));
      this.ringGlows.push({ id: this.glows.add(0, 0, 0, 6, [0, 0, 0]), local });
    }
    // lights up the shaft, the beacon at the very top, and somebody's lantern
    const r = rng(808);
    for (let i = 0; i < 9; i++) {
      const t = 0.08 + (i / 9) * 0.86;
      const a = r() * TAU;
      const rr = radiusAt(t) + 2;
      this.shaftGlows.push({ id: this.glows.add(tx + Math.cos(a) * rr, TOWER_BASE + TOWER_H * t, tz + Math.sin(a) * rr, 4.5, [0, 0, 0]), ph: r() * 10 });
    }
    this.beaconGlow = this.glows.add(tx, TOWER_BASE + TOWER_H + 68, tz, 20, [0, 0, 0]);
    this.keeperGlow = this.glows.add(tx, TOWER_BASE, tz, 1.6, [0, 0, 0]);
    this.towerDir.set(tx, TOWER_BASE + TOWER_H * 0.62, tz).normalize();

    // the beam it throws when it is awake
    const beam = new Builder();
    for (let i = 0; i < 2; i++) {
      beam.reset().translate(tx, TOWER_BASE + TOWER_H + 60, tz).rotateY(i * (Math.PI / 2) + 0.2);
      beam.quad([-13, 0, 0], [13, 0, 0], [13, 3400, 0], [-13, 3400, 0], [0, 0, 1, 1], [1, 1, 1], [1, 1, 1], [0, 0, 0], [0, 0, 0]);
    }
    this.beamMat = psxMaterial(shared, { map: this.tex.white, lit: false, blend: 'add', twoSided: true, vertexColors: true, alpha: 0, tint: [3.2, 2.2, 1.5] });
    const beamMesh = new Mesh(beam.build(), this.beamMat);
    beamMesh.frustumCulled = false;
    beamMesh.renderOrder = 14;
    this.root.add(beamMesh);
  }

  private buildDeep() {
    // The whale. A long body of smooth panels, deep in the chest and tapering to a narrow stock, dark
    // above and pale beneath (paler higher up on the throat); a small hooked fin well back; a long pale
    // flipper either side; and a broad fluke with a notch in it. It lies along its own +Z, its middle at
    // the origin. (It was a lump of rock eighty metres long with two triangles for a tail.)
    const b = new Builder();
    const L = WHALE.len;
    const N = 12;
    const dark: RGB = [0.3, 0.34, 0.43];
    const pale: RGB = [0.88, 0.9, 0.92];
    const ring = (st: [number, number, number]) =>
      Array.from({ length: N + 1 }, (_, j) => {
        // (round it from the top of the back; it is a little deeper below its middle line than above, and flat on top of the head)
        const th = (j / N) * TAU;
        const [w, h] = [st[1] * L, st[2] * L];
        const y = Math.cos(th) * h * (Math.cos(th) < 0 ? 1.06 : st[0] < 0.3 ? 0.86 : 1);
        const down = 0.5 - 0.5 * Math.cos(th);
        const belly = st[0] < 0.4 ? smooth(0.22, 0.7, down) : smooth(0.44, 0.86, down);
        return { p: [Math.sin(th) * w, y, (0.5 - st[0]) * L] as V3, n: [Math.sin(th) / w, Math.cos(th) / h, 0] as V3, c: mixRGB(dark, pale, belly), u: j / N };
      });
    const rings = WHALE_BODY.map(ring);
    for (let i = 0; i + 1 < rings.length; i++) {
      const [a, c] = [rings[i], rings[i + 1]];
      const [v0, v1] = [WHALE_BODY[i][0], WHALE_BODY[i + 1][0]];
      for (let j = 0; j < N; j++) {
        b.tri(a[j].p, c[j].p, c[j + 1].p, [a[j].u, v0], [c[j].u, v1], [c[j + 1].u, v1], a[j].c, c[j].c, c[j + 1].c, [a[j].n, c[j].n, c[j + 1].n]);
        b.tri(a[j].p, c[j + 1].p, a[j + 1].p, [a[j].u, v0], [c[j + 1].u, v1], [a[j + 1].u, v0], a[j].c, c[j + 1].c, a[j + 1].c, [a[j].n, c[j + 1].n, a[j + 1].n]);
      }
    }
    // (closed at the jaw, and where the stock runs into the fluke)
    const [jaw, stock] = [rings[0], rings[rings.length - 1]];
    for (let j = 0; j < N; j++) {
      b.tri([0, -0.04, 0.505 * L], jaw[j].p, jaw[j + 1].p, [0.5, 0], [jaw[j].u, 0], [jaw[j + 1].u, 0], jaw[j].c, jaw[j].c, jaw[j + 1].c, [[0, 0, 1], jaw[j].n, jaw[j + 1].n]);
      b.tri([0, 0, -0.5 * L], stock[j + 1].p, stock[j].p, [0.5, 1], [stock[j + 1].u, 1], [stock[j].u, 1], dark, stock[j + 1].c, stock[j].c, [[0, 0, -1], stock[j + 1].n, stock[j].n]);
    }
    // the fin on its back, two thirds of the way along: small, and hooked
    const [f0, f1] = [(0.5 - 0.63) * L, (0.5 - 0.7) * L];
    b.tri([0, whaleBack(f0) - 0.08, f0], [0, whaleBack(f1) + 0.03 * L, f1 + 0.012 * L], [0, whaleBack(f1) - 0.08, f1], [0, 0], [1, 1], [1, 0], dark);
    for (const side of [-1, 1]) {
      // a flipper: long (a humpback's are a third of its length), pale, held out, back and a little down
      const root: V3 = [side * 0.088 * L, -0.045 * L, 0.2 * L];
      const along: V3 = [side * 0.62, -0.38, -0.69];
      const chord: V3 = [0, 0.3, 0.95];
      const at = (far: number, c: number): V3 => [root[0] + along[0] * far + chord[0] * c, root[1] + along[1] * far + chord[1] * c, root[2] + along[2] * far + chord[2] * c];
      const flip: RGB = [0.8, 0.83, 0.88];
      const parts: [number, number][] = [[-0.3, 0.75], [0.15 * L, 0.62], [0.27 * L, 0.16]];
      for (let i = 0; i + 1 < parts.length; i++) {
        const [[d0, c0], [d1, c1]] = [parts[i], parts[i + 1]];
        b.quad(at(d0, c0), at(d0, -c0), at(d1, -c1), at(d1, c1), [0, 0, 1, 1], i ? flip : mixRGB(dark, flip, 0.5), i ? flip : mixRGB(dark, flip, 0.5), flip, flip);
      }
      // half the fluke: its leading edge sweeps out and back to the tip, and its trailing edge comes in to the notch
      const fl = (x: number, z: number, y = 0): V3 => [side * x * L, y, -z * L];
      const [p0, p1, p2, p3, p4] = [fl(0, 0.463), fl(0.053, 0.487), fl(0.153, 0.543, -0.2), fl(0.08, 0.54, -0.08), fl(0, 0.517)];
      const edge: RGB = [0.42, 0.46, 0.55];
      b.tri(p0, p1, p4, [0, 0], [1, 0], [0, 1], dark, dark, edge);
      b.tri(p1, p3, p4, [1, 0], [1, 1], [0, 1], dark, edge, edge);
      b.tri(p1, p2, p3, [1, 0], [1, 1], [0, 1], dark, edge, edge);
    }
    this.whale = new Mesh(b.build(), psxMaterial(this.engine.shared, { map: this.tex.white, vertexColors: true, twoSided: true, fogScale: 0.7 }));
    // (it turns to its heading, and then tips about its own beam)
    this.whale.rotation.order = 'YXZ';
    this.whale.frustumCulled = false;
    this.whale.visible = false;
    this.root.add(this.whale);
    for (let i = 0; i < 6; i++) this.starGlows.push(this.glows.add(0, -1e4, 0, 60, [0, 0, 0]));
  }

  private updateDeep(dt: number, time: number, dark: number) {
    // the constellation's stars flare when touched
    const cam = this.engine.camera.position;
    this.sky.figure.forEach((d, i) => {
      const k = (this.starFlash[i] = Math.max(0, this.starFlash[i] - dt * 0.9));
      this.glows.setPos(this.starGlows[i], cam.x + d.x * 6000, cam.y + d.y * 6000, cam.z + d.z * 6000);
      this.glows.setColor(this.starGlows[i], 0.6 * k * k, 0.9 * k * k, 1.1 * k * k);
    });
    // The visitor from the deep. It comes up only in open water: deep, and with nothing standing in the sea
    // (land, a rock, an island, the pier, the raft) within its own length of anywhere it will be while it
    // is up. Places are tried until one is open; if none is, it does not come up this time.
    const w = this.whale;
    if (this.whaleT < 0) {
      this.whaleIn -= dt;
      if (this.whaleIn <= 0 && !this.timeline) {
        this.whaleIn = 80 + this.r() * 90;
        const beside = this.whaleNext;                                  // somebody is out on the water: come up beside them
        this.whaleNext = null;
        let open = false;
        for (let tries = 0; tries < (beside ? 4 : 14) && !open; tries++) {
          let turn = this.whaleYaw;
          // (beside them, or failing that further on the way they are going)
          if (beside) this.whalePos.set(beside.x + Math.sin(turn) * tries * 25, SEA, beside.z + Math.cos(turn) * tries * 25);
          else {
            const az = this.focusAz - 22 + this.r() * 34;
            dirFrom(az, 0, this.whalePos).multiplyScalar(300 + this.r() * 260).setY(SEA);
            turn = rad(az) + (this.r() < 0.5 ? 1.2 : -1.2);
          }
          open = [0, 0.34, 0.67, 1].every((far) => this.openSea(this.whalePos.x + Math.sin(turn) * far * WHALE.run, this.whalePos.z + Math.cos(turn) * far * WHALE.run, WHALE.len));
          w.rotation.y = turn;
        }
        if (!open) {
          this.whaleIn = 15;
          return;
        }
        this.whaleT = 0;
        this.whaleBlown = this.whaleSlapped = false;
        w.visible = true;
        const audio = this.engine.audio;
        audio.tone({ f: [audio.hz(-17), audio.hz(-22)], dur: 3.2, type: 'sine', gain: 0.1, attack: 0.9, vib: [3.5, 18], send: 1 });
        audio.tone({ f: [audio.hz(-10), audio.hz(-5)], dur: 2.2, type: 'sine', gain: 0.05, at: 2.6, attack: 0.7, vib: [4, 14], send: 1 });
      }
      return;
    }
    const k = (this.whaleT += dt) / WHALE.time;
    if (k >= 1) {
      this.whaleT = -1;
      w.visible = false;
      return;
    }
    // It rolls, as a whale does: the top of its head breaks the surface and it blows; its back comes over,
    // a long low arch that goes by from head to tail with the little fin on it; then its nose goes down,
    // the stock comes up and the fluke stands out of the water; and it slides under. The body is one stiff
    // piece: what is seen is the part of its back that is highest (`at`, which goes from head to tail),
    // held so far out of the water (`up`), while the whole of it tips forward (`pitch`).
    const L = WHALE.len;
    const pitch = -0.04 + 0.26 * smooth(0.2, 0.6, k) + 0.75 * smooth(0.55, 0.85, k);
    const at = lerp(0.17 * L, -0.49 * L, smooth(0.25, 0.62, k));
    const up = k < 0.6 ? lerp(-1.6, 0.9, smooth(0, 0.1, k)) : k < 0.8 ? lerp(0.9, 3.6, (k - 0.6) / 0.2) : lerp(3.6, -7, smooth(0.8, 1, k));
    const fwd = this.tmp.set(Math.sin(w.rotation.y), 0, Math.cos(w.rotation.y));
    w.position.copy(this.whalePos).addScaledVector(fwd, k * WHALE.run);
    w.position.y = SEA + up - whaleBack(at) * Math.cos(pitch) + at * Math.sin(pitch);
    w.rotation.x = pitch;
    if (dt <= 0) return;
    /** a place on its back, `z` metres forward of its middle, in the world */
    const onBack = (z: number, out: Vector3) => {
      const [y, f] = [whaleBack(z) * Math.cos(pitch) - z * Math.sin(pitch), whaleBack(z) * Math.sin(pitch) + z * Math.cos(pitch)];
      return out.set(w.position.x + fwd.x * f, w.position.y + y, w.position.z + fwd.z * f);
    };
    const mist: RGB = [0.75 * (0.4 + dark * 0.6), 0.85 * (0.4 + dark * 0.6), 0.95];
    const far = clamp(1.5 - w.position.distanceTo(this.engine.camera.position) / 380, 0.12, 1);
    // the blow: a bushy plume from the top of its head, and the sound of it
    if (k > 0.1 && k < 0.17) {
      const hole = onBack(0.33 * L, this.tmp2);
      if (!this.whaleBlown) {
        this.whaleBlown = true;
        this.engine.audio.noise({ dur: 1.3, gain: 0.2 * far, type: 'bandpass', f: [1500, 520], q: 0.7, attack: 0.07, send: 0.5 });
      }
      for (let i = 0; i < 3; i++) {
        if (this.r() > dt * 22) continue;
        const a = this.r() * TAU;
        const out = this.r() * 1.6;
        this.streaks.spawn({ x: hole.x, y: hole.y + 0.3, z: hole.z, vx: Math.cos(a) * out, vy: 7 + this.r() * 5, vz: Math.sin(a) * out, life: 1.4 + this.r() * 0.9, size: 1.5 + this.r() * 0.9, color: mist, fade: [0.2, 0.3, 0.4], gravity: 5 });
      }
    }
    // white water where its back parts the surface, and where the fluke goes under
    if ((k < 0.6 || k > 0.84) && this.r() < dt * 16) {
      const break_ = onBack(k > 0.84 ? -0.5 * L : at, this.tmp2);
      const a = this.r() * TAU;
      const rr = 1.5 + this.r() * 4;
      this.streaks.spawn({ x: break_.x + Math.cos(a) * rr, y: SEA + 0.3, z: break_.z + Math.sin(a) * rr, vx: Math.cos(a) * 1.5, vy: 2 + this.r() * 3, vz: Math.sin(a) * 1.5, life: 1 + this.r() * 0.8, size: 1.1, color: mist, fade: [0.2, 0.3, 0.4], gravity: 7 });
    }
    // (the fluke going under: one soft slap of water)
    if (k > 0.86 && !this.whaleSlapped) {
      this.whaleSlapped = true;
      this.engine.audio.noise({ dur: 0.7, gain: 0.14 * far, type: 'lowpass', f: [1100, 320], attack: 0.03, send: 0.4 });
    }
    void time;
  }

  /** Whether the sea is open round a spot: deep there, and nothing standing in it or over it (land, rock,
   *  an island, the pier, the raft, the boardwalk) for `clear` metres in any direction. */
  private openSea(x: number, z: number, clear: number): boolean {
    for (let r = 0; r <= clear; r += 6) {
      const n = r ? Math.ceil((TAU * r) / 6) : 1;
      for (let i = 0; i < n; i++) {
        const a = (i / n) * TAU;
        if (this.solid.surface(x + Math.sin(a) * r, z + Math.cos(a) * r, 1e9) > SEA - 5.5) return false;
      }
    }
    return true;
  }

  private buildBirds() {
    const r = rng(606);
    const N = 9;
    const pos = new Float32Array(N * 18);
    const g = new BufferGeometry();
    g.setAttribute('position', new BufferAttribute(pos, 3).setUsage(DynamicDrawUsage));
    const mesh = new Mesh(g, psxMaterial(this.engine.shared, { map: this.tex.white, lit: false, twoSided: true, tint: [0.07, 0.07, 0.11] }));
    mesh.frustumCulled = false;
    this.root.add(mesh);
    this.birds = { mesh, pos, list: Array.from({ length: N }, () => ({ r: 36 + r() * 60, h: SEA + 26 + r() * 30, ph: r() * TAU, sp: 0.16 + r() * 0.1, flap: 5 + r() * 3 })) };
  }

  /** The stars that are under the horizon while the sky stands at rest. The engine's sky has stars over
   *  the half of it that is up, which is all a sky that barely moves needs; this one goes right round,
   *  so it has the other half as well. They are scattered by the same rule and ride with the same field. */
  private buildUnderStars() {
    const r = rng(1811);
    const dirs: number[] = [];
    const attr: number[] = [];
    const star = (x: number, y: number, z: number, size: number, bright: number) => {
      dirs.push(x, y, z);
      attr.push(size, r() * 6.283, bright);
    };
    for (let i = 0; i < 1060; i++) {
      const y = -0.02 - r() * 0.98;
      const a = r() * TAU;
      const h = Math.sqrt(Math.max(0, 1 - y * y));
      const b = Math.pow(r(), 2.4);
      star(Math.cos(a) * h, y, Math.sin(a) * h, b > 0.72 ? 2 : 1, 0.3 + b * 0.8);
    }
    // the band across the sky goes on round underneath
    const axis = new Vector3(0.55, 0.45, 0.7).normalize();
    const u = new Vector3().crossVectors(axis, new Vector3(0, 1, 0)).normalize();
    const v = new Vector3().crossVectors(axis, u);
    const d = new Vector3();
    for (let i = 0; i < 900; i++) {
      const a = r() * TAU;
      const off = (r() + r() + r() - 1.5) * 0.14;
      d.copy(u).multiplyScalar(Math.cos(a)).addScaledVector(v, Math.sin(a)).addScaledVector(axis, off).normalize();
      if (d.y <= 0) star(d.x, d.y, d.z, 1, 0.16 + r() * 0.3);
    }
    const g = new BufferGeometry();
    g.setAttribute('position', new Float32BufferAttribute(dirs, 3));
    g.setAttribute('aStar', new Float32BufferAttribute(attr, 3));
    this.underStars = starMaterial(this.engine.shared);
    this.underPoints = new Points(g, this.underStars);
    this.underPoints.frustumCulled = false;
    this.underPoints.renderOrder = -90;
    this.underPoints.visible = false;
    this.sky.celestial.add(this.underPoints);
  }

  /* ---- particles ---- */

  private ember(kick = 1) {
    const r = this.r;
    const a = r() * TAU;
    const d = r() * 0.3;
    this.embers.spawn({
      x: this.firePos.x + Math.cos(a) * d,
      y: this.firePos.y + 0.3 + r() * 0.5,
      z: this.firePos.z + Math.sin(a) * d,
      vx: (r() - 0.5) * 0.5 * kick,
      vy: (0.5 + r() * 1.0) * kick,
      vz: (r() - 0.5) * 0.5 * kick,
      life: 1.4 + r() * 2.4,
      size: 0.03 + r() * 0.03,
      color: [1.25, 0.85, 0.4],
      fade: [0.8, 0.2, 0.05],
      gravity: -0.22,
      drag: 0.5,
      wander: 1.3,
    });
  }

  private puff() {
    const r = this.r;
    this.smoke.spawn({
      x: this.firePos.x + (r() - 0.5) * 0.3,
      y: this.firePos.y + 1.0,
      z: this.firePos.z + (r() - 0.5) * 0.3,
      vx: 0.25 + r() * 0.2,
      vy: 0.6 + r() * 0.35,
      vz: 0.1,
      life: 3.5 + r() * 2.5,
      size: 0.45,
      grow: 4.5,
      color: [0.3, 0.2, 0.16],
      fade: [0.12, 0.12, 0.17],
      alpha: 0.2,
      drag: 0.12,
      wander: 0.25,
    });
  }

  private firefly() {
    const r = this.r;
    const left = r() < 0.55;
    const x = left ? -17 + r() * 14 : 5 + r() * 14;
    const z = left ? -13 + r() * 11 : -16 + r() * 10;
    this.motes.spawn({
      x,
      y: heightAt(x, Math.max(z, brinkZ(x))) + 0.4 + r() * 2.2,
      z,
      vx: (r() - 0.5) * 0.3,
      vy: (r() - 0.5) * 0.1,
      vz: (r() - 0.5) * 0.3,
      life: 3 + r() * 5,
      size: 0.045,
      color: [0.75, 1, 0.42],
      fade: [0.75, 1, 0.42],
      wander: 0.5,
      drag: 0.6,
    });
  }

  /** Shooting stars. They all fall the same way, left to right, as a real
   *  shower does: out of one quarter of the sky. */
  private updateMeteors(dt: number, rate: number) {
    const r = this.r;
    const cam = this.engine.camera.position;
    this.meteorIn -= dt * rate;
    if (!this.meteor && this.meteorIn <= 0) {
      this.meteorIn = 6 + r() * 11;
      const p = dirFrom(this.focusAz - 46 + r() * 70, 15 + r() * 17).multiplyScalar(3000).add(cam);
      // "right" for someone facing the tower
      const right = this.tmp.set(Math.cos(rad(this.focusAz)), 0, Math.sin(rad(this.focusAz)));
      const speed = 800 + r() * 500;
      const v = new Vector3().copy(right).multiplyScalar(speed);
      v.y = -speed * (0.3 + r() * 0.2);
      this.meteor = { p, v, life: 0.45 + r() * 0.5 };
    }
    const m = this.meteor;
    if (!m) return;
    for (let i = 0; i < 3; i++) {
      m.p.addScaledVector(m.v, dt / 3);
      this.streaks.spawn({ x: m.p.x, y: m.p.y, z: m.p.z, life: 0.32, size: 0.5, color: [1, 1, 1], fade: [0.1, 0.25, 0.6] });
    }
    m.life -= dt;
    if (m.life <= 0) this.meteor = null;
  }

  /* ---- per frame ---- */

  /** Sounds the place makes by itself: the fire spits, the owl calls now and then, and wind goes
   *  through the pines. How loud each is depends on how far off the listener is. */
  private ambient(dt: number, lit: number, dark: number) {
    const audio = this.engine.audio;
    if (!audio.running) return;
    const r = this.r;
    const cam = this.engine.camera.position;
    const facing = this.engine.camera.getWorldDirection(this.tmp2);
    const yaw = Math.atan2(facing.x, -facing.z);
    // how loud, and how far to one side, something at a spot is from where the listener stands
    const hear = (x: number, y: number, z: number, reach: number): [number, number] => {
      const dx = x - cam.x;
      const dz = z - cam.z;
      const d = Math.hypot(dx, y - cam.y, dz);
      return [clamp(1 - d / reach) ** 1.5, clamp((dx * Math.cos(yaw) + dz * Math.sin(yaw)) / Math.max(d, 4), -0.8, 0.8)];
    };
    this.tide.surf(dt, this.engine.camera, audio);
    // a knot in the wood goes: a sharp crack, and sparks
    if (lit > 0.5 && (this.popIn -= dt) < 0) {
      this.popIn = 2.5 + r() * 7;
      const [k, pan] = hear(this.firePos.x, this.firePos.y, this.firePos.z, 60);
      if (k > 0.02) {
        audio.noise({ dur: 0.03, gain: 0.26 * k, f: 1700 + r() * 2400, q: 2.4, pan, send: 0.12 });
        audio.noise({ dur: 0.09, gain: 0.1 * k, type: 'lowpass', f: [900, 300], at: 0.02, pan });
        if (r() < 0.4) audio.noise({ dur: 0.02, gain: 0.18 * k, f: 2400 + r() * 2000, q: 3, at: 0.12 + r() * 0.2, pan });
        for (let i = 0; i < 5; i++) this.ember(1.6);
      }
    }
    // the owl, to nobody in particular
    if (dark > 0.5 && !this.timeline && (this.owlIdle -= dt) < 0) {
      this.owlIdle = 28 + r() * 46;
      const [k, pan] = hear(this.owl.pos.x, this.owl.pos.y, this.owl.pos.z, 140);
      if (k > 0.02 && this.owlHoot <= 14) {
        for (const at of [0, 0.42, 0.95]) audio.tone({ f: [at ? 360 : 384, at ? 318 : 344], dur: at === 0.42 ? 0.2 : 0.44, type: 'sine', gain: 0.13 * k, at, attack: 0.05, vib: [5, 12], lp: 1000, pan, send: 0.8 });
        this.owl.want = 0;
        this.owl.hold = 2.5;
      }
    }
    // wind in the pines: a long breath through whichever stand nearest
    if ((this.windIn -= dt) < 0) {
      this.windIn = 6 + r() * 9;
      let best = 1e9;
      let bx = 0;
      let bz = 0;
      for (const t of this.pines) {
        const d = Math.hypot(t.x - cam.x, t.z - cam.z, t.y + t.h * 0.5 - cam.y);
        if (d < best) [best, bx, bz] = [d, t.x, t.z];
      }
      const k = clamp(1.25 - best / 36);
      if (k > 0.03) {
        const pan = clamp(((bx - cam.x) * Math.cos(yaw) + (bz - cam.z) * Math.sin(yaw)) / Math.max(best, 6), -0.7, 0.7);
        const f = 620 + r() * 260;
        audio.noise({ dur: 2.6 + r() * 1.4, gain: 0.085 * k, type: 'bandpass', f: [f, f * 1.5], q: 0.6, attack: 1.1, pan, send: 0.3 });
        audio.noise({ dur: 2.2, gain: 0.035 * k, type: 'highpass', f: 3800, attack: 1.3, at: 0.3, pan });
      }
    }
  }

  glimpse(eye: Vector3) {
    this.forest.update(eye);
    this.heavens.pose(0);
    const hv = this.heavens;
    this.sky.setMoon(hv.moonAz, hv.moonEl, MOON_SIZE, MOODS.night.moonTint, hv.light);
    this.sky.setAurora(this.now.aurora);
    this.glows.commit();
  }

  private applyMood(m: Mood) {
    applyAtmos(this.engine.shared, m);
    this.sky.setStars(m.stars);
    this.underStars.uniforms.uStars.value = m.stars;
    this.sky.setClouds(m.cloudLit, m.cloudShade, m.clouds);
    const wu = this.waterMat.uniforms;
    (wu.uWaterDeep.value as Vector3).set(m.waterDeep[0], m.waterDeep[1], m.waterDeep[2]);
    (wu.uWaterTint.value as Vector3).set(m.waterTint[0], m.waterTint[1], m.waterTint[2]);
    (wu.uGlitCol.value as Vector3).set(m.glitter[0], m.glitter[1], m.glitter[2]);
    this.mistLayer.tint.set(...m.mistTint);
  }

  update(dt: number, time: number) {
    underCar(this.engine.shared, this.pickup.group, 0.88, 2.2);
    const u = this.engine.shared;
    const r = this.r;
    const still = !this.engine.settings.motion;

    if (this.timeline) {
      this.timeline.update(dt);
      if (this.timeline.done) this.timeline = null;
    }
    let turned = false;
    if (this.moodT < 1) {
      this.moodT = Math.min(1, this.moodT + dt / this.moodDur);
      this.base = blend(this.from, this.to, smooth(0, 1, this.moodT));
      turned = true;
      // a day being let go by: on to its next hour
      if (this.moodT >= 1 && this.lap.length) {
        this.lap.shift();
        this.nextHour();
      }
    }
    // the page's scroll turns the hour on toward the next one: not while the opening is playing, and
    // gently once it is over rather than all at once
    this.scrollGate = this.timeline ? 0 : Math.min(1, this.scrollGate + dt / 2.5);
    const sk = this.scrollK * smooth(0, 1, this.scrollGate);
    if (turned || sk !== this.scrollDone) {
      this.scrollDone = sk;
      const next = MOODS[MOOD_ORDER[(MOOD_ORDER.indexOf(this.mood) + 1) % MOOD_ORDER.length]];
      this.now = sk > 0.001 ? blend(this.base, next, sk) : this.base;
      this.applyMood(this.now);
    }
    const m = this.now;
    // The sky, turned to the hour: the moon and the stars go round together. Scrolling the page turns it
    // on toward the next hour, as it does the light.
    const hv = this.heavens;
    const ahead = sk * onward(HOURS[this.mood], HOURS[MOOD_ORDER[(MOOD_ORDER.indexOf(this.mood) + 1) % MOOD_ORDER.length]]);
    hv.update(dt);
    hv.pose(ahead);
    // (it is the same bright moon at every hour it is up: it comes up white into the last of the ember light)
    this.sky.setMoon(hv.moonAz, hv.moonEl, MOON_SIZE, MOODS.night.moonTint, hv.light);
    // how much night there is for the tower's light to show against
    const dark = smooth(0.08, 0.6, m.stars);

    // the tower, asleep or awake
    this.a = still ? this.awake : this.a + (this.awake - this.a) * (1 - Math.exp(-dt * 0.8));
    if (this.awake) this.wakeT += dt;
    else this.wakeT = 0;
    this.pulse = Math.max(0, this.pulse - dt / 5);
    const beat = this.pulse > 0 ? (0.5 - 0.5 * Math.cos((1 - this.pulse) * TAU * 3)) * Math.min(1, this.pulse * 3) : 0;
    const a = this.a * (0.9 + 0.1 * Math.sin(time * 0.23)) + beat * 0.5;

    // fire: slow, low and warm
    this.heat += (1 - this.heat) * (1 - Math.exp(-dt * 0.5));
    const lit = this.fireLit;
    const flick = 0.9 + 0.2 * (noise2(time * 2.2, 1.3, 7) - 0.5);
    const power = lit * flick * (0.82 + this.heat * 0.3);
    pointLight(u, 0, this.firePos.x, this.firePos.y + 0.75, this.firePos.z, 15 + this.heat * 2, 1.5 * power, 0.72 * power, 0.3 * power);
    this.glows.setColor(this.fireGlow, EMBER[0] * 0.5 * power, EMBER[1] * 0.46 * power, EMBER[2] * 0.4 * power);
    this.glows.setSize(this.fireGlow, 2.1 + power * 0.5);
    this.flames.setPower(this.flameIds[0], lit * (0.78 + (this.heat - 1) * 0.36));
    this.flames.setPower(this.flameIds[1], lit * (0.86 + (this.heat - 1) * 0.3));
    if (dt > 0) {
      if (r() < dt * 4.5 * this.heat * lit) this.ember();
      if (r() < dt * 1.6 * lit) this.puff();
      if (this.motes.alive < 26 && r() < dt * 6 * dark) this.firefly();
      this.ambient(dt, lit, dark);
    }

    // lamps: they come on one after another, nearest first
    const lampK = (order: number) => clamp(this.lampsOn - order);
    for (const l of this.lamps) {
      const k = lampK(l.order);
      this.glows.setColor(l.id, l.color[0] * k, l.color[1] * k, l.color[2] * k);
    }
    // The candle in the cabin's window is a glow to be seen from across the valley, and from the camp it is
    // drawn as big as it ever was. From beside it that would be a ball of light bigger than the window, cut
    // off where it passes into the wall: so it shrinks as it is come up to, down to the size of a candle's.
    this.glows.setSize(this.candle.glow, clamp(this.candle.at.distanceTo(this.engine.camera.position) * 0.035, 0.14, CANDLE_FAR));
    const lf = (0.9 + 0.1 * noise2(time * 4, 9.1, 3)) * lampK(0) * this.extra.lantern;
    pointLight(u, 1, LANTERN[0] + 0.4, heightAt(LANTERN[0], LANTERN[1]) + 1.8, LANTERN[1] + 0.25, 8, 1.0 * lf, 0.62 * lf, 0.3 * lf);
    this.glows.setColor(this.lanternGlow, 0.9 * lf, 0.64 * lf, 0.36 * lf);

    // The keeper's white light answers over the normal amber one.
    if (this.keeper.tick(dt)) this.reply();
    const on = this.beaconOn && this.keeper.lamp;
    this.beacon += ((on ? 1 : 0) - this.beacon) * (1 - Math.exp(-dt * 14));
    this.hail = Math.max(0, this.hail - dt * 3.12);
    const bk = this.beacon * (1 + a * 0.9) + a * 0.55;
    const white = smooth(0, 0.73, this.hail);
    this.glows.setColor(this.beaconGlow, 1.5 * bk + white * 2.6, 0.55 * bk + white * 3.25, 0.22 * bk + white * 4.3);
    this.glows.setSize(this.beaconGlow, 15 + 14 * a + 38 * white);
    const shaft = this.beaconOn ? 1 : 0.25;
    for (const g of this.shaftGlows) {
      const k = (0.55 + 0.45 * Math.sin(time * 0.7 + g.ph)) * (0.5 + a * 1.4) * shaft;
      this.glows.setColor(g.id, 1.0 * k, 0.82 * k, 0.55 * k);
    }
    // while the tower holds its ring closed the ring is whole: it levels out and runs true
    if (this.whole && (this.held -= dt) <= 0) {
      // ...and then it lets go
      this.whole = 0;
      const audio = this.engine.audio;
      audio.tone({ f: [audio.hz(-12), audio.hz(-24)], dur: 2.6, type: 'sine', gain: 0.1, attack: 0.6, send: 1 });
    }
    this.mend = still ? this.whole : this.mend + (this.whole - this.mend) * (1 - Math.exp(-dt * 0.5));
    this.runesT = Math.max(0, this.runesT - dt);
    this.mendMat.uniforms.uAlpha.value = this.mend * (0.75 + 0.25 * Math.sin(time * 1.7));
    this.ringTilt.rotation.set(lerp(0.3, 0.22, this.mend), 0, lerp(0.17, 0.09, this.mend));
    (this.beamMat.uniforms.uTint.value as Vector3).set(lerp(3.2, 3.5, this.mend), lerp(2.2, 3.1, this.mend), lerp(1.5, 2.6, this.mend));
    const spin = dt * (0.06 + a * 0.2 + beat * 0.5 + this.mend * 0.12);
    this.ring.rotation.y += spin;
    // (The ring is closed only for somebody who has called on the tower. It used to keep a count of its
    // own turns as well, and close it by itself every so many of them: to anybody in the valley it had
    // gone off, with its notes and its signs, for no reason at all.)
    this.ring.updateWorldMatrix(true, false);
    for (const g of this.ringGlows) {
      const p = this.tmp.copy(g.local).applyMatrix4(this.ring.matrixWorld);
      this.glows.setPos(g.id, p.x, p.y, p.z);
      const k = (0.5 + a * 1.5) * shaft;
      this.glows.setColor(g.id, 0.5 * k, 0.9 * k, 1.0 * k);
    }
    // somebody walks the middle gallery with a lantern
    const ka = 2.2 + Math.sin(time * 0.11) * 0.9;
    const kr = collarR(0.56) + 1.5;
    this.glows.setPos(this.keeperGlow, TOWER[0] + Math.cos(ka) * kr, TOWER_BASE + TOWER_H * 0.56 + 12, TOWER[1] + Math.sin(ka) * kr);
    const kk = (0.8 + 0.2 * noise2(time * 3, 4.4, 9)) * shaft;
    this.glows.setColor(this.keeperGlow, 1.3 * kk, 0.8 * kk, 0.4 * kk);

    this.beamMat.uniforms.uAlpha.value = (this.beaconOn ? 0.035 : 0) + a * (0.45 + 0.3 * dark) + white * 0.22;
    this.gate.energy = a * 0.55 + beat * 0.5;
    this.gate.update(dt, time);
    this.sky.setAurora(Math.min(m.aurora + a * 0.8 * dark, 1.2));
    const drawn = clamp((this.wakeT - 3.2) * 1.3, 0, this.sky.lineCount + 1);
    const lk = a * dark;
    this.sky.setLines(lk > 0.02 ? drawn : 0, 0.55 * lk, 0.85 * lk, 1.0 * lk);
    this.updateMeteors(dt, (0.25 + m.stars) * (1 + this.a * 10 * dark) * (this.runesT > 0 ? 2.5 : 1));

    // sky turning, cloud drifting, boat rocking, birds wheeling
    this.sky.update(dt);
    // (the engine's sky drifts by itself; this one stands where the hour puts it, and the figure in it too.
    // The stars from under the horizon are only drawn once the sky has turned far enough to bring any of them up.)
    this.sky.celestial.quaternion.copy(hv.q);
    this.figLocal.forEach((d, i) => this.sky.figure[i].copy(d).applyQuaternion(hv.q));
    const round = (((hv.turn + ahead) % 360) + 360) % 360;
    this.underPoints.visible = round > 0.8 && round < 359.2;
    // (tied up, the boat lies to the swell where she is; taken out, the engine sails her)
    this.tender.update(dt);
    this.seaWall.update(dt);
    if (this.engine.exploring) {
      for (const wash of this.washes) wash.update(dt, this.engine.camera.position, (x, z) => this.seaAt(x, z), this.spindrift);
      this.spindrift.update(dt, time);
    }
    this.spindrift.points.visible = this.engine.exploring && this.spindrift.alive > 0;
    if (!this.boatV.occupied && !this.boatV.moved) this.boatV.moor(dt, SEA);
    const hung = this.tmp.copy(this.boatLampAt).applyMatrix4(this.boat.matrixWorld);
    this.glows.setPos(this.boatLamp, hung.x, hung.y, hung.z);
    // (her lantern's light on her own boards, worked out when she was built: up with the lamp, and down by day)
    this.boatMat.uniforms.uBaked.value = lampK(this.boatLampOrder) * (0.2 + 0.8 * dark);
    this.updateBirds(time);
    this.updateOwl(dt, time, dark);
    this.updateDeep(dt, time, dark);
    if (this.engine.exploring) {
      this.isles.update(this.engine.camera.position);
      this.afield.update(this.engine.camera.position);
    }
    this.forest.update(this.engine.camera.position);
    this.extra.update(dt, time);
    this.radio.update(dt, time);
    // Somebody inside the tower sees the heads of its four buttresses, which lean in through its wall, and
    // the underside of a collar far overhead: no moon shines on those in there. So the tower's own plating
    // goes all but dark for as long as they are inside (from where none of its outside can be seen).
    const atFoot = this.engine.exploring && this.extra.keep.near;
    if (atFoot !== this.towerCut.visible) {
      this.towerCut.visible = atFoot;
      this.tower.geometry.setDrawRange(0, atFoot ? this.towerWhole : Infinity);
    }
    const dimTo = this.engine.exploring && this.extra.keep.inside ? 0.1 : 1;
    if (this.towerDim !== dimTo) {
      this.towerDim = Math.abs(dimTo - this.towerDim) < 0.01 || dt <= 0 ? dimTo : this.towerDim + (dimTo - this.towerDim) * Math.min(1, dt * 7);
      (this.towerMat.uniforms.uTint.value as Vector3).setScalar(this.towerDim);
    }

    this.embers.update(dt, time);
    this.smoke.update(dt, time);
    this.motes.update(dt, time);
    this.streaks.update(dt, time);
    this.glows.commit();
  }

  hud(hud: Hud) {
    this.radio.hud(hud);
    this.extra.hud(hud);
    if (this.runesT > 0 && !this.engine.inScope && hud.place(this.topPos, this.at)) {
      // the signs, one after another, standing over the tower
      const u = hud.unit;
      const shown = Math.min(WORLDS.length, Math.floor((RUNES_STAND - this.runesT) / 0.7) + 1);
      const fade = Math.ceil(Math.min(1, this.runesT / 1.5) * 4) / 4;
      const gap = 22 * u;
      const x0 = Math.round(this.at.x - ((WORLDS.length - 1) * gap) / 2 - 7 * u);
      for (let i = 0; i < shown; i++) hud.text(G.rune(WORLDS[i].rune), x0 + i * gap, Math.round(this.at.y), [HUD_EMBER[0], HUD_EMBER[1], HUD_EMBER[2], fade], 2);
    }
    if (this.engine.inScope) {
      const msg = this.engine.touch ? 'Tap to step back' : 'Click to step back';
      hud.text(msg, Math.round(hud.w / 2 - hud.measure(msg) / 2), Math.round(hud.h * 0.9), MUTED);
    }
  }

  private updateOwl(dt: number, time: number, dark: number) {
    const o = this.owl;
    const e = this.engine;
    // it watches the pointer; left alone, it looks about
    const ray = this.tmp2;
    if (e.exploring && !e.inScope) {
      // on foot it is you it watches, and it has something to say when you walk up
      const p = ray.copy(e.camera.position);
      let rel = Math.atan2(p.x - o.pos.x, p.z - o.pos.z) - o.facing;
      rel = Math.atan2(Math.sin(rel), Math.cos(rel));
      o.want = clamp(Math.round(rel / 0.3) * 0.3, -2.9, 2.9);
      o.hold = 1.5;
      this.owlHoot = Math.max(0, this.owlHoot - dt);
      if (this.extra.owlNoticed(Math.hypot(p.x - o.pos.x, p.z - o.pos.z)) && this.owlHoot <= 0) {
        this.owlHoot = 20;
        this.hoot();
      }
    } else if (!e.inScope) {
      // From the page it has its own things to look at: whoever is looking at it (most of all), the
      // tower over the bay, the fire. The pointer is one more of them while it is moving: the owl looks
      // at what is pointed at, and straight at you if that is the owl.
      const toward = (x: number, z: number) => {
        let rel = Math.atan2(x - o.pos.x, z - o.pos.z) - o.facing;
        rel = Math.atan2(Math.sin(rel), Math.cos(rel));
        // heads move in jerks, not glides
        return clamp(Math.round(rel / 0.3) * 0.3, -2.9, 2.9);
      };
      const cam = e.camera.position;
      let pointed = false;
      if (e.pointerRay(ray)) {
        this.owlStill = ray.distanceToSquared(this.owlRay) > 1e-7 ? 0 : this.owlStill + dt;
        this.owlRay.copy(ray);
        if (this.owlStill < 2.5) {
          pointed = true;
          const to = this.tmp.copy(o.pos).sub(cam);
          const miss = to.addScaledVector(ray, -to.dot(ray)).length();
          if (miss < 0.9) o.want = toward(cam.x, cam.z);
          else o.want = toward(cam.x + ray.x * 90, cam.z + ray.z * 90);
          o.hold = 1.2;
        }
      }
      if (!pointed) {
        o.hold -= dt;
        if (o.hold <= 0) {
          const pick = this.r();
          o.hold = 2 + this.r() * 4;
          if (pick < 0.42) o.want = toward(cam.x, cam.z);
          else if (pick < 0.68) o.want = toward(TOWER[0], TOWER[1]);
          else if (pick < 0.82) o.want = toward(FIRE[0], FIRE[1]);
          else o.want = (Math.round(this.r() * 8) - 4) * 0.3;
        }
      }
    } else {
      o.hold -= dt;
      if (o.hold <= 0) {
        o.hold = 1.5 + this.r() * 3.5;
        o.want = (Math.round(this.r() * 6) - 3) * 0.3;
      }
    }
    o.yaw += (o.want - o.yaw) * (1 - Math.exp(-dt * 14));
    o.spin = Math.max(0, o.spin - dt * 9);
    o.head.rotation.y = o.facing + o.yaw + o.spin;
    o.blink -= dt;
    if (o.blink < -0.13) o.blink = 2 + this.r() * 5;
    const open = o.blink > 0 ? 1 : 0;
    o.head.updateMatrixWorld();
    [-1, 1].forEach((side, i) => {
      const p = this.tmp.set(side * 0.075, 0.035, 0.165).applyMatrix4(o.head.matrixWorld);
      this.glows.setPos(o.eyes[i], p.x, p.y, p.z);
      // only seen from the front
      const facing = clamp(Math.cos(o.yaw + o.spin) * 1.6 - 0.3);
      const k = open * facing * (0.5 + 0.5 * dark);
      this.glows.setColor(o.eyes[i], 1.5 * k, 1.05 * k, 0.3 * k);
    });
    void time;
  }

  private updateBirds(time: number) {
    const { pos, list, mesh } = this.birds;
    const cx = -20;
    const cz = -165;
    list.forEach((b, i) => {
      const ang = b.ph + time * b.sp;
      const x = cx + Math.cos(ang) * b.r * 1.5;
      const z = cz + Math.sin(ang * 1.0) * b.r;
      const y = b.h + Math.sin(time * 0.4 + b.ph) * 5;
      // heading is the tangent of the path
      const hx = -Math.sin(ang) * 1.5;
      const hz = Math.cos(ang);
      const hl = Math.hypot(hx, hz);
      const fx = hx / hl;
      const fz = hz / hl;
      const flap = Math.sin(time * b.flap + b.ph) * 0.55;
      const span = 1.5;
      const o = i * 18;
      const nose = [x + fx * 0.7, y, z + fz * 0.7];
      const tail = [x - fx * 0.5, y, z - fz * 0.5];
      const left = [x - fz * span, y + flap, z + fx * span];
      const right = [x + fz * span, y + flap, z - fx * span];
      pos.set([...nose, ...left, ...tail, ...nose, ...tail, ...right], o);
    });
    mesh.geometry.attributes.position.needsUpdate = true;
  }

  dispose() {
    this.engine.scene.remove(this.root);
    this.root.traverse((o) => {
      const mesh = o as Mesh;
      if (mesh instanceof InstancedMesh) mesh.dispose();
      mesh.geometry?.dispose();
      const mat = mesh.material as ShaderMaterial | ShaderMaterial[] | undefined;
      if (Array.isArray(mat)) mat.forEach((x) => x.dispose());
      else mat?.dispose();
    });
    for (const t of Object.values(this.tex)) (Array.isArray(t) ? t : [t]).forEach((x) => x.dispose());
    this.radio.dispose();
    this.extra.dispose();
    this.boughTex.dispose();
    this.tide.dispose();
    this.tender.face.dispose();
    this.reflection.dispose();
    this.fern.dispose();
    this.slate.dispose();
    this.shade.dispose();
    this.foliage.tree.dispose();
    this.foliage.twig.dispose();
    this.pickup.dispose();
    this.afield.dispose();
    this.lift?.dispose();
  }
}
