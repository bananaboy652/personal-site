// A small aeroplane, the same one in every world: somewhere out of the way
// there is one parked, with room to take off, and anybody who finds it can fly
// it. It stands on wheels, floats or skis according to the world.
//
// Like the car (vehicle.ts) it is a small, honest model cut down to what can
// be felt, and like the car it knows nothing about any one world: it asks the
// level's Solid where the ground is, its Walk.water where the sea is, and its
// Walk.surface what the ground is made of.
//   - it has momentum: its speed is a vector, and nothing changes it but the
//     air over its wing, its propeller, its weight and the ground
//   - the wing lifts by how fast the air meets it and at what angle, and past
//     a certain angle it lets go: then it sinks and its nose drops until it is
//     flying again (it mushes; it does not spin)
//   - the propeller pulls hardest standing still, so it gets off the ground
//     briskly, and it has enough left at speed to be thrown about
//   - on the ground it sits on a spring at each foot: it squats, rocks,
//     bounces a firm landing and noses down under the brakes
// It is flown the way an aeroplane is. The stick from side to side rolls it,
// and goes on rolling it for as long as it is held: right over, if that is
// what is wanted. The stick back asks the wing for all it has, which pulls the
// nose round toward the plane's own top: so a turn is a roll and then a pull,
// and holding it back is a loop. There is no rudder to work (the fin keeps the
// nose following the way it is going), and nothing stops it being put on its
// back, on its side or straight up.
// What makes it easy is how much it does by itself, and how much it has in
// hand. Let go, it keeps the bank and the climb or dive it was left in, and
// carries its own weight round a turn. The stick never asks the wing for
// quite enough to let go, so the only way to stall it is to run it out of
// speed; then it mushes and puts its own nose down. A crash is a noise, a
// skid and a stop. And whoever is flying it can get out of it whenever they
// like: it flies on by itself until it comes down.
import type { Object3D } from 'three';
import { Airframe, type AirframePose, GEAR, HULL, PILOT_EYE, type PlaneGear, standing, stickTop } from './airframe';
import type { V3 } from './builder';
import { Deck } from './deck';
import type { Engine } from './engine';
import { clamp, hex, lerp, rad, smooth } from './math';
import type { MotorState } from './motor';
import { type FlightSound, PlaneVoice } from './planevoice';
import type { Solid } from './solid';
import { SURFACES, type Surface, type SurfaceAt } from './surface';
import { Vehicle } from './vehicle';

export type { PlaneGear } from './airframe';

export interface PlaneOptions {
  /** what to add its model to (the level's root) */
  parent: Object3D;
  gear: PlaneGear;
  /** Where it is parked: the point on the ground (or the water, for floats) under its middle. */
  at: [number, number, number];
  /** Which way its nose points, in degrees, like a walker's yaw: 0 looks down -Z, positive turns right.
   *  Point it down its strip, so that the first thing anybody does with it can be to open the throttle. */
  heading: number;
  /** its paint, as '#rrggbb': the body, and the stripe along it */
  body?: string;
  trim?: string;
  /** what the prompt says when you can get in (default "Pilot") */
  label?: string;
  /** How far from where it is parked there is anything to see, metres (default 2500). It may be flown
   *  as far beyond that as anybody likes: it is only told, once, that it has left the map. */
  range?: number;
  /** how high above where it is parked it will climb, metres (default 1200) */
  ceiling?: number;
}

/** How big it is, for anybody leaving room for it: metres from wing tip to wing tip, nose to tail,
 *  and from the ground to the top of the fin. It wants a clear strip about 12 m wide and 110 m long
 *  (it is off the ground in under 70 m, and wants the rest to stop in), or 150 m of open water. */
export const PLANE_SIZE = { span: 10.6, length: 7.4, height: 2.7 };

const deg = (r: number) => (r * 180) / Math.PI;

/* ---- the air ---- */

const G = 9.81;
/** Clean and level, the wing lets go at this many metres a second. */
const STALL_V = 14;
/** lift: what the wing gives edge-on, what each radian adds, and the angle at which it lets go */
const CL0 = 0.35;
const CLA = 4.8;
const A_STALL = rad(15);
const A_NEG = rad(-12);
const CL_MAX = CL0 + CLA * A_STALL;
/** (how much air there is to fly in, worked back from the stall) */
const KQ = G / (STALL_V * STALL_V * CL_MAX);
/** drag: just for being there, and for the lift it is making (not much: a hard turn costs it little of its speed) */
const CD0 = 0.045;
const CDI = 0.05;
/** what it costs to go sideways through the air */
const CY = 1.4;
/** The propeller: m/s² it pulls standing still, what each m/s of airspeed takes off that, and what is left
 *  ticking over. It is a strong engine for so light a thing: flat out it does a little under a hundred and
 *  ninety kilometres an hour, it climbs hard, and it will pull it up and over the top of a loop from its
 *  ordinary speed (and, more slowly, from a good deal less). */
const PULL = 7.6;
const PULL_FADE = 0.073;
const PULL_IDLE = 0.12;

/** How far the stick may take the wing, back and forward: just short of where it lets go, either way up.
 *  So no amount of pulling stalls it while it has the speed; out of speed, nothing the stick asks is enough. */
const A_HI = rad(11.5);
const A_LO = rad(-10.5);
/** on the ground with the stick left alone: tail up, the wing nearly edge-on; and what it is given once it is going fast enough to leave */
const A_RUN = rad(2);
const A_UNSTICK = rad(8);
/** how many times its own weight the wing is asked to carry, with the stick hard back and hard forward */
const N_MAX = 4.5;
const N_MIN = 2.5;
/** the steepest climb it will keep with the stick let go (a steeper one is kept for as long as it is held) */
const HOLD = rad(40);
/** How far over it still carries all of its own weight round a turn with the stick let go: the cosine of
 *  70 degrees of bank, where that takes three times its weight. Steeper than that it begins to come down,
 *  and wants the stick back. */
const CARRY = 0.34;
/** how fast it rolls with the stick hard over, radians a second: right round in three seconds */
const ROLL = rad(125);
/** let go within this much of level, the wings come level by themselves: it is easy to fly straight */
const LEVEL = rad(14);

/** what its surfaces can do with a good wind over them: radians a second squared, in pitch, roll and yaw */
const PITCH_T = 6;
const ROLL_T = 11;
const YAW_T = 4.5;
/** how unwilling it is to be turned: the square of its radius of gyration, nose-up and wing-over */
const KY2 = 2.6;
const KX2 = 2.2;

/* ---- the ground ---- */

interface Feet {
  /** a foot's spring and damper (per unit of the plane's weight), how far it travels before it is solid, and the same for the tail */
  k: number;
  c: number;
  tailK: number;
  tailC: number;
  travel: number;
}
const FEET: Record<PlaneGear, Feet> = {
  wheels: { k: 46, c: 4.2, tailK: 40, tailC: 3, travel: 0.3 },
  skis: { k: 52, c: 4.6, tailK: 40, tailC: 3, travel: 0.22 },
  // (floats: these are the water's own give under each end of each float)
  floats: { k: 8.2, c: 2.8, tailK: 8.2, tailC: 2.8, travel: 0.9 },
};
/** anything that is not a foot hitting anything: hard, dead, and it scrapes */
const HULL_K = 150;
const HULL_C = 15;
const SCRAPE = 0.65;
/** a belly (or a float) in the water */
const FLOAT_K = 12;
const FLOAT_C = 6;
/** the heights (from just under its middle) at which it is tried against walls */
const WALLS = [0, 0.8];
/** what a ski costs to slide on each kind of ground */
const SKI: Partial<Record<Surface, number>> = { snow: 0.07, ice: 0.035, grass: 0.2, sand: 0.3, dirt: 0.32, wood: 0.3 };

function liftCoef(a: number) {
  const lin = CL0 + CLA * clamp(a, A_NEG, A_STALL);
  // past the angle it lets go at, it is a plank: about half the lift, and that falling away
  if (a > A_STALL) return lerp(lin, 1.05 * Math.sin(2 * a), smooth(A_STALL, A_STALL + rad(7), a));
  if (a < A_NEG) return lerp(lin, 1.05 * Math.sin(2 * a), smooth(A_NEG, A_NEG - rad(7), a));
  return lin;
}

function dragCoef(a: number, cl: number) {
  const s = Math.sin(a);
  return CD0 + CDI * cl * cl + 1.3 * s * s * smooth(A_STALL - rad(2), A_STALL + rad(8), Math.abs(a));
}

/** The heading (degrees), and how far the nose is up and the right side down (radians), of something
 *  whose nose points along f and whose top points along u. Pointing straight up or straight down it has
 *  no heading of its own, and keeps `last`. The heading is given as near to `last` as it can be put: 359
 *  goes on to 361, not back to 1. */
