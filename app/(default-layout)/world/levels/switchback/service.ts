// The mountain bus uses the very same survey as the road, with a lane of
// its own where the plough runs. The street and bridge run in valley
// coordinates. Only the reversing manoeuvre at the lay-by is in world metres.
import { clamp, lerp, rad, smooth } from '../../engine/math';
import type { Footing } from '../../engine/solid';
import type { Afield } from './afield';
import { type P3, across, levelAt, nearest } from './road';
import { busTurn, lineFrame } from './station';
import { at, heightAt, nOf } from './terrain';
import { BRIDGE, BRIDGE_Y, MAIN_T, RAIL_Y } from './town';

const distance = (a: P3, b: P3) => Math.hypot(a.x - b.x, a.z - b.z);
const between = (a: P3, b: P3, k: number) => ({ x: lerp(a.x, b.x, k), y: lerp(a.y, b.y, k), z: lerp(a.z, b.z, k) });
const pavement = (x: number, z: number) => ({ x, z, y: heightAt(x, z) });
const street = (t: number, n: number, y = RAIL_Y + 0.03) => {
  const [x, z] = at(t, n);
  return { x, y, z };
};

// About one wheel revolution between the first and last readings.
// Use the slope between the axles, not the grade directly under the driver.
const HALF = 1.63;
const STEP = 0.625;
const BRAKE = 2.42;
export class Run {
  readonly length: number;
  private line: P3[] = [];
  private limit: number[] = [];

  constructor(way: P3[], road: Pick<Footing, 'floor'>, readonly reverse = false, private lastTurn?: number, private firstTurn?: number) {
    let travel = 0;
    let next = 0;
    for (let i = 1; i < way.length; i++) {
      const a = way[i - 1], b = way[i];
      const span = distance(a, b);
      for (; next < travel + span; next += STEP) this.line.push(between(a, b, (next - travel) / span));
      travel += span;
    }
    this.length = travel;
    this.line.push(way[way.length - 1]);
    const n = this.line.length;
    for (const p of this.line) {
      // Some lengths of road are one above another on the same piers.
      const y = road.floor(p.x, p.z, p.y + 0.46);
      if (y > p.y - 0.46) p.y = y;
    }
    // Round off the survey pegs, without cutting the corners of the road.
    for (let pass = 0; pass < 6; pass++) {
      this.line = this.line.map((p, i, all) => i && i < n - 1 ? between(p, between(all[i - 1], all[i + 1], 0.5), 0.5) : p);
    }
    // Aim for about a quarter g in the bends. Work backwards from
    // each bend so the driver gets on the brakes *before* the corner.
    for (let i = n - 1; i >= 0; i--) {
      const s = i * STEP;
      const a = this.get(s - 2.25), b = this.line[i], c = this.get(s + 2.25);
      const cross = (b.x - a.x) * (c.z - b.z) - (c.x - b.x) * (b.z - a.z);
      const radius = (distance(a, b) * distance(b, c) * distance(c, a)) / Math.max(1e-5, 2 * Math.abs(cross));
      const fast = reverse ? 2.15 : Math.min(17, 4 + Math.min(s, travel - s) * 0.18);
      const room = i === n - 1 ? 0 : this.limit[i + 1] ** 2 + 2 * BRAKE * STEP;
      this.limit[i] = Math.min(fast, Math.sqrt(2.32 * Math.max(radius, 3.25)), Math.sqrt(room));
    }
  }

  private get(s: number) {
    const i = Math.floor(s / STEP);
    if (i < 0) return this.line[0];
    if (i >= this.line.length - 1) return this.line[this.line.length - 1];
    return between(this.line[i], this.line[i + 1], clamp((s - i * STEP) / Math.min(STEP, this.length - i * STEP)));
  }

  speed(s: number) {
    const i = clamp(Math.floor(s / STEP), 0, this.limit.length - 1);
    return Math.max(0.43, lerp(this.limit[i], this.limit[i + 1] ?? 0, s / STEP - i));
  }

