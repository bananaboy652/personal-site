// Night service. Two stations on one dial, both made with the same little sampler.
import { rng, TAU } from './math';

export type Station = 'drift' | 'drive';

// Drift. The first four notes of a row are the tape chord. The last two
// are picked out of it by hand. The second side comes in a third brighter.
const BAR = 5.6;
const SIDES = [
  [
    [-12, 3, 7, 10, 14, 19], [-4, 0, 7, 10, 15, 14], [-2, 2, 7, 12, 14, 17], [-9, -2, 2, 7, 17, 14],
    [-7, 0, 3, 8, 19, 14], [-5, 2, 5, 10, 14, 12], [-4, 0, 3, 7, 19, 15], [-2, 5, 7, 10, 15, 17],
    [-12, 7, 10, 15, 14, 19], [-9, -2, 2, 7, 17, 14], [-4, 0, 7, 10, 15, 12], [-7, 0, 3, 7, 14, 12],
  ],
  [
    [0, 4, 7, 11, 14, 16], [-7, 0, 4, 7, 11, 9], [-3, 0, 4, 7, 11, 14], [-10, -3, 0, 5, 12, 7],
    [-7, 0, 4, 9, 16, 19], [-5, 2, 7, 12, 21, 19], [-3, 4, 7, 11, 16, 14], [-8, -1, 4, 7, 11, 7],
    [-7, 0, 4, 7, 11, 16], [-10, 0, 5, 9, 14, 12], [-4, 0, 3, 7, 15, 14], [-5, 2, 5, 10, 12, 7],
  ],
];
const SIDE = SIDES[0].length + 1;                 // a word from the studio between records

// Drive: listen for the pass's B, F#, C#, D call in the bells.
const STEP = 60 / (124 * 4);
const MIX = [
  'floor', 'call', 'hook', 'reply', 'air', 'build', 'hook', 'reply',
  'half', 'half', 'build', 'lift', 'reply', 'lift', 'floor', 'air',
] as const;

// Bass and electric piano, semitones from E. The bass carries the roots, the
// keys mostly play the colours. The last suspension gives way on the backbeat.
const ROOTS = [0, 7, 8, 10, 0, 3, 5, 7];
const KEYS = [
  [3, 7, 10, 14], [2, 5, 10, 12], [0, 7, 10, 15], [2, 5, 7, 12],
  [3, 10, 14, 19], [2, 7, 10, 15], [0, 3, 7, 12], [0, 5, 7, 14],
];
const TURN = [-1, 5, 8, 14];
// [sixteenth, semitone]. Two answers to the same call.
const BELLS = [
  [[0, 7], [3, 14], [6, 9], [10, 10], [13, 7]],
  [[2, 5], [5, 2], [11, 7]],
  [[0, 7], [3, 14], [6, 10], [11, 7], [14, 3]],
  [[2, 2], [6, 5], [9, 7], [14, 2]],
  [[0, 7], [3, 14], [6, 9], [10, 10], [13, 7]],
  [[1, 15], [6, 14], [9, 10]],
  [[2, 7], [5, 3], [8, 0], [11, 7], [14, 12]],
  [[2, 5], [6, 2], [11, -1]],
];

/** Strike each thing once into a short, slightly grainy sample. */
function sampler(ctx: BaseAudioContext) {
  const r = rng(118);
  return (length: number, sound: (t: number, noise: number) => number, rate = 24000) => {
    const b = ctx.createBuffer(1, Math.ceil(length * rate), rate);
    const d = b.getChannelData(0);
    for (let i = 0; i < d.length; i++) {
      const t = i / rate;
      d[i] = sound(t, r() * 2 - 1) * Math.min(1, t * 1600, (length - t) * 80);
    }
    return b;
  };
}

type Sample = ReturnType<typeof sampler>;

/** A line of almost-speech. Each pulse of the throat rings out at two moving
 * vowel frequencies. No words, just a breath, a few syllables and a pause. */
