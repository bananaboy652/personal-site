// Two ways to change a jump. The dash acts once, in the direction
// requested. The line can only pull, and only along its own length.
// Neither spends or replaces the speed of a swing across that direction.
import { clamp, rad, smooth } from './math';
import type { Controls, Player } from './player';

export const RECOVER = 0.57;
export const REACH = 96;
const BURST = 0.116;
const ROLL = 0.19;
const MIN = 1.71;
const WINCH = 27;

interface Pin {
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
}

export class Momentum {
  readonly pin: Pin = { x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0 };
  taut = 0;
  length = 0;
  attached = false;
  recovery = 0;
  burst = 0;
  dashed = false;
  /** How much speed the last dash actually supplied along its line. */
  impulse = 0;
  vaulted = false;
  private queue = 0;
  private bank = 0;
  private first = false;
  private steering = 0;
  private age = 0;
  private lip = 0;

  get ready() {
    return 1 - this.recovery / RECOVER;
  }

  get tilt() {
    return this.bank * this.burst / ROLL;
  }

  reset() {
    this.release();
    this.recovery = this.burst = this.queue = this.bank = this.lip = 0;
    this.dashed = this.vaulted = false;
  }

  release() {
    this.first = this.attached = false;
    this.taut = this.length = 0;
  }

  catch(p: Player, x: number, y: number, z: number) {
    const d = Math.hypot(x - p.x, y - (p.y + p.eye * 0.67), z - p.z);
    if (d <= MIN || d > REACH + 6) return;
    Object.assign(this.pin, { x, y, z, vx: 0, vy: 0, vz: 0 });
    this.length = d;
    this.lip = this.age = 0;
    this.first = this.attached = true;
    p.breakHops();
  }

  move(x: number, y: number, z: number, dt: number) {
    const a = this.pin;
    const dx = x - a.x, dy = y - a.y, dz = z - a.z;
    // A train going into the dream, or a boat being put back on the
    // beach, has left altogether. Don't carry somebody away with it.
    if (Math.hypot(dx, dy, dz) > Math.max(12, 180 * dt)) {
      this.release();
      return;
    }
    const g = dt > 0 ? 1 / dt : 0;
    Object.assign(a, { x, y, z, vx: dx * g, vy: dy * g, vz: dz * g });
  }

  /** A friend on the other end gives the line a flick. Only the
   * part along it changes direction. A running start across it still
   * counts, and so does the height of the drop that led into it. */
  flick(p: Player, back: boolean) {
    if (!this.attached) return;
    const x = this.pin.x - p.x, z = this.pin.z - p.z;
    const d = Math.hypot(x, z);
    const a = d < 0.08 ? Math.sin(rad(p.yaw)) : x / d;
    const b = d < 0.08 ? -Math.cos(rad(p.yaw)) : z / d;
    const along = p.vx * a + p.vz * b;
    const speed = Math.max(0, back ? -along : along, Math.abs(along) * 0.82);
    const give = Math.min(12, Math.max(0, -p.vy * 0.34));
    const out = Math.max(speed, Math.min(36, 15 + 0.66 * speed));
    const push = (back ? -out : out) - along;
    p.vx += push * a;
    p.vz += push * b;
    p.vy = Math.max(p.vy, 14.7 + Math.min(6, speed * 0.22) + give);
    p.onGround = p.swimming = false;
    this.release();
  }

  /** True while the feet should be free of braking. A very early
   *  second tap is kept for the last tenth of a second of recovery. */
  start(p: Player, c: Controls, dt: number) {
    // The line winds in before a boot reaches the ledge. Give a
    // jump the same small allowance as walking off an edge.
    if (this.lip > 0) {
      this.lip = c.hook && !p.onGround ? Math.max(0, this.lip - dt) : 0;
      if (this.lip) {
        this.pin.x += dt * this.pin.vx;
        this.pin.y += dt * this.pin.vy;
        this.pin.z += dt * this.pin.vz;
      }
    }
    this.recovery = Math.max(0, this.recovery - dt);
    this.burst = Math.max(0, this.burst - dt);
    this.queue = c.dash ? 0.105 : Math.max(0, this.queue - dt);
    c.dash = false;
    this.dashed = this.vaulted = false;
    this.steering = rad(p.yaw);
    if (this.queue && !this.recovery) {
      this.queue = 0;
      this.recovery = RECOVER;
      this.burst = ROLL;
      this.dashed = true;
      const free = !p.onGround || this.attached || p.swimming;
      const moving = Math.hypot(c.f, c.r) > 0.1;
      const yaw = this.steering + (moving ? Math.atan2(c.r, c.f) : 0);
      // A sidestep stays a sidestep when looking up. A forward air
      // dash follows the eye, including straight down into the water.
      const forward = moving ? Math.max(0, c.f) : 1;
      const pitch = rad(free ? clamp(p.pitch, -79, 71) : Math.max(0, p.pitch - 19) * 0.53) * forward;
      const x = Math.sin(yaw) * Math.cos(pitch), y = Math.sin(pitch), z = -Math.cos(yaw) * Math.cos(pitch);
      const dot = p.vx * x + p.vy * y + p.vz * z;
      // Keep a fast approach. A reversal first cancels the old velocity
      // along this direction. Nothing clamps the speed across it.
      const send = Math.max(24.4, dot + 16 * (1 - smooth(21, 48, dot)));
      const impulse = this.impulse = send - dot;
      p.vx += impulse * x;
      p.vz += impulse * z;
      p.vy += impulse * y;
      if (free && y >= 0 && p.vy < -1.34) p.vy = -1.34;
      if (p.vy > 0) p.onGround = p.swimming = false;
      this.bank = clamp(c.r, -1, 1) * 2.7;
    }
    return this.attached || this.burst > ROLL - BURST;
  }

