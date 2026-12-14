import { smooth } from './math';

// Vertical speed of a plume at the pilot's feet. It spreads beyond
// the lip, then gradually mixes with still air. The taper lets a wing
// bank out across the edge without a sudden change in pitch.
export class Updraft {
  constructor(
    readonly x: number, readonly y: number, readonly z: number,
    readonly radius: number, readonly rise: number, readonly speed: number,
    readonly lip = 0,
  ) {}

  at(x: number, y: number, z: number) {
    const h = y - this.y;
    if (h < -0.5 || h >= this.rise) return 0;
    const r = this.radius + Math.max(0, h - this.lip) * 0.26;
    if (Math.abs(x - this.x) > r || Math.abs(z - this.z) > r) return 0;
    const d = Math.hypot(x - this.x, z - this.z);
    return this.speed * smooth(r, 0.65 * r, d) * smooth(this.rise, this.rise * 0.6, h);
  }
}
