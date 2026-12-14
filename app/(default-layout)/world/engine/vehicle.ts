// Something you can drive: a truck on the ground or a boat on the water.
// Like the walker (player.ts) it knows nothing about any one world; it asks
// the level's Solid where the ground and the walls are, and the level's
// Walk.surface what the ground is made of.
//
// A car here is a small, honest model of a car, cut down to what can be felt:
//   - it has momentum: its speed is a vector, and nothing changes it but its
//     tyres, the air, a slope or a wall
//   - each end's tyres can push so hard and no harder (more on tarmac, less
//     on snow, next to nothing on ice), and that one allowance is shared
//     between driving, braking and cornering. Under it the car goes where it
//     points; over it, it slides, and comes back when you ask for less
//   - an engine pulls through gears, so it takes a moment to get going
//   - the body rides on a spring and a damper at each corner: it squats,
//     dives and leans, takes off over a crest, and comes down with a thump
//   - nothing keeps it on its wheels. Thrown into a turn fast enough, taken
//     across a slope too steep for it or driven off a cliff, it goes over, and
//     from then on it is a box with corners, tumbling until it lies still
// A boat is simpler: it carries its way, turns about its middle, and heels.
import { Euler, type Object3D, Quaternion, Vector3 } from 'three';
import type { Deck } from './deck';
import type { Engine, Interactable } from './engine';
import { clamp, lerp, rad, smooth } from './math';
import { type MakeName, Motor } from './motor';
import type { Solid } from './solid';
import { SURFACES, type Surface, type SurfaceAt } from './surface';

export type { MakeName } from './motor';

/** how hard things fall (the walker's own figure) */
const FALL = 24;
/** How hard the ground holds a tyre, and how hard a slope pulls at a car. Gentler than the fall, or
 *  everything would corner like a racing car and no hill could be climbed. */
const HOLD = 14;
/** how much of a hill's pull is felt: less than all of it, so that a small truck can get up a
 *  mountainside it has slid down, and a descent does not run away with it */
const HILL = 0.6;
/** what rolling costs on a good road, as a share of HOLD (surface.ts multiplies it) */
const ROLL = 0.008;
const deg = (r: number) => (r * 180) / Math.PI;

interface Car {
  /** metres a second at the red line in each gear */
  gears: number[];
  reverse: number;
  /** m/s² it can pull in first gear, in the fat of the revs */
  pull: number;
  /** the share of that sent to the front wheels (0 = rear-wheel drive) */
  front: number;
  /** seconds a change of gear takes, with nothing pulling */
  shift: number;
  /** revs a minute: ticking over, and at the red line */
  idle: number;
  red: number;
  /** m/s² the engine holds it back at the red line with the foot off */
  engineBrake: number;
  /** the air: what it costs, per metre a second, per second */
  drag: number;
  /** m/s² the brakes can ask the tyres for */
  brake: number;
  /** degrees the front wheels turn at a crawl */
  lock: number;
  /** degrees a second they can be wound on */
  wind: number;
  /** how high its weight sits, metres: how much it squats, dives and leans */
  cg: number;
  /** how fast it bounces on its springs (times a second), and how soon that dies away (1 = at once) */
  hz: number;
  damp: number;
  /** how far a wheel can come up into its arch, and hang down out of it, from where it rests */
  bump: number;
  droop: number;
  /** tyres: grip against the surface's own figure; the back's grip against the front's; the angle
   *  (degrees) at which they grip best on tarmac */
  grip: number;
  tail: number;
  peak: number;
  /** how unwilling it is to swing round (1 = an ordinary car) */
  yaw: number;
  /** how much of a slide the steering takes up by itself */
  catch: number;
  /** How much harder a turn tips it flat out than at a crawl (1: no harder). At a walking pace no amount of
   *  lock will put it over, or nobody could turn round in a field; at speed, a wheel thrown hard over will. */
  tip: number;
  /** tonnes, for what it sounds like when it lands */
  weight: number;
}

interface Boat {
  /** m/s² of push at full throttle, standing still */
  push: number;
  top: number;
  reverse: number;
  /** degrees a second it turns at full rudder with water going past */
  turn: number;
  /** how firmly the hull refuses to go sideways (per second) */
  keel: number;
  /** rowed: the push comes in strokes */
  oars: boolean;
  weight: number;
}

const CARS: Record<'kei' | 'pickup' | 'buggy', Car> = {
  // a little cab-over truck: light, short, eager, four-wheel drive with most of it at the back
  kei: { gears: [7, 12, 17.5, 23.5], reverse: 6.5, pull: 5.8, front: 0.35, shift: 0.22, idle: 850, red: 6600, engineBrake: 1.5, drag: 0.0018, brake: 10, lock: 42, wind: 110, cg: 0.6, hz: 2.0, damp: 0.62, bump: 0.1, droop: 0.12, grip: 0.97, tail: 0.94, peak: 6.5, yaw: 1, catch: 0.55, tip: 2.4, weight: 0.75 },
  // a small old farm pickup: no great weight, soft on its springs, plenty of shove low down, and it turns in a field gate
  pickup: { gears: [8.5, 15, 22, 29], reverse: 7, pull: 6, front: 0.15, shift: 0.28, idle: 650, red: 5200, engineBrake: 1.9, drag: 0.0014, brake: 9.5, lock: 43, wind: 100, cg: 0.62, hz: 1.7, damp: 0.62, bump: 0.13, droop: 0.16, grip: 1.12, tail: 1, peak: 8, yaw: 1.05, catch: 0.5, tip: 3, weight: 1.2 },
  // a buggy: next to no weight, quick and bouncy, most of its drive at the back
  buggy: { gears: [8.5, 15, 21.5], reverse: 6, pull: 5.8, front: 0.3, shift: 0.16, idle: 1100, red: 7200, engineBrake: 1.3, drag: 0.0026, brake: 10, lock: 45, wind: 130, cg: 0.48, hz: 2.3, damp: 0.5, bump: 0.16, droop: 0.2, grip: 1.05, tail: 1.04, peak: 9, yaw: 0.85, catch: 0.6, tip: 3.3, weight: 0.4 },
};

const BOATS: Record<'outboard' | 'skiff', Boat> = {
  outboard: { push: 3.6, top: 11, reverse: 3, turn: 46, keel: 2.4, oars: false, weight: 0.5 },
  skiff: { push: 2.1, top: 3.8, reverse: 1.8, turn: 62, keel: 3, oars: true, weight: 0.2 },
};

export interface VehicleOptions {
  /** the thing that moves. Its origin is where it touches the ground; by
   *  default its front points down its own -Z (set `forward` otherwise). */
  object: Object3D;
  /** ('plane' is the Plane's own: see plane.ts) */
  kind: 'car' | 'boat' | 'plane';
  /** what sort of machine it is: its weight, its gearing and its voice follow from this.
   *  Default: 'kei' for a car, 'outboard' for a boat. */
  make?: MakeName;
  /** what the prompt says when you can get in: one word for what is done with it ("Drive", "Sail", "Pilot") */
  label: string;
  /** half its width and half its length, metres */
  half: [number, number];
  /** which way the model's front points, radians about Y (0 = its -Z) */
  forward?: number;
  /** top speed, m/s. A car's gearing is stretched or shortened to suit; a boat simply goes no faster. */
  maxSpeed?: number;
  /** boats: top speed astern */
  reverse?: number;
  /** boats: m/s² of push. (Cars take theirs from their make and the ground.) */
  accel?: number;
  /** boats: degrees per second at full rudder */
  turn?: number;
  /** no longer used: what a car's tyres hold comes from the ground it is on (surface.ts) */
  grip?: number;
  /** the camera when driving: metres behind and metres above */
  chase?: [number, number];
  /** the driver's eye, in the model's own space */
  seat?: [number, number, number];
  /** Where the driver's hips are, in the model's own space: where their figure is sat. Default: 0.62 m
   *  straight under `seat`. */
  rider?: [number, number, number];
  /** How much room there is over the driver's hips before a roof, metres. A figure that is taller than
   *  that sat down keeps its head (and its ears) under it. Default: no roof. */
  headroom?: number;
  /** What the driver's hands are on, in the model's own space, so that their figure can put them there:
   *  `at` the middle of a steering wheel, with its `radius` and how far its face is tipped up from
   *  looking squarely back at the driver (`lean`, radians: a car's is about 0.5, a lorry's flat wheel
   *  over 1); or, with no radius, the end of a tiller, which one hand takes. (A plane says where its
   *  stick is as it moves: Plane.grip.) Without it they hold a wheel of their own imagining. */
  helm?: { at: [number, number, number]; radius?: number; lean?: number } | null;
  /** boats: how far the hull sits below the waterline */
  draft?: number;
  /** Boats: how high the water stands at a place at this moment, where the level draws it with a swell
   *  and not flat. The hull then sits in that water where it is and lies to its slope, in place of
   *  a bob of its own, so that the sea it floats on is never drawn inside it. */
  swell?: ((x: number, z: number) => number) | null;
  /** Where somebody getting out is left standing, in the model's own space: on its own boards, if it
   *  has a `deck` to stand on. Default: a step to its left, on the ground. */
  out?: [number, number, number] | null;
  /** how close you must be to get in */
  reach?: number;
  /** cars: how far ahead of and behind the model's origin its axles are, metres
   *  (default: 0.64 of the half-length each way) */
  axles?: [number, number];
  /** cars: half the distance between the left wheels and the right (default: 0.85 of the half-width) */
  track?: number;
  /** cars: wheel radius, metres */
  wheel?: number;
  /** cars: the four wheels, if the model has them as things of their own, in the order front left,
   *  front right, back left, back right. Each must have its origin at its hub and its axle along its
   *  own X. They are rolled, steered and moved on the springs for you. */
  wheels?: Object3D[];
  /** cars: the corners of its body in the model's own space: what meets the ground once it is off its
   *  wheels. (Its wheels are added to them. Default: a box as wide and as long as `half`, and a cab over
   *  the driver's head.) */
  hull?: [number, number, number][];
}

/** One wheel, for a model that wants to show it. */
export interface Wheel {
  /** metres it has come up into its arch from where it rests (negative: hanging down) */
  travel: number;
  /** how far it has turned, radians */
  spin: number;
  /** it is touching the ground */
  grounded: boolean;
  /** (the engine's own: how far its spring was pushed at the last look) */
  e: number;
}

const OUT = [0, 0, 0];
const Y = new Vector3(0, 1, 0);
/** (scratch, for a car that is tumbling) */
const ARM = new Vector3();
const SPUN = new Vector3();
const AXIS = new Vector3();
const TURN = new Quaternion();
const BACK = new Quaternion();