function attitudeOf(fx: number, fy: number, fz: number, ux: number, uy: number, uz: number, last: number, out: V3): V3 {
  // (its right-hand side: nose crossed with top)
  const rx = fy * uz - fz * uy, ry = fz * ux - fx * uz, rz = fx * uy - fy * ux;
  let heading = last;
  let bank: number;
  if (Math.hypot(fx, fz) > 1e-4) {
    heading = deg(Math.atan2(fx, -fz));
    bank = Math.atan2(-ry, uy);
  } else {
    // (all that is left to say is which way its right-hand side points, against the heading it had)
    const a = Math.atan2(rz, rx) - rad(last);
    bank = fy > 0 ? -a : a;
    bank -= Math.round(bank / (2 * Math.PI)) * 2 * Math.PI;
  }
  out[0] = last + ((((heading - last) % 360) + 540) % 360) - 180;
  out[1] = Math.asin(clamp(fy, -1, 1));
  out[2] = bank;
  return out;
}

/** flat ground at a height, for standing a plane on before there is a world to ask */
const flat = (y: number) => ({ floor: () => y, push: () => false }) as unknown as Solid;
/** how each kind sits at rest on level ground: how high its middle is, and how far its nose is up */
const REST = new Map<PlaneGear, { h: number; pitch: number }>();

export class Plane extends Vehicle {
  /** what it stands on */
  readonly undercarriage: PlaneGear;
  /** The throttle: 0 closed .. 1 wide open. It stays where it is put. */
  power = 0;
  /** metres a second through the air */
  airspeed = 0;
  /** metres above where it was parked, and above whatever is under it now */
  height = 0;
  agl = 0;
  /** How far the right wing is down, radians (the Vehicle's own `roll` is this the other way up). Past a
   *  quarter turn either way it is on its back. This, `pitch` and `heading` are read off its real
   *  attitude after every step, for whoever wants them as angles: the attitude itself is kept as three
   *  axes (see `turn`), which have no trouble with straight up or upside down. */
  bank = 0;
  /** how near the wing is to letting go: 0 flying, 1 at the stall and past it */
  stall = 0;
  /** The controls as they stand, each -1..1: rolling to the right, nose up, nose to the right. The
   *  stick in the cabin follows the first two (see `grip`). */
  aileron = 0;
  elevator = 0;
  rudder = 0;
  /** on its wheels, floats or skis (or its belly) */
  grounded = true;
  /** it cannot get going from where it is: the horn key takes it home */
  stuck = false;
  /** the engine: 0 stopped .. 1 running */
  running = 0;

  private eng: Engine;
  private model: Airframe;
  private sound: PlaneVoice;
  private pts: V3[];
  private feet: Feet;
  /** where it is kept, and how it sits there */
  private nest: { x: number; y: number; z: number; heading: number; pitch: number; bank: number };
  private rest: { h: number; pitch: number };
  private range: number;
  private ceiling: number;
  /** its own axes in the world: the way its nose points, its own top, and its right-hand side */
  private fx = 0;
  private fy = 0;
  private fz = -1;
  private ux = 0;
  private uy = 1;
  private uz = 0;
  private rx = 1;
  private ry = 0;
  private rz = 0;
  /** turning, radians a second, each about one of those axes: nose toward its top, right wing down, nose to the right */
  private wPitch = 0;
  private wBank = 0;
  private wYaw = 0;
  /** the angle the stick is asking of the wing, and the climb or dive that is kept with the stick let go */
  private aCmd = A_RUN;
  private gCmd = 0;
  /** the rolling the stick is asking for, radians a second; or nothing is asked, and it keeps the bank it has */
  private rollAsk = 0;
  private rollFree = true;
  private alpha = 0;
  /** how fast the way it is going is itself turning, about its wing and about its fin: the nose is kept up with it */
  private pathP = 0;
  private pathY = 0;
  private led = false;
  /** it has just left the ground under power, and nobody has touched the stick yet: it is climbed clear of whatever is at the end of the strip */
  private climbOut = false;
  /** seconds yet before a stick that has been let go counts as let go */
  private letGo = 0;
  /** which way the stick was over when it left the ground (-1 left, 1 right), until that is let go */
  private steered = 0;
  /** How near its ceiling it is: 0 well under it, 1 at it, 2 well over it. Coming up to it, climbing is
   *  made hard work; over it, there is less and less air for the wing and the propeller to work on. */
  private thin = 0;
  /** somebody was in it at the last look; and they got out of it in the air, so it is flying on by itself (for
   *  this many seconds so far, falling off slowly to this side) */
  private aboard = false;
  private adrift = false;
  private loose = 0;
  private list = 1;
  /** seconds it has been on its back, for the camera behind (a car that has gone over is `over`: this is not that) */
  private onBack = 0;
  /** (the last heading the view from the seat was given, and somewhere to work that view out) */
  private viewYaw = 0;
  private viewed: V3 = [0, 0, 0];
  private view = { yaw: 0, pitch: 0, roll: 0 };
  /** each foot: on something, and where it last found the ground; and the lie of the ground under them all */
  private on: boolean[];
  private found: number[];
  private nx = 0;
  private ny = 1;
  private nz = 0;
  /** what the ground is pushing with: on its feet, on the rest of it, and the water */
  private push = 0;
  private scrape = 0;
  private afloat = 0;
  private braking = false;
  private steerIn = 0;
  private settling = false;
  private stood = false;
  private dozing = true;
  private quiet = 0;
  private aloft = 0;
  private hit = 0;
  private bump = 0;
  /** when it last took a knock, on its own clock, and how hard that was */
  private struck = -9;
  private blow = 0;
  private dragging = false;
  /** seconds the engine goes on coughing after a crash */
  private daze = 0;
  private starter = 0;
  private turned = 0;
  private turns = 0;
  private rolled = 0;
  private time = 0;
  private shake = 0;
  private shakeV = 0;
  private jam = 0;
  private told = { stuck: false, far: false, high: false };
  private land: Solid | null = null;
  private sea: number | null = null;
  private wet = 0;
  private splash = 0;
  private probe = { x: 0, z: 0 };
  private grabbed: V3 = [0, 0, 0];
  /** (what it tells its voices and its model each frame: the same objects every time, written over) */
  private heard: FlightSound = { on: false, running: 0, rev: 0, load: 0, airspeed: 0, stall: 0, airborne: false, water: 0, splash: 0, crash: 0, inside: false, far: 0 };
  private trod: MotorState = { on: false, rpm: 0, load: 0, gear: 1, shifted: 0, speed: 0, spin: 0, slip: 0, surface: 'dirt', airborne: false, landed: 0, knocked: 0, inside: false, far: 0 };
  private posed: AirframePose = { prop: 0, spin: 0, aileron: 0, elevator: 0, rudder: 0, wheel: 0, seat: false, lit: false, time: 0 };

  constructor(engine: Engine, o: PlaneOptions) {
    const model = new Airframe(engine.shared, o.gear, hex(o.body ?? '#d8d2c0'), hex(o.trim ?? '#b5402c'));
    const label = o.label ?? 'Pilot';
    // (it is built about its middle, which is some way off the ground: it is put on its feet below)
    model.group.position.set(o.at[0], o.at[1] + 1.3, o.at[2]);
    model.group.rotation.y = -rad(o.heading);
    o.parent.add(model.group);
    super(engine, {
      object: model.group,
      kind: 'plane',
      // (the Vehicle's own voice does its wheels, skis or floats on the ground and the water; the engine is ours)
      make: o.gear === 'floats' ? 'skiff' : 'airframe',
      label,
      // the body, not the wings: getting out puts you beside the cabin door
      half: [1.0, 3.6],
      chase: [12.5, 3.3],
      seat: PILOT_EYE,
      // (the cabin's glass roof is a metre over the pilot's hips)
      headroom: 1.0,
      reach: 3,
      // (on floats, whoever gets out on the water steps down onto the left float, beside the cabin door: see alight)
      out: o.gear === 'floats' ? [-1.3, -1.14, -0.3] : null,
    });
    this.eng = engine;
    this.model = model;
    // its wing, its nose and its floats can be stood on, parked or adrift
    this.deck = new Deck(model.group, standing(o.gear).build(), 'metal');
    this.undercarriage = o.gear;
    this.pts = GEAR[o.gear];
    this.feet = FEET[o.gear];
    this.on = this.pts.map(() => false);
    this.found = this.pts.map(() => o.at[1]);
    this.range = o.range ?? 2500;
    this.ceiling = o.ceiling ?? 1200;
    this.sound = new PlaneVoice(engine.audio);
    // stand it on level ground at the height given (or on the water, for floats), as it will sit
    const afloat = o.gear === 'floats';
    let rest = REST.get(o.gear);
    this.x = o.at[0];
    this.z = o.at[2];
    const heading = this.heading;
    if (!rest) {
      this.rest = { h: afloat ? 1.42 : 1.25, pitch: afloat ? 0.02 : 0.23 };
      this.y = o.at[1] + this.rest.h;
      this.face(heading, this.rest.pitch, 0);
      this.settle(flat(afloat ? o.at[1] - 50 : o.at[1]), afloat ? o.at[1] : null);
      rest = { h: this.y - o.at[1], pitch: this.pitch };
      REST.set(o.gear, rest);
    }
    this.rest = rest;
    this.y = o.at[1] + rest.h;
    this.face(heading, rest.pitch, 0);
    this.nest = { x: this.x, y: this.y, z: this.z, heading: this.heading, pitch: this.pitch, bank: 0 };
    this.camY = this.y;
    this.aCmd = A_RUN;
    this.stood = false;
    // The prompt to get out is only shown once it has stopped: in the air there is nothing to point at.
    // (E gets them out all the same, wherever it is; a click of the mouse does not: see canLeave.) And
    // A pilot who catches up to the cockpit after bailing can climb back aboard.
    const it = this.interactable;
    it.label = () => (this.occupied ? 'Get out' : label);
    it.hidden = () => this.occupied && !this.parked;
    it.onClick = () => {
      if (!this.occupied) engine.board(this);
      else engine.leave();
    };
    this.sync();
  }

