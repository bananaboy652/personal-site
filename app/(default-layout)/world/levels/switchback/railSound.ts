// On the platform. The prime mover stays at the head of the train,
// the joints in the track stay still. A carriage on its own sounds
// quite different from the engine passing you first.
import type { AudioEngine } from '../../engine/audio';
import type { Engine } from '../../engine/engine';
import { type Foley, play } from '../../engine/foley';
import { TAU, clamp, smooth } from '../../engine/math';
import { AXLES, bogies } from './diesel';
import type { Frame } from './make';
import { STOP_T } from './town';
import { DOORS, ENGINE, FRAMES } from './train';

const WHEELS = FRAMES.flatMap(car => bogies(car.x0, car.x1).flatMap(b => AXLES.map(axle => b + axle)));
const LENGTH = 25;
const FIRST = STOP_T - 9;

/** Coordinates along the line, increasing in the direction of travel.
 * One call per wheelset even if a slow frame carries two over together. */
export function railJoints(from: number, to: number, strike: (joint: number, axle: number) => void) {
  if (to <= from || to - from > 6) return;
  for (const axle of WHEELS) {
    const joint = FIRST + LENGTH * Math.floor((to + axle - FIRST) / LENGTH);
    if (from + axle < joint) strike(joint, axle);
  }
}

function joint(m: Foley) {
  m.ring(0, 126, 0.038, 0.58, 0.43);
  m.ring(0.001, 319, 0.03, 0.37, 0.14);
  m.ring(0, 1432 + m.r() * 12, 0.021, 0.29);
  m.ring(0.008, 749, 0.092, 0.132);
  m.noise(0, 2140, 0.74, 0.038, 0.25);
  m.noise(0.02, 250, 1.5, 0.09, 0.18);
}

function wheel(m: Foley) {
  m.noise(0, 118, 2.7, 0.48, 0.6, 0.48);
  m.noise(0, 423, 0.8, 0.48, 0.21, 0.51);
  m.noise(0, 1810, 1.7, 0.44, 0.092, 0.5);
  m.grit(0.078, 0.301, 24, 630, 0.081, 0.038);
}

function vent(m: Foley) {
  m.ring(0, 264, 0.08, 0.29, 0.23);
  m.noise(0, 735, 0.72, 0.08, 0.16);
  m.noise(0.065, 1420, 0.81, 1.06, 0.29, 0.17);
  m.noise(0.045, 3700, 1.6, 0.62, 0.138, 0.15);
  m.noise(0.04, 490, 1.42, 0.96, 0.31, 0.24);
  m.noise(0.41, 730, 1.1, 0.95, 0.19, 0.33);
  m.grit(0.142, 0.49, 19, 1190, 0.076);
}

function latch(m: Foley) {
  m.ring(0, 134, 0.043, 0.41);
  m.noise(0, 650, 1.5, 0.075, 0.25);
  m.ring(0.035, 604, 0.028, 0.34, 0.052);
  m.ring(0.035, 1218, 0.064, 0.07);
}

// Two seconds, sixteen revolutions at idle, six firings per turn.
// The banks don't quite agree about the strength of their stroke.
function diesel(ctx: BaseAudioContext) {
  const clip = ctx.createBuffer(1, 48000, 24000);
  const data = clip.getChannelData(0);
  for (let i = 0; i < data.length; i++) {
    const cycle = TAU * i / data.length;
    const shaft = 16 * cycle + 0.035 * Math.sin(cycle * 3) + 0.013 * Math.sin(cycle * 7);
    const f = 6 * shaft;
    const pop = Math.pow(Math.max(0, Math.cos(f)), 4);
    const pipe = Math.sin(f) + 0.57 * Math.sin(f * 2 + 0.4) + 0.36 * Math.sin(f * 3);
    const clatter = pop * (0.38 * Math.sin(shaft * 39) + 0.23 * Math.sin(shaft * 83.5));
    data[i] = (pipe * 0.39 + clatter) * (0.75 + 0.18 * Math.cos(shaft) + 0.07 * Math.sin(shaft * 1.5));
  }
  return clip;
}

type Graph = NonNullable<ReturnType<AudioEngine['graph']>>;