/** Something you can drive: a truck on the ground or a boat on the water. */
export class Vehicle {
  x: number;
  y: number;
  z: number;
  /** degrees, like a player's yaw */
  heading: number;
  /** its speed is a vector: metres a second east and south, and up */
  vx = 0;
  vz = 0;
  vy = 0;
  /** the body's attitude, radians: nose up, and right side up */
  pitch = 0;
  roll = 0;
  /** somebody is at the wheel */
  occupied = false;
  /** it ran into something this frame (for a thump) */
  bumped = false;
  /** -1..1, for turning the front wheels or the tiller in the model */
  steer = 0;
  /** the front wheels' angle, radians, positive to the right */
  steerAngle = 0;
  throttle = 0;
  /** what it is standing on */
  surface: Surface = 'dirt';
  /** the rev counter: 0 at tick-over .. 1 at the red line; and the same in revs a minute */
  rpm = 0;
  revs = 0;
  /** -1 reverse, 1 and up going forward (an automatic: it is never out of gear while it is being driven) */
  gear = 1;
  /** +1 or -1 for the one frame in which it changes up or down */
  shifted = 0;
  /** 0..1: how hard the engine is working */
  load = 0;
  /** how near the tyres are to letting go sideways: 1 is the limit, more is a slide */
  slip = 0;
  /** how much faster the driven wheels are turning than the ground passes, m/s */
  spin = 0;
  /** no wheel is on the ground; and for how long, seconds */
  airborne = false;
  air = 0;
  /** how fast it came down (m/s), for the one frame in which it lands; 0 otherwise */
  landed = 0;
  /** how fast it ran into something (m/s), for the one frame in which it does */
  knocked = 0;
  /** (cars) It is off its wheels: tumbling, or lying where it came to rest. The horn sets it back on them,
   *  and so does anybody who walks up to it and uses it (see right()). */
  over = false;
  /** front left, front right, back left, back right */
  readonly wheels: Wheel[] = [0, 1, 2, 3].map(() => ({ travel: 0, spin: 0, grounded: true, e: 0 }));
  /** the camera that follows it has some weight of its own: where it looks from (degrees), how much
   *  further back and wider than usual, the height it follows, and a jolt when the thing lands */
  camYaw = 0;
  camBack = 1;
  camFov = 0;
  camY = 0;
  jolt = 0;
  /** Nose up and right side down, in degrees. A car follows the grade,
   * a plane climbs, dives and banks and a boat keeps a level horizon. */
  private grade = 0;
  camPitch = 0;
  camRoll = 0;
  readonly o: Required<Omit<VehicleOptions, 'object'>> & { object: Object3D };
  readonly interactable: Interactable;
  readonly motor: Motor;
  /** What of it somebody on foot can stand on and walk about on, and is carried along by (deck.ts): a
   *  boat's boards, a plane's floats and wings. Whoever builds its model gives it one; most have none. */
  deck: Deck | null = null;
  /** A movable working surface under a boat. */
  cradle: Deck | null = null;

  private car: Car | null = null;
  private boat: Boat | null = null;
  /** a car's own measurements, worked out once */
  private geo = { a: 1, b: 1, w: 0.7, L: 2, k2: 1, kp2: 1, kr2: 1, wF: 0.25, wR: 0.25, om2: 150, damp: 10, ix: 2, iy: 2, iz: 0.4 };
  /** A car that is over. The corners of its hull, measured from the middle of its weight (its wheels are
   *  the first four); which way up it is; how it is turning, radians a second about the world's own axes;
   *  where the middle of its weight is; the height each corner was last seen clear of the ground at; how
   *  long it has lain still, and how long it has been the right way up again; whether the driver has been
   *  told the way out. */
  private hull: Vector3[] = [];
  private att = new Quaternion();
  private tum = new Vector3();
  private heart = new Vector3();
  private clearAt: number[] = [];
  private lain = 0;
  private righted = 0;
  private hinted = false;
  /** the ground as it was last handed over, and where it last stood on it on all its wheels */
  private terrain: Solid | null = null;
  private tide: number | null = null;
  private lastStood = { x: 0, y: 0, z: 0, heading: 0, t: 0 };
  private center = new Vector3();
  /** where each wheel last found the ground, and whether there was any there at the last look */
  private under = [0, 0, 0, 0];
  private has = [true, true, true, true];
  private home: { x: number; y: number; z: number; heading: number; rotation: Euler };
  /** turning: radians a second, positive to the right */
  private yawV = 0;
  private pitchV = 0;
  private rollV = 0;
  private loadF = 0.5;
  private loadR = 0.5;
  private slopeP = 0;
  private slopeR = 0;
  private shiftT = 0;
  private sinceShift = 9;
  private pedal = 0;
  private gas = 0;
  private stroke = 0;
  private clock = 0;
  private thud = 0;
  private joltV = 0;
  private still = 0;
  private backing = 0;
  private asleep = false;
  /** it has just been put somewhere: stand it on its springs before anything else */
  private fresh = true;
  private wheelY: number[] = [];
  private wheelTurn = 1;
  private q = new Quaternion();
  private qf = new Quaternion();
  private eul = new Euler(0, 0, 0, 'YXZ');
  private tmp = new Vector3();

  constructor(private engine: Engine, options: VehicleOptions) {
    const isCar = options.kind === 'car';
    const make: MakeName = options.make ?? (isCar ? 'kei' : 'outboard');
    const [hw, hl] = options.half;
    this.o = {
      forward: 0,
      maxSpeed: 0,
      reverse: 0,
      accel: 0,
      turn: 0,
      grip: 1,
      chase: isCar ? [6.5, 2.8] : [8, 3.2],
      seat: [0, 1.3, 0],
      draft: 0.3,
      reach: 5,
      axles: [hl * 0.64, hl * 0.64],
      track: hw * 0.85,
      wheel: 0.3,
      wheels: [],
      headroom: 99,
      rider: [0, 0, 0],
      swell: null,
      out: null,
      helm: null,
      hull: [],
      ...options,
      make,
    };
    if (!options.rider) this.o.rider = [this.o.seat[0], this.o.seat[1] - 0.62, this.o.seat[2]];
    if (isCar) {
      const car = { ...(CARS[make as 'kei'] ?? CARS.kei) };
      if (options.maxSpeed) {
        // the same box, geared up or down: the top gear's red line sits a little beyond the speed asked for
        const k = (options.maxSpeed * 1.1) / car.gears[car.gears.length - 1];
        car.gears = car.gears.map((g) => g * k);
      }
      this.car = car;
      const [a, b] = this.o.axles;
      const w = this.o.track;
      const L = a + b;
      const om = Math.PI * 2 * car.hz;
      Object.assign(this.geo, { a, b, w, L, k2: a * b * car.yaw, kp2: a * b * 1.5, kr2: w * w * 1.35, wF: b / L / 2, wR: a / L / 2, om2: om * om, damp: 2 * car.damp * om });
      // (on its wheels it rocks about the ground under it; tumbling, it turns about the middle of its weight, which is easier)
      Object.assign(this.geo, { ix: Math.max(0.4, this.geo.kp2 - car.cg * car.cg), iy: this.geo.k2, iz: Math.max(0.25, this.geo.kr2 - car.cg * car.cg) });
      // what meets the ground when it is off its wheels: the tyres, and the corners of its body
      const top = this.o.seat[1] + 0.3;
      const zs = this.o.seat[2];
      const body: [number, number, number][] = options.hull ?? [[-hw, 0.45, -hl], [hw, 0.45, -hl], [-hw, 0.45, hl], [hw, 0.45, hl], [-hw * 0.8, top, zs - hl * 0.3], [hw * 0.8, top, zs - hl * 0.3], [-hw * 0.8, top, zs + hl * 0.3], [hw * 0.8, top, zs + hl * 0.3]];
      const tyres = [[-w - 0.1, 0.06, -a], [w + 0.1, 0.06, -a], [-w - 0.1, 0.06, b], [w + 0.1, 0.06, b]].map(([x, y, z]) => new Vector3(x, y - car.cg, z));
      // (the body's corners are given in the model's own space, which may face the other way)
      this.hull = tyres.concat(body.map(([x, y, z]) => new Vector3(x, y, z).applyAxisAngle(Y, this.o.forward).setY(y - car.cg)));
      this.clearAt = this.hull.map(() => 0);
      this.o.maxSpeed = options.maxSpeed ?? car.gears[car.gears.length - 1] * 0.9;
      this.o.reverse = car.reverse;
    } else {
      const boat = { ...(BOATS[make as 'outboard'] ?? BOATS.outboard) };
      if (options.maxSpeed) boat.top = options.maxSpeed;
      if (options.reverse) boat.reverse = options.reverse;
      if (options.accel) boat.push = options.accel;
      if (options.turn) boat.turn = options.turn;
      this.boat = boat;
      this.o.maxSpeed = boat.top;
      this.o.reverse = boat.reverse;
    }
    const ob = options.object;
    this.x = ob.position.x;
    this.y = ob.position.y;
    this.z = ob.position.z;
    this.heading = (-(ob.rotation.y - this.o.forward) * 180) / Math.PI;
    this.camYaw = this.heading;
    this.camY = this.y;
    this.center.copy(ob.position).setY(ob.position.y + 1);
    this.home = { x: this.x, y: this.y, z: this.z, heading: this.heading, rotation: ob.rotation.clone() };
    Object.assign(this.lastStood, { x: this.x, y: this.y, z: this.z, heading: this.heading });
    this.under.fill(this.y);
    // which way round the model's wheels roll: its own front may point down its +Z
    if (this.o.wheels.length) {
      ob.updateWorldMatrix(true, true);
      const p = this.o.wheels[0].parent ?? ob;
      const hr = rad(this.heading);
      p.getWorldDirection(this.tmp);
      this.wheelTurn = this.tmp.x * Math.sin(hr) - this.tmp.z * Math.cos(hr) > 0 ? 1 : -1;
      this.wheelY = this.o.wheels.map((wh) => wh.position.y);
      for (const wh of this.o.wheels) wh.rotation.order = 'YXZ';
    }
    this.motor = new Motor(engine.audio, make);
    this.interactable = {
      id: `vehicle-${options.label}`,
      label: () => (this.occupied ? 'Get out' : this.over ? 'Put it back on its wheels' : options.label),
      center: this.center,
      radius: Math.max(hw, hl) * 0.9,
      reach: this.o.reach + hl,
      walkOnly: true,
      marker: false,
      onClick: () => (this.over && !this.occupied ? this.right() : engine.board(this.occupied ? null : this)),
    };
  }

