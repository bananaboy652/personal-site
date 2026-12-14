// Getting about in a world: on foot (walk, run, jump, swim), or in something
// you can drive or fly. Nothing here knows about any one
// world; it only asks where the ground and the walls are: of the level's Solid,
// and of anything that moves and can be stood on (deck.ts).
import { rushOf } from './fall';
import { Flight, type Rig } from './flight';
import { clamp, rad } from './math';
import { Momentum } from './momentum';
import type { Footing } from './solid';

/** What the keys, the stick or a finger are asking for this frame. */
export interface Controls {
  /** forward (+1) or back (-1) */
  f: number;
  /** right (+1) or left (-1) */
  r: number;
  run: boolean;
  jump: boolean;
  dash?: boolean;
  hook?: boolean;
  deploy?: Rig;
  /** when flying: up (+1) or down (-1) */
  up: number;
  /** asked to sound the horn of whatever is being driven. Whoever sounds it clears this (a level
   *  whose horn does more than make a noise takes it in its tick; otherwise the engine does). */
  horn?: boolean;
  /** Flying: the stick fore and aft, -1..1 (+1 pulls the nose up). The arrow keys and the thumb stick
   *  set it; Space and Shift (jump and run) are the same thing for those who would rather. */
  stick?: number;
  /** Flying: the throttle lever set outright, 0..1, while a thumb is on it (keys nudge the lever
   *  instead, with `f`). Undefined when nothing is holding it: the lever stays where it was left. */
  power?: number;
}

const STEP = 0.6;
const WALK = 4.6;
const RUN = 9.5;
const SWIM = 3.6;
// Ordinary footing gives a firm stop, even at a run.
const ACCEL = 40;
const BRAKE = 70;
/** In the air, what the legs gave is kept: nothing slows anybody down but what they run into, and
 *  what they ask for. There are three ways of asking.
 *  From next to a standstill, any key moves them, gently (a hop sideways onto a ledge).
 *  With forward held, the way they are going swings round to the way they are looking, at no cost in
 *  speed: for anybody who just wants to go where they look.
 *  With forward let go, the keys push the way they did in the shooters of a certain age: a push only
 *  ever adds to the speed it finds along its own line, and only up to a small cap. So a sideways key
 *  held while the view turns the same way bends the flight round and makes it a little faster each
 *  time, and the back key stops it short. That sum is done in ticks of a fixed length, because what
 *  it gives depends on how often it is done, and it should not depend on anybody's frame rate. */
const AIR = 14;
const TURN = 0.62;
const SLOW = 3.7;
const STRAFE = 60;
const AIR_CAP = 0.9;
const TICK = 1 / 66;
/** A jump is the same jump every time: one push, one gravity, about a metre and a fifth high and a
 *  little over half a second long, however long the button is held. Asked for a moment before the
 *  feet are down, it is still wanted when they are. */
const JUMP = 8.35;
const GRAVITY = 29;
const BUFFER = 0.12;
/** how long after walking off an edge a jump still counts */
const COYOTE = 0.11;
/** Hopping: somebody who jumps again as their feet come down is never slowed by the ground, so
 *  whatever speed they had they keep; and a jump taken within this long of touching down, while
 *  moving, goes on a little faster than the last (metres a second more each time, up to a limit over
 *  a run). Feet left on the ground keep what was built for a moment and then lose it. */
const HOP_WINDOW = 0.1;
const HOP_GAIN = 1.55;
const HOP_MAX = 54.25;
/** The most hopping gives, a run and all it can add: 63.75 m/s, nearly seven times a run. (Whoever
 *  gets there and keeps it up is given something to do with their hands: knife.ts.) */
export const HOP_TOP = RUN + HOP_MAX;
const KEEP = 0.22;
const SHED = 45;
// The walking speeds cover a lot of ground. Fit a normal walking or
// running cadence to them. Even a skid after a dash has only two feet.
const STRIDE = 1.99;
const STRIDE_RUN = 2.86;