function talk(sample: Sample, pitch: number, seed: number) {
  const r = rng(seed);
  const syllables = pitch > 150 ? [0.27, 0.17, 0.12, 0.13, 0.22, 0.15, 0.31] : [0.19, 0.13, 0.21, 0.31, 0.16, 0.13, 0.25, 0.29];
  let i = 0, start = 0, phase = 0, f1 = 460, f2 = 1290;
  let from1 = f1, from2 = f2;
  return sample(syllables.reduce((a, b) => a + b), (t, noise) => {
    if (i + 1 < syllables.length && t >= start + syllables[i]) {
      start += syllables[i++];
      from1 = f1;
      from2 = f2;
      f1 = 300 + r() * 430;
      f2 = 940 + r() * 1080;
    }
    const u = (t - start) / syllables[i];
    const swell = Math.sin(Math.PI * Math.min(1, u * (i === 3 ? 1.95 : 1.1)));
    const f = pitch * (1.08 + 0.07 * Math.sin(13 * t) + 0.029 * Math.sin(32 * t) - 0.05 * u - 0.1 * t);
    phase = (phase + f / 12000) % 1;
    const p = phase / f;
    const blend = Math.min(1, 3.8 * u);
    const a = from1 + (f1 - from1) * blend;
    const b = from2 + (f2 - from2) * blend;
    const voice = Math.exp(-390 * p) * (Math.sin(TAU * a * p) + 0.48 * Math.sin(TAU * b * p));
    const breath = (i === 1 || i === 5 ? 0.42 : 0.14) * Math.exp(-16 * u);
    return (voice * swell + noise * (breath + 0.037 * swell)) * (i % 3 === 0 ? 1 : 0.76);
  }, 12000);
}

function tape(sample: Sample) {
  const { sin, exp } = Math;
  // Two seconds, whole turns, so the seam in this little loop goes by unheard.
  const pad = sample(2, (t, n) => {
    const p = TAU * 165 * t + 0.18 * sin(Math.PI * t);
    return 0.53 * sin(p) + 0.28 * sin(p - Math.PI * t) + 0.14 * sin(2 * p + Math.PI * t) + 0.044 * n;
  }, 12000);
  const glass = sample(2.84, (t) => {
    const p = TAU * 329.63 * t;
    const edge = 0.22 * sin(2.012 * p) + 0.095 * sin(3.54 * p) + 0.04 * sin(5.01 * p);
    return (0.67 * sin(p) + edge * exp(-3.1 * t)) * exp(-1.75 * t) * Math.min(1, 54 * t);
  }, 12000);
  return { pad, glass };
}

function cut(sample: Sample) {
  const { sin, exp, tanh } = Math;
  const kick = sample(0.42, (t, n) => {
    const phase = TAU * (49 * t + 1.85 * (1 - exp(-82 * t)) + 0.34 * (1 - exp(-900 * t)));
    return tanh(1.6 * sin(phase) + 0.4 * n * exp(-240 * t)) * exp(-9 * t);
  });
  let low = 0;
  const clap = sample(0.34, (t, n) => {
    low += 0.38 * (n - low);
    const snap = t < 0.031 ? exp(-210 * (t % 0.011)) : 0.65 * exp(-22 * (t - 0.031));
    return (n - low) * snap + 0.24 * sin(TAU * 186 * t) * exp(-39 * t);
  });
  let last = 0;
  const hat = sample(0.23, (t, n) => {
    const high = n - last;
    last = n;
    return (high * 0.64 + 0.12 * sin(TAU * 6130 * t)) * exp(-18 * t);
  });
  const rim = sample(0.085, (t, n) => (sin(TAU * 835 * t) + 0.55 * sin(TAU * 1271 * t) + n * 0.35) * exp(-75 * t));
  const bass = sample(0.63, (t) => {
    const p = TAU * (41.203 * t + 0.09 * (1 - exp(-160 * t)));
    const pick = (0.22 * sin(5 * p) + 0.13 * sin(9 * p)) * exp(-22 * t);
    return tanh(1.4 * sin(p) + 0.61 * sin(2 * p) + 0.33 * sin(3 * p) + pick) * exp(-4.7 * t);
  }, 12000);
  const bell = sample(0.59, (t) => {
    const p = TAU * 329.63 * t;
    return tanh(1.8 * sin(p) + 0.72 * sin(p * 1.493) + 0.55 * sin(p * 3.02) * exp(-38 * t)) * exp(-10 * t);
  }, 12000);
  // Two detuned reeds. The upper partials close up as the note dies.
  const lead = sample(0.93, (t) => {
    const p = TAU * (164.81 * t - 0.21 * (1 - exp(-52 * t)));
    const bite = 0.6 * exp(-9 * t) + 0.14;
    const reed = sin(p + bite * sin(3 * p)) + 0.66 * sin(1.009 * p + bite * sin(2 * p));
    return tanh(reed) * Math.min(1, 120 * t) * exp(-3.35 * t);
  }, 12000);
  const swell = sample(0.77, (t, n) => (n + 0.16 * sin(TAU * (184 + 272 * t) * t)) * exp((t - 0.77) * 5), 12000);
  return { kick, clap, hat, rim, bass, bell, lead, swell };
}