  /** Metres a second along its nose (negative going backwards). Setting it changes how fast it is
   *  going that way and leaves any sideways slide alone. */
  get speed() {
    const hr = rad(this.heading);
    return this.vx * Math.sin(hr) - this.vz * Math.cos(hr);
  }

  set speed(s: number) {
    const hr = rad(this.heading);
    const d = s - this.speed;
    this.vx += Math.sin(hr) * d;
    this.vz -= Math.cos(hr) * d;
  }

  /** What its speedometer says: kilometres an hour, whichever way it is going. */
  get kmh() {
    return Math.hypot(this.vx, this.vz) * 3.6;
  }

  get stopLight() {
    return this.occupied && this.pedal > 0.06;
  }

  /** How many forward gears it has (a boat has one). */
  get gears() {
    return this.car ? this.car.gears.length : 1;
  }

  /** Take some of its speed away (deep snow, a drift, a hedge): 0.7 leaves seven tenths of it. */
  slow(k: number) {
    this.vx *= k;
    this.vz *= k;
  }

  /** Sound its horn (each make has its own). */
  horn() {
    this.motor.horn();
  }

  /** May whoever is in it get out just now? Asked `quietly` (a click of the mouse, not the key that
   *  means it), a plane in the air says no: see Plane.canLeave. */
  canLeave(quietly = false) {
    void quietly;
    return true;
  }

  /** The view from its seat, for something that can be any way up (an aeroplane): the yaw, pitch and
   *  roll (right side down) of the eye, in degrees, with the head turned `orbit` degrees to the right
   *  and tipped `look` degrees up. Null for the usual, which the engine works out from `heading`,
   *  `camPitch` and `camRoll`. */
  seatView(orbit: number, look: number): { yaw: number; pitch: number; roll: number } | null {
    void orbit;
    void look;
    return null;
  }

  /** Where somebody getting out of it should be put (their feet), or null for the usual place: a step
   *  to its left. One with somewhere of its own to stand (`out`) leaves them there, wherever it has
   *  got to and whether or not it has stopped. */
  alight(): [number, number, number] | null {
    // (A car on its side: on the side its wheels are, where none of it is lying. The usual place would be under its roof.)
    if (this.over && this.terrain) {
      const down = ARM.set(0, -1, 0).applyQuaternion(this.att);
      const flat = Math.hypot(down.x, down.z);
      const hr = rad(this.heading);
      const sx = flat > 0.4 ? down.x / flat : -Math.cos(hr), sz = flat > 0.4 ? down.z / flat : -Math.sin(hr);
      const px = this.heart.x + sx * 2.6, pz = this.heart.z + sz * 2.6;
      const g = this.terrain.floor(px, pz, this.heart.y + 1.5);
      if (g > -1e8) return [px, g + 0.05, pz];
    }
    const at = this.o.out;
    if (!at) return null;
    const p = this.tmp.set(at[0], at[1], at[2]).applyMatrix4(this.o.object.matrixWorld);
    return [p.x, p.y + 0.05, p.z];
  }

  /** Put it somewhere, pointing some way. */
  place(x: number, y: number, z: number, heading: number) {
    Object.assign(this, { x, y, z, heading });
    this.calm();
    this.camYaw = heading;
    this.camY = y;
    this.under.fill(y);
    this.sync();
  }

  /** It is not where the level first put it. */
  get moved() {
    const h = this.home;
    return Math.abs(this.x - h.x) + Math.abs(this.z - h.z) > 0.01;
  }

  /** Back to where the level first put it, exactly as it stood (so the framed
   *  view of the scene is what it always was). */
  reset() {
    const h = this.home;
    Object.assign(this, { x: h.x, y: h.y, z: h.z, heading: h.heading, pitch: 0, roll: 0, occupied: false });
    this.calm();
    this.camYaw = h.heading;
    this.camY = h.y;
    this.under.fill(h.y);
    const ob = this.o.object;
    ob.position.set(h.x, h.y, h.z);
    ob.rotation.copy(h.rotation);
    this.o.wheels.forEach((wh, i) => {
      wh.position.y = this.wheelY[i];
      wh.rotation.set(0, 0, 0);
    });
    ob.updateMatrixWorld(true);
    this.center.set(h.x, h.y + 1, h.z);
    // (and it falls silent: nothing goes on working it out once it has been put back, so its voice
    // would otherwise hold whatever note it was last on)
    this.motor.dispose();
  }

  /** A vehicle can be coasting, still in earshot, when its world is put away. */
  dispose() {
    this.motor.dispose();
  }

  /** Everything that moves, stopped. */
  private calm() {
    Object.assign(this, { vx: 0, vz: 0, vy: 0, yawV: 0, pitchV: 0, rollV: 0, steer: 0, steerAngle: 0, spin: 0, slip: 0, rpm: 0, load: 0, gear: 1, shiftT: 0, pedal: 0, gas: 0, air: 0, airborne: false, jolt: 0, joltV: 0, grade: 0, camPitch: 0, camRoll: 0, camBack: 1, camFov: 0, still: 0, backing: 0, asleep: false, fresh: true, over: false, lain: 0, righted: 0, hinted: false });
    for (const w of this.wheels) Object.assign(w, { travel: 0, grounded: true, e: 0 });
  }

  /** `steer` and `throttle` run -1..1; `brake` is the handbrake. With nobody driving, pass zeros: it
   *  rolls to a stop. `surface` is the level's word on what the ground is made of. */
  update(dt: number, steer: number, throttle: number, brake: boolean, solid: Solid, water: number | null, surface?: SurfaceAt) {
    this.bumped = false;
    this.landed = this.knocked = this.shifted = 0;
    if (dt <= 0) return;
    if (this.asleep && !this.occupied) {
      this.voice(dt);
      return;
    }
    this.asleep = false;
    this.clock += dt;
    this.throttle = this.occupied ? throttle : 0;
    if (this.car) {
      this.surface = water !== null && this.y < water - 0.5 ? 'water' : surface ? surface(this.x, this.z, this.y) : 'dirt';
      this.drive(dt, steer, throttle, brake, solid, water);
    } else {
      this.surface = 'water';
      this.sail(dt, steer, throttle, solid, water);
    }
    this.follow(dt);
    this.voice(dt);
    this.sync();
  }

  /* ---- a car ---- */

  private drive(dt: number, steer: number, throttle: number, brake: boolean, solid: Solid, water: number | null) {
    this.terrain = solid;
    this.tide = water;
    if (this.fresh) {
      this.stand(solid);
      this.fresh = false;
    }
    // On its side or its roof, the horn is the way out. (Taken here, before a level that has a horn of
    // its own for this key can take it for that.)
    const e = this.engine;
    if (this.over && this.occupied && e.controls.horn) {
      e.controls.horn = false;
      this.right();
    }
    // Short steps: never further than a wheel could lose the ground in, never longer than the
    // springs can be worked out over (so a slow machine drives the same car as a fast one).
    const n = Math.max(1, Math.min(40, Math.max(Math.ceil(dt * 60 - 1e-6), Math.ceil((Math.hypot(this.vx, this.vy, this.vz) * dt) / 0.3))));
    for (let i = 0; i < n; i++) {
      if (this.over) this.tumble(dt / n, throttle, solid, water);
      else this.step(dt / n, steer, throttle, brake, solid, water);
    }
    this.airborne = this.air > 0;
    this.keep(dt, solid, water);
    // Lying still off its wheels with somebody in it: they are told the way out, once.
    if (this.over && this.occupied && this.lain > 0.6 && !this.hinted) {
      this.hinted = true;
      e.hud.toast(e.touch ? 'Off its wheels? The horn sets it back on them' : 'Off its wheels? H sets it back on them', 6);
    }
    // Follow the road over a crest. Average out the springs and let
    // the horizon come level in the air. When the truck tips over,
    // only someone inside goes round with it.
    const seat = e.explore.vehicle === this && e.explore.seat;
    const tipped = seat ? smooth(0.5, 0.95, Math.acos(clamp(Math.cos(this.pitch) * Math.cos(this.roll), -1, 1))) : 0;
    const road = this.over || this.air > 0.1 ? 0 : clamp(deg(this.slopeP), -22, 19);
    this.grade += (road - this.grade) * (1 - Math.exp(-dt * (seat ? 7.1 : 4.2)));
    this.camPitch = lerp(this.grade * (seat ? 0.94 : 0.82), deg(this.pitch), tipped);
    this.camRoll = -deg(this.roll) * tipped;
    // left alone and standing still, it stops being worked out at all
    if (!this.occupied && !this.airborne && Math.hypot(this.vx, this.vz) < 0.05 && Math.abs(this.vy) < 0.1) this.still += dt;
    else this.still = 0;
    if (this.still > 1.2) {
      this.asleep = true;
      this.vx = this.vz = this.vy = this.yawV = this.pitchV = this.rollV = 0;
    }
  }

  /** Stand it on its springs, at rest, on whatever is under its wheels. */
  private stand(solid: Solid) {
    const G = this.geo;
    const hr = rad(this.heading);
    const fx = Math.sin(hr), fz = -Math.cos(hr);
    const g = [0, 0, 0, 0];
    // (Twice over: once to find how the ground lies, and again with its wheels where that puts them.)
    let cosP = 1, cosR = 1;
    for (let pass = 0; pass < 2; pass++) {
      for (let i = 0; i < 4; i++) {
        const lf = (i < 2 ? G.a : -G.b) * cosP;
        const ls = (i % 2 ? G.w : -G.w) * cosR;
        const wx = this.x + fx * lf - fz * ls, wz = this.z + fz * lf + fx * ls;
        let f = solid.floor(wx, wz, this.y + 1.1);
        // (On steep ground a wheel's own patch of it is well above or below the middle of the car, and may
        // be no floor at all: it is looked for further off, and whatever is there will do.)
        const far = (Math.abs(lf) + Math.abs(ls)) * 2;
        if (!(f > this.y - 1.5)) f = solid.surface(wx, wz, this.y + 1.1 + far);
        g[i] = f > -1e8 && f > this.y - 1.5 - far ? f : this.y;
        this.under[i] = g[i];
      }
      this.pitch = this.slopeP = Math.atan(clamp((g[0] + g[1] - g[2] - g[3]) / 2 / (G.L * cosP), -3, 3));
      this.roll = this.slopeR = Math.atan(clamp((g[1] + g[3] - g[0] - g[2]) / 2 / (2 * G.w * cosR), -3, 3));
      cosP = Math.max(0.3, Math.cos(this.pitch));
      cosR = Math.max(0.3, Math.cos(this.roll));
    }
    this.y = (g[0] + g[1] + g[2] + g[3]) / 4 - (Math.sin(this.pitch) * (G.a - G.b)) / 2;
    this.camY = this.y;
    this.vy = this.pitchV = this.rollV = 0;
    this.loadF = G.wF * 2;
    this.loadR = G.wR * 2;
  }