export class Player {
  readonly motion = new Momentum();
  readonly flight = new Flight();
  /** feet */
  x = 0;
  y = 0;
  z = 0;
  vx = 0;
  vy = 0;
  vz = 0;
  /** degrees; 0 looks down -Z, positive turns right */
  yaw = 0;
  pitch = 0;
  onGround = false;
  swimming = false;
  /** weightless, going wherever you look: for looking a world over while building it (nothing a visitor can switch on) */
  flying = false;
  /** eye height above the feet */
  eye = 1.62;
  readonly radius = 0.32;
  /** how far the head has dipped: with each step, and on landing. Metres. */
  bob = 0;
  /** set for one frame when you land in water */
  splashed = false;
  /** set for one frame as a foot comes down (for the sound of it) */
  footfall = false;
  gliding = false;
  /** set for one frame on landing: how fast you were falling, metres a second */
  landed = 0;
  /** degrees the view rolls into a sideways step, and degrees the lens opens at a run */
  lean = 0;
  kick = 0;
  /** how long the feet have been on the ground since they last came down */
  private stood = 1;
  private quickHops = 0;
  private sinceJump = Infinity;
  /** a jump that has been asked for and not yet taken: seconds it is still wanted for */
  private wanted = 0;
  private held = false;
  /** time owed to the sum that is done in ticks */
  private tick = 0;
  private stride = 0;
  private tread = 0;
  private coyote = 0;
  private fell = 0;
  private dip = 0;
  private dipV = 0;
  private sway = 0;
  private home = { x: 0, y: 0, z: 0, yaw: 0 };

  place(x: number, y: number, z: number, yaw: number) {
    Object.assign(this, { x, y, z, yaw, vx: 0, vy: 0, vz: 0, pitch: 0, onGround: false, swimming: false });
    this.home = { x, y, z, yaw };
    this.motion.reset();
    this.clearFlight();
    this.held = false;
    this.gliding = false;
    this.coyote = this.wanted = this.fell = this.stood = this.tick = 0;
    this.dip = this.dipV = this.sway = this.kick = this.lean = this.bob = 0;
  }

  /** The fallback for an endless fall belongs to the new world. */
  remember(at?: { pos: [number, number, number]; yaw: number }) {
    const [x, y, z] = at?.pos ?? [0, 0, 0];
    this.home = { x, y, z, yaw: at?.yaw ?? 0 };
  }

  clearFlight() {
    this.flight.reset();
    this.breakHops();
  }

  breakHops() {
    this.quickHops = 0;
    this.sinceJump = Infinity;
  }

  /** Count actual takeoffs from successive landings. An ejection or
   * a long fall can be very fast without ever being a hop. */
  get hopping() {
    return this.quickHops >= 3 && !this.flying && !this.swimming && !this.flight.mode
      && !this.motion.attached && this.sinceJump < 1.04
      && (!this.onGround || this.stood <= HOP_WINDOW);
  }

  /** Turn by a mouse movement, in degrees. */
  look(dx: number, dy: number) {
    this.yaw += dx;
    this.pitch = clamp(this.pitch - dy, -88, 88);
  }