  /* ---- what a level, the engine or the interface may ask of it ---- */

  /** Its speedometer: kilometres an hour through the air. */
  override get kmh() {
    return this.airspeed * 3.6;
  }

  /** It is not where it is kept. (It also says so until it has stood on the world's own ground once,
   *  and for the few seconds its engine takes to run down after somebody has got out: the engine works
   *  out anything that has moved, and those are things that want working out.) */
  override get moved() {
    const h = this.nest;
    return !this.stood || !this.dozing || Math.abs(this.x - h.x) + Math.abs(this.z - h.z) > 0.01;
  }

  /** Down, and all but stopped. */
  get parked() {
    return this.grounded && Math.hypot(this.vx, this.vy, this.vz) < 3;
  }

  /** Standing with nobody in it and its engine stopped, its lamps are left burning: a level that keeps
   *  its strip ready at night asks for that every frame it wants it, with a clock of its own for the
   *  lamp on the fin that flashes. (Somebody getting in takes the lamps back: they follow the engine.) */
  standBy(time: number) {
    if (this.occupied || this.running > 0.3) return;
    const p = this.posed;
    p.lit = true;
    p.time = time;
    this.model.pose(p);
  }

  /** Its lamps, for a level that draws their glow: 0 dark, 1 lit, 2 lit with the one on the fin in the middle of a flash. */
  get lamps() {
    const p = this.posed;
    return !p.lit ? 0 : p.time % 1.3 < 0.14 ? 2 : 1;
  }

  /** Whoever is flying it may get out whenever they like: stopped, on the run, or in the air (they fall
   *  from where it was, going the way it was going, and it flies on without them: see `vacated`). Asked
   *  `quietly` it says yes only once it is down and all but stopped. That is how a click of the mouse
   *  asks, and in the air a click is a slip of the finger far more often than a wish to jump: E is the
   *  key that means it. */
  override canLeave(quietly = false) {
    return !quietly || this.parked;
  }

  /** Where somebody getting out should be put. On the ground or the water: beside the cabin, on whatever
   *  is there to stand on. In the air: clear of it, four metres off the way its belly faces (under it
   *  when it is the right way up, over it when it is on its back). That is past its floats, and nowhere
   *  near its wings or its tail however it is lying. Never under the ground or the sea it is skimming. */
  override alight(): [number, number, number] | null {
    // afloat on its floats, there is a float to step out onto, wherever it has got to
    if (this.undercarriage === 'floats' && this.afloat > 0.05) return super.alight();
    const s = this.land;
    if (!s) return null;
    if (!this.grounded) {
      const x = this.x - this.ux * 4, z = this.z - this.uz * 4;
      const under = Math.max(s.floor(x, z, this.y + 2), this.sea ?? -Infinity);
      return [x, Math.max(this.y - this.uy * 4, under + 0.05), z];
    }
    const hr = rad(this.heading);
    const fx = Math.sin(hr), fz = -Math.cos(hr);
    for (const [side, back] of [[-1.7, -0.2], [1.7, -0.2], [-2.5, 0.2], [2.5, 0.2], [-3.3, 0.2], [3.3, 0.2], [-1.7, 2.2], [1.7, 2.2]]) {
      const px = this.x - fz * side - fx * back;
      const pz = this.z + fx * side - fz * back;
      const g = s.floor(px, pz, this.y + 0.4);
      if (g > -1e8 && g > this.y - 4 && (this.sea === null || g > this.sea - 0.3)) return [px, g + 0.05, pz];
    }
    return null;
  }

  /** The top of the stick in the cabin, in the plane's own space: where a pilot's hands go. */
  grip(out: V3 = this.grabbed): V3 {
    return stickTop(this.elevator, this.aileron, out);
  }

  /** The view from its seat, whichever way up it is: the way the eye looks with the head turned `orbit`
   *  degrees to the right and tipped `look` degrees up, both against the plane's own axes, as the yaw,
   *  pitch and roll (right side down) of a camera, in degrees. (The same object every time, written over.) */
  override seatView(orbit: number, look: number) {
    const o = rad(orbit), l = rad(look);
    const so = Math.sin(o), co = Math.cos(o), sl = Math.sin(l), cl = Math.cos(l);
    // the way the eye looks and the top of the head: so much to the plane's right, toward its top, and ahead
    const a = so * cl, b = sl, c = co * cl;
    const d = -so * sl, e = cl, g = -co * sl;
    const at = attitudeOf(
      this.rx * a + this.ux * b + this.fx * c, this.ry * a + this.uy * b + this.fy * c, this.rz * a + this.uz * b + this.fz * c,
      this.rx * d + this.ux * e + this.fx * g, this.ry * d + this.uy * e + this.fy * g, this.rz * d + this.uz * e + this.fz * g,
      this.viewYaw, this.viewed,
    );
    this.viewYaw = at[0];
    const v = this.view;
    v.yaw = at[0];
    v.pitch = deg(at[1]);
    v.roll = deg(at[2]);
    return v;
  }

  /** The horn. Stuck fast (on its nose, in the water on wheels, on dry land on floats), the same key takes it home. */
  override horn() {
    if (this.stuck) this.goHome();
    else this.sound.horn();
  }

  /** Back to where it is kept, as it stood: whoever is in it stays in it. */
  goHome() {
    const aboard = this.occupied;
    this.reset();
    this.sound.home();
    if (!aboard) return;
    // (its engine is left running)
    Object.assign(this, { occupied: true, running: 1, starter: 2, dozing: false });
    this.eng.hud.toast('Back where it is kept', 3);
  }

  override place(x: number, y: number, z: number, heading: number) {
    this.halt();
    Object.assign(this, { x, y: y + this.rest.h, z });
    this.face(heading, this.rest.pitch, 0);
    this.camYaw = heading;
    this.camY = this.y;
    this.stood = false;
    this.sync();
  }

  /** Out of the light, still in flight, now on the gear the local strip calls for. */
  arrive(x: number, y: number, z: number, yaw: number, speed: number, up: number, flight: { pitch: number; bank: number; power: number }) {
    this.halt();
    this.face(yaw, flight.pitch, flight.bank);
    this.vx = speed * Math.sin(rad(yaw));
    this.vz = -speed * Math.cos(rad(yaw));
    this.vy = up;
    this.gCmd = Math.atan2(up, speed);
    Object.assign(this, { x, y, z, power: flight.power, camYaw: yaw, camY: y, running: 1, starter: 2,
      stood: true, dozing: false, grounded: false, airborne: true, aloft: 1, aboard: true });
    this.sync();
  }

  override reset() {
    super.reset();
    this.halt();
    const h = this.nest;
    Object.assign(this, { x: h.x, y: h.y, z: h.z });
    this.face(h.heading, h.pitch, h.bank);
    this.camYaw = h.heading;
    this.camY = h.y;
    this.sound.hush();
    this.power = 0;
    this.running = 0;
    this.starter = 0;
    this.turns = 0;
    this.dozing = true;
    this.aboard = false;
    this.told = { stuck: false, far: false, high: false };
    this.sync();
  }

  dispose() {
    this.sound.dispose();
    this.motor.dispose();
    this.model.dispose();
  }

  /** Everything that moves, stopped. */
  private halt() {
    Object.assign(this, { vx: 0, vy: 0, vz: 0, wPitch: 0, wBank: 0, wYaw: 0, aCmd: A_RUN, gCmd: 0, rollAsk: 0, rollFree: true, alpha: 0, led: false, pathP: 0, pathY: 0, climbOut: false, letGo: 0, steered: 0, thin: 0, adrift: false, loose: 0, over: 0, stall: 0, aloft: 0, air: 0, airborne: false, grounded: true, stuck: false, jam: 0, quiet: 0, jolt: 0, shake: 0, shakeV: 0, camBack: 1, camFov: 0, camPitch: 0, camRoll: 0, aileron: 0, elevator: 0, rudder: 0, hit: 0, bump: 0, splash: 0, daze: 0, dragging: false });
    this.on.fill(false);
  }

  /** Stand it at an attitude given as angles: a heading in degrees, and how far its nose is up and its
   *  right wing down, in radians. */
  private face(heading: number, pitch: number, bank: number) {
    const hr = rad(heading);
    const sh = Math.sin(hr), ch = Math.cos(hr);
    const sp = Math.sin(pitch), cp = Math.cos(pitch);
    const sb = Math.sin(bank), cb = Math.cos(bank);
    this.fx = sh * cp;
    this.fy = sp;
    this.fz = -ch * cp;
    this.ux = -sh * sp * cb + ch * sb;
    this.uy = cp * cb;
    this.uz = ch * sp * cb + sh * sb;
    this.rx = ch * cb + sh * sp * sb;
    this.ry = -cp * sb;
    this.rz = sh * cb - ch * sp * sb;
    Object.assign(this, { heading, pitch, bank });
  }