  private step(h: number, steerIn: number, throttleIn: number, brakeIn: boolean, solid: Solid, water: number | null) {
    const c = this.car as Car;
    const G = this.geo;
    const hr = rad(this.heading);
    const fx = Math.sin(hr), fz = -Math.cos(hr);       // the way its nose points
    const nx = -fz, nz = fx;                           // and its right-hand side
    const feel = SURFACES[this.surface];

    // -- the springs: where each wheel is, what is under it, how hard it is pushing up
    // (Tipped, its wheels are closer together over the ground than they are along the car: each is looked
    // for where it really is, or a steep slope would be taken for a steeper one.)
    const sinP = Math.sin(this.pitch), sinR = Math.sin(this.roll);
    const cosP = Math.max(0.3, Math.cos(this.pitch)), cosR = Math.max(0.3, Math.cos(this.roll));
    let lift = 0, pm = 0, rm = 0, onF = 0, onR = 0, pushF = 0, pushR = 0;
    for (let i = 0; i < 4; i++) {
      const lf = i < 2 ? G.a : -G.b;
      const ls = i % 2 ? G.w : -G.w;
      const corner = this.y + lf * sinP + ls * sinR;
      const wh = this.wheels[i];
      // (each wheel follows its own ground up from where it last found it: a steep climb is not lost to
      // the wheels still at the foot of it, and nothing far overhead is mistaken for the road)
      const wx = this.x + fx * lf * cosP + nx * ls * cosR, wz = this.z + fz * lf * cosP + nz * ls * cosR;
      const look = Math.max(this.under[i], corner) + 1.1;
      let floor = solid.floor(wx, wz, look);
      // (The face of a cliff is nothing to stand on, but it is there. A wheel with no floor in reach of it
      // rests on that: the truck goes down a cliff with its wheels on the rock, not through it.)
      if (floor < corner - c.droop) floor = Math.max(floor, solid.surface(wx, wz, look));
      this.has[i] = floor > -1e8;
      if (!this.has[i]) {
        this.under[i] = corner;
        wh.grounded = false;
        wh.e = wh.travel = -c.droop;
        continue;
      }
      const step = floor - this.under[i];
      this.under[i] = floor;
      const e = floor - corner;                        // how far the spring is pushed past where it rests
      wh.travel = clamp(e, -c.droop, c.bump);
      if (e <= -c.droop) {
        wh.grounded = false;
        wh.e = e;
        continue;
      }
      const share = i < 2 ? G.wF : G.wR;
      const rate = wh.grounded ? clamp((e - wh.e) / h, -6, 10) : clamp(-(this.vy + lf * this.pitchV + ls * this.rollV), 0, 10);
      let push = share * (FALL + G.om2 * e + G.damp * rate);
      // against the stop: a much harder spring, and one that is as slow to give it back as to take it
      if (e > c.bump) {
        push += share * (G.om2 * 9 * (e - c.bump) + G.damp * 2 * rate);
        if (rate > 2.5 && this.thud <= 0 && this.air <= 0) {
          this.landed = Math.max(this.landed, rate * 0.6);
          this.thud = 0.3;
        }
      }
      // A point sample at the axle can see a whole kerb in one
      // tick. A tyre rolls up it. The damper and bump stop cannot
      // kick the body faster than the wheel came into the step.
      if (wh.grounded && step > 0.004 && rate > 0) {
        const closing = Math.max(0, -this.vy - lf * this.pitchV - ls * this.rollV);
        const rolling = Math.hypot(this.vx, this.vz);
        const impulse = closing + Math.min(step / h, rolling * 0.28);
        push = Math.min(push, share * (FALL + G.om2 * Math.min(c.bump, e) + impulse / h));
      }
      wh.grounded = true;
      wh.e = e;
      if (push > 0) {
        lift += push;
        pm += push * lf;
        rm += push * ls;
        if (i < 2) pushF += push; else pushR += push;
      }
      if (i < 2) onF++; else onR++;
    }
    const on = onF + onR;
    this.thud -= h;
    // The ground pushes straight out of itself, not straight up: on a slope, part of what holds the car
    // up also pushes it back down the hill. Standing or rolling, that is the pull of the hill (below,
    // and gentler than life). Hitting a bank, it is most of the blow: speed is turned into height at
    // the proper price, and nothing bounces its way up a cliff.
    const U = this.under, H = this.has;
    const tanP = H[0] && H[1] && H[2] && H[3] ? clamp((U[0] + U[1] - U[2] - U[3]) / 2 / (G.L * cosP), -2, 2) : 0;
    const tanR = H[0] && H[1] && H[2] && H[3] ? clamp((U[1] + U[3] - U[0] - U[2]) / 2 / (2 * G.w * cosR), -2, 2) : 0;
    const blow = Math.max(0, lift - FALL);
    // how much of its weight each end is carrying (eased, so one bump does not throw the tyres)
    const ease = Math.min(1, h * 18);
    this.loadF += (clamp(pushF / FALL, 0, 1.5) - this.loadF) * ease;
    this.loadR += (clamp(pushR / FALL, 0, 1.5) - this.loadR) * ease;
    if (on) {
      const k = Math.min(1, h * 6);
      this.slopeP += (this.pitch - this.slopeP) * k;
      this.slopeR += (this.roll - this.slopeR) * k;
    }

    // -- how it is moving, seen from the driver's seat
    const u = this.vx * fx + this.vz * fz;             // forwards
    const v = this.vx * nx + this.vz * nz;             // sideways, to the right
    const r = this.yawV;
    const total = Math.hypot(u, v);

    // -- what the driver is asking for
    const t = this.occupied ? throttleIn : 0;
    let go = 0, stop = 0;
    let dir = this.gear < 0 ? -1 : 1;
    if (t > 0.03) {
      if (u < -1) stop = t;
      else {
        go = t;
        dir = 1;
      }
    } else if (t < -0.03) {
      if (u > 1) stop = -t;
      else {
        go = -t;
        dir = -1;
      }
    }
    let hand = brakeIn;
    if (!this.occupied) {
      // nobody in it: it is left in gear with the handbrake on
      stop = 0.4;
      hand = true;
    }
    this.pedal += (stop - this.pedal) * Math.min(1, h * 14);
    if (dir < 0 && this.gear > 0) this.gear = -1;
    else if (dir > 0 && this.gear < 0) this.gear = 1;

    // -- the steering wheel: it takes time to wind on, comes back by itself, and has less lock the faster it goes
    const loose = feel.loose || this.surface === 'ice';
    const mu = feel.grip * c.grip;
    const peak = rad(c.peak) * (feel.loose ? 1.7 : this.surface === 'ice' ? 2.2 : 1);
    const lock = rad(c.lock);
    let want = clamp(steerIn, -1, 1) * lock;
    // in a slide, part of the way into it is taken up for you
    if (on && u > 2) want += clamp(Math.atan2(v, u) * c.catch, -lock * 0.7, lock * 0.7) * smooth(2, 6, total);
    want = clamp(want, -lock, lock);
    // No more of it than the front tyres can use. They grip best dragged a little across the way they are
    // going, and turned further than that they only plough straight on: so, once it is moving, the front
    // wheels are never turned much past the way the nose of the car is travelling. (At a crawl they go to
    // the stops. Sideways in a slide, the same rule turns them into it.)
    if (on && u > 1.5) {
      const flow = Math.atan2(v + r * G.a, u);
      const k = smooth(1.5, 4.5, u);
      want = clamp(want, lerp(-lock, flow - peak * 1.15, k), lerp(lock, flow + peak * 1.15, k));
    }
    const wind = rad(c.wind) * (Math.abs(want) < Math.abs(this.steerAngle) ? 1.5 + total / 12 : 1) * h;
    this.steerAngle += clamp(want - this.steerAngle, -wind, wind);
    this.steer = this.steerAngle / lock;

    // -- the engine and its gears
    const top = this.gear < 0 ? c.reverse : c.gears[this.gear - 1];
    const wheel = Math.abs(u) + this.spin;             // how fast the driven wheels are turning, as road speed
    const revs = wheel / top;                          // as a share of the red line
    this.shiftT -= h;
    this.sinceShift += h;
    // (all but stopped, it is back in first without being asked)
    if (this.gear > 1 && this.shiftT <= 0 && wheel < c.gears[0] * 0.3) this.gear = 1;
    if (this.gear > 0 && this.shiftT <= 0 && this.sinceShift > 0.45) {
      // Changes up early when you are gentle, hangs on when you are not; kicks down if you floor it.
      // (It goes by the road, not the rev counter: with its wheels spinning free it holds the gear and screams.)
      const road = Math.abs(u) / top;
      if (road > lerp(0.56, 0.9, go) && this.gear < c.gears.length && on) this.change(1, c.shift);
      else if (this.gear > 1 && road < lerp(0.3, 0.45, go) && wheel / c.gears[this.gear - 2] < 0.8) this.change(-1, c.shift * 0.8);
    }
    let pull = 0;
    if (this.shiftT <= 0 && go > 0) {
      const fat = 0.8 + 0.2 * Math.sin(Math.PI * Math.min(1, revs * 1.1));
      pull = dir * go * c.pull * (this.gear < 0 ? 0.85 : c.gears[0] / top) * fat * clamp((1.02 - revs) / 0.05);
      // (well sideways, the engine eases off of its own accord: a slide can be held on the throttle without spinning round)
      if (u > 3) pull *= 1 - 0.65 * smooth(0.24, 0.8, Math.abs(Math.atan2(v, u)));
    }
    // what the rev counter shows: the clutch slips pulling away, and the engine has a flywheel
    const shown = clamp(Math.max(revs, go * 0.3 * (1 - smooth(0, top * 0.35, Math.abs(u)))), 0, 1.03);
    this.rpm += (shown - this.rpm) * (1 - Math.exp(-h / (shown > this.rpm ? 0.06 : 0.15)));
    this.revs = c.idle + (c.red - c.idle) * this.rpm;
    this.load += ((this.shiftT > 0 ? 0 : go) - this.load) * Math.min(1, h * 16);

    // -- the tyres: each end has so much to give, shared between pushing, stopping and holding a line
    const keep = loose ? 0.92 : 0.8;                   // what is left of the grip once it is sliding
    const capF = onF ? mu * HOLD * this.loadF : 0;
    const capR = onR ? mu * HOLD * this.loadR * c.tail : 0;
    const sinS = Math.sin(this.steerAngle), cosS = Math.cos(this.steerAngle);
    const vF = v + r * G.a;                            // how fast each end is going sideways
    const vB = v - r * G.b;
    const rollF = u * cosS + vF * sinS;                // along the front wheels, and across them
    const sideF = vF * cosS - u * sinS;
    this.tyre(rollF, sideF, pull * c.front, this.pedal * c.brake * 0.62, 0.62, false, capF, peak, keep, 1 + (G.a * G.a) / G.k2, h);
    const longF = OUT[0], latF = OUT[1], xF = OUT[2];
    this.tyre(u, vB, pull * (1 - c.front), this.pedal * c.brake * 0.38, 0.38, hand, capR, peak, keep, 1 + (G.b * G.b) / G.k2, h);
    const longR = OUT[0], latR = OUT[1], xR = OUT[2];
    const aF = longF * cosS - latF * sinS + longR;     // what they add up to: forwards,
    const aN = longF * sinS + latF * cosS + latR;      // to the right,
    const aY = (G.a * (longF * sinS + latF * cosS) - G.b * latR) / G.k2;   // and turning it
    // wheels with more push than grip spin up (and in the air there is no grip at all)
    const asked = Math.abs(pull) * (c.front < 1 ? 1 - c.front : 1);
    const held = c.front < 1 ? capR : capF;
    if (asked > held) this.spin = Math.min(this.spin + (asked - held) * h * 3, Math.max(0, top * 1.01 - Math.abs(u)));
    else this.spin -= this.spin * Math.min(1, h * (on ? 7 : 0.8));
    const sliding = Math.max(xF, xR, this.spin > 1.5 ? 1.2 : 0) * smooth(1.5, 5, total + this.spin);
    this.slip += (sliding - this.slip) * Math.min(1, h * 12);

    // -- add it up
    const grip = on / 4;
    // (what the tyres, the hill and any bank it has hit come to: how hard it is being pushed forwards, and to the right)
    const gF = aF - HOLD * HILL * clamp(Math.tan(this.slopeP), -2, 2) * grip - blow * tanP;
    const gN = aN - HOLD * HILL * clamp(Math.tan(this.slopeR), -2, 2) * grip - blow * tanR;
    let u1 = u + gF * h;
    let v1 = v + gN * h;
    // what holds it back whatever the tyres are doing: the ground it rolls over, the engine with the foot off, the air
    const back = (ROLL * HOLD * feel.roll + (go === 0 && this.shiftT <= 0 ? c.engineBrake * (0.25 + 0.75 * Math.min(1, revs)) : 0)) * grip * h;
    u1 -= Math.sign(u1) * Math.min(Math.abs(u1), back);
    const air = Math.min(1, c.drag * Math.hypot(u1, v1) * h);
    u1 -= u1 * air;
    v1 -= v1 * air;
    this.yawV += aY * h;
    this.yawV -= this.yawV * Math.min(1, (on ? 0.5 : 0.1) * h);
    if (on) {
      // at a crawl tyres do not slip at all: it simply follows its front wheels
      const slow = (1 - smooth(1.2, 3.5, Math.hypot(u1, v1))) * Math.min(1, h * 10);
      if (slow > 0) {
        const turn = (u1 * Math.tan(this.steerAngle)) / G.L;
        this.yawV += (turn - this.yawV) * slow;
        v1 += (turn * G.b - v1) * slow;
      }
      // and standing still with nothing asked of it, it stays put (unless the hill is too steep for its tyres)
      const steep = Math.tan(Math.acos(clamp(Math.cos(this.slopeP) * Math.cos(this.slopeR), 0.3, 1)));
      if (on >= 3 && go === 0 && Math.hypot(u1, v1) < 0.3 && Math.abs(this.yawV) < 0.3 && steep < mu * 0.9) u1 = v1 = this.yawV = 0;
    }
    this.vx = fx * u1 + nx * v1;
    this.vz = fz * u1 + nz * v1;
    this.heading += deg(this.yawV * h);

    // -- move, and run into things: the nose and the tail are what hit
    let px = this.x + this.vx * h;
    let pz = this.z + this.vz * h;
    const rr = this.o.half[0] + 0.06;
    const reach = this.o.half[1] - rr;
    for (let s = 1; s >= -1; s -= 2) {
      const qx = px + fx * reach * s, qz = pz + fz * reach * s;
      const q = { x: qx, z: qz };
      if (!solid.push(q, this.y, rr, [0.55, 1.2])) continue;
      const dx = q.x - qx, dz = q.z - qz;
      const d = Math.hypot(dx, dz);
      if (d < 1e-6) continue;
      px += dx;
      pz += dz;
      const ox = dx / d, oz = dz / d;                  // straight out of whatever it hit
      const side = ox * nx + oz * nz;                  // how much of that is across the car
      const arm = reach * s;
      // how fast that end was going into it
      const into = -((this.vx + nx * this.yawV * arm) * ox + (this.vz + nz * this.yawV * arm) * oz);
      if (into <= 0) continue;
      // It is knocked back off it (a little), and swung round by it: a glancing touch turns the car
      // along the wall and costs a little speed, a square one stops it.
      const j = (into * 1.15) / (1 + (arm * arm * side * side) / G.k2);
      this.vx += ox * j;
      this.vz += oz * j;
      this.yawV += (arm * side * j) / G.k2;
      // scraping along it
      const tx = this.vx - (this.vx * ox + this.vz * oz) * ox, tz = this.vz - (this.vx * ox + this.vz * oz) * oz;
      const tl = Math.hypot(tx, tz);
      if (tl > 1e-6) {
        const scrape = Math.min(tl, j * 0.25) / tl;
        this.vx -= tx * scrape;
        this.vz -= tz * scrape;
      }
      this.heading += deg((0.5 * (dx * nx + dz * nz) * s) / reach);
      if (into > 0.7) {
        this.bumped = true;
        this.knocked = Math.max(this.knocked, into);
      }
    }
    this.x = px;
    this.z = pz;

    // -- the body on its springs
    const wasUp = this.air > 0.12;
    const fell = -this.vy;
    if (on === 0) {
      this.air += h;
      // Nothing holds it level now. It keeps the turning it left the ground with, less what the air takes;
      // its nose comes round a little toward the way it is falling, as a dart's does, and that is all.
      const path = total > 4 ? clamp(Math.atan2(this.vy, total) * 0.6, -0.5, 0.3) : this.pitch;
      this.pitchV += ((path - this.pitch) * 2.2 - this.pitchV * 1.2) * h;
      this.rollV += (-this.roll * 1.2 - this.rollV * 0.8) * h;
    } else {
      if (wasUp) {
        // down again: the harder, the more speed it costs
        this.landed = Math.max(this.landed, fell);
        const scrub = clamp((fell - 5) / 22, 0, 0.3);
        this.vx *= 1 - scrub;
        this.vz *= 1 - scrub;
        this.spin *= 0.3;
        this.rpm *= 0.72;                                // the engine bogs as the wheels bite
        this.thud = 0.3;
      }
      this.air = 0;
    }
    this.vy += (lift - FALL) * h;
    // What tips it. The springs push it back level, with less of a lever the further over it is. Its
    // weight sits above the ground, so whatever shoves it along or sideways also tips it (a turn the more
    // so the faster it is going: see Car.tip); and once it leans, its own weight pulls it further over.
    // Past the point where that wins, nothing brings it back.
    const tip = 1 + (c.tip - 1) * smooth(8, 18, total);
    const lean = on ? FALL * c.cg * 0.6 : 0;
    this.pitchV = clamp(this.pitchV + ((pm * cosP + gF * c.cg + lean * Math.sin(this.pitch)) / G.kp2) * h, -7, 7);
    this.rollV = clamp(this.rollV + ((rm * cosR + gN * c.cg * tip + lean * Math.sin(this.roll)) / G.kr2) * h, -8, 8);
    this.y += this.vy * h;
    this.pitch += this.pitchV * h;
    this.roll += this.rollV * h;
    // Whatever the springs say, it is never let far into the ground: on a slow machine, or up a
    // bank at speed, the ground can come up faster than a spring can answer.
    const sP = Math.sin(this.pitch), sR = Math.sin(this.roll);
    let deep = 0;
    for (let i = 0; i < 4; i++) {
      if (!this.has[i]) continue;
      const corner = this.y + (i < 2 ? G.a : -G.b) * sP + (i % 2 ? G.w : -G.w) * sR;
      deep = Math.max(deep, this.under[i] - corner - c.bump - 0.07);
    }
    if (deep > 0) {
      this.y += deep;
      // (the springs are told where that leaves them, or they take being put back for being squeezed harder, and kick)
      for (let i = 0; i < 4; i++) if (this.has[i]) this.wheels[i].e = this.under[i] - (this.y + (i < 2 ? G.a : -G.b) * sP + (i % 2 ? G.w : -G.w) * sR);
      // It leaves the ground no faster than the ground is rising under it. Dropped flat onto level ground
      // that is not at all: it stops falling and stays down, and the springs have the rest. (It was once
      // thrown back up by however deep it had gone in, and a truck off a cliff bounced like a ball.)
      const rise = clamp(u1 * tanP + v1 * tanR, 0, 12);
      const up = rise - this.vy;
      if (up > 0) {
        // (thrown upward by a bank: what it gains in height it pays for in speed, as above)
        this.vy += up;
        const lose = Math.min(1, (up * Math.hypot(tanP, tanR)) / Math.max(0.01, Math.hypot(this.vx, this.vz)));
        const du = -up * tanP, dv = -up * tanR;
        const k = Math.hypot(du, dv) > 0 ? Math.min(1, (lose * Math.hypot(this.vx, this.vz)) / Math.hypot(du, dv)) : 0;
        this.vx += (fx * du + nx * dv) * k;
        this.vz += (fz * du + nz * dv) * k;
      }
    }
    // Over far enough, or in the air and well out of level, and it is not on its wheels any more.
    if (Math.abs(this.roll) > 0.95 || Math.abs(this.pitch) > 1.05 || (this.air > 0.3 && (Math.abs(this.roll) > 0.55 || Math.abs(this.pitch) > 0.5))) this.upset();
    // a car in deep water wades, slowly: it is not a boat
    if (water !== null && this.y < water - 0.9) {
      this.vy += ((water - 0.9 - this.y) * 40 - this.vy * 6) * h;
      const drag = Math.min(1, h * 2.5);
      this.vx -= this.vx * drag;
      this.vz -= this.vz * drag;
    }

    // -- the wheels go round
    const roll = 1 / this.o.wheel;
    const driven = (Math.abs(u) + this.spin) * Math.sign(u || dir);
    this.wheels[0].spin += (c.front > 0 ? driven : rollF) * roll * h;
    this.wheels[1].spin += (c.front > 0 ? driven : rollF) * roll * h;
    if (!hand || !onR) {
      const back2 = c.front < 1 ? driven : u;
      this.wheels[2].spin += back2 * roll * h;
      this.wheels[3].spin += back2 * roll * h;
    }
  }

