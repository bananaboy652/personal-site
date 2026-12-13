// A few inches of tape. Print the layers of a very short sound once,
// then play one buffer per impact. Even a scatter of fifty little stones
// only needs a source and a gain while it plays.
import type { AudioEngine } from './audio';
import { TAU, clamp, rng } from './math';

const HZ = 24000;
export class Foley {
  readonly r: () => number;
  private pcm: Float32Array;

  constructor(seconds: number, seed: number) {
    this.pcm = new Float32Array(Math.ceil(HZ * seconds));
    this.r = rng(7919 + seed * 457);
  }

  /** A resonance. The first few cycles can be sharper as the thing
   * that struck it comes off. Seconds throughout, including decay. */
  ring(at: number, hz: number, decay: number, gain: number, bend = 0, rise = 0.00035) {
    const a = Math.round(at * HZ), end = Math.min(a + decay * HZ * 6, this.pcm.length);
    const w = TAU * hz / HZ, q = Math.exp(-1 / (HZ * decay)), k = Math.exp(-1 / (HZ * decay * 0.57));
    let p = 0;
    for (let i = a; i < end; i++) {
      this.pcm[i] += Math.sin(p) * gain * Math.min(1, (i - a) / (rise * HZ));
      p += w * (1 + bend);
      bend *= k;
      gain *= q;
    }
  }

  /** Band-limited noise with a rounded attack. Scale the drive by
   * bandwidth so the thud and the scrape use the same units. */
  noise(at: number, hz: number, q: number, dur: number, gain: number, rise = 0.08) {
    const w = TAU * Math.min(hz, HZ * 0.44) / HZ;
    const alpha = Math.sin(w) / (2 * q);
    const c = 1 / (1 + alpha);
    const b = alpha * c, a1 = 2 * Math.cos(w) * c, a2 = (alpha - 1) * c;
    const start = Math.round(at * HZ), end = Math.min(start + dur * HZ, this.pcm.length);
    let x1 = 0, x2 = 0, y1 = 0, y2 = 0;
    gain *= Math.sqrt(2.5 / b);
    for (let i = start; i < end; i++) {
      const x = this.r() * 2 - 1;
      const y = b * (x - x2) + a1 * y1 + a2 * y2;
      const t = (i - start) / (end - start);
      const env = t < rise ? t / rise : (1 - t) / (1 - rise);
      this.pcm[i] += gain * env * env * y;
      x2 = x1;
      x1 = x;
      y2 = y1;
      y1 = y;
    }
  }

  grit(at: number, span: number, count: number, hz: number, gain: number, dur = 0.012) {
    for (let i = 0; i < count; i++) {
      const u = this.r();
      const f = hz * (0.58 + this.r() * 1.17);
      const amount = gain * (1 - u * 0.81) * (0.42 + 0.66 * this.r());
      this.noise(at + span * u, f, 0.84 + this.r() * 3, dur * (0.52 + this.r()), amount);
    }
  }

  /** Mix a continuously changing sound. The painter takes seconds. */
  mix(paint: (time: number) => number) {
    for (let i = 0; i < this.pcm.length; i++) this.pcm[i] += paint(i / HZ);
  }

  print(ctx: BaseAudioContext) {
    const n = this.pcm.length;
    const clip = ctx.createBuffer(1, n, HZ);
    const y = clip.getChannelData(0);
    // Gentle saturation, a touch of sample grain, and a short fade to
    // avoid a click if a long resonance runs off the end.
    let peak = 0.001;
    for (let i = 0; i < n; i++) peak = Math.max(peak, Math.abs(this.pcm[i]));
    for (let i = 0; i < n; i++) {
      const v = this.pcm[i] / peak * 1.75;
      y[i] = Math.round(2048 * v / Math.sqrt(1 + v * v)) / 2048 * clamp((n - i - 1) / 220);
    }
    return clip;
  }
}

type Hit = (m: Foley) => void;
const bank = new WeakMap<BaseAudioContext, Map<string, AudioBuffer>>();

/** Keep one small bank per audio context. Key describes the shape,
 * pitch and force vary on playback. */
export function play(a: AudioEngine, key: string, seconds: number, paint: Hit, gain: number, pan = 0, send = 0.12, rate = 1, at = 0, variants = 5) {
  if (!a.running) return;
  const graph = a.graph();
  if (!graph) return;
  const { ctx, out, send: room } = graph;
  let clips = bank.get(ctx);
  if (!clips) bank.set(ctx, (clips = new Map()));
  const seed = Math.floor(Math.random() * variants);
  const id = key + ':' + seed;
  let clip = clips.get(id);
  if (!clip) {
    const m = new Foley(seconds, seed);
    paint(m);
    clip = m.print(ctx);
    clips.set(id, clip);
  }
  const s = ctx.createBufferSource();
  s.buffer = clip;
  s.playbackRate.value = rate;
  const g = ctx.createGain();
  g.gain.value = gain;
  s.connect(g);
  let node: AudioNode = g;
  if (pan && ctx.createStereoPanner) {
    const p = ctx.createStereoPanner();
    p.pan.value = clamp(pan, -1, 1);
    node = g.connect(p);
  }
  node.connect(out);
  if (send > 0) {
    const v = ctx.createGain();
    v.gain.value = send;
    node.connect(v).connect(room);
  }
  s.start(ctx.currentTime + 0.002 + at);
}