export class CarRadio {
  private sample: Sample;
  private keys: AudioBuffer;
  private tape?: ReturnType<typeof tape>;
  private hosts?: AudioBuffer[];
  private kit?: ReturnType<typeof cut>;
  private notes = new Set<AudioBufferSourceNode>();
  private origin = 0;
  private tick = 0;
  private speaker: GainNode | null = null;
  private drums!: BiquadFilterNode;
  private band!: GainNode;
  private left!: AudioNode;
  private right!: AudioNode;

  station: Station | null = null;

  constructor(private ctx: BaseAudioContext, private out: AudioNode) {
    this.sample = sampler(ctx);
    this.keys = this.sample(1.45, (t) => {
      const p = TAU * 164.81 * t + 0.15 * Math.sin(TAU * 4.2 * t);
      const tine = Math.sin(p + (0.18 + Math.exp(-16 * t)) * Math.sin(2 * p));
      return (tine * 0.74 + 0.26 * Math.sin(1.007 * p)) * Math.exp(-3.1 * t) * Math.min(1, t * 150);
    }, 12000);
    this.origin = ctx.currentTime + 0.065;
  }

  get playing() {
    return !!this.speaker;
  }

  tune(station: Station | null) {
    if (station === this.station) return;
    this.station = station;
    const ctx = this.ctx;
    const t = ctx.currentTime;
    if (this.speaker) {
      // The next few beats are already in the browser's hands. Cut those too.
      this.speaker.gain.setTargetAtTime(0, t, 0.011);
      this.notes.forEach((note) => {
        note.onended = null;
        note.stop(t + 0.065);
      });
      this.notes.clear();
      this.speaker = null;
    }
    if (!station) return;
    const drift = station === 'drift';
    const speaker = this.speaker = ctx.createGain();
    speaker.gain.value = 0;
    speaker.gain.setTargetAtTime(drift ? 0.307 : 0.34, t, 0.028);
    speaker.connect(this.out);
    const filter = this.drums = ctx.createBiquadFilter();
    filter.frequency.setValueAtTime(770, t);
    filter.frequency.exponentialRampToValueAtTime(drift ? 3270 : 7800, t + 0.28);
    if (drift) {
      const radio = ctx.createBiquadFilter();
      radio.type = 'highpass';
      radio.frequency.value = 105;
      filter.connect(radio).connect(speaker);
    } else filter.connect(speaker);
    this.band = ctx.createGain();
    this.band.connect(filter);
    const side = (pan: number) => {
      if (!ctx.createStereoPanner) return this.band;
      const p = ctx.createStereoPanner();
      p.pan.value = pan;
      p.connect(this.band);
      return p;
    };
    const width = drift ? 0.43 : 0.64;
    this.left = side(-width);
    this.right = side(width);
    // The station was still playing when nobody was listening.
    this.tick = Math.max(0, drift ? Math.floor((t - this.origin) / BAR) : Math.ceil((t - this.origin) / STEP));
  }

  /** The game's ordinary music clock drives this. Don't catch up missed beats. */
  scheduleUntil(end: number) {
    if (!this.speaker) return;
    if (this.station === 'drift') {
      this.tick = Math.max(this.tick, Math.floor((this.ctx.currentTime - this.origin) / BAR));
      while (this.origin + this.tick * BAR < end) {
        this.drift(this.origin + this.tick * BAR, (this.tick + SIDE - 5) % (2 * SIDE));
        this.tick++;
      }
      return;
    }
    this.tick = Math.max(this.tick, Math.ceil((this.ctx.currentTime - this.origin) / STEP));
    while (this.origin + this.tick * STEP < end) {
      const tick = this.tick++;
      const when = this.origin + (tick + (tick % 2) * 0.105) * STEP;
      this.beat(when, Math.floor(tick / 16) % (MIX.length * 4), tick % 16);
    }
  }

  private source(b: AudioBuffer, semi: number) {
    const s = this.ctx.createBufferSource();
    s.buffer = b;
    s.playbackRate.value = 2 ** (semi / 12);
    this.notes.add(s);
    s.onended = () => this.notes.delete(s);
    return s;
  }