  private change(by: number, time: number) {
    this.gear += by;
    this.shifted = by;
    this.shiftT = time;
    this.sinceShift = 0;
  }

  /* ---- a car that has gone over ---- */

  /** It is off its wheels. From here it is worked out as what it is: a box with corners and four tyres,
   *  turning about the middle of its weight (see tumble). It is handed over going just as it was going. */
  private upset() {
    const c = this.car as Car;
    const q = this.att.setFromEuler(this.eul.set(this.pitch, -rad(this.heading), this.roll));
    // its turning: about the upright, about its own axle line, and about its own length
    const yaw = -rad(this.heading);
    this.tum.set(Math.cos(yaw) * this.pitchV, -this.yawV, -Math.sin(yaw) * this.pitchV);
    this.tum.addScaledVector(ARM.set(0, 0, 1).applyQuaternion(q), this.rollV);
    // the middle of its weight is above where it stands, and is carried along by that turning
    ARM.set(0, c.cg, 0).applyQuaternion(q);
    this.heart.set(this.x + ARM.x, this.y + ARM.y, this.z + ARM.z);
    SPUN.crossVectors(this.tum, ARM);
    this.vx += SPUN.x;
    this.vy += SPUN.y;
    this.vz += SPUN.z;
    for (let i = 0; i < this.hull.length; i++) this.clearAt[i] = this.heart.y + ARM.copy(this.hull[i]).applyQuaternion(q).y + 0.3;
    Object.assign(this, { over: true, lain: 0, righted: 0, hinted: false, yawV: 0, pitchV: 0, rollV: 0, slip: 0, gear: 1 });
    for (const w of this.wheels) Object.assign(w, { grounded: false, travel: -c.droop * 0.5, e: -c.droop });
  }