function engineRoom({ ctx, out }: Graph) {
  const loop = ctx.createBufferSource(), volume = ctx.createGain();
  const pan = ctx.createStereoPanner();
  loop.buffer = diesel(ctx);
  loop.loop = true;
  volume.gain.value = 0;
  loop.connect(volume).connect(pan).connect(out);
  loop.start();
  return { loop, volume, pan };
}

export class PlatformSound {
  private source?: ReturnType<typeof engineRoom>;
  private last?: number;
  private roll = 0;
  private brake = 0;

  stop() {
    const n = this.source;
    this.last = undefined;
    this.source = undefined;
    this.roll = this.brake = 0;
    if (!n) return;
    const t = n.loop.context.currentTime;
    n.volume.gain.setTargetAtTime(0, t, 0.012);
    n.loop.stop(t + 0.07);
  }

  update(e: Engine, line: Frame, dt: number, t: number, away: boolean, station = STOP_T) {
    const a = e.audio;
    if (away || !a.running) return this.stop();
    if (dt <= 0) return;
    const eye = e.camera.position;
    const [along, side] = line.local(eye.x, eye.z);
    const x = along + STOP_T;
    const h = eye.y - line.y - 1;
    if (Math.abs(side) > 160 || Math.abs(h) > 160 || x < t - 235 || x > t + 160) return this.stop();
    const graph = a.graph();
    if (!graph) return this.stop();

    const before = this.last ?? t;
    this.last = t;
    const speed = clamp((t - before) / dt, 0, 29);
    const right = e.camera.matrixWorld.elements;
    const distance = (u: number) => Math.hypot(u - x, side, h);
    const pan = (u: number) => {
      const p = line.pt(u - STOP_T, 0, 0);
      return clamp(((p.x - eye.x) * right[0] + (p.z - eye.z) * right[2]) / (distance(u) + 2), -0.91, 0.91);
    };
    const level = (u: number, radius: number) => 1 / (1 + (distance(u) / radius) ** 2);
    const near = clamp(x, t + FRAMES[0].x0, t);
    const room = t + ENGINE.x0 / 2;
    const n = this.source ?? (this.source = engineRoom(graph));
    const now = graph.ctx.currentTime;
    const approach = (x - room) / (distance(room) + 1) * speed;
    n.volume.gain.setTargetAtTime(0.16 * level(room, 28), now, 0.061);
    n.pan.pan.setTargetAtTime(pan(room), now, 0.049);
    n.loop.playbackRate.setTargetAtTime((1 + speed * 0.008) * (343 / (343 - approach)), now, 0.12);

    railJoints(before, t, u => {
      const gain = (0.084 + 0.067 * smooth(0, 12, speed)) * level(u, 23);
      if (gain > 0.006) play(a, 'rail-joint', 0.37, joint, gain, pan(u), 0.34);
    });
    if (speed > 0 && (this.roll -= dt) <= 0) {
      this.roll = 0.123;
      play(a, 'rail-roll', 0.5, wheel, 0.11 * level(near, 36) * Math.sqrt(speed / 18), pan(near), 0.18);
    }
    // At walking speed, a flange sings most clearly just before
    // the wheels stop turning. The air and doors follow the stop.
    if (t < station && speed > 0 && speed < 5 && (this.brake -= dt) <= 0) {
      this.brake = 0.494;
      const f = 837 + 92 * Math.sin(speed * 3.8);
      const gain = 0.026 * level(near, 24) * smooth(5, 1, speed) * smooth(0, 0.8, speed);
      a.tone({ f: [f, f * 0.91], dur: 0.51, gain, pan: pan(near), attack: 0.154, send: 0.45, vib: [16, 4] });
      a.noise({ f: [f * 1.72, f * 1.35], q: 4, dur: 0.6, gain: gain * 1.9, attack: 0.126, pan: pan(near) });
    }
    if (before < station && t === station) {
      play(a, 'rail-air', 1.41, vent, 0.164 * level(near, 32), pan(near), 0.28, 1, 0.006, 2);
      for (const [start, end] of DOORS) {
        const u = t + (start + end) / 2;
        play(a, 'rail-stop', 0.32, latch, 0.148 * level(u, 16), pan(u), 0.32, 1, 0.834, 1);
      }
    }
  }
}