  /** Turn it for a moment at the rates it has, about its own axes; keep those axes square to one another;
   *  and read its heading, pitch and bank off them again. Nothing here minds which way up it is. */
  private turn(h: number) {
    const wx = (this.rx * this.wPitch + this.fx * this.wBank - this.ux * this.wYaw) * h;
    const wy = (this.ry * this.wPitch + this.fy * this.wBank - this.uy * this.wYaw) * h;
    const wz = (this.rz * this.wPitch + this.fz * this.wBank - this.uz * this.wYaw) * h;
    let fx = this.fx + wy * this.fz - wz * this.fy;
    let fy = this.fy + wz * this.fx - wx * this.fz;
    let fz = this.fz + wx * this.fy - wy * this.fx;
    let ux = this.ux + wy * this.uz - wz * this.uy;
    let uy = this.uy + wz * this.ux - wx * this.uz;
    let uz = this.uz + wx * this.uy - wy * this.ux;
    const fl = Math.hypot(fx, fy, fz) || 1;
    fx /= fl;
    fy /= fl;
    fz /= fl;
    const d = ux * fx + uy * fy + uz * fz;
    ux -= fx * d;
    uy -= fy * d;
    uz -= fz * d;
    const ul = Math.hypot(ux, uy, uz) || 1;
    ux /= ul;
    uy /= ul;
    uz /= ul;
    this.fx = fx;
    this.fy = fy;
    this.fz = fz;
    this.ux = ux;
    this.uy = uy;
    this.uz = uz;
    this.rx = fy * uz - fz * uy;
    this.ry = fz * ux - fx * uz;
    this.rz = fx * uy - fy * ux;
    const at = attitudeOf(fx, fy, fz, ux, uy, uz, this.heading, this.viewed);
    this.heading = at[0];
    this.pitch = at[1];
    this.bank = at[2];
  }

  /* ---- every frame ---- */

  /** `steer` is the stick from side to side, `throttle` the lever being pushed up (+1) or pulled down
   *  (-1), `brake` the stick pulled back (the jump key). The rest of what a pilot can ask (the stick
   *  pushed forward, the lever set outright by a thumb) is read from the engine's controls. With
   *  nobody aboard it is left to settle where it is; or, left in the air, to fly on until it comes down. */
  override update(dt: number, steer: number, throttle: number, brake: boolean, solid: Solid, water: number | null, surface?: SurfaceAt) {
    this.bumped = false;
    this.landed = this.knocked = 0;
    this.hit = this.bump = this.splash = 0;
    if (dt <= 0) return;
    this.land = solid;
    this.sea = water;
    if (!this.stood) this.plant(solid, water);
    if (this.aboard && !this.occupied) this.vacated();
    this.aboard = this.occupied;
    if (this.dozing && !this.occupied) return;
    this.dozing = false;
    this.time += dt;
    const e = this.eng;
    const c = e.controls;
    // (a menu, a telescope or a conversation takes the controls away, as it does a walker's)
    const live = this.occupied && !e.hud.menu && !e.talk.open && !e.inScope;
    // (Its horn is its own business, and so is the way home when it is stuck: taken here, before a
    // level that has a truck with a horn of its own can take the key for that.)
    if (this.occupied && c.horn) {
      c.horn = false;
      const home = this.stuck;
      this.horn();
      if (home) return;
    }

    // -- the engine: a moment on the starter, then it catches; left, it runs down. (Left in the air,
    // nobody has shut it off: it runs on, with the lever where it was, until the thing is down.)
    if (this.grounded) this.adrift = false;
    if (this.occupied) {
      this.starter += dt;
      if (this.starter > 0.95) this.running += (1 - this.running) * (1 - Math.exp(-dt / 0.3));
    } else if (!this.adrift) {
      this.starter = 0;
      this.running *= Math.exp(-dt / 0.7);
      if (this.running < 0.01) this.running = 0;
      this.power = Math.max(0, this.power - dt * 1.5);
    }

    // -- what is being asked of it
    const set = live ? c.power : undefined;
    if (set !== undefined) this.power = clamp(set);
    else if (live && throttle) this.power = clamp(this.power + (throttle > 0 ? 0.75 : -1.1) * dt);
    // (the lever pulled back past shut: the brakes, and in the air a sideslip to come down by)
    const hold = this.occupied ? throttle < 0 && this.power < 0.02 : !this.adrift;
    this.braking = hold;
    const pull = clamp((brake ? 1 : 0) - (live && c.run ? 1 : 0) + (live ? c.stick ?? 0 : 0), -1, 1);
    this.steerIn = clamp(steer, -1, 1);
    this.aim(dt, pull, hold && this.occupied);

    // -- short steps: never further than it could fall through the ground in, never longer than its springs can be worked out over
    const speed = Math.hypot(this.vx, this.vy, this.vz);
    const n = Math.max(1, Math.min(14, Math.max(Math.ceil(dt * 60 - 1e-6), Math.ceil((speed * dt) / 0.45))));
    for (let i = 0; i < n; i++) this.fly(dt / n, solid, water);
    this.surface = this.afloat > 0.05 ? 'water' : this.grounded && surface ? surface(this.x, this.z, this.y - this.rest.h) : this.grounded ? 'dirt' : this.surface;

    // -- how it stands now
    const touching = this.push > 0 || this.scrape > 0 || this.afloat > 0.05;
    if (touching) {
      // come down: how hard decides whether it is a landing or a crash
      if (this.aloft > 0.35 && this.hit > 0.8) {
        if (this.afloat > 0.05 && this.push <= 0) this.splash = this.hit;
        else this.landed = this.hit;
        if (this.hit > 5.5) this.bump = Math.max(this.bump, this.hit);
      }
      this.aloft = 0;
    } else this.aloft += dt;
    this.grounded = this.aloft < 0.12;
    this.airborne = !this.grounded;
    this.air = this.aloft;
    // (One crash is one knock, however many parts of it take their turn at the ground in the few tenths
    // of a second it lasts: so soon after one, only a harder blow counts as another.)
    if (this.bump > 2.5 && (this.time - this.struck > 0.4 || this.bump > this.blow * 1.4)) {
      this.struck = this.time;
      this.blow = this.bump;
      this.knocked = this.bump;
      this.bumped = true;
      // (whoever is watching is thrown about)
      this.shakeV -= Math.min(5, this.bump * 0.35);
    }
    this.daze = Math.max(0, this.daze - dt);
    this.airspeed = Math.hypot(this.vx, this.vy, this.vz);
    this.height = this.y - this.nest.y;
    // (the wing has let go when the air meets it too steeply, from above or below; and it is as good as
    // gone when there is not the speed for it to carry anything, whatever angle it is at)
    const steep = Math.max(smooth(rad(12.5), rad(16), this.alpha), smooth(rad(11), rad(14), -this.alpha));
    this.stall = this.airborne ? steep * smooth(4, 9, this.airspeed) + (1 - smooth(STALL_V - 3, STALL_V + 0.5, this.airspeed)) * smooth(0.6, 1.5, this.aloft) : 0;
    this.stall = clamp(this.stall);

    // -- fell out of the bottom of the world: home
    if (this.y < -2500) {
      this.goHome();
      return;
    }
    this.plight(dt);
    this.workings(dt);
    this.trail(dt);
    this.speak(dt);
    this.sync();

    // left alone and standing still, it stops being worked out at all
    if (!this.occupied && touching && this.airspeed < 0.08 && Math.abs(this.wPitch) + Math.abs(this.wBank) < 0.03 && this.running === 0) this.quiet += dt;
    else this.quiet = 0;
    if (this.quiet > 1.5) {
      this.dozing = true;
      this.vx = this.vy = this.vz = this.wPitch = this.wBank = this.wYaw = 0;
      this.turns = 0;
      this.speak(dt);
    }
  }

  /** Whoever was flying it has got out. If it was moving they go on as it was going (in the air, that is
   *  the start of a fall: the walker's own weight does the rest); and if it was in the air it is left
   *  flying itself. */
  private vacated() {
    const e = this.eng;
    if (!this.parked && e.explore.on && !e.explore.vehicle) Object.assign(e.player, { vx: this.vx, vy: this.vy, vz: this.vz });
    this.adrift = !this.grounded;
    this.loose = 0;
    // (it falls off toward whichever wing was already low)
    this.list = this.bank < 0 ? -1 : 1;
  }