  /** What it takes to turn it: a twist about the world's axes, made into the turning it gives (about each
   *  of the truck's own axes it is so easy or so hard to turn: easiest about its length). */
  private eased(v: Vector3) {
    const G = this.geo;
    v.applyQuaternion(BACK);
    v.set(v.x / G.ix, v.y / G.iy, v.z / G.iz);
    return v.applyQuaternion(this.att);
  }

  /** One short step of a car that is off its wheels. It falls, and turns as it was turning. Wherever a
   *  corner of it (or a tyre) is in the ground it is stopped there, thrown back a little if it came in
   *  hard, and dragged at; and since a push at a corner turns a thing as well as moving it, that is what
   *  rolls it over and over down a hill. Nothing here knows which way up it ought to be. When it is still,
   *  it stays as it lies; when it is the right way up with tyres on the ground, it is a car again. */
  private tumble(h: number, throttleIn: number, solid: Solid, water: number | null) {
    const c = this.car as Car;
    const G = this.geo;
    const q = this.att, w = this.tum, m = this.heart;
    this.thud -= h;
    // the engine runs on, and the wheels it drives turn in the air if they are asked to
    const t = this.occupied ? clamp(throttleIn, -1, 1) : 0;
    this.rpm += (Math.abs(t) * 0.9 - this.rpm) * Math.min(1, h * 5);
    this.revs = c.idle + (c.red - c.idle) * this.rpm;
    this.load += (Math.abs(t) * 0.25 - this.load) * Math.min(1, h * 8);
    this.spin += (Math.abs(t) * c.gears[0] * 0.8 - this.spin) * Math.min(1, h * 3);
    this.slip -= this.slip * Math.min(1, h * 12);
    this.steerAngle -= this.steerAngle * Math.min(1, h * 4);
    this.steer = this.steerAngle / rad(c.lock);
    for (let i = c.front > 0 ? 0 : 2; i < (c.front < 1 ? 4 : 2); i++) this.wheels[i].spin += ((Math.sign(t) * this.spin) / this.o.wheel) * h;
    if (this.lain > 0.6) return;                         // lying still: there is nothing more to work out

    this.vy -= FALL * h;
    m.x += this.vx * h;
    m.y += this.vy * h;
    m.z += this.vz * h;
    const turning = w.length();
    if (turning > 1e-6) q.premultiply(TURN.setFromAxisAngle(AXIS.copy(w).divideScalar(turning), turning * h)).normalize();
    BACK.copy(q).invert();
    const nose = this.tmp.set(0, 0, -1).applyQuaternion(q);
    const going = Math.hypot(this.vx, this.vz);
    let touching = 0, tyres = 0, deepest = 0, hardest = 0, ox = 0, oy = 1, oz = 0;
    for (let i = 0; i < this.hull.length; i++) {
      const r = ARM.copy(this.hull[i]).applyQuaternion(q);
      const px = m.x + r.x, py = m.y + r.y, pz = m.z + r.z;
      // (It looks for the ground from where it was last clear of it, and from higher the faster it is
      // going: ground that rises steeply in its way is found, and nothing far overhead is taken for it.
      // It asks for anything that is there, however steep: the face of a cliff stops it as a floor does.)
      const g = solid.surface(px, pz, Math.max(py, this.clearAt[i]) + 0.35 + going * h * 3);
      // (on the ground, or as near as makes no difference: what rests on it is in it one moment and just clear the next)
      if (py < g + 0.04) {
        touching++;
        if (i < 4) tyres++;
      }
      if (g < -1e8 || py >= g) {
        this.clearAt[i] = py;
        continue;
      }
      this.clearAt[i] = g;
      // in the ground: which way is out of it? (Straight up from level ground; out from the face of a slope.)
      const gx = solid.surface(px + 0.3, pz, g + 1.5), gz = solid.surface(px, pz + 0.3, g + 1.5);
      const sx = gx > -1e8 ? clamp((gx - g) / 0.3, -4, 4) : 0;
      const sz = gz > -1e8 ? clamp((gz - g) / 0.3, -4, 4) : 0;
      const nl = Math.hypot(sx, 1, sz);
      const nx = -sx / nl, ny = 1 / nl, nz = -sz / nl;
      const depth = (g - py) * ny;
      if (depth > deepest) {
        deepest = depth;
        ox = nx;
        oy = ny;
        oz = nz;
      }
      // how fast this corner is going, and how much of that is into the ground
      let ux = this.vx + w.y * r.z - w.z * r.y, uy = this.vy + w.z * r.x - w.x * r.z, uz = this.vz + w.x * r.y - w.y * r.x;
      const into = -(ux * nx + uy * ny + uz * nz);
      if (into <= 0) continue;
      // Stopped there, and thrown back a little if it came in hard. (How much of the blow moves it and
      // how much turns it depends on how far off its middle the corner is.)
      this.eased(SPUN.set(r.y * nz - r.z * ny, r.z * nx - r.x * nz, r.x * ny - r.y * nx));
      const give = 1 + (SPUN.y * r.z - SPUN.z * r.y) * nx + (SPUN.z * r.x - SPUN.x * r.z) * ny + (SPUN.x * r.y - SPUN.y * r.x) * nz;
      const j = ((into > 4 ? 1.12 : 1) * into) / give;
      this.vx += nx * j;
      this.vy += ny * j;
      this.vz += nz * j;
      w.addScaledVector(SPUN, j);
      hardest = Math.max(hardest, into);
      // and dragged at: what is left of its speed there lies along the ground
      ux = this.vx + w.y * r.z - w.z * r.y;
      uy = this.vy + w.z * r.x - w.x * r.z;
      uz = this.vz + w.x * r.y - w.y * r.x;
      const un = ux * nx + uy * ny + uz * nz;
      let tx = ux - un * nx, ty = uy - un * ny, tz = uz - un * nz;
      if (i < 4) {
        // (a tyre rolls the way the truck points, and drags only across that)
        const along = (tx * nose.x + ty * nose.y + tz * nose.z) * 0.9;
        tx -= nose.x * along;
        ty -= nose.y * along;
        tz -= nose.z * along;
      }
      const ts = Math.hypot(tx, ty, tz);
      if (ts < 1e-4) continue;
      tx /= ts;
      ty /= ts;
      tz /= ts;
      this.eased(SPUN.set(r.y * tz - r.z * ty, r.z * tx - r.x * tz, r.x * ty - r.y * tx));
      const slide = 1 + (SPUN.y * r.z - SPUN.z * r.y) * tx + (SPUN.z * r.x - SPUN.x * r.z) * ty + (SPUN.x * r.y - SPUN.y * r.x) * tz;
      const jt = Math.min(0.7 * j, ts / slide);
      this.vx -= tx * jt;
      this.vy -= ty * jt;
      this.vz -= tz * jt;
      w.addScaledVector(SPUN, -jt);
    }
    // lifted out of whatever it is deepest in
    if (deepest > 0) {
      const k = Math.min(deepest, 0.5) * 0.6;
      m.x += ox * k;
      m.y += oy * k;
      m.z += oz * k;
    }
    // walls, trunks and posts: it is kept out of them at either end, as it is on its wheels
    const rr = this.o.half[0] + 0.06;
    const reach = this.o.half[1] - rr;
    for (let s = 1; s >= -1; s -= 2) {
      const ax = nose.x * reach * s, az = nose.z * reach * s;
      const p = { x: m.x + ax, z: m.z + az };
      if (!solid.push(p, m.y - c.cg, rr, [0.55, 1.2])) continue;
      const dx = p.x - (m.x + ax), dz = p.z - (m.z + az);
      const d = Math.hypot(dx, dz);
      if (d < 1e-6) continue;
      m.x += dx;
      m.z += dz;
      const into = -((this.vx + w.y * az) * dx + (this.vz - w.y * ax) * dz) / d;
      if (into <= 0) continue;
      const lever = (az * dx - ax * dz) / d;
      const j = (1.15 * into) / (1 + (lever * lever) / G.iy);
      this.vx += (dx / d) * j;
      this.vz += (dz / d) * j;
      w.y += (lever * j) / G.iy;
      if (into > 0.7) {
        this.bumped = true;
        this.knocked = Math.max(this.knocked, into);
      }
    }
    // in deep water it floats, low, whichever way up it is
    const afloat = water !== null && m.y < water - 0.3;
    if (water !== null && afloat) {
      this.vy += ((water - 0.3 - m.y) * 40 - this.vy * 6) * h;
      const drag = Math.min(1, h * 2.5);
      this.vx -= this.vx * drag;
      this.vz -= this.vz * drag;
      w.multiplyScalar(1 - drag);
    }
    // the ground takes its turning from it quickly, and the air slowly
    w.multiplyScalar(1 - Math.min(1, (touching ? 1.2 : 0.12) * h));
    // (and the last of its rocking altogether: wedged against something, it would shiver there for ever)
    if (touching > 1 && Math.hypot(this.vx, this.vy, this.vz) < 0.9 && w.length() < 0.9) {
      const rest = 1 - Math.min(1, 5 * h);
      this.vx *= rest;
      this.vy *= rest;
      this.vz *= rest;
      w.multiplyScalar(rest);
    }
    this.air = touching || afloat ? 0 : this.air + h;
    if (hardest > 2.5 && this.thud <= 0) {
      this.landed = Math.max(this.landed, hardest);
      this.thud = 0.3;
    }
    const quiet = (touching > 0 || afloat) && Math.hypot(this.vx, this.vy, this.vz) < 0.4 && w.length() < 0.5;
    this.lain = quiet ? this.lain + h : 0;
    if (this.lain > 0.6) {
      this.vx = this.vy = this.vz = 0;
      w.set(0, 0, 0);
    }
    // where that leaves it, in the terms everything else knows it by: where it stands, which way it points, how it is tipped
    this.eul.setFromQuaternion(q, 'YXZ');
    this.pitch = this.eul.x;
    this.roll = this.eul.z;
    this.heading += ((((-deg(this.eul.y) - this.heading) % 360) + 540) % 360) - 180;
    ARM.set(0, c.cg, 0).applyQuaternion(q);
    this.x = m.x - ARM.x;
    this.y = m.y - ARM.y;
    this.z = m.z - ARM.z;
    // the right way up again (near enough), with tyres on the ground or afloat, and not spinning: back on its wheels
    const up = 1 - 2 * (q.x * q.x + q.z * q.z);
    this.righted = up > 0.82 && (tyres >= 2 || afloat) && w.length() < 4 ? this.righted + h : Math.max(0, this.righted - h);
    if (this.righted > 0.12) this.recover();
  }

