// A second pair of boots. Count actual steps, not time spent in the
// dark. Pick a path in the world once. If you turn, it stays over
// there. Whoever it is stops before they come into view.
import type { AudioEngine } from '../../engine/audio';
import { clamp, smooth } from '../../engine/math';
import type { Sense } from './lowkit';

interface Track {
  x: number;
  z: number;
  dx: number;
  dz: number;
  count: number;
  next: number;
  stopped: number;
}

export interface Foot {
  right: number;
  back: number;
  weight: number;
  scuff: boolean;
}

export class Behind {
  private path?: Track;
  private left = 0;
  private quiet = 0;
  private since = 0;

  constructor(private random = Math.random) {
    this.reset();
  }

  reset() {
    this.path = undefined;
    this.quiet = 9 + this.random() * 8;
    this.left = 14 + Math.floor(this.random() * 14);
    this.since = 0;
  }

  update(dt: number, s: Pick<Sense, 'who' | 'fx' | 'fz'>, active: boolean, footfall: boolean): Foot | null {
    if (!active) {
      if (this.path) this.path = undefined;
      this.since = 0;
      return null;
    }
    this.quiet = Math.max(0, this.quiet - dt);
    this.since = footfall ? 0 : this.since + dt;
    const r = this.random;
    if (footfall && !this.path && --this.left <= 0 && this.quiet <= 0) {
      const side = (r() > 0.5 ? 1 : -1) * (2.6 + r() * 2.8);
      const depth = 6.2 + r() * 2.4;
      this.path = {
        x: s.who.x - s.fx * depth - s.fz * side,
        z: s.who.z - s.fz * depth + s.fx * side,
        dx: s.fx, dz: s.fz, count: 4 + Math.floor(3 * r()), next: 0.17 + r() * 0.09,
        stopped: 0,
      };
      this.quiet = 42 + r() * 69;
      this.left = 22 + Math.floor(r() * 27);
    }
    const p = this.path;
    if (!p) return null;
    const x = p.x - s.who.x, z = p.z - s.who.z;
    const right = -x * s.fz + z * s.fx, back = -x * s.fx - z * s.fz;
    const distance = Math.hypot(x, z);
    if (back < 1.5 || distance > 22 || distance < 5 || p.dx * s.fx + p.dz * s.fz < 0.42) {
      this.path = undefined;
      return null;
    }
    p.next -= dt;
    if (p.next > 0) return null;
    p.next += (p.count % 2 ? 0.42 : 0.49) + r() * 0.077;
    p.x += p.dx * 0.84;
    p.z += p.dz * 0.84;
    if (this.since > 0.44) p.stopped++;
    const last = --p.count === 0 || p.stopped >= 2;
    if (last) this.path = undefined;
    return { right, back, weight: (0.78 + r() * 0.22) * smooth(23, 8, distance), scuff: last || p.count % 2 === 0 };
  }
}

/** The weight on the heel, then the sole catching the grit. A panner
 * per footprint. Web Audio looks along -Z, so positive Z is behind. */
export function boot(a: AudioEngine, foot: Foot) {
  const graph = a.graph();
  if (!graph) return;
  const { ctx, out, send, white } = graph;
  const t = ctx.currentTime;
  const ear = ctx.createPanner();
  ear.panningModel = 'HRTF';
  ear.rolloffFactor = 0;
  ear.setPosition(foot.right, -1.55, foot.back);
  ear.connect(out);
  const tail = ctx.createGain();
  tail.gain.value = 0.37;
  ear.connect(tail).connect(send);
  const k = clamp(foot.weight);
  const layer = (at: number, dur: number, level: number, high: number, low: number, type: BiquadFilterType, q: number) => {
    const s = ctx.createBufferSource();
    s.buffer = white;
    const f = ctx.createBiquadFilter();
    f.type = type;
    f.Q.value = q;
    f.frequency.setValueAtTime(high, t + at);
    f.frequency.exponentialRampToValueAtTime(low, t + at + dur);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0, t + at);
    g.gain.linearRampToValueAtTime(Math.max(0.0001, level * k), t + at + dur * 0.11);
    g.gain.exponentialRampToValueAtTime(0.0001, t + at + dur);
    s.connect(f).connect(g).connect(ear);
    s.start(t + at, Math.random() * 1.5, dur + 0.01);
  };
  layer(0, 0.21, 0.64, 209, 83, 'lowpass', 4);
  layer(0.013, 0.154, 0.19, 820, 290, 'bandpass', 1.6);
  layer(0.04, 0.14, 0.087, 2590, 1120, 'bandpass', 0.91);
  if (foot.scuff) {
    layer(0.088, 0.23, 0.084, 1460, 2940, 'bandpass', 0.72);
    for (let i = 0; i < 3; i++) layer(0.07 + Math.random() * 0.12, 0.021, 0.072, 3200, 1320, 'bandpass', 1.2);
  }
}