  /** Read the stick: what angle the wing is asked for, and what rolling. */
  private aim(dt: number, pull: number, slipping: boolean) {
    const vx = this.vx, vy = this.vy, vz = this.vz;
    const V = Math.hypot(vx, vy, vz);
    const gamma = V > 1 ? Math.asin(clamp(vy / V, -1, 1)) : 0;
    const P = this.power * this.running;
    let ask = 0;
    let free = true;
    this.thin = 0;
    if (this.grounded) {
      // On the ground: left alone the tail comes up and it runs along level; once it is going fast enough
      // to fly, and the engine is pulling, it is eased off by itself. Pulling back lifts it off sooner.
      const fwd = this.speed;
      const neutral = P > 0.5 && fwd > STALL_V * (this.undercarriage === 'floats' ? 1.1 : 1.2) ? A_UNSTICK : A_RUN;
      const want = pull > 0 ? lerp(neutral, A_HI, pull) : lerp(neutral, rad(-3), -pull);
      this.aCmd += (want - this.aCmd) * (1 - Math.exp(-dt / 0.25));
      this.gCmd = gamma;
      // (leaving the ground with the engine pulling and the stick alone, it is climbed away: see below)
      this.climbOut = P > 0.5 && pull === 0;
      this.loose = 0;
      this.steered = Math.sign(this.steerIn);
    } else if (!this.occupied) {
      // Nobody is flying it: whoever was has jumped. The stick stays where they left it, so at first it
      // goes on as it was going. But with nobody to pick a wing up it falls off to one side, slowly and
      // then steeply, and comes down round and round: not far from where it was left.
      this.loose += dt;
      this.gCmd = gamma;
      free = false;
      ask = Math.abs(this.bank) < rad(100) ? this.list * rad(16) * smooth(0.3, 2.5, this.loose) : 0;
    } else {
      const cg = Math.cos(gamma);
      const q = Math.max(KQ * V * V, 0.01);
      // Which way up its lift is: 1 with its top to the sky, 0 on its side (or going straight up or
      // down), -1 on its back. (Its top and the sky are both squared off against the way it is going.)
      let up = 0;
      if (V > 1 && cg > 0.08) {
        const ix = vx / V, iy = vy / V, iz = vz / V;
        const d = this.ux * ix + this.uy * iy + this.uz * iz;
        up = clamp((this.uy - d * iy) / (Math.sqrt(Math.max(1e-6, 1 - d * d)) * cg), -1, 1);
      }
      if (pull !== 0) this.letGo = 0.35;
      else this.letGo -= dt;
      if (this.letGo > 0) {
        // The stick is being held, or was a moment ago (its path is still coming straight): whatever
        // climb or dive comes of that is what it will be left in.
        this.gCmd = gamma;
        this.climbOut = false;
      } else {
        // The stick let go: it keeps the climb or the dive it was left in.
        if (this.climbOut) {
          // (just off the ground with the engine pulling: a gentle climb, enough to clear what is at the
          // end of the strip, and level once it is clear)
          this.gCmd += (rad(8) * (1 - smooth(22, 36, this.agl)) - this.gCmd) * (1 - Math.exp(-dt / 0.3));
          if (this.agl > 36 || P <= 0.5) this.climbOut = false;
        }
        // A dive left alone comes out of itself as it gathers speed, the way a real one does. And a climb
        // left alone is eased off as its speed goes, down to the steepest the engine can keep up (with no
        // engine, to a glide): it takes a hand on the stick to stall it.
        if (this.gCmd < 0) this.gCmd *= Math.exp((-dt * smooth(STALL_V + 2, 34, V)) / 2.5);
        const steepest = lerp(rad(-8), HOLD, smooth(STALL_V + 0.5, STALL_V + 7, V));
        if (this.gCmd > steepest) this.gCmd += (steepest - this.gCmd) * (1 - Math.exp(-dt / 0.3));
      }
      // (as high as it goes: the climb is taken away, and then a little more; and the air up there will
      // not be climbed through whatever the stick says: see `thin` in fly)
      const top = smooth(this.ceiling - 160, this.ceiling, this.height);
      this.thin = top + smooth(this.ceiling, this.ceiling + 120, this.height);
      if (top > 0) this.gCmd = Math.min(this.gCmd, lerp(HOLD, rad(-4), top));
      if (top > 0.8 && pull > 0 && !this.told.high) {
        this.told.high = true;
        this.eng.hud.toast('This is as high as it goes', 3.5);
      } else if (top <= 0) this.told.high = false;
      // The lift it takes to carry it, and to bend its path back to the one being kept. More of it in a
      // turn, so that a bank by itself is a level turn. Less than none on its back, where it is pushed to
      // stay up. On its side there is nothing the wing can do about its weight, and nothing is asked.
      const bend = clamp(1.5 * (this.gCmd - gamma), -0.7, 0.7);
      const share = Math.abs(up) > CARRY ? 1 / up : up / (CARRY * CARRY);
      const most = Math.min(CL0 + CLA * A_HI, (N_MAX * G) / q);
      const least = Math.max(CL0 + CLA * A_LO, (-N_MIN * G) / q);
      let cl = clamp(((V * bend + G * cg) * share) / q, least, most);
      // The stick: back for all the wing has, which is what pulls it round a turn and over the top of a
      // loop; forward for what it has the other way up.
      if (pull > 0) cl = lerp(cl, most, pull);
      else if (pull < 0) cl = lerp(cl, least, -pull);
      this.aCmd += ((cl - CL0) / CLA - this.aCmd) * (1 - Math.exp(-dt / 0.12));

      // A long way from home there is nothing more to see, and nothing to stop anybody going to look:
      // it is said once, and that is all.
      const far = Math.hypot(this.nest.x - this.x, this.nest.z - this.z);
      if (far > this.range && !this.told.far) {
        this.told.far = true;
        this.eng.hud.shout('OFF THE MAP');
      } else if (far < this.range - 150) this.told.far = false;
      // (A stick that was already over when it left the ground was steering it along the ground. It is
      // not taken for a wish to roll until it has been let go, or the ground is well below: or every
      // take-off with a turn in it would end on a wing tip.)
      if (this.steered && (Math.sign(this.steerIn) !== this.steered || this.agl > 6 || this.aloft > 2)) this.steered = 0;
      if (this.steerIn && !this.steered) {
        // The stick from side to side rolls it, for as long as it is held: there is no bank it stops at.
        free = false;
        ask = this.steerIn * ROLL * smooth(0, 0.5, this.aloft);
      }
    }
    this.rollAsk = ask;
    this.rollFree = free;
    // what the surfaces are seen to do (and the stick in the cabin with them)
    const k = 1 - Math.exp(-dt / 0.08);
    const roll = this.grounded ? this.steerIn * 0.5 : clamp(ask / ROLL, -1, 1);
    this.aileron += (roll - this.aileron) * k;
    this.elevator += (clamp(pull * 0.75 + (this.aCmd - A_RUN) * 1.4, -1, 1) - this.elevator) * k;
    this.rudder += ((this.grounded ? this.steerIn : clamp(this.aileron * 0.4, -1, 1)) - (slipping && !this.grounded ? 0.8 : 0) - this.rudder) * k;
  }