  /** Spring up off a short line. Take the approach around the lip
   *  into the jump, leaving any sideways swing and the anchor's own
   *  motion alone. No repositioning and no help from a hidden floor.
   *  If the anchor is halfway up a wall, expect to hit the wall. */
  vault(p: Player, gravity: number) {
    if (this.dashed || this.age <= 0 || (!this.lip && (!this.attached || this.taut < 0.25))) return false;
    const a = this.pin;
    const x = a.x - p.x, z = a.z - p.z, lift = a.y - p.y;
    const gap = Math.hypot(x, z);
    if (lift < -0.15 || lift > 4.3 || gap < 0.236 || gap > 5.54) return false;
    const ux = x / gap, uz = z / gap;
    const speed = (p.vx - a.vx) * ux + (p.vz - a.vz) * uz;
    if (speed < 1.4 && (!this.lip || speed < -1)) return false;
    const vy = Math.sqrt(2 * gravity * (lift + 0.974));
    const turn = Math.min((gap + 0.36) * gravity / vy, speed + 3.3) - speed;
    p.vx += ux * turn;
    p.vz += uz * turn;
    p.vy = Math.max(p.vy, vy + a.vy);
    p.onGround = p.swimming = false;
    this.release();
    this.lip = 0;
    this.vaulted = true;
    return true;
  }

  /** Applied at the same short intervals as collision. Reel in with
   *  forward, let go of the stick to swing or lean back to pay out. */
  pull(p: Player, c: Controls, dt: number) {
    const pin = this.pin;
    const x = pin.x - p.x, y = pin.y - (p.y + p.eye * 0.67), z = pin.z - p.z;
    const d = Math.hypot(x, y, z);
    if (d < MIN || d > REACH * 1.45) {
      if (d < MIN && this.taut > 0.41) this.lip = 0.133;
      this.release();
      return;
    }
    const a = x / d, b = y / d, g = z / d;
    const approach = (p.vx - pin.vx) * a + (p.vy - pin.vy) * b + (p.vz - pin.vz) * g;
    this.age += dt;
    // A ground anchor works like a tow in either rig. Reel even with
    // both thumbs off the stick. When the pin is about to pass below,
    // the reel lets go before it can haul the pilot back into the road.
    const rig = p.flight.mode;
    const tow = rig && c.f >= -0.1;
    if (tow && (b < -0.69 || (d < 5.2 && approach > 0))) {
      this.release();
      return;
    }
    const wind = tow ? (rig === 'chute' ? 32 : 46) : c.f < -0.1 ? -15 : c.f > 0.1 ? WINCH * c.f : 6 + (1 - smooth(0.24, 0.6, this.age)) * 11;
    if (c.f > 0.1 && d < 5.5 && (approach < 0 || this.length < 3.5)) {
      if (approach >= 0) this.lip = 0.133;
      this.release();
      return;
    }
    // Take up slack while reeling. A slack line in free swing cannot
    // push a falling player out again.
    if (tow || c.f > 0.1) this.length = Math.min(d + 0.01, this.length);
    this.length = clamp(this.length - dt * wind, MIN, REACH + 2);
    const extension = d - this.length;
    let push = 0;
    if (this.first) {
      this.first = false;
      push = clamp(10.9 - approach, 0, 16.2);
      if ((p.onGround || p.swimming) && b > -0.08) {
        p.vy = Math.max(p.vy, 5.5);
        p.onGround = p.swimming = false;
      }
    } else if (extension > 0 || c.f > 0.1 || tow) {
      // A low tow is limited by the speed of the reel across the
      // ground. Don't count climbing away from it as falling behind.
      const close = tow && b < 0
        ? (wind - (approach - (p.vy - pin.vy) * b) / Math.hypot(a, g))
        : Math.max(0, wind + clamp(13 * extension, 0, 24)) - approach;
      push = clamp(close, 0, dt * (123 + 70 * Math.max(0, extension)));
    }
    this.taut = clamp(1 + extension / 1.7);
    // A side input swings out across the line. No adjustment of the
    // camera, even on the return leg when looking away from the pin.
    const t = c.r * 36 * dt;
    const rx = Math.cos(this.steering), rz = Math.sin(this.steering);
    const take = (rx * a + rz * g) * t;
    p.vx += (push - take) * a + rx * t;
    // Lift opposes the downward component. The pilot can still
    // dive at the pin and can always pay out to let the line go slack.
    p.vy += (push - take) * b * (tow && b < 0 ? (rig === 'chute' ? 0.09 : 0.36) : 1);
    p.vz += (push - take) * g + rz * t;
    if (p.vy > 0.18) p.onGround = p.swimming = false;
  }
}
