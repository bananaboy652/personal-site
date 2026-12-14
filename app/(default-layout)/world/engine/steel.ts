// The harder harmonics in a length of steel run a little sharp and die
// away before its lowest note. Start the string a hand's breadth from
// the end. Where it was pulled determines which modes are missing.
import type { AudioEngine } from './audio';
import { TAU } from './math';

function wire(ctx: BaseAudioContext, f: number, pick: number, long: number) {
  const hz = ctx.sampleRate;
  const clip = ctx.createBuffer(1, Math.ceil(hz * long * 2.8), hz);
  const y = clip.getChannelData(0);
  let peak = 0;
  // Each mode is a damped sinusoid. Two stored samples suffice for
  // the rest of its life, even well after the hand has gone away.
  for (let n = 1; n <= 23; n++) {
    const partial = f * n * Math.sqrt(1 + 0.00083 * n * n);
    if (partial >= hz * 0.45) break;
    const w = TAU * partial / hz;
    const decay = long / (1.48 + n * 0.5 + n * n * 0.032);
    const q = Math.exp(-1 / (decay * hz));
    const a = q * 2 * Math.cos(w), b = -q * q;
    const amp = Math.sin(n * pick * Math.PI) / Math.pow(n, 1.14);
    let p = Math.sin(-w) * amp, v = 0;
    const end = Math.min(y.length, Math.ceil(decay * 6 * hz));
    for (let i = 0; i < end; i++) {
      const u = a * v + b * p;
      p = v;
      v = u;
      y[i] += u;
    }
  }
  for (let i = 0; i < y.length; i++) peak = Math.max(peak, Math.abs(y[i]));
  for (let i = 0; i < y.length; i++) y[i] *= Math.min(1, i / (0.001 * hz), (y.length - 1 - i) / (0.04 * hz)) / peak;
  return clip;
}

const wires = new WeakMap<BaseAudioContext, Map<number, AudioBuffer>>();

export function pluck(audio: AudioEngine, f: number, n: number) {
  const graph = audio.graph();
  if (!graph) return;
  const { ctx, out, send } = graph;
  let clips = wires.get(ctx);
  if (!clips) {
    clips = new Map();
    wires.set(ctx, clips);
  }
  const key = Math.round(f * 1000) * 4 + n;
  let clip = clips.get(key);
  if (!clip) {
    clip = wire(ctx, f, 0.113 + n * 0.025, 1.22 + n * 0.25);
    clips.set(key, clip);
  }
  const t = ctx.currentTime + 0.005;
  // A small, more diffuse return through the steel at the other end.
  for (let i = 0; i < 2; i++) {
    const s = ctx.createBufferSource();
    s.buffer = clip;
    s.playbackRate.value = i ? 0.992 : 1;
    const g = ctx.createGain();
    g.gain.value = i ? 0.057 : 0.195;
    const pan = ctx.createStereoPanner();
    pan.pan.value = i ? -0.47 : 0.11;
    s.connect(pan).connect(g);
    g.connect(i ? send : out);
    if (i) g.connect(out);
    s.start(t + (i ? 0.129 + 0.039 * n : 0));
  }
  audio.noise({ dur: 0.028, gain: 0.069, f: [2970, 1690], q: 1.35, attack: 0.0015, send: 0.46 });
  audio.tone({ f: f * 4.067, dur: 0.21, gain: 0.022, type: 'sine', at: 0.006, pan: 0.17, send: 0.7 });
}