  /** One short step of the air, the ground and the water. */
  private fly(h: number, solid: Solid, water: number | null) {
    // its own axes in the world: the way its nose points, its own up, and its right-hand side
    const fx = this.fx, fy = this.fy, fz = this.fz;
    const ux = this.ux, uy = this.uy, uz = this.uz;
    const rx = this.rx, ry = this.ry, rz = this.rz;
    let ax = 0, ay = -G, az = 0;
    let aP = 0, aB = 0, aY = 0;
    const vx = this.vx, vy = this.vy, vz = this.vz;
    const V = Math.hypot(vx, vy, vz);
    const P = this.power * this.running;
    const still = this.settling;

    // -- the air: lift at right angles to the way it is going, drag against it, and the propeller along its nose
    const along = vx * fx + vy * fy + vz * fz;
    const upw = vx * ux + vy * uy + vz * uz;
    const side = vx * rx + vy * ry + vz * rz;
    const flying = V > 0.5 && !still;
    const alpha = flying ? Math.atan2(-upw, Math.abs(along) + 0.05) : 0;
    const beta = flying ? Math.atan2(side, Math.abs(along) + 0.05) : 0;
    this.alpha = alpha;
    const back = along < -0.5;
    // (over its ceiling there is less and less air: for the wing, and for the propeller)
    const rare = 1 - 0.85 * clamp(this.thin - 1);
    if (flying) {
      const q = KQ * V * V * rare;
      const cl = back ? 0 : liftCoef(alpha);
      // (shut right down the propeller is a brake; with the lever held back, it is flown a little sideways to come down)
      const cd = back ? 1.2 : dragCoef(alpha, cl) + (P < 0.08 ? 0.014 : 0) + (this.braking && !this.grounded ? 0.09 : 0);
      const k = upw / (V * V);
      const lx = ux - vx * k, ly = uy - vy * k, lz = uz - vz * k;
      const L = (q * cl) / (Math.hypot(lx, ly, lz) || 1);
      const D = (q * cd) / V;
      const S = -q * CY * beta;
      ax += lx * L - vx * D + rx * S;
      ay += ly * L - vy * D + ry * S;
      az += lz * L - vz * D + rz * S;
      // (coming up to as high as it goes, climbing is made hard work whatever the stick says)
      if (this.thin > 0 && vy > 0) ay -= vy * 2 * Math.min(1, this.thin);
    }
    // (a propeller with its tips in the water pulls nothing: a plane on its belly in the sea stays there,
    // and so does one on floats that has finished up in it on its back)
    const drowned = this.undercarriage === 'floats' ? (this.afloat > 0.05 && uy < 0.3 ? 0 : 1) : 1 - clamp(this.afloat / 3);
    const T = still || this.daze > 0 ? 0 : this.running * drowned * rare * Math.max(0, PULL_IDLE + this.power * (PULL - PULL_FADE * Math.max(0, along)));
    ax += fx * T;
    ay += fy * T;
    az += fz * T;

    // -- the ground and the water: a spring under each foot, and something much harder under the rest of it
    let push = 0, scrape = 0, afloat = 0;
    const dragged = this.dragging;
    let dragging = false;
    let crash = 0;
    const g0 = solid.floor(this.x, this.z, this.y + 1.5);
    const under = Math.max(g0, water ?? -Infinity);
    this.agl = under > -1e8 ? this.y - under - this.rest.h : 1e4;
    const floats = this.undercarriage === 'floats';
    // (how it is turning, as one turn about one line in the world)
    const wx = rx * this.wPitch + fx * this.wBank - ux * this.wYaw, wy = ry * this.wPitch + fy * this.wBank - uy * this.wYaw, wz = rz * this.wPitch + fz * this.wBank - uz * this.wYaw;
    if (this.agl < 9) {
      const F = this.feet;
      const total = this.pts.length + HULL.length;
      let hx0 = 0, hy0 = 0, hz0 = 0, hx1 = 0, hy1 = 0, hz1 = 0, hx2 = 0, hy2 = 0, hz2 = 0, lie = 0;
      for (let i = 0; i < total; i++) {
        const foot = i < this.pts.length;
        const b = foot ? this.pts[i] : HULL[i - this.pts.length];
        const ox = rx * b[0] + ux * b[1] - fx * b[2];
        const oy = ry * b[0] + uy * b[1] - fy * b[2];
        const oz = rz * b[0] + uz * b[1] - fz * b[2];
        const px = this.x + ox, py = this.y + oy, pz = this.z + oz;
        const g = solid.floor(px, pz, (foot && this.on[i] ? Math.max(this.found[i], py) : py) + 1.1);
        // floats ride on the water, and so does the body of any plane that is put down in it (nose, belly,
        // wing tips and tail); wheels and skis go through it to whatever is underneath
        const swims = water !== null && water > g && (!foot || floats);
        const top = swims ? (water as number) : g;
        if (foot && i < 3) {
          // (three feet say how the ground lies)
          if (top > -1e8) lie++;
          if (i === 0) {
            hx0 = px;
            hy0 = top;
            hz0 = pz;
          } else if (i === 1) {
            hx1 = px;
            hy1 = top;
            hz1 = pz;
          } else {
            hx2 = px;
            hy2 = top;
            hz2 = pz;
          }
        }
        const depth = top - py;
        if (depth <= 0) {
          if (foot) this.on[i] = false;
          continue;
        }
        if (foot) {
          this.on[i] = true;
          this.found[i] = g > -1e8 ? g : py;
        }
        const nx = swims ? 0 : this.nx, ny = swims ? 1 : this.ny, nz = swims ? 0 : this.nz;
        // how fast this part of it is going into what it has met
        const pvx = vx + wy * oz - wz * oy, pvy = vy + wz * ox - wx * oz, pvz = vz + wx * oy - wy * ox;
        const into = -(pvx * nx + pvy * ny + pvz * nz);
        const tail = foot && !floats && i === 2;
        // The moment a push here has about its middle, for a push of one: about its wing, and about its
        // nose. A push far out (a wing tip, the top of the fin) turns it much more than it lifts it, so
        // its damper is kept down to what stops that part of it within this step. One any stiffer throws
        // it back the way it came, harder each time: on a wing tip or on its back it would never lie still.
        const kx = oy * nz - oz * ny, ky = oz * nx - ox * nz, kz = ox * ny - oy * nx;
        const armP = kx * rx + ky * ry + kz * rz, armB = kx * fx + ky * fy + kz * fz;
        const most = 0.6 / (h * (1 + (armP * armP) / KY2 + (armB * armB) / KX2));
        let f: number;
        if (swims) f = foot ? F.k * Math.min(depth, F.travel) + Math.min(F.c, most) * into : FLOAT_K * Math.min(depth, 1.3) + Math.min(FLOAT_C, most) * into;
        else if (foot && !floats) f = (tail ? F.tailK : F.k) * depth + Math.min(tail ? F.tailC : F.c, most) * into + Math.max(0, depth - F.travel) * 190;
        else f = HULL_K * depth + Math.min(HULL_C, most) * into;
        f = clamp(f, 0, 120);
        if (f <= 0) continue;
        if (swims) afloat += f;
        else if (foot && !floats) push += f;
        else scrape += f;
        if (into > this.hit) this.hit = into;
        if (!swims && !(foot && !floats)) {
          // (meeting the ground with anything but a foot is a knock; going on dragging along it is not another)
          dragging = true;
          const knock = dragged ? (into > 3 ? into : 0) : into + (Math.hypot(pvx, pvz) > 3 ? Math.hypot(pvx, pvz) * 0.25 : 0);
          if (knock > this.bump) this.bump = knock;
          if (knock > crash) crash = knock;
        } else if (!swims && into > crash) crash = into;
        // (water is not soft to anything that meets it fast)
        else if (swims && into - 2.5 > crash) crash = into - 2.5;
        ax += nx * f;
        ay += ny * f;
        az += nz * f;
        // and what that does to its attitude: the moment of the push about its middle
        aP += (armP * f) / KY2;
        aB += (armB * f) / KX2;
      }
      if (lie === 3) {
        // the lie of the ground under its feet: left to right, crossed with left to tail
        const ex = hx1 - hx0, ey = hy1 - hy0, ez = hz1 - hz0;
        const gx = hx2 - hx0, gy = hy2 - hy0, gz = hz2 - hz0;
        const nx = ey * gz - ez * gy, ny = ez * gx - ex * gz, nz = ex * gy - ey * gx;
        const l = Math.hypot(nx, ny, nz);
        if (l > 1e-6) {
          const up = ny < 0 ? -1 : 1;
          const level = (ny * up) / l > 0.6;
          this.nx = level ? (nx * up) / l : 0;
          this.ny = level ? (ny * up) / l : 1;
          this.nz = level ? (nz * up) / l : 0;
        }
      }
    } else this.on.fill(false);
    this.push = push;
    this.scrape = scrape;
    this.afloat = afloat;
    this.dragging = dragging;

    // -- what holds it where it touches: tyres, skis, floats, or its own skin dragging
    const holdN = push + scrape + afloat;
    if (holdN > 0 && !still) {
      const nx = this.nx, ny = this.ny, nz = this.nz;
      // along the ground the way it points, and across it to its right
      const d = fx * nx + fy * ny + fz * nz;
      let tx = fx - nx * d, ty = fy - ny * d, tz = fz - nz * d;
      const tl = Math.hypot(tx, ty, tz) || 1;
      tx /= tl;
      ty /= tl;
      tz /= tl;
      const sx = ty * nz - tz * ny, sy = tz * nx - tx * nz, sz = tx * ny - ty * nx;
      const vf = vx * tx + vy * ty + vz * tz;
      const vs = vx * sx + vy * sy + vz * sz;
      const feel = SURFACES[this.surface] ?? SURFACES.dirt;
      let grip = 0, drag = 0, turn = 0;
      const wheels = this.undercarriage === 'wheels';
      if (push > 0) {
        if (wheels) {
          grip = 0.9 * feel.grip * push;
          drag = (0.03 * feel.roll + (this.braking ? 0.5 * feel.grip : 0)) * push;
          // the tail wheel and the rudder turn it: less sharply the faster it goes, and it will swing round on the spot with some engine
          turn = this.steerIn * (rad(52) * smooth(0.2, 2.5, Math.abs(vf)) / (1 + Math.abs(vf) / 9) + rad(34) * smooth(0, 0.3, P) * (1 - smooth(0.5, 3, Math.abs(vf))));
        } else {
          const mu = SKI[this.surface] ?? 0.42;
          grip = (mu < 0.1 ? 0.38 : 0.6) * push;
          drag = (mu + (this.braking ? 0.13 : 0)) * push;
          // skis have nothing to steer with but the rudder, in whatever wind there is over it
          turn = this.steerIn * rad(36) * clamp((Math.abs(vf) + 9 * P) / 10);
        }
      }
      if (scrape > 0) {
        // anything that is not a foot (a float on dry land is not one either) drags: hard, but it is a
        // skid and not a wall, however hard it came down
        grip += SCRAPE * Math.min(scrape, 2 * G);
        drag += SCRAPE * Math.min(scrape, 2 * G);
      }
      // (just after a crash it is ploughing a furrow, whatever it is standing on)
      if (this.daze > 0) drag += 0.45 * (push + scrape);
      let across = clamp(-vs * 12, -grip, grip);
      let slow = drag;
      if (afloat > 0) {
        // the floats do not care to go sideways, and the water holds them back: least once they are up and skimming
        const w = Math.min(1.5, afloat / G);
        across += -vs * 3 * w;
        // (floats get up on their step as they gather way, and then there is much less of them in it)
        slow += w * (floats ? (0.42 + 0.021 * vf * vf) * (1 - 0.62 * smooth(7, 14, Math.abs(vf))) : 1.3 + 0.09 * vf * vf);
        turn += this.steerIn * rad(27) * clamp(Math.abs(vf) / 2 + P, 0.2, 1) * (floats ? 1 : 0);
        this.wet = w;
      } else this.wet = 0;
      // it stays where it is unless something pushes harder than what holds it; else it is slowed, and never turned round by being slowed
      const pushed = ax * tx + ay * ty + az * tz;
      let alongA: number;
      if (Math.abs(vf) < 0.3 && Math.abs(pushed) < slow) alongA = -pushed - vf / h;
      else alongA = -Math.sign(vf || pushed) * Math.min(slow, Math.abs(vf) / h + Math.abs(pushed));
      ax += tx * alongA + sx * across;
      ay += ty * alongA + sy * across;
      az += tz * alongA + sz * across;
      // what holds its feet tips the rest of it: nose down under the brakes, and over toward the way it slides
      const arm = this.rest.h;
      aP += (alongA * arm * (afloat > 0 && push <= 0 ? (floats ? 0.4 : 0.12) : 1)) / KY2;
      aB -= (across * arm * 0.6) / KX2;
      const firm = clamp((push + afloat) / G);
      aY += (turn * Math.sign(vf > -0.5 ? 1 : -1) - this.wYaw) * 7 * firm;
      if (scrape > 0) {
        // (lying on anything but its feet it is not going to rock for long, whichever way up it is lying)
        const lain = clamp(scrape / G);
        aY -= this.wYaw * 3 * lain;
        aP -= this.wPitch * 2.5 * lain;
        aB -= this.wBank * 2.5 * lain;
      }
    }

    // -- its surfaces. The tail keeps the wing at the angle the stick asks for and the nose pointing the
    // way it is going. Both are measured against the air, about the plane's own axes: it is all one to
    // them which way up it is, which is why it can be looped and rolled.
    const tailWind = Math.max(0, along) + 5 * P;
    const auth = still ? 0 : clamp((tailWind / 22) ** 2, 0, 1.5);
    const authW = still ? 0 : clamp((Math.max(0, along) / 22) ** 2, 0, 1.5);
    let led = false;
    if (V > 2.5 && !back && !still) {
      // The way it is going is itself turning, as its lift and its weight bend its path: so much about
      // its wing, so much about its fin. The nose is kept up with that (or the wing would lose its angle
      // as soon as it began to pull).
      const k = this.led ? Math.min(1, h * 18) : 1;
      const tx = (vy * az - vz * ay) / (V * V), ty = (vz * ax - vx * az) / (V * V), tz = (vx * ay - vy * ax) / (V * V);
      this.pathP += (clamp(tx * rx + ty * ry + tz * rz, -3, 3) - this.pathP) * k;
      this.pathY += (clamp(-(tx * ux + ty * uy + tz * uz), -3, 3) - this.pathY) * k;
      led = true;
      const rateP = clamp(8 * (this.aCmd - alpha), -1.3, 1.3) + clamp(this.pathP, -2, 2);
      const rateY = clamp(5 * beta, -1.2, 1.2) + clamp(this.pathY, -1.5, 1.5);
      aP += clamp((rateP - this.wPitch) * 12, -PITCH_T * auth, PITCH_T * auth);
      // (on the ground its feet decide which way it points, and the fin only helps)
      const fin = holdN > 0 ? 0.3 : 1;
      aY += clamp((rateY - this.wYaw) * 10, -YAW_T * auth * fin, YAW_T * auth * fin);
    }
    this.led = led;
    if (!led) this.pathP = this.pathY = 0;
    if (!still) {
      // Rolling. On the ground and on the water the wings are held level. In the air they go round as
      // fast as the stick asks, for as long as it asks; let go, they stay as they are, unless that is
      // nearly level and the right way up, and then they come level.
      let rateB = this.rollAsk;
      if (holdN > 0) rateB = clamp(-3.6 * this.bank, -rad(72), rad(72));
      else if (this.rollFree) {
        // (Staying as they are means against the horizon. Pulled round a turn with its nose above the
        // horizon it would steepen its own bank, and with its nose below would take its bank off, if the
        // wings were only kept from rolling about the nose: so they are rolled against that by as much.
        // Not near straight up or down, where there is no bank to speak of.)
        const flat = 1 - fy * fy;
        if (uy > 0 && Math.abs(fy) < 0.85 && Math.abs(this.bank) < LEVEL) rateB = clamp(-2.5 * this.bank, -rad(40), rad(40));
        else rateB = flat > 0.12 ? clamp(((this.wPitch * ry - this.wYaw * uy) * fy) / flat, -0.9, 0.9) * smooth(0.12, 0.3, flat) : 0;
      }
      aB += clamp((rateB - this.wBank) * 14, -ROLL_T * authW, ROLL_T * authW);
      if (holdN <= 0) {
        // With no air over it to speak of it is nose-heavy: its nose swings toward the ground, whichever
        // way up it is, and it comes the right way up, slowly. (Flown backwards, it swings round too.)
        const limp = back ? 1 : (1 - clamp(V / STALL_V)) ** 2;
        aP -= 1.5 * uy * limp + this.wPitch * 0.6;
        aY -= 1.5 * ry * limp + this.wYaw * 0.8 * (1 - clamp(auth));
        aB += 0.7 * ry * limp - this.wBank * 0.9;
        // past the stall, either way up, the nose goes toward the way it is falling whatever the stick says
        if (alpha > A_STALL) aP -= clamp((alpha - A_STALL) / 0.12, 0, 1.6);
        else if (alpha < A_NEG) aP += clamp((A_NEG - alpha) / 0.12, 0, 1.6);
        // (and falling sideways with nothing coming over its tail, the fin still turns it into the fall)
        aY += clamp(beta / 0.5, -1, 1) * 1.5 * clamp(V / 22) * (1 - clamp(auth));
      }
    } else {
      // (being stood on its feet: nothing but its weight and its springs, and those well damped)
      aP -= this.wPitch * 9;
      aB -= this.wBank * 9;
      ay -= vy * 6;
    }

    // -- and so it moves
    this.vx = vx + ax * h;
    this.vy = vy + ay * h;
    this.vz = vz + az * h;
    if (crash > 6.5 && this.daze <= 0 && !still) {
      // A crash: it does not bounce back into the air off its nose. Most of what it had goes into the
      // noise, the engine coughs for a moment, and what is left is a skid.
      this.daze = 2;
      this.bump = Math.max(this.bump, crash);
      const keep = 0.5;
      this.vx *= keep;
      this.vz *= keep;
      if (this.vy > 1) this.vy = 1;
      this.wPitch *= 0.3;
      this.wBank *= 0.3;
    }
    this.wPitch += aP * h;
    this.wBank += aB * h;
    this.wYaw += aY * h;
    // (nothing stops it short of any attitude: it will go over on its back if that is where it is put)
    this.turn(h);
    if (still) {
      this.vx = this.vz = this.wYaw = 0;
      this.y += this.vy * h;
      return;
    }
    this.x += this.vx * h;
    this.y += this.vy * h;
    this.z += this.vz * h;

    // -- walls: it does not go through them, and it does not like meeting them
    const p = this.probe;
    p.x = this.x;
    p.z = this.z;
    if (solid.push(p, this.y - 0.5, 1.25, WALLS)) {
      const dx = p.x - this.x, dz = p.z - this.z;
      const dl = Math.hypot(dx, dz);
      if (dl > 1e-6) {
        const into = -(this.vx * dx + this.vz * dz) / dl;
        this.x = p.x;
        this.z = p.z;
        if (into > 0) {
          this.vx += (dx / dl) * into * 1.25;
          this.vz += (dz / dl) * into * 1.25;
          if (into > 2) {
            // it loses most of what it had, and the nose is knocked round
            const keep = into > 8 ? 0.45 : 0.75;
            this.vx *= keep;
            this.vz *= keep;
            this.wYaw += ((dx * rx + dz * rz) / dl) * Math.min(1.5, into * 0.12);
            this.bump = Math.max(this.bump, into);
          }
        }
      }
    }
  }