  /** The right way up again with its tyres on the ground: it is a car once more, going as it was going. */
  private recover() {
    const c = this.car as Car;
    const G = this.geo;
    const q = this.att, w = this.tum;
    // (where it stands is under the middle of its weight, and that turning swings it)
    SPUN.crossVectors(w, ARM.set(0, c.cg, 0).applyQuaternion(q));
    this.vx -= SPUN.x;
    this.vy -= SPUN.y;
    this.vz -= SPUN.z;
    const yaw = -rad(this.heading);
    Object.assign(this, { over: false, lain: 0, righted: 0, air: 0, spin: 0, slopeP: this.pitch, slopeR: this.roll });
    this.yawV = -w.y;
    this.pitchV = w.x * Math.cos(yaw) - w.z * Math.sin(yaw);
    this.rollV = w.dot(ARM.set(0, 0, 1).applyQuaternion(q));
    // each wheel looks for the ground again from where it is
    const sinP = Math.sin(this.pitch), sinR = Math.sin(this.roll);
    for (let i = 0; i < 4; i++) {
      this.under[i] = this.y + (i < 2 ? G.a : -G.b) * sinP + (i % 2 ? G.w : -G.w) * sinR;
      Object.assign(this.wheels[i], { grounded: false, e: -c.droop, travel: -c.droop });
    }
  }

  /** Set a car that has gone over back on its wheels: where it lies, pointing the way it was pointing, if
   *  the ground there will hold it; and if that is too steep to stand on (the lip of a cliff, the side of a
   *  boulder), back where it last stood on all four. */
  right() {
    if (!this.over) return;
    const m = this.heart;
    const s = this.lastStood;
    const solid = this.terrain;
    // (stood on its nose or its tail it points no way along the ground: it keeps the heading it was given)
    const nose = ARM.set(0, 0, -1).applyQuaternion(this.att);
    const heading = Math.hypot(nose.x, nose.z) > 0.3 ? deg(Math.atan2(nose.x, -nose.z)) : this.heading;
    const g = solid ? solid.surface(m.x, m.z, m.y + 1) : -Infinity;
    // (the camera behind it is left where it is, to come round in its own time)
    const cam = this.camYaw;
    // (afloat, it is set down in the water, not on the bed of the sea)
    this.place(m.x, Math.max(g > -1e8 ? g + 0.25 : m.y, this.tide !== null && m.y < this.tide ? this.tide - 0.9 : -Infinity), m.z, heading);
    if (solid) {
      this.stand(solid);
      if (Math.abs(this.pitch) > 0.6 || Math.abs(this.roll) > 0.6) this.place(s.x, s.y + 0.25, s.z, s.heading);
    }
    this.camYaw = cam;
    this.landed = 3;
  }

  /** Whatever happens to it, it stays in the world. Where it last stood on all four wheels is kept. If it
   *  has nothing under it and the land over its head, it has got inside the land, and is put back on top
   *  of it; if there is nothing under or over it and it has fallen a long way, it has fallen out of the
   *  world, and is put back where it last stood. */
  private keep(dt: number, solid: Solid, water: number | null) {
    const s = this.lastStood;
    if (!this.over && !this.airborne && Math.abs(this.vy) < 2 && this.wheels.every((w) => w.grounded)) {
      s.t += dt;
      if (s.t > 0.5) Object.assign(s, { x: this.x, y: this.y, z: this.z, heading: this.heading, t: 0 });
      return;
    }
    s.t = 0;
    // (its middle: the middle of its weight)
    const m = this.heart;
    if (!this.over) m.set(this.x, this.y + 0.6, this.z);
    if (solid.surface(m.x, m.z, m.y + 0.2) > -1e8) return;
    const top = solid.surface(m.x, m.z, Infinity);
    if (top > -1e8) this.place(m.x, top + 0.3, m.z, this.heading);
    // (out over the sea there is nothing under it either, and it is where it should be: afloat)
    else if (m.y < s.y - 60 && (water === null || m.y < water - 3)) this.place(s.x, s.y + 0.3, s.z, s.heading);
  }

  /** One end of the car. `roll` and `side`: how fast it is going along its wheels and across them.
   *  `drive`: the push asked of it (signed); `brake`: the braking (not signed) and `part`, the share of
   *  the whole car's braking that is; `locked`: its wheels are held still (the handbrake). `cap`: the
   *  most the ground will give it. `lever`: how much easier this end is to shove sideways than the
   *  whole car (it swings as well as slides). Answers in OUT: the force along the wheels, the force
   *  across them, and how near the limit the tyres are (1 is at it). */
  private tyre(roll: number, side: number, drive: number, brake: number, part: number, locked: boolean, cap: number, peak: number, keep: number, lever: number, h: number) {
    if (cap <= 1e-4) {
      OUT[0] = OUT[1] = OUT[2] = 0;
      return;
    }
    if (locked) {
      // held wheels just scrub: against whichever way that end is going, and never more than stops it
      const len = Math.hypot(roll, side);
      const f = Math.min(cap * keep, len / (h * lever));
      OUT[0] = len > 1e-6 ? (-f * roll) / len : 0;
      OUT[1] = len > 1e-6 ? (-f * side) / len : 0;
      OUT[2] = len > 1.5 ? 1.6 : 0;
      return;
    }
    // (brakes stop a wheel; they do not turn it backwards)
    let long = drive - Math.sign(roll) * Math.min(brake, (part * Math.abs(roll)) / h);
    let over = Math.abs(long) / cap;
    if (over > 1) {
      long = Math.sign(long) * cap * keep;
      over = 1;
    }
    // what is spent along the wheels is not there to hold a line with
    const room = Math.sqrt(Math.max(0.2, 1 - over * over));
    // grip builds with the angle the tyre is dragged at, up to a peak, then falls away a little
    const x = Math.atan2(Math.abs(side), Math.abs(roll) + 1.2) / peak;
    const curve = x < 1 ? x * (1.5 - 0.5 * x * x) : 1 - (1 - keep) * smooth(1, 2.6, x);
    const lat = Math.min(cap * room * curve, Math.abs(side) / (h * lever));
    OUT[0] = long;
    OUT[1] = -Math.sign(side) * lat;
    OUT[2] = x;
  }

  /* ---- a boat ---- */

