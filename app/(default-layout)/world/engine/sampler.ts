// Two midnight programmes share a little sampler. Cut the original
// sounds on the first request for each one. Store one pitch and play
// it up and down the keyboard, including the slight change in tone
// and length you get when the tape runs faster.
import { rng } from './math';

const length = {
  kick: 0.46, snap: 0.38, hat: 0.129, open: 0.373, stick: 0.153,
  snare: 0.38, bass: 1.26, sub: 1.77, keys: 1.5, brass: 0.628,
  bell: 0.66, choir: 2.13, air: 0.732, tune: 0.21,
};
export type Sound = keyof typeof length;
export const reference: Partial<Record<Sound, number>> = { bass: 33, sub: 31, keys: 60, brass: 60, bell: 74, choir: 57 };
const TAU = Math.PI * 2;
const { sin, exp, tanh } = Math;
const rate = 24000;

function cut(ctx: BaseAudioContext, name: Sound) {
  const buf = ctx.createBuffer(1, Math.ceil(length[name] * rate), rate);
  const x = buf.getChannelData(0);
  const rand = rng(2258);
  const key = reference[name] ?? 60;
  const hz = 440 * 2 ** ((key - 69) / 12);
  let low = 0, mid = 0, old = 0, gain = 0;
  for (let i = 0; i < x.length; i++) {
    const t = i / rate, a = t * hz * TAU;
    const w = rand() * 2 - 1;
    low += 0.098 * (w - low);
    mid += 0.605 * (w - mid);
    const hiss = w - old;
    old = w;
    let s = 0;
    switch (name) {
      case 'kick': {
        const body = sin(TAU * (47 * t + 2.27 * (1 - exp(-47 * t)) + 0.62 * (1 - exp(-448 * t))));
        s = tanh(body * 1.86 * exp(-10 * t) + (hiss + 0.4 * sin(5831 * t)) * 0.82 * exp(-680 * t));
        break;
      }
      case 'snap': {
        const q = Math.min(3, Math.floor(t / 0.0096));
        const clap = exp(-355 * (t - q * 0.0096)) + 0.27 * exp(-14 * t);
        s = (mid - low) * clap + 0.088 * sin(t * 2841) * exp(-65 * t);
        break;
      }
      case 'snare':
        s = tanh(1.45 * (sin(TAU * (196 * t + 1 - exp(-125 * t))) * exp(-34 * t) + 1.23 * (mid - low) * exp(-15 * t) + 0.52 * hiss * exp(-38 * t)));
        break;
      case 'hat':
      case 'open': {
        const metal = sin(t * 29839) * sin(t * 13798) + sin(t * 48481 + 1.7 * sin(t * 12813));
        s = (0.26 * metal + hiss) * (0.52 * exp(-252 * t) + 0.53 * exp(-(name === 'open' ? 13 : 51) * t));
        break;
      }
      case 'stick':
        s = (sin(t * 7188) + 0.44 * sin(t * 13732) + hiss * 0.6) * exp(-57 * t);
        break;
      case 'bass': {
        const bend = a + 0.135 * (1 - exp(-56 * t));
        const bite = 0.23 + 1.31 * exp(-28 * t);
        s = tanh(1.58 * sin(bend + bite * sin(2 * bend)) + 0.25 * sin(bend * 2.997)) * exp(-3.34 * t);
        break;
      }
      case 'sub': {
        const p = a + 2.73 * (1 - exp(-74 * t));
        s = tanh(2.1 * sin(p + 0.32 * sin(p * 1.998)) + 0.25 * sin(2 * p)) * exp(-1.75 * t);
        break;
      }
      case 'keys': {
        const hammer = sin(a * 3.006 + 0.118) * (0.59 * exp(-10.9 * t) + 0.147 * exp(-4 * t));
        s = (0.7 * sin(a + hammer) + 0.3 * sin(a * 1.005 + 0.4 * sin(t * 4)) + 0.085 * sin(2.01 * a)) * exp(-3.24 * t);
        break;
      }
      case 'brass': {
        const edge = sin(2 * a + 0.28) * (0.1 + 0.74 * exp(-14.8 * t));
        s = tanh(0.74 * sin(a + edge) + 0.75 * sin(1.012 * a + 0.17) + 0.44 * sin(2 * a + 0.6) + 0.16 * sin(3.98 * a)) * exp(-6.24 * t);
        break;
      }
      case 'bell':
        s = (tanh(2.32 * sin(a + 0.68 * sin(3.003 * a) * exp(-39 * t))) + 0.63 * tanh(1.96 * sin(a * 1.487))) * exp(-11.6 * t);
        break;
      case 'choir': {
        const p = a + 0.26 * sin(29.3 * t) - 0.57 * (1 - exp(-45 * t));
        const vowel = 0.5 + 0.5 * sin(6.38 * t - 1.2);
        s = (0.36 * sin(p) + 0.18 * sin(p * 1.994) + (0.4 - 0.26 * vowel) * sin(3.001 * p)
          + 0.22 * vowel * sin(4.981 * p) + 0.133 * sin(6.004 * p) + 0.073 * sin(9.027 * p)
          + 0.13 * low) * Math.min(t * 6.9, 1) * exp(-1.84 * t);
        break;
      }
      case 'air':
        s = (mid - low) * t * t;
        break;
      case 'tune':
        s = (mid - low + 0.12 * sin(10814 * t - 1787 * t * t)) * (1 - t / length.tune) ** 2;
        break;
    }
    x[i] = s * Math.min(1, i / (name === 'kick' ? 5 : 22), (x.length - i - 1) / 144);
    gain = Math.max(gain, Math.abs(x[i]));
  }
  for (let i = 0; i < x.length; i++) x[i] /= gain;
  return buf;
}

export class Sampler {
  private pads = new Map<Sound, AudioBuffer>();

  constructor(private ctx: BaseAudioContext) {}

  play(bus: AudioNode, time: number, name: Sound, level: number, pan = 0, speed = 1, duration = 5, slide = 0) {
    const ctx = this.ctx;
    let cutout = this.pads.get(name);
    if (!cutout) {
      cutout = cut(ctx, name);
      this.pads.set(name, cutout);
    }
    const head = ctx.createBufferSource();
    head.buffer = cutout;
    head.playbackRate.value = speed;
    if (slide) {
      head.playbackRate.setValueAtTime(speed, time + duration * 0.55);
      head.playbackRate.exponentialRampToValueAtTime(speed * 2 ** (slide / 12), time + duration * 0.89);
    }
    const fader = ctx.createGain();
    head.connect(fader);
    fader.gain.value = level;
    if (duration < cutout.duration / speed || slide) {
      fader.gain.setValueAtTime(level, time + duration * 0.74);
      fader.gain.linearRampToValueAtTime(0, time + duration);
    }
    if (pan) {
      const stage = ctx.createStereoPanner();
      stage.pan.value = pan;
      fader.connect(stage).connect(bus);
    } else fader.connect(bus);
    head.start(time);
    if (duration < cutout.duration / speed || slide) head.stop(time + duration + 0.003);
  }
}