  /** Stand it on its feet on whatever is really under it, at rest. */
  private plant(solid: Solid, water: number | null) {
    this.stood = true;
    const g = Math.max(solid.floor(this.x, this.z, this.y + 2), water ?? -Infinity);
    // (nothing under it at all: it is left as it was put)
    if (g < -1e8 || this.y - g > 6) return;
    const was = this.dozing;
    this.settle(solid, water);
    this.dozing = was;
    this.camY = this.y;
    // (stood where it is kept, that is how it is kept from now on)
    const h = this.nest;
    if (Math.abs(this.x - h.x) + Math.abs(this.z - h.z) < 0.01) Object.assign(h, { y: this.y, pitch: this.pitch, bank: this.bank });
    this.sync();
  }

  /** Let it sink onto its feet with nothing else going on, until it is still. */
  private settle(solid: Solid, water: number | null) {
    this.settling = true;
    this.vx = this.vy = this.vz = this.wPitch = this.wBank = this.wYaw = 0;
    for (let i = 0; i < 360; i++) {
      this.fly(1 / 60, solid, water);
      if (i > 40 && Math.abs(this.vy) < 0.004 && Math.abs(this.wPitch) + Math.abs(this.wBank) < 0.004) break;
    }
    this.settling = false;
    this.vx = this.vy = this.vz = this.wPitch = this.wBank = this.wYaw = 0;
    this.hit = this.bump = 0;
    this.aloft = 0;
  }