  private sail(dt: number, steer: number, throttle: number, solid: Solid, water: number | null) {
    const b = this.boat as Boat;
    const o = this.o;
    const cradle = this.cradle;
    const rest = cradle?.floor(this.x, this.z);
    const hauling = rest !== undefined && rest > (water ?? this.y) - o.draft;
    const t = this.occupied && !hauling ? throttle : 0;
    // the propeller takes a moment to bite
    this.gas += (t - this.gas) * (1 - Math.exp(-dt / 0.4));
    this.steer += (clamp(steer, -1, 1) - this.steer) * Math.min(1, dt * 5);
    const hr = rad(this.heading);
    const fx = Math.sin(hr), fz = -Math.cos(hr);
    const nx = -fz, nz = fx;
    let u = this.vx * fx + this.vz * fz;
    let v = this.vx * nx + this.vz * nz;
    const top = this.gas >= 0 ? b.top : b.reverse;
    let push = this.gas * b.push * (this.gas >= 0 ? 1 : 0.6);
    if (b.oars) {
      // rowed: the push comes with each pull on the oars
      if (Math.abs(t) > 0.05) this.stroke += dt * 4.6;
      push *= Math.max(0, Math.sin(this.stroke)) * Math.PI;
    }
    // the water drags at it more the faster it goes (that is its top speed), and a little always (so it stops)
    const before = u;
    const full = b.push * (this.gas >= 0 ? 1 : 0.6);
    u += (push - (Math.max(0, full - 0.16 * top) / (top * top)) * u * Math.abs(u) - 0.16 * u) * dt;
    // the hull does not like going sideways, but it will
    v -= v * Math.min(1, (b.keel + Math.abs(v) * 0.4) * dt);
    // a rudder needs water going past it; an outboard steers with its own wash too
    const flow = clamp(Math.abs(u) / b.top + Math.abs(this.gas) * (b.oars ? 0.9 : 0.45), 0, 1.1);
    const turn = this.steer * rad(b.turn) * flow * (u < -0.3 ? -1 : 1);
    this.yawV += (turn - this.yawV) * (1 - Math.exp(-dt / 0.5));
    u -= u * Math.min(1, Math.abs(this.yawV) * 0.22 * dt);
    this.heading += deg(this.yawV * dt);
    this.vx = fx * u + nx * v;
    this.vz = fz * u + nz * v;
    this.gear = this.gas < -0.05 ? -1 : 1;
    this.rpm = clamp(Math.abs(this.gas) * 0.8 + (Math.abs(u) / b.top) * 0.2);
    this.load = clamp(Math.abs(this.gas) * (1.15 - Math.abs(u) / top));
    this.slip = clamp(Math.abs(v) / 3);

    if (hauling) {
      const friction = Math.exp(-dt * 7);
      this.vx *= friction;
      this.vz *= friction;
      this.yawV *= friction;
    }
    const moved = Math.hypot(this.vx, this.vz) * dt;
    const n = Math.max(1, Math.ceil(moved / 0.35));
    const rr = o.half[0] + 0.06;
    const reach = o.half[1] - rr;
    for (let i = 0; i < n; i++) {
      let px = this.x + (this.vx * dt) / n;
      let pz = this.z + (this.vz * dt) / n;
      for (let s = 1; s >= -1; s -= 2) {
        const qx = px + fx * reach * s, qz = pz + fz * reach * s;
        const q = { x: qx, z: qz };
        const collision = solid.push(q, this.y, rr, [0.55, 1.2]);
        // A raised cradle stops a second approach at its front edge.
        const beam = !hauling && cradle?.push(q, this.y, rr, [0.32, 0.51, 0.69, 0.9, 1.09, 1.29, 1.49]);
        if (!collision && !beam) continue;
        const dx = q.x - qx, dz = q.z - qz;
        const d = Math.hypot(dx, dz);
        if (d < 1e-6) continue;
        px += dx;
        pz += dz;
        const into = -(this.vx * dx + this.vz * dz) / d;
        if (into <= 0) continue;
        this.vx += (dx / d) * into * 1.1;
        this.vz += (dz / d) * into * 1.1;
        this.yawV += ((dx * nx + dz * nz) / d) * s * into * 0.25;
        if (into > 0.5) {
          this.bumped = true;
          this.knocked = Math.max(this.knocked, into);
        }
      }
      this.x = px;
      this.z = pz;
    }

    const level = water ?? this.y;
    // run aground where the bottom comes up, at whichever end is leading
    const lead = u >= 0 ? 1 : -1;
    const bed = solid.floor(this.x + fx * o.half[1] * lead, this.z + fz * o.half[1] * lead, level + 6);
    if (bed > level - o.draft) {
      const hit = Math.hypot(this.vx, this.vz);
      this.x -= this.vx * dt * 1.5;
      this.z -= this.vz * dt * 1.5;
      this.vx *= 0.4;
      this.vz *= 0.4;
      this.bumped = true;
      if (hit > 0.6) this.knocked = Math.max(this.knocked, hit * 0.6);
    }
    // it lifts its bow as it gets going and settles as it planes, leans into its turns, and rides the swell
    const way = clamp(Math.abs(u) / b.top);
    const bow = Math.max(0, this.gas) * 0.085 * (1 - smooth(0.35, 0.9, way)) + way * 0.02 - clamp((before - u) / dt, -4, 4) * 0.006;
    const pitch = this.pitch, roll = this.roll;
    this.lie(dt, level, bow, clamp(-this.yawV * u * 0.03, -0.3, 0.3), way * 0.05);
    const support = cradle?.floor(this.x, this.z);
    if (support !== undefined && support > this.y) {
      this.y = support;
      // Once supported, the long bunks take out the roll. Use
      // the attitude before the wave so she sits dead still when dry.
      this.pitch = pitch * Math.exp(-dt * 11);
      this.roll = roll * Math.exp(-dt * 11);
    }
  }

  /** Sit a boat in the water where it is. `bow` and `heel` are what its own way adds to its attitude
   *  (nose up, right side up; radians) and `lift` to its height. */
  private lie(dt: number, level: number, bow: number, heel: number, lift: number) {
    const o = this.o;
    // (just put there, it sits right at once; after that its attitude takes a moment to follow)
    const k = this.fresh ? 1 : Math.min(1, dt * 3.2);
    this.fresh = false;
    this.vy = 0;
    if (o.swell) {
      // The level's water has a shape of its own. Sound it ahead, astern and on either beam: the hull
      // sits at the height of that water and lies to its slope, and has no bob of its own (which would
      // put its boards under a sea that is going the other way).
      const hr = rad(this.heading);
      const fx = Math.sin(hr), fz = -Math.cos(hr);
      const L = o.half[1] * 0.75, W = o.half[0] * 0.75;
      const ahead = o.swell(this.x + fx * L, this.z + fz * L);
      const astern = o.swell(this.x - fx * L, this.z - fz * L);
      const right = o.swell(this.x - fz * W, this.z + fx * W);
      const left = o.swell(this.x + fz * W, this.z - fx * W);
      this.pitch += (bow + Math.atan2(ahead - astern, 2 * L) - this.pitch) * k;
      this.roll += (heel + Math.atan2(right - left, 2 * W) - this.roll) * k;
      this.y = (ahead + astern + right + left) / 4 - o.draft + lift;
      return;
    }
    const c = this.clock;
    this.pitch += (bow + Math.sin(c * 0.8 + this.z * 0.04) * 0.035 - this.pitch) * k;
    this.roll += (heel + Math.sin(c * 0.7) * 0.05 - this.roll) * k;
    this.y = level - o.draft + Math.sin(c * 0.9 + this.x * 0.05) * 0.16 + lift;
  }

  /** A boat that is tied up, going nowhere, with nothing else working it out: lie to the water where
   *  it is. A level calls this each frame for a boat that has not been taken out. */
  moor(dt: number, water: number) {
    if (!this.boat || (dt <= 0 && !this.fresh)) return;
    this.clock += dt;
    this.lie(dt, water, 0, 0, 0);
    this.sync();
  }

  /* ---- what goes with either ---- */

  /** The camera behind it has some weight of its own. */
  private follow(dt: number) {
    const sp = Math.hypot(this.vx, this.vz);
    const top = this.o.maxSpeed || 20;
    const hr = rad(this.heading);
    const u = this.vx * Math.sin(hr) - this.vz * Math.cos(hr);
    const v = this.vx * Math.cos(hr) + this.vz * Math.sin(hr);
    // it looks along where the thing is going as well as where it points, and takes a moment to come round
    let want = this.heading;
    if (sp > 4 && u > 0) want += clamp(deg(Math.atan2(v, u)) * 0.4, -22, 22);
    // backing up for more than a moment, it swings round to look where the thing is going
    this.backing = u < -1 ? this.backing + dt : u > -0.2 ? 0 : this.backing;
    if (this.backing > 0.5) want = this.heading + 180;
    // (a car that is tumbling points every way in turn: the camera looks the way it is going, or stays where it is)
    if (this.over) want = sp > 3 ? deg(Math.atan2(this.vx, -this.vz)) : this.camYaw;
    const d = ((((want - this.camYaw) % 360) + 540) % 360) - 180;
    this.camYaw += d * (1 - Math.exp(-dt * lerp(3, 5.5, clamp(sp / top))));
    const k = Math.min(1, dt * 2.5);
    this.camBack += (1 + 0.2 * smooth(0, top, sp) - this.camBack) * k;
    this.camFov += (8 * smooth(top * 0.25, top, sp) - this.camFov) * k;
    // (and follows the middle of its weight: the point it stands on swings about that as it rolls)
    const at = this.over && this.car ? this.heart.y - this.car.cg : this.y;
    if (Math.abs(at - this.camY) > 6) this.camY = at;
    else this.camY += (at - this.camY) * Math.min(1, dt * 9);
    // a jolt when it lands, that rings for a moment
    if (this.landed > 2) this.joltV -= Math.min(3.5, this.landed * 0.28);
    this.joltV += (-this.jolt * 220 - this.joltV * 16) * dt;
    this.jolt = clamp(this.jolt + this.joltV * dt, -0.5, 0.5);
  }

  /** Tell its voice how things stand. */
  private voice(dt: number) {
    const e = this.engine;
    const cam = e.camera.position;
    this.motor.update(
      {
        on: this.occupied,
        rpm: this.rpm,
        load: this.load,
        gear: this.gear,
        shifted: this.shifted,
        speed: this.speed,
        spin: this.spin,
        slip: this.slip,
        surface: this.surface,
        airborne: this.airborne,
        landed: this.landed,
        knocked: this.knocked,
        inside: e.explore.vehicle === this && e.explore.seat,
        far: Math.hypot(cam.x - this.x, cam.y - this.y, cam.z - this.z),
        stroke: this.boat?.oars ? this.stroke : undefined,
      },
      dt,
    );
  }

  /** Keep an aircraft in trim and a car on its springs around the
   * long way home. Nothing has moved relative to the pilot. */
  translate(dx: number, dy: number, dz: number) {
    this.x += dx;
    this.y += dy;
    this.z += dz;
    this.heart.x += dx;
    this.heart.y += dy;
    this.heart.z += dz;
    this.camY += dy;
    this.sync();
    this.deck?.refresh();
  }

  /** Write position and attitude to the model. */
  sync() {
    const ob = this.o.object;
    ob.position.set(this.x, this.y, this.z);
    // (the body's attitude is its own, whichever way the model happens to face)
    this.q.setFromEuler(this.eul.set(this.pitch, -rad(this.heading), this.roll));
    if (this.o.forward) this.q.multiply(this.qf.setFromAxisAngle(Y, this.o.forward));
    ob.quaternion.copy(this.q);
    const ws = this.o.wheels;
    for (let i = 0; i < ws.length && i < 4; i++) {
      const w = this.wheels[i];
      ws[i].position.y = this.wheelY[i] + w.travel;
      ws[i].rotation.set(this.wheelTurn * w.spin, i < 2 ? -this.steerAngle : 0, 0);
    }
    ob.updateMatrixWorld(true);
    this.center.set(this.x, this.y + 1, this.z);
  }
}