  private hit(b: AudioBuffer, bus: AudioNode, t: number, level: number, semi = 0, gate = 0, slide = 0) {
    if (t < this.ctx.currentTime - 0.02) return;
    const s = this.source(b, semi);
    if (slide) {
      s.detune.setValueAtTime(0, t + STEP * 0.36);
      s.detune.linearRampToValueAtTime(100 * slide, t + STEP * 1.32);
    }
    const g = this.ctx.createGain();
    g.gain.value = level;
    if (gate) g.gain.setTargetAtTime(0, t + STEP * gate, 0.015);
    s.connect(g).connect(bus);
    s.start(t);
  }

  private drift(t: number, bar: number) {
    const side = bar < SIDE ? 0 : 1;
    const row = bar % SIDE;
    const interlude = row === SIDE - 1;
    const notes = SIDES[side][interlude ? row - 1 : row];
    const { pad, glass } = this.tape ?? (this.tape = tape(this.sample));
    // Coming back mid-song? Fade straight into the chord that's on the air.
    const at = Math.max(t, this.ctx.currentTime);
    if (at + 0.08 > t + BAR) return;
    for (let i = 0; i < 4; i++) {
      const s = this.source(pad, notes[i]);
      const g = this.ctx.createGain();
      const level = (interlude ? 0.09 : 0.28) * (1 - i * 0.1);
      g.gain.setValueAtTime(0, at);
      g.gain.linearRampToValueAtTime(level, Math.min(t + BAR, at + 0.65 + i * 0.24));
      g.gain.setTargetAtTime(0, t + BAR, 0.67);
      const bend = (i % 2 ? -1 : 1) * (2 + row % 4);
      s.detune.setValueAtTime(bend, at);
      s.detune.linearRampToValueAtTime(-bend, t + BAR);
      s.loop = true;
      s.connect(g).connect(i === 0 ? this.band : (i + row) % 2 ? this.left : this.right);
      s.start(at, i * 0.39);
      s.stop(t + BAR + 3.8);
    }
    if (interlude) {
      const voices = this.hosts ?? (this.hosts = [talk(this.sample, 121, 71), talk(this.sample, 164, 31)]);
      this.hit(voices[side], this.band, t + 0.42, 0.56, side ? -0.8 : 0);
      this.hit(voices[1 - side], this.band, t + (side ? 1.99 : 2.32), 0.48, side ? 1 : 0);
      this.hit(glass, this.left, t + 4.32, 0.16, notes[4] - 12);
      this.hit(glass, this.right, t + 4.76, 0.095, notes[5] - 12);
      return;
    }
    const [near, far] = row % 2 ? [this.left, this.right] : [this.right, this.left];
    if (!side) {
      // A piano and the same piano a little way off, falling out of tune.
      if (row % 4 !== 3) this.hit(this.keys, this.band, t + 0.12, 0.24, notes[1]);
      const p = row % 3 ? 0.66 : 1.15;
      this.hit(this.keys, near, t + p, 0.24, notes[4]);
      this.hit(this.keys, far, t + p + 0.64, 0.1, notes[4] - 0.08);
      this.hit(this.keys, this.band, t + (row % 2 ? 2.79 : 2.32), 0.21, notes[5]);
      if (row >= 4 && row < 10) this.hit(glass, far, t + 3.38, 0.135, notes[3]);
      if (row % 4 === 2) this.hit(glass, near, t + 4.55, 0.105, notes[4] - 12);
    } else {
      // The other side is in threes. A second voice joins it halfway in.
      this.hit(glass, near, t + 0.14, 0.22, notes[4] - 12);
      this.hit(glass, far, t + 1.07, 0.18, notes[5] - 12);
      if (row < 10) this.hit(glass, this.band, t + 2.01, 0.14, notes[2]);
      if (row >= 4) {
        this.hit(this.keys, this.band, t + 2.95, 0.21, notes[0] + 12);
        this.hit(this.keys, near, t + 3.87, 0.17, notes[1] + 12);
        if (row % 2 === 0) this.hit(glass, far, t + 4.35, 0.14, notes[5] - 12);
      }
    }
  }

