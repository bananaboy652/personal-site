// Sounds that sit somewhere in the world and go on sounding: the hum of the
// drinks machine, the buzz of the street lamp, the wind singing in the wires,
// a windsock cracking in the wind.
// Each is louder the nearer you stand to it, so from the bend they are only
// just there and walked up to they are the thing itself. Nothing is built
// until sound is on, and everything is let go when it goes off.
import type { Camera } from 'three';
import { hearing } from '../../engine/hearing';
import type { AudioEngine } from '../../engine/audio';

type Ctx = BaseAudioContext;

export interface Emitter {
  at: { x: number; y: number; z: number };
  /** metres at which it has fallen to half */
  reach: number;
  /** how loud it is right beside it */
  level: number;
  /** 0..1 this frame: whether it is switched on, how hard the wind is blowing */
  on: () => number;
  /** build it: whatever is returned is played. `keep` anything that must be stopped again. */
  make: (ctx: Ctx, white: AudioBuffer, keep: (n: AudioScheduledSourceNode) => void) => AudioNode;
}

export class Emitters {
  private live: { pan: StereoPannerNode; gain: GainNode; stop: () => void }[] | null = null;

  constructor(private audio: AudioEngine, private list: Emitter[]) {}

  /** Every frame, with where the listener is. */
  update(ear: Camera) {
    const g = this.audio.graph();
    if (!g) {
      this.dispose();
      return;
    }
    if (!this.live) {
      this.live = this.list.map((e) => {
        const sources: AudioScheduledSourceNode[] = [];
        const node = e.make(g.ctx, g.white, (n) => sources.push(n));
        const gain = g.ctx.createGain();
        gain.gain.value = 0;
        node.connect(gain);
        const pan = g.ctx.createStereoPanner();
        gain.connect(pan).connect(g.out);
        const send = g.ctx.createGain();
        send.gain.value = 0.25;
        gain.connect(send).connect(g.send);
        for (const s of sources) s.start();
        return {
          gain, pan,
          stop: () => {
            for (const s of sources) {
              try {
                s.stop();
              } catch {
                /* never started */
              }
              s.disconnect();
            }
            pan.disconnect();
            gain.disconnect();
            send.disconnect();
          },
        };
      });
    }
    const t = g.ctx.currentTime;
    const live = this.live;
    this.list.forEach((e, i) => {
      const h = hearing(ear, e.at, e.reach);
      live[i].gain.gain.setTargetAtTime(e.level * h.gain * e.on(), t, 0.12);
      live[i].pan.pan.setTargetAtTime(h.pan, t, 0.05);
    });
  }

  dispose() {
    if (!this.live) return;
    for (const l of this.live) l.stop();
    this.live = null;
  }
}

const osc = (ctx: Ctx, type: OscillatorType, f: number, keep: (n: AudioScheduledSourceNode) => void) => {
  const o = ctx.createOscillator();
  o.type = type;
  o.frequency.value = f;
  keep(o);
  return o;
};
const gain = (ctx: Ctx, v: number) => {
  const g = ctx.createGain();
  g.gain.value = v;
  return g;
};
const band = (ctx: Ctx, type: BiquadFilterType, f: number, q: number) => {
  const b = ctx.createBiquadFilter();
  b.type = type;
  b.frequency.value = f;
  b.Q.value = q;
  return b;
};
const noise = (ctx: Ctx, white: AudioBuffer, keep: (n: AudioScheduledSourceNode) => void) => {
  const s = ctx.createBufferSource();
  s.buffer = white;
  s.loop = true;
  keep(s);
  return s;
};

/** A drinks machine: the mains hum of its compressor, its octave beating a little against it, and
 *  a thin whine from its lights. */