  /** Is it stuck where it cannot get going from? Then say that the horn key takes it home. */
  private plight(dt: number) {
    if (this.airspeed > 3 || !this.grounded) {
      this.jam = 0;
      if (this.airspeed > 6) this.stuck = this.told.stuck = false;
      return;
    }
    const floats = this.undercarriage === 'floats';
    // on its nose or a wing tip, a float on dry land, a wheel or a ski in the water, or pulling hard and going nowhere
    const wrong = this.scrape > 1.5 || (floats ? this.afloat < 0.5 && this.scrape > 0.3 : this.afloat > 1) || Math.abs(this.bank) > 0.35 || this.pitch < -0.25;
    const bogged = this.power * this.running > 0.7 && this.airspeed < 0.8;
    if (wrong || bogged) this.jam += dt;
    else {
      // (it has come right by itself: flopped back onto its wheels, say)
      this.jam = Math.max(0, this.jam - dt);
      if (this.jam <= 0) this.stuck = this.told.stuck = false;
    }
    if (this.jam > (wrong ? 1.6 : 4)) {
      this.stuck = true;
      if (!this.told.stuck && this.occupied) {
        this.told.stuck = true;
        this.eng.hud.toast(this.eng.touch ? 'Stuck fast? The horn takes it home' : 'Stuck fast? H takes it home', 6);
      }
    }
  }

  /** The engine's revs, the propeller, the wheels: what the model and the voice go by. */
  private workings(dt: number) {
    const P = this.power * this.running;
    const V = this.airspeed;
    // revs: mostly the lever, a little the air driving the propeller round
    const rev = clamp(0.72 * Math.pow(P, 0.85) + 0.2 * P * (V / 42) + 0.1 * (V / 42));
    this.rpm += (rev - this.rpm) * (1 - Math.exp(-dt / 0.18));
    this.revs = (620 + 2050 * this.rpm) * this.running;
    const gamma = V > 1 ? Math.asin(clamp(this.vy / V, -1, 1)) : 0;
    this.load = clamp(P * (0.5 + 0.5 * (1 - V / 45)) + P * Math.max(0, Math.sin(gamma)) * 1.4 - Math.max(0, -Math.sin(gamma)) * 0.5 * P);
    this.throttle = this.power;
    this.steer = this.aileron;
    // the starter turns it over slowly; then it is the engine's
    const cranking = this.occupied && this.running < 0.5 ? 2.4 * smooth(0, 0.3, this.starter) : 0;
    this.turns = Math.max(this.revs / 60, cranking, this.running > 0 ? 0 : this.turns * Math.exp(-dt * 2.2));
    if (this.turns < 0.15) this.turns = 0;
    this.turned = (this.turned + this.turns * dt * Math.PI * 2) % (Math.PI * 2 * 64);
    if (this.grounded && this.undercarriage === 'wheels') this.rolled = (this.rolled + (this.speed * dt) / 0.34) % (Math.PI * 2 * 64);
  }

  /** The camera behind it has some weight of its own, and goes with it into a climb, a dive and a turn. */
  private trail(dt: number) {
    const V = this.airspeed;
    const hs = Math.hypot(this.vx, this.vz);
    // It looks along the way the thing is going, once it is going anywhere. But not while the thing is on
    // its back, or going straight up or down. Over the top of a loop the way it is going swings right
    // round, and a camera that swung round after it (twice in every loop) would show a blur and no
    // loop. So it stays where it was, level, and watches the plane go up, over and round in front of
    // it; and a roll the same. Flown on its back for longer than any loop takes, the camera comes
    // round behind it after all.
    // (On its side and going along level it is followed as usual: that is a steep turn, and the turn is
    // the thing to see.)
    this.onBack = this.uy < -0.3 && !this.grounded ? this.onBack + dt : 0;
    let want = this.heading;
    let keen = 1;
    if (!this.grounded) {
      want = hs > 0.5 ? deg(Math.atan2(this.vx, -this.vz)) : this.camYaw;
      const flat = hs / Math.max(V, 1);
      const upright = Math.max(smooth(0.1, 0.3, this.uy), smooth(4, 5.5, this.onBack));
      keen = clamp((hs - 6) / 8) * Math.max(smooth(0.25, 0.6, flat) * upright, smooth(0.8, 0.95, flat) * smooth(-0.5, -0.1, this.uy));
    }
    const d = ((((want - this.camYaw) % 360) + 540) % 360) - 180;
    this.camYaw += d * (1 - Math.exp(-dt * lerp(2.6, 4.2, clamp(V / 40)) * keen));
    const k = Math.min(1, dt * 2.2);
    this.camBack += (1 + 0.22 * smooth(8, 42, V) - this.camBack) * k;
    this.camFov += (9 * smooth(14, 44, V) - this.camFov) * k;
    // its height is followed closely enough that a dive does not leave it behind
    const dy = this.y - this.camY;
    this.camY += dy * Math.min(1, dt * 7);
    if (Math.abs(this.y - this.camY) > 7) this.camY = this.y - Math.sign(dy) * 7;
    // a jolt when it comes down or hits something, that rings for a moment; and the shudder of a stall
    if (this.landed > 1.2) this.shakeV -= Math.min(3.5, this.landed * 0.5);
    this.shakeV += (-this.shake * 200 - this.shakeV * 15) * dt;
    this.shake = clamp(this.shake + this.shakeV * dt, -0.6, 0.6);
    const buffet = this.stall * Math.sin(this.time * 61) * Math.sin(this.time * 23) * 0.07;
    this.jolt = this.shake + buffet;
    const seat = this.eng.explore.vehicle === this && this.eng.explore.seat;
    const gamma = V > 3 ? Math.asin(clamp(this.vy / V, -1, 1)) : 0;
    // From the seat the view has the plane's own attitude, whole (the engine asks `seatView` for it; these
    // two are the same thing as angles). From behind it has some of its climb, and a little of the lean
    // of its wings: never more than a little, and none of it with the plane on its back, so that a roll
    // is something to watch and not something the whole world does.
    const tip = seat ? deg(this.pitch) : this.grounded ? 0 : deg(gamma) * 0.55;
    const lean = seat ? deg(this.bank) : deg(Math.asin(clamp(-this.ry, -1, 1))) * 0.3;
    const q = seat ? 1 : Math.min(1, dt * 3.5);
    this.camPitch += (tip - this.camPitch) * q;
    this.camRoll += (lean - this.camRoll) * (seat ? 1 : Math.min(1, dt * 5));
  }

  /** Tell its voices how things stand: the engine and the air (ours), and its feet on the ground (the Vehicle's). */
  private speak(dt: number) {
    const e = this.eng;
    const cam = e.camera.position;
    const far = Math.hypot(cam.x - this.x, cam.y - this.y, cam.z - this.z);
    const inside = e.explore.vehicle === this && e.explore.seat;
    const s = this.heard;
    // (flying on by itself, its engine sounds as it did with somebody in it: nobody has shut it off)
    s.on = this.occupied || this.adrift;
    s.running = this.running;
    s.rev = this.rpm;
    s.load = this.load;
    s.airspeed = this.airspeed;
    s.stall = this.stall;
    s.airborne = this.airborne;
    s.water = this.wet * clamp(Math.hypot(this.vx, this.vz) / 9);
    s.splash = this.splash;
    s.crash = this.knocked;
    s.inside = inside;
    s.far = far;
    this.sound.update(s, dt);
    const skis = this.undercarriage === 'skis';
    const floats = this.undercarriage === 'floats';
    const onFeet = this.grounded && (this.push > 0 || this.afloat > 0.05);
    const hs = Math.hypot(this.vx, this.vz);
    this.slip = onFeet ? (skis ? 1.7 + hs * 0.04 : clamp(Math.abs(this.vx * Math.cos(rad(this.heading)) + this.vz * Math.sin(rad(this.heading))) / 3, 0, 2.5)) : 0;
    const m = this.trod;
    m.on = this.occupied;
    // (floats skim rather than plough: less of a roar than a boat's hull at the same speed)
    m.speed = onFeet || this.scrape > 0 ? (floats ? hs * 0.6 : hs) : 0;
    m.slip = this.slip;
    m.surface = this.surface;
    m.airborne = !onFeet && this.scrape <= 0;
    // Coming down: it is a light thing on soft tyres, so that a gentle landing still says so; a crash
    // is our own noise, and none of it is left to this voice. (On water it is all ours: a splash, not
    // a thump of tyres.)
    m.landed = floats || this.knocked > 6 ? 0 : Math.min(8, this.landed * 2.2);
    m.knocked = this.knocked > 6 ? 0 : Math.min(4, this.knocked);
    m.inside = inside;
    m.far = floats ? far + 10 : far;
    this.motor.update(m, dt);
  }

  /** Write position and attitude to the model, and stand its moving parts as they are. */
  override sync() {
    this.roll = -this.bank;
    super.sync();
    const p = this.posed;
    p.prop = this.turned;
    p.spin = this.turns;
    p.aileron = this.aileron;
    p.elevator = this.elevator;
    p.rudder = this.rudder;
    p.wheel = this.rolled;
    p.seat = this.eng.explore.vehicle === this && this.eng.explore.seat;
    p.lit = this.running > 0.3;
    p.time = this.time;
    this.model.pose(p);
  }
}