  at(s: number) {
    const a = this.get(s - HALF), b = this.get(s + HALF);
    const p = this.get(s);
    p.y = lerp(a.y, b.y, clamp((s - Math.max(0, s - HALF)) / Math.min(HALF * 2, this.length - s + HALF, s + HALF)));
    const dir = this.reverse ? -1 : 1;
    let yaw = Math.atan2((b.x - a.x) * dir, (b.z - a.z) * dir);
    if (this.lastTurn !== undefined) yaw = lerp(this.lastTurn, yaw, smooth(0, 2.6, this.length - s));
    if (this.firstTurn !== undefined) yaw = lerp(this.firstTurn, yaw, smooth(0, 2.6, s));
    return { ...p, yaw, pitch: Math.atan2((a.y - b.y) * dir, distance(a, b)) };
  }
}

export function service({ loopWay, benchWay, road }: Pick<Afield, 'loopWay' | 'benchWay' | 'road'>, solid: Pick<Footing, 'floor'>) {
  const lane = (dir: number) => {
    const end = benchWay[benchWay.length - 1];
    const start = nearest(road, end.x, end.z).i + 1;
    const line = [...loopWay, ...benchWay.slice(1)];
    for (let i = start; i < road.length; i++) {
      const p = road[i];
      const [x, z] = across(road, i);
      const side = dir * 1.49 * smooth(0, 22, distance(end, p)) * (1 - smooth(BRIDGE[0] - 32, BRIDGE[0], nOf(p.x, p.z)));
      line.push({ x: p.x + x * side, z: p.z + z * side, y: levelAt(p, side) });
    }
    line.push(street(MAIN_T, BRIDGE[1], BRIDGE_Y), street(MAIN_T, BRIDGE[2], BRIDGE_Y));
    return line;
  };
  // The last window of the shelter lines up with the front door.
  const f = lineFrame();
  const loop = busTurn(f);
  const split = loop.findIndex((p) => f.local(p.x, p.z)[1] > 28 && f.local(p.x, p.z)[0] < -44);
  const bay = f.pt(-44, 0.035, 30.25);
  const stop = pavement(14.49, -10.05);
  const down = [stop];
  for (let i = 0; i <= 12; i++) {
    const a = rad(162 - 81 * i / 12);
    down.push(pavement(20.88 + Math.cos(a) * 5.3, -7.59 + Math.sin(a) * 5.3));
  }
  down.push(...lane(1).slice(1), street(110, 792.9), street(110.6, 795.68), street(112.1, 797.58), ...loop.slice(0, split), bay);

  // Pull clear of the ramp before reversing up the apron. The tangent
  // at the end of the turn is also the tangent of the reversing arc.
  const up = [bay, ...loop.slice(split), street(111.66, 794.3), street(110.38, 792.79), street(110, 790.4), ...lane(-1).reverse()];
  const r = 14.91;
  const a = rad(208);
  const cx = stop.x + r * Math.cos(rad(162)), cz = stop.z + r * Math.sin(rad(162));
  const turnX = cx - (r + 6.5) * Math.cos(a), turnZ = cz - (r + 6.5) * Math.sin(a);
  for (let i = 0; i <= 11; i++) {
    const h = rad(261.2 - 53.2 * i / 11);
    up.push(pavement(turnX + 6.5 * Math.cos(h), turnZ + 6.5 * Math.sin(h)));
  }
  const back = [];
  for (let i = 0; i <= 12; i++) {
    const h = rad(208 - 46 * i / 12);
    back.push(pavement(cx - r * Math.cos(h), cz - r * Math.sin(h)));
  }
  return {
    up: new Run(up, solid, false, rad(-32.5)),
    back: new Run(back, solid, true, rad(18), rad(-32.5)),
    down: new Run(down, solid, false, undefined, rad(18)),
  };
}