  update(dt: number, c: Controls, solid: Footing, water: number | null, ice = false, updraft?: (x: number, y: number, z: number) => number) {
    this.splashed = false;
    this.footfall = false;
    this.gliding = false;
    this.landed = 0;
    const yr = rad(this.yaw);
    const fx = Math.sin(yr), fz = -Math.cos(yr);
    const rx = Math.cos(yr), rz = Math.sin(yr);
    let wx = fx * c.f + rx * c.r;
    let wz = fz * c.f + rz * c.r;
    let wl = Math.hypot(wx, wz);
    if (wl > 1) {
      wx /= wl;
      wz /= wl;
      wl = 1;
    }

    if (this.flying) {
      c.deploy = undefined;
      this.clearFlight();
      // no weight at all: go where you look
      const speed = c.run ? 70 : 16;
      const pr = rad(this.pitch);
      const k = 1 - Math.exp(-dt * 6);
      this.vx += ((fx * Math.cos(pr) * c.f + rx * c.r) * speed - this.vx) * k;
      this.vz += ((fz * Math.cos(pr) * c.f + rz * c.r) * speed - this.vz) * k;
      this.vy += ((Math.sin(pr) * c.f + c.up) * speed - this.vy) * k;
      this.x += this.vx * dt;
      this.y += this.vy * dt;
      this.z += this.vz * dt;
      this.onGround = this.swimming = false;
      this.bob *= 0.8;
      this.lean *= 0.8;
      this.kick += ((c.run ? 6 : 0) - this.kick) * Math.min(1, dt * 4);
      const g = solid.floor(this.x, this.z, this.y + 2);
      if (this.y < g) this.y = g;
      return;
    }

    // (a jump asked for a moment early is taken when the feet arrive; one press is one jump, a held key is a jump every time)
    if (c.jump && !this.held) this.wanted = BUFFER;
    else this.wanted = Math.max(0, this.wanted - dt);
    this.held = c.jump;
    const jump = c.jump || this.wanted > 0;

    const free = this.motion.start(this, c, dt);
    this.flight.start(this, c, dt, updraft?.(this.x, this.y, this.z));
    if (this.flight.mode) {
      this.coyote = this.wanted = this.fell = 0;
    }
    if (this.flight.mode || this.motion.attached || this.motion.dashed || this.swimming) this.breakHops();
    // A fresh jump just as the hook takes hold. Holding jump to
    // bunny-hop should never break an ordinary swing.
    if (this.wanted > 0 && this.motion.vault(this, GRAVITY)) {
      this.wanted = this.stood = this.fell = this.coyote = 0;
    }
    if (this.motion.dashed) {
      this.stood = 0;
      this.fell = Math.min(0, this.vy);
    }
    const pace = this.swimming ? SWIM : c.run ? RUN : WALK;
    const sp0 = Math.hypot(this.vx, this.vz);
    // A running stride or a dash onto ice carries through. Steer
    // across it, jump off it, or plant a foot to stop. Walking slowly
    // or pushing against the direction of travel always bites.
    const skating = ice && sp0 > 7.15 && wl > 0.1 && (this.vx * wx + this.vz * wz) > 0;
    const entry = this.y;
    // Somebody about to leave the ground again is not slowed by it: that is all that hopping is.
    if (!this.flight.mode && !free && (this.swimming || (this.onGround && !jump))) {
      // (speed over and above the pace, come by in the air, is kept for a moment after landing and then shed)
      let over = this.swimming ? 0 : Math.max(0, sp0 - pace);
      this.gliding = skating && !this.swimming;
      if (this.stood > KEEP) over = Math.max(0, over - (this.gliding ? 0.94 : SHED) * dt);
      const speed = pace + over;
      const tx = wx * speed;
      const tz = wz * speed;
      const dvx = tx - this.vx;
      const dvz = tz - this.vz;
      const dl = Math.hypot(dvx, dvz);
      // (stopping, or being asked to go back the way you are coming, is braking)
      const braking = Math.hypot(tx, tz) < 0.1 || this.vx * tx + this.vz * tz < 0;
      const accel = (braking ? BRAKE : this.gliding ? 18 : ACCEL) * dt;
      if (dl <= accel) {
        this.vx = tx;
        this.vz = tz;
      } else {
        this.vx += (dvx / dl) * accel;
        this.vz += (dvz / dl) * accel;
      }
    } else if (!this.flight.mode && !free && wl > 0.01) {
      const ux = wx / wl;
      const uz = wz / wl;
      const ahead = c.f > 0.01;
      const legs = ahead ? pace * wl : SLOW * wl;
      if (sp0 < legs) {
        // slower than the legs could have sent them: they pick up speed the way they ask to go
        const dvx = ux * legs - this.vx;
        const dvz = uz * legs - this.vz;
        const dl = Math.hypot(dvx, dvz);
        const a = AIR * dt;
        if (dl <= a) {
          this.vx = ux * legs;
          this.vz = uz * legs;
        } else {
          this.vx += (dvx / dl) * a;
          this.vz += (dvz / dl) * a;
        }
      } else if (ahead) {
        // forward held: the way they are going comes round to the way they ask, and keeps its speed
        const turn = Math.atan2(this.vx * uz - this.vz * ux, this.vx * ux + this.vz * uz);
        const most = (Math.max(AIR, sp0 * TURN) / sp0) * dt;
        const by = clamp(turn, -most, most);
        const co = Math.cos(by), si = Math.sin(by);
        const vx = this.vx * co - this.vz * si;
        this.vz = this.vx * si + this.vz * co;
        this.vx = vx;
      } else {
        // forward let go: each push adds only to what speed it finds along its own line, up to the cap
        this.tick = Math.min(this.tick + dt, TICK * 4);
        while (this.tick >= TICK) {
          this.tick -= TICK;
          const add = AIR_CAP * wl - (this.vx * ux + this.vz * uz);
          if (add > 0) {
            const a = Math.min(STRAFE * wl * TICK, add);
            this.vx += ux * a;
            this.vz += uz * a;
          }
        }
      }
    }
    // Small steps, each checked against the walls and then the ground, so that a
    // run or a fall cannot carry you through a wall, or into a hillside faster
    // than your feet find it. (Ground can climb about twice as far as you travel
    // and still be ground, see solid.ts; a step this short keeps that within reach.)
    const moved = Math.hypot(this.vx, this.vz) * dt;
    const n = Math.max(1, Math.ceil(moved / 0.14), this.motion.attached || this.flight.mode ? Math.ceil(dt * 120) : 0);
    const h = dt / n;
    // afloat: wherever the water is deeper than you are tall
    const afloat = water !== null ? water - 1.3 : -Infinity;
    for (let i = 0; i < n; i++) {
      this.sinceJump += h;
      if (this.motion.attached) {
        this.motion.pull(this, c, h);
        if (this.vy > 0) this.fell = 0;
      }
      const stride = Math.hypot(this.vx, this.vz) * h;
      this.x += this.vx * h;
      this.z += this.vz * h;
      const px = this.x, pz = this.z;
      if (solid.push(this, this.y, this.radius)) {
        // into a wall: what was carrying them into it is gone, what was carrying them along it is kept
        const ox = this.x - px, oz = this.z - pz;
        const ol = Math.hypot(ox, oz);
        if (ol > 1e-6) {
          const into = (this.vx * ox + this.vz * oz) / ol;
          if (into < 0) {
            this.vx -= (ox / ol) * into;
            this.vz -= (oz / ol) * into;
          }
        }
      }
      const g = solid.floor(this.x, this.z, this.y + (this.onGround ? STEP : 0.3));
      const lift = updraft?.(this.x, this.y, this.z) ?? 0;
      if (this.flight.mode) this.flight.step(this, c, h, Math.max(g, water ?? -Infinity), lift);
      else if (lift > 0 && !this.onGround && this.vy < lift * 0.6) {
        this.vy += (lift * 0.6 - this.vy) * (1 - Math.exp(-h * 2.4));
      }
      // A swimmer stays on the surface through the trough of a
      // wave. A taut line or an upward dash can lift them clear.
      if (afloat > g && this.vy <= 0 && this.y <= afloat + (this.swimming ? 0.31 : 0.04)) {
        if (!this.swimming && this.vy < -3) this.splashed = true;
        if (this.flight.mode) this.flight.reset();
        this.swimming = true;
        this.onGround = false;
        // The splash has already taken the fall. Don't land it again
        // on the first step ashore.
        this.fell = this.coyote = this.vy = 0;
        this.tread += h * 2;
        this.y += (afloat + Math.sin(this.tread) * 0.05 - this.y) * (1 - Math.exp(-h * 9));
        continue;
      }
      this.swimming = false;
      if (this.onGround) {
        this.coyote = COYOTE;
        this.stood += h;
        if (jump) {
          // (taken as the feet came down, and moving: a little faster than the last)
          const sp = Math.hypot(this.vx, this.vz);
          if (this.stood <= HOP_WINDOW && sp > WALK * 0.8 && sp < HOP_TOP) {
            const k = Math.min(HOP_TOP, sp + HOP_GAIN) / sp;
            this.vx *= k;
            this.vz *= k;
          }
          // A quick jump off a real landing at full speed, with a
          // movement input. Holding jump to chain them is deliberate too.
          if (this.stood <= HOP_WINDOW && sp >= HOP_TOP - 0.01 && wl > 0.1
            && this.sinceJump > 0.19 && this.sinceJump < 1.04
            && !this.motion.attached && !this.motion.burst) this.quickHops++;
          else this.quickHops = 0;
          this.sinceJump = 0;
          this.y = Math.max(this.y, g);
          this.vy = JUMP;
          this.onGround = false;
          this.coyote = 0;
          this.wanted = 0;
        } else if (g < this.y - Math.max(0.75, stride * 2.4 + 0.2)) {
          this.onGround = false;                     // walked off an edge
        } else if (g < this.y) {
          // downhill, or down a step: the feet stay on it (a slope is followed as fast as it falls; a
          // kerb is come down briskly, not all at once)
          this.y = Math.max(g, this.y - (stride * 2.4 + 6 * h));
          this.vy = 0;
        } else {
          // ease up steps and kerbs, but never sink far into ground that climbs faster than that
          this.y = Math.max(this.y + (g - this.y) * Math.min(1, h * 20), g - 0.2);
          this.vy = 0;
        }
      } else if (this.coyote > 0 && jump && this.vy <= 0) {
        // just off the edge: the jump still counts
        this.vy = JUMP;
        this.coyote = 0;
        this.wanted = 0;
      }
      if (!this.onGround) {
        this.coyote -= h;
        if (!this.flight.mode) this.vy -= GRAVITY * h;
        this.y += this.vy * h;
        this.fell = Math.min(this.fell, this.vy);
        if (this.y <= g) {
          if (this.vy > 0) {
            // the ground has risen to meet a jump still on its way up: it is carried up the slope, not stopped
            this.y = g;
          } else {
            this.y = g;
            this.vy = 0;
            this.onGround = true;
            if (this.flight.mode) this.flight.reset();
            this.stood = 0;
            if (this.fell < -2.5) {
              this.landed = -this.fell;
              // the knees take it: the view drops and comes back
              this.dipV += Math.min(1.6, -this.fell * 0.085);
            }
            this.fell = 0;
          }
        }
      }
    }
    if (this.sinceJump >= 1.04 || (this.onGround && this.stood > HOP_WINDOW)
      || this.swimming || Math.hypot(this.vx, this.vz) < HOP_TOP - 0.01) this.quickHops = 0;
    if (this.swimming) {
      this.bob *= 0.9;
      this.kick += (0 - this.kick) * Math.min(1, dt * 8);
      return;
    }
    // fell out of the world: back to where you came in
    if (this.y < -2500) this.place(this.home.x, this.home.y + 2, this.home.z, this.home.yaw);
    if (!this.onGround) this.gliding = false;
    if (this.gliding) {
      // Trade height for speed. A step, or a moving deck, cannot
      // contribute more than a slope the feet could have followed.
      const s = Math.hypot(this.vx, this.vz);
      if (s > 1) {
        const fall = clamp(entry - this.y, -0.56 * moved, 0.56 * moved);
        const k = Math.sqrt(Math.max(0, s * s + 2 * GRAVITY * fall)) / s;
        this.vx *= k;
        this.vz *= k;
      }
    }
    // Each stride: the head dips as a foot comes down and rises through the middle of the step.
    const fast = Math.hypot(this.vx, this.vz) > 6;
    if (this.onGround && moved > 0 && !this.gliding) {
      const before = Math.floor(this.stride);
      this.stride += Math.min(3.66 * dt, moved / (fast ? STRIDE_RUN : STRIDE));
      if (Math.floor(this.stride) !== before) this.footfall = true;
    }
    const walking = this.onGround && !this.gliding && moved > 0.001;
    const amp = fast ? 0.058 : 0.034;
    const target = walking ? amp * (0.5 + 0.5 * Math.cos(this.stride * Math.PI * 2)) : 0;
    this.sway += (target - this.sway) * Math.min(1, dt * 14);
    // landing: a spring that is pushed down and comes back without bouncing
    this.dipV += (-this.dip * 160 - this.dipV * 22) * dt;
    this.dip = Math.max(0, this.dip + this.dipV * dt);
    this.bob = this.sway + Math.min(0.34, this.dip);
    // the view rolls a little into a sideways step, and the lens opens a little at a run, and
    // further on a long fall (fall.ts); it shuts again briskly when the ground arrives
    const side = this.vx * rx + this.vz * rz;
    const rig = this.flight;
    const bank = rig.mode ? rig.bank * (rig.mode === 'wing' ? 11 : 5.3) : clamp(side / RUN, -1, 1) * 1.6;
    this.lean += (bank - this.lean) * Math.min(1, dt * 7);
    const open = (rig.mode === 'wing' ? 6.4 + rig.skim * 2.4 : rig.mode === 'chute' ? -rig.surge * 4 : fast ? 4.5 : 0) + (this.onGround ? 0 : rushOf(this.vy) * 9) + Math.min(11, Math.max(0, Math.hypot(this.vx, this.vz) - RUN) * 0.42);
    this.kick += (open - this.kick) * Math.min(1, dt * (open < this.kick - 2 ? 12 : 4.5));
  }
}

export { Vehicle, type VehicleOptions } from './vehicle';