export function machineHum(ctx: Ctx, white: AudioBuffer, keep: (n: AudioScheduledSourceNode) => void): AudioNode {
  const out = gain(ctx, 1);
  osc(ctx, 'sine', 100, keep).connect(gain(ctx, 0.7)).connect(out);
  osc(ctx, 'triangle', 200.7, keep).connect(gain(ctx, 0.3)).connect(out);
  osc(ctx, 'sine', 300.4, keep).connect(gain(ctx, 0.12)).connect(out);
  // the compressor shudders
  const lfo = osc(ctx, 'sine', 5.3, keep);
  const wob = gain(ctx, 0.18);
  lfo.connect(wob).connect(out.gain);
  noise(ctx, white, keep).connect(band(ctx, 'bandpass', 5200, 9)).connect(gain(ctx, 0.25)).connect(out);
  return out;
}

/** A sodium lamp: a rasp at twice the mains, flickering faster than can be counted. */
export function lampBuzz(ctx: Ctx, _white: AudioBuffer, keep: (n: AudioScheduledSourceNode) => void): AudioNode {
  const out = gain(ctx, 0.6);
  osc(ctx, 'sawtooth', 120, keep).connect(band(ctx, 'bandpass', 720, 1.6)).connect(out);
  osc(ctx, 'square', 240.5, keep).connect(band(ctx, 'bandpass', 1900, 3)).connect(gain(ctx, 0.25)).connect(out);
  const lfo = osc(ctx, 'sine', 17, keep);
  lfo.connect(gain(ctx, 0.25)).connect(out.gain);
  return out;
}

/** Wind in telegraph wires: two thin notes out of the noise, that swell and fade past each other. */
export function wireSong(ctx: Ctx, white: AudioBuffer, keep: (n: AudioScheduledSourceNode) => void): AudioNode {
  const out = gain(ctx, 1);
  const src = noise(ctx, white, keep);
  [[392, 0.11], [587, 0.07], [784, 0.05]].forEach(([f, rate], i) => {
    const g = gain(ctx, 0.5);
    const lfo = osc(ctx, 'sine', rate, keep);
    lfo.connect(gain(ctx, 0.5)).connect(g.gain);
    src.connect(band(ctx, 'bandpass', f, 26 + i * 6)).connect(g).connect(out);
  });
  return out;
}

/** A windsock (or any stout cloth) held out in a stiff wind: a soft roar that is shaken faster than
 *  it can be followed, and cracks now and then as the cloth snaps. */
export function sockFlap(ctx: Ctx, white: AudioBuffer, keep: (n: AudioScheduledSourceNode) => void): AudioNode {
  const out = gain(ctx, 0.5);
  const src = noise(ctx, white, keep);
  src.connect(band(ctx, 'lowpass', 700, 0.7)).connect(out);
  // two shakes that never quite fall into step
  for (const [rate, depth] of [[7.3, 0.3], [11.9, 0.22]]) osc(ctx, 'sine', rate, keep).connect(gain(ctx, depth)).connect(out.gain);
  // the snap: a brighter band, let through in short bursts
  const snap = gain(ctx, 0);
  src.connect(band(ctx, 'bandpass', 2300, 1.2)).connect(snap).connect(out);
  osc(ctx, 'square', 3.1, keep).connect(band(ctx, 'highpass', 30, 0.7)).connect(gain(ctx, 0.2)).connect(snap.gain);
  return out;
}

// A soft low wash against the rock, and spray. The louder wash is
// buried quickly in the wind as the path rises back to the bend.
export function cascadeSound(ctx: Ctx, white: AudioBuffer, keep: (n: AudioScheduledSourceNode) => void): AudioNode {
  const out = gain(ctx, 1);
  const stream = noise(ctx, white, keep);
  stream.connect(band(ctx, 'lowpass', 470, 0.61)).connect(gain(ctx, 1.87)).connect(out);
  const eddy = gain(ctx, 0.59);
  osc(ctx, 'sine', 0.19, keep).connect(gain(ctx, 0.059)).connect(eddy.gain);
  osc(ctx, 'sine', 1.47, keep).connect(gain(ctx, 0.032)).connect(eddy.gain);
  stream.connect(band(ctx, 'bandpass', 2400, 0.73)).connect(eddy).connect(out);
  return out;
}