  private beat(t: number, bar: number, i: number) {
    const { kick, clap, hat, rim, bass, bell, lead, swell } = this.kit ?? (this.kit = cut(this.sample));
    const part = MIX[Math.floor(bar / 4)];
    const chord = bar % 8;
    const root = ROOTS[chord];
    const back = bar % 2 === 1;
    const air = part === 'air';
    const half = part === 'half';
    const build = part === 'build';
    const lift = part === 'lift';
    const hook = lift || part === 'hook' || part === 'reply';
    const end = bar % 4 === 3;
    const fill = end && i >= 12;
    const near = back ? this.left : this.right;
    const far = back ? this.right : this.left;

    if (i === 0 && bar % 4 === 0) {
      // The signal clouds over in the break, then opens with the drums.
      this.drums.frequency.setTargetAtTime(air ? 1850 : half ? 4300 : 7800, t + 0.3, build ? 1.45 : 0.38);
    }

    // Four on the floor, then the same pulse turns into a slow break.
    const four = i % 4 === 0 && !fill;
    const broken = i === 0 || i === 6 || i === (back ? 13 : 11);
    const downbeat = half ? broken : four || (end && i === 11) || (fill && i === 14 && !build);
    if (!air && downbeat && !(build && i === 4)) {
      this.hit(kick, this.drums, t, i % 4 ? 0.8 : 1);
      this.band.gain.setTargetAtTime(0.42, t, 0.003);
      this.band.gain.setTargetAtTime(1, t + 0.032, 0.069);
    }
    if (half ? i === 8 : i === 12 || (i === 4 && !air)) {
      this.hit(clap, this.drums, t + 0.009, 0.46, half ? -2 : 0);
      this.hit(clap, near, t + 0.022, 0.21, 1.4, 0.38);
    }
    if (i % 4 === 2 && (!air || back)) {
      this.hit(hat, i === 2 || i === 10 ? far : near, t, 0.21, back ? 0 : -1, i === 10 ? 1.4 : 0.35);
    }
    if (fill || (!air && (i === 3 || i === 9 || (i === 15 && back)))) this.hit(hat, near, t, 0.12, 3, 0.13);
    if ((i === 7 && back) || (i === 13 && !back) || (fill && i === 15)) this.hit(rim, far, t, 0.23, fill ? 5 : 0);
    if (end && i === 10 && (air || build || chord === 7)) {
      this.hit(swell, far, t, 0.17);
      this.hit(swell, near, t + 0.11, 0.13, 3);
    }

    if (half) {
      if (i === 1 || i === 10) this.hit(bass, this.band, t, 0.66, root, 3.55, i === 10 && back ? 7 : 0);
      if (i === 6 || i === 14) this.hit(bass, this.band, t, 0.41, root + 12, 0.8);
    } else if (!air || back) {
      if (i === 2 || i === (back ? 5 : 6) || i === 10) this.hit(bass, this.band, t, 0.53, root, 1.75);
      if (i === (back ? 7 : 9)) this.hit(bass, this.band, t, 0.32, root + 12, 0.67);
      if (i === 13 && !fill) this.hit(bass, this.band, t, 0.49, root + (back ? 7 : 0), 1.45, lift ? -5 : 0);
      if (i === 15 && back) this.hit(bass, this.band, t, 0.4, ROOTS[(chord + 1) % 8] - 1, 0.86);
    }

    // Short stabs become whole chords when the drums fall out.
    const stab = i === (back ? 1 : 0) || i === (back ? 10 : 7) || (i === 14 && !back && !hook);
    if (half ? i === 3 || i === 12 : stab) {
      const notes = chord === 7 && i >= 8 ? TURN : KEYS[chord];
      const gate = air || half ? 5 : i > 10 || i === 0 ? 1.1 : 3.5;
      notes.forEach((n, j) => this.hit(this.keys, j % 2 ? near : far, t + j * 0.007, 0.19, n, gate));
    }

    if (part === 'floor' && !end && !(bar === 0 && i < 7)) return;
    for (const [at, n] of BELLS[chord]) {
      if (i !== at || (air && at > 6) || (build && fill)) continue;
      const reeds = half || lift || (part === 'reply' && back);
      if (reeds) {
        this.hit(lead, this.band, t, 0.2, n, back ? 2.5 : 1.72, end && at === 6 ? 2 : 0);
        this.hit(lead, far, t + STEP * 3, 0.12, n + 0.08, 1.75);
      }
      if (!reeds || lift) {
        this.hit(bell, near, t, air || lift ? 0.12 : 0.2, n);
        this.hit(bell, far, t + STEP * 3, 0.072, n - 0.1);
      }
      if (hook && at === 6) this.hit(lead, near, t + STEP * 6, 0.13, KEYS[chord][1], 1.82);
    }
  }
}
