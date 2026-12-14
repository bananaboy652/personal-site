// The same velocity carries a runner, a suspended pilot and a gliding one.
// The canopy trades a fast approach for height. In the suit, pitch turns
// that velocity up or down. Pull up too hard and the nose drops through.
import { clamp, rad, smooth } from './math';
import type { Controls, Player } from './player';

export type Rig = 'chute' | 'wing';

export class Flight {
  mode: Rig | null = null;
  private request?: Rig;
  private wait = 0;
  /** Time since opening, the turn felt in the webbing and the wash under a wing. */
  time = 0;
  bank = 0;
  skim = 0;
  surge = 0;

  reset() {
    this.mode = null;
    this.request = undefined;
    this.time = this.bank = this.wait = this.skim = this.surge = 0;
  }

  /** A key pressed during the cast still counts when the hook lands.
   * Each key is a toggle. Switching between rigs never cuts the line. */
  start(p: Player, c: Controls, dt: number, updraft = 0) {
    if (c.deploy) {
      this.request = c.deploy;
      c.deploy = undefined;
      this.wait = 0.32;
      if (this.request === this.mode) {
        this.reset();
        return;
      }
    }
    if (!this.request) return;
    if (p.onGround || p.swimming) {
      // A tautening line or a column of rising air fills the canopy.
      if (this.request !== 'chute' || (!p.motion.attached && updraft < 4)) {
        this.wait -= dt;
        if (this.wait <= 0) this.request = undefined;
        return;
      }
      p.vy = Math.max(5.3, p.vy);
      p.onGround = p.swimming = false;
    }
    this.mode = this.request;
    this.request = undefined;
    this.time = this.skim = 0;
    this.surge = 1;
    if (this.mode === 'chute') {
      // Take the shock in the lines, then let the pilot swing underneath.
      p.vy = Math.max(-7.3, p.vy);
    }
  }

  /** One collision step. The hook has already acted on the harness. */
  step(p: Player, c: Controls, dt: number, floor: number, updraft = 0) {
    const wing = this.mode === 'wing';
    const towing = p.motion.attached && c.f >= -0.1;
    const brake = Math.max(0, -c.f);
    const sp = Math.hypot(p.vx, p.vz);
    // Resolve the suit in the moving air mass. Steering relative
    // to the ground can leave a stalled pilot hanging indefinitely
    // where the plume thins to the canopy's sink rate.
    const wind = wing ? 0.73 * updraft : 0;
    const speed = Math.hypot(sp, p.vy - wind);
    const heading = rad(p.yaw);
    const course = sp < 0.05 ? heading : Math.atan2(p.vx, -p.vz);
    const yaw = heading + c.r * rad(wing ? 37 : 64);
    const delta = Math.atan2(Math.sin(yaw - course), Math.cos(yaw - course));
    // Keep a sideways dash broadside until the burst is spent. The
    // hook may be off-axis. Give it time to swing us through the turn.
    const steer = (1 - smooth(0.026, 0.145, p.motion.burst)) * (towing ? 0.42 : 1);
    const limit = wing ? 2.71 - smooth(27, 85, sp) * 1.27 : 3.24;
    const turn = clamp(delta * (wing ? 5.2 : 4.5), -limit, limit) * steer;
    const aim = course + turn * dt;
    const lean = clamp(0.62 * turn + 0.34 * c.r, -1, 1);
    this.bank += (lean - this.bank) * (1 - Math.exp(-dt * (wing ? 7.6 : 5.9)));
    this.surge = Math.max(0, this.surge - dt * 2.6);
    this.time += dt;
    let across: number;
    if (wing) {
      // Integrate speed along the flight path. A dive builds speed,
      // climbing spends it. A fast low pass buys a shallow ground effect.
      const a = Math.atan2(p.vy - wind, sp);
      const above = p.y - floor;
      const low = (1 - smooth(0.45, 4.8, above)) * smooth(17, 34, sp);
      this.skim += (low - this.skim) * (1 - Math.exp(-8 * dt));
      const flare = brake * 29;
      const trim = rad(clamp(p.pitch * 0.93 + flare - 4.9 + this.skim * 5.55, -79, 63));
      const carry = smooth(6, 21, speed);
      const target = trim * carry - 1.28 * (1 - carry);
      const pull = clamp((target - a) * 5.4, -2.91, 1.9 + carry * 0.82);
      const angle = a + pull * dt;
      // Trying to hold the nose up without enough air over the suit
      // produces drag. Otherwise a stalled pilot can float indefinitely.
      const stall = (1 - smooth(15, 24, speed)) * smooth(0.06, 0.63, trim);
      const drag = 8.6 * stall * smooth(5, 14, speed) + speed * (0.008 + 0.018 * brake + 0.006 * Math.abs(turn) + 0.006 * Math.abs(pull))
        + speed * speed * (0.00105 - 0.00022 * Math.max(0, c.f)) + Math.max(0, speed - 79) * 0.88;
      // Use the rotated direction to account for the exact height this step costs.
      const next = Math.max(0, speed - (Math.sin(angle) * 19.8 + drag) * dt);
      // Below flying speed there's no lift. Fall through the apex
      // and pick up the nose again as the fabric begins to load.
      const flying = smooth(2.3, 8.5, speed);
      across = sp + (Math.cos(angle) * next - sp) * flying;
      p.vy = (p.vy - 19.8 * dt) * (1 - flying) + (Math.sin(angle) * next + wind) * flying;
    } else {
      // Two very different rides under cloth. Towed, the ram air cells
      // climb into the pull. Free, the canopy settles to a walking pace.
      const target = 6.7 + 4.7 * Math.max(0, c.f) - 5.4 * brake;
      const ease = towing ? 0.16 : (1.51 + 0.95 * brake) * (1 - this.surge * 0.48);
      across = target + (sp - target) * Math.exp(-dt * ease);
      const lift = clamp((sp - 11.6) * (towing ? 1.01 : 0.53 + 0.18 * brake), 0, towing ? 23.8 : 13.3);
      const sink = 2.38 + Math.max(0, c.f) * 0.6 - brake * 0.91;
      const v = Math.max(lift, updraft) - sink;
      const response = p.vy < v ? (towing ? 5.6 : 6.9) : 1.92;
      p.vy += (v - p.vy) * (1 - Math.exp(-dt * response));
    }
    p.vx = Math.sin(aim) * across;
    p.vz = -Math.cos(aim) * across;
  }
}
