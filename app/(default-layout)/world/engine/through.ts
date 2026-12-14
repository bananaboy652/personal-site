// A physical crossing has a stretch of ground in common with the next
// world. Both ends are surveyed in the same direction. Someone halfway
// across can turn round at any time, including in the air.
import type { Vector3 } from 'three';
import { smooth } from './math';
import type { Uniforms } from './shaders';
import type { Survey } from './cable';
import type { Player } from './player';
import { worldOf } from './worlds';

export type Route = 'span' | 'tailrace' | 'gallery';

export class Link {
  private warmed = false;

  constructor(
    readonly via: Route, readonly to: string, readonly line: Survey,
    private out: 1 | -1, private width: number, private low: number, private high: number,
  ) {}

  /** Sweep to catch fast passes. Only warm the other side on approach
   * during play. A reader scrolling the site never pays for a trip. */
  crossed(x: number, y: number, z: number, p: Player) {
    const l = this.line;
    const a = l.along(x, z) * this.out;
    const b = l.along(p.x, p.z) * this.out;
    if (b < -116 || a >= 0 || b <= a) return false;
    const u = l.across(p.x, p.z);
    if (!this.warmed && Math.abs(u) < this.width + 54 && p.y > l.y + this.low - 32 && p.y < l.y + this.high + 55) {
      this.warmed = true;
      void worldOf(this.to).load().catch(() => { this.warmed = false; });
    }
    if (b < 0 || b - a > 32) return false;
    const t = -a / (b - a);
    const across = u * t + l.across(x, z) * (1 - t);
    const h = y + t * (p.y - y) - l.y;
    return h > this.low && h < this.high && Math.abs(across) < this.width;
  }

  /** Express position and momentum in the new frame. No spawn, no
   * resetting a dash, a bank, a takeoff or the pilot's held inputs. */
  receive(p: Player, from: Link) {
    const a = from.line, b = this.line;
    const yaw = a.yaw - b.yaw;
    [p.x, p.y, p.z] = b.point(a.across(p.x, p.z), p.y - a.y, a.along(p.x, p.z));
    p.yaw += yaw * 180 / Math.PI;
    const c = Math.cos(yaw), s = Math.sin(yaw);
    [p.vx, p.vz] = [p.vx * c - p.vz * s, p.vz * c + p.vx * s];
  }
}

// A surface that exists on both sides should keep its colour as the
// eye passes the watershed. Let the incoming sky light it by degrees.
export class CrossingLight {
  private elapsed = 0;
  private bands: { live: Vector3; old: Vector3; next: Vector3 }[];

  constructor(u: Uniforms) {
    this.bands = ['uAmbient', 'uHemi', 'uSunCol', 'uFillCol', 'uSunDir', 'uFillDir', 'uRimCol',
      'uZenith', 'uMid', 'uHorCool', 'uHorWarm', 'uGlowCore'].map(name => {
      const live = u[name].value as Vector3;
      return { live, old: live.clone(), next: live.clone() };
    });
  }

  beforeDraw(dt: number) {
    const k = smooth(0, 1.26, this.elapsed);
    this.elapsed += dt;
    for (const { live, old, next } of this.bands) {
      next.copy(live);
      live.lerp(old, 1 - k);
    }
  }

  restore() {
    for (const { live, next } of this.bands) live.copy(next);
    return this.elapsed >= 1.26;
  }
}
