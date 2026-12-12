// Sound, all of it made here with oscillators and noise: there are no audio
// files. Four layers:
//   music    - slow generative ambient: a drone, soft chords that cross-fade,
//              a few bell notes with a long echo, all slightly out of tune
//              and drifting like an old tape
//   ambience - the place itself: wind, sea, fire, rain, insects, drips...
//   effects  - shoes, machinery, and the little bits of a tune in the switches
//   radio    - in a car, another world for as long as the doors are shut
// Each world hands over an AudioSpec describing its music and its weather.
// Nothing plays until the visitor asks for it (browsers insist on that, and
// so should a web page).
import { clamp, rng } from './math';
import { CarRadio, type Station } from './radio';

export type Amb =
  | { kind: 'wind'; gain: number; pitch?: number; gust?: number }
  | { kind: 'sea'; gain: number; period?: number }
  | { kind: 'fire'; gain: number; rate?: number }
  | { kind: 'rain'; gain: number }
  | { kind: 'insects'; gain: number; pitch?: number }
  | { kind: 'drips'; gain: number; every?: number }
  | { kind: 'hum'; gain: number; freq?: number }
  | { kind: 'idle'; gain: number }
  | { kind: 'room'; gain: number; pitch?: number }
  | { kind: 'trickle'; gain: number };

export interface AudioSpec {
  /** MIDI note of the tonal centre (50 = the D below middle C) */
  root: number;
  /** chords, as semitones above the root; each is held for `bar` seconds */
  chords: number[][];
  bar: number;
  /** semitones above the root that the bell may play */
  scale: number[];
  /** a phrase that comes round now and then: [semitone, sixteenths of a bar] */
  motif?: [number, number][];
  pad?: { gain?: number; cutoff?: number; wave?: OscillatorType; detune?: number };
  bell?: { gain?: number; every?: number; ratio?: number; decay?: number; octave?: number; index?: number };
  drone?: { gain?: number; octave?: number };
  reverb?: { seconds?: number; wet?: number };
  /** tape wobble, in cents */
  wow?: number;
  ambience: Amb[];
}

export interface ToneOptions {
  /** frequency in Hz, or [from, to] for a glide */
  f: number | [number, number];
  dur: number;
  type?: OscillatorType;
  gain?: number;
  attack?: number;
  /** -1 left .. 1 right */
  pan?: number;
  /** how much goes to the reverb, 0..1 */
  send?: number;
  /** seconds from now */
  at?: number;
  /** low-pass the tone at this frequency */
  lp?: number;
  /** [rate in Hz, depth in cents] */
  vib?: [number, number];
}

export interface NoiseOptions {
  dur: number;
  gain?: number;
  type?: BiquadFilterType;
  f?: number | [number, number];
  q?: number;
  attack?: number;
  pan?: number;
  send?: number;
  at?: number;
}

export type MotionSound = 'cast' | 'catch' | 'release' | 'miss' | 'dash' | 'spring' | 'jump';

export type UiSound = 'hover' | 'pick' | 'open' | 'close' | 'on' | 'off' | 'found' | 'travel' | 'deny' | 'arrive';

const mtof = (m: number) => 440 * Math.pow(2, (m - 69) / 12);

/** How loud the effects sit against the music and the weather: from the page, and for somebody who has
 *  stepped into the world (where what they do should be the loudest thing in it). */
const SFX = 1.35;
const SFX_INSIDE = 1.75;
const MUSIC = 0.9;
const MUSIC_INSIDE = 0.7;

interface Voice {
  /** ambience goes to `out`, music to `mus`, both feed the room through `send` */
  out: GainNode;
  mus: GainNode;
  send: GainNode;
  schedAt?: number;
  stoppers: (() => void)[];
  schedulers: ((t0: number, t1: number) => void)[];
  nextBar: number;
  bar: number;
  nextBell: number;
  lastBell: number;
  padIn: AudioNode;
  bellIn: AudioNode;
}

type Ctx = BaseAudioContext;

export class AudioEngine {
  /** The visitor wants sound: they have switched it on (it is off until they do, and the choice is
   *  kept). Even then a browser lets none start before their first click, tap or key press on a
   *  page: until then this is true and `waiting` is too. */
  wanted = false;
  /** Sound is switched on: there is something to play it through, and the music is written into it.
   *  Whether the browser is yet letting any of it out is another matter (`waiting`). */
  enabled = false;
  onChange: ((enabled: boolean) => void) | null = null;
  /** 0..1; a world can pull the music back and let it swell */
  swell = 1;

  private ctx: Ctx | null = null;
  private master!: GainNode;
  private outside!: GainNode;
  private radio: CarRadio | null = null;
  private sleep?: number;
  private stateChanged = () => this.onChange?.(this.enabled);
  private music!: GainNode;
  private amb!: GainNode;
  private sfx!: GainNode;
  private reverbIn!: GainNode;
  private convolver!: ConvolverNode;
  private wet!: GainNode;
  private wowGain!: GainNode;
  private white!: AudioBuffer;
  private pink!: AudioBuffer;
  private spec: AudioSpec | null = null;
  private voice: Voice | null = null;
  private r = rng(8128);
  private irSeconds = 0;
  private lastUi = -1;
  private lastButton?: UiSound;
  private wire?: AudioBuffer;
  private lifted = -1;
  /** when the browser was last asked to let the sound out, and when a click, a tap or a key last had to ask (wake) */
  private asked = -1e9;
  private woke = -1e9;
  /** rendering into a buffer, not playing (render) */
  private offline = false;

  /** Somebody has stepped into the world (or back out): bring the effects forward and let the music
   *  sit back, so that their own footsteps and whatever they touch are what they hear first. */
  setInside(on: boolean) {
    this.inside = on;
    if (!on) this.setRadio(false);
    const ctx = this.ctx;
    if (!ctx) return;
    const t = ctx.currentTime;
    this.sfx.gain.setTargetAtTime(on ? SFX_INSIDE : SFX, t, 0.4);
    this.music.gain.setTargetAtTime(on ? MUSIC_INSIDE : MUSIC, t, 0.9);
  }

  private inside = false;

  /** Sound is on and there is something to play it through. */
  get running() {
    // (A browser that has been asked from a click lets the sound out a moment later: what that same
    // click wants to play is played then. Anything else asked for while it is held back is not saved up.)
    return !!this.ctx && this.enabled && (this.out || performance.now() - this.asked < 300);
  }

  /** The browser is letting it out. */
  private get out() {
    return this.offline || this.ctx?.state === 'running';
  }

  /** Sound is wanted and cannot be heard yet: the browser is holding it back until the visitor
   *  clicks, taps or presses a key. */
  get waiting() {
    return this.wanted && !(this.enabled && this.out);
  }

  /** The page has just opened. Sound that is wanted is made ready and asked for at once, and is
   *  heard at once wherever the browser will let it be: a page reloaded from itself by somebody who
   *  had clicked on it (runtime.ts does that for the refresh keys), a site the browser has been told
   *  may play, or one it has learnt that this visitor listens to. Anywhere else the browser holds it
   *  back, and the first click, tap or key lets it out (wake). There is no telling which beforehand
   *  but to ask. */
  ready() {
    if (this.wanted && !this.enabled) this.enable();
  }

  /** Every click, tap and key press while sound is wanted comes here. The first of them starts it;
   *  but a browser does not count every one of them (a finger going down is not a tap yet), and
   *  one it does not count starts nothing, so each asks again until the sound is really out.
   *  True if this one had to ask. */
  wake(): boolean {
    if (!this.wanted) return false;
    if (!this.enabled) {
      this.woke = performance.now();
      this.enable();
      return true;
    }
    const ctx = this.ctx as AudioContext | null;
    if (!ctx || this.out || document.hidden) return false;
    const now = performance.now();
    // Asked before, and a second later there is still nothing: it may be stuck and not merely refused.
    // Stopping it and starting it again in the one breath is all that switching the sound off and on
    // does, and that is known to shift it.
    const stuck = now - this.woke > 1000 && now - this.woke < 600_000;
    this.asked = this.woke = now;
    try {
      if (stuck && ctx.suspend) ctx.suspend().catch(() => undefined);
      ctx.resume?.().catch(() => undefined);
    } catch {
      /* it stays held back, and the next one asks again */
    }
    return true;
  }

  /** A click, tap or key press has just had to ask for the sound (so it is not also a wish to switch it off). */
  get justWoken() {
    return performance.now() - this.woke < 700;
  }

  get now() {
    return this.ctx?.currentTime ?? 0;
  }

  /** The world's music and weather. Cross-fades from whatever was playing. */
  setSpec(spec: AudioSpec) {
    this.spec = spec;
    if (this.ctx && this.enabled) this.startVoice(2.5, 3.5);
  }

  /** Turn sound on. Must be called from a click, tap or key press. */
  enable(context?: Ctx) {
    window.clearTimeout(this.sleep);
    this.enabled = true;
    if (!this.ctx) {
      try {
        const AC = (window as unknown as { AudioContext?: typeof AudioContext; webkitAudioContext?: typeof AudioContext }).AudioContext ??
          (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
        this.ctx = context ?? (AC ? new AC() : null);
      } catch {
        this.ctx = null;
      }
      if (!this.ctx) {
        this.enabled = false;
        return;
      }
      this.build(this.ctx);
      // (the browser lets the sound out, or takes it back: whoever shows whether it can be heard should look again)
      this.ctx.addEventListener('statechange', this.stateChanged);
    }
    const ctx = this.ctx as AudioContext;
    if (!this.out) this.asked = performance.now();
    if (ctx.resume && ctx.state === 'suspended') ctx.resume().catch(() => undefined);
    const t = this.ctx.currentTime;
    this.master.gain.cancelScheduledValues(t);
    this.master.gain.setValueAtTime(this.master.gain.value, t);
    // Let the switch itself be heard. The world's own fade-in is much longer.
    this.master.gain.linearRampToValueAtTime(0.85, t + 0.18);
    if (!this.voice && this.spec) this.startVoice(0, 3);
    this.onChange?.(true);
  }

  disable() {
    if (!this.enabled) return;
    this.setRadio(false);
    this.enabled = false;
    const ctx = this.ctx as AudioContext | null;
    if (ctx) {
      const t = ctx.currentTime;
      this.master.gain.cancelScheduledValues(t);
      this.master.gain.setValueAtTime(this.master.gain.value, t);
      this.master.gain.linearRampToValueAtTime(0, t + 0.5);
      this.sleep = window.setTimeout(() => {
        if (!this.enabled && ctx.suspend) ctx.suspend().catch(() => undefined);
      }, 700);
    }
    this.onChange?.(false);
  }

  /** Turn everything down for a while, or back up: somebody is speaking a note aloud (notes.ts) and
   *  should not have to speak over the music. */
  hush(on: boolean) {
    const ctx = this.ctx;
    if (!ctx || !this.enabled) return;
    const t = ctx.currentTime;
    this.master.gain.cancelScheduledValues(t);
    this.master.gain.setValueAtTime(this.master.gain.value, t);
    this.master.gain.linearRampToValueAtTime(on ? 0.2 : 0.85, t + (on ? 0.3 : 0.7));
  }

  /** The page was hidden or shown. */
  pause(hidden: boolean) {
    const ctx = this.ctx as AudioContext | null;
    if (!ctx || !this.enabled || !ctx.suspend) return;
    if (hidden) void ctx.suspend();
    else void ctx.resume();
  }

  dispose() {
    window.clearTimeout(this.sleep);
    this.radio?.tune(null);
    this.radio = null;
    this.stopVoice(0);
    const ctx = this.ctx as AudioContext | null;
    ctx?.removeEventListener('statechange', this.stateChanged);
    if (ctx?.close) void ctx.close();
    this.ctx = null;
    this.irSeconds = 0;
    this.lastUi = this.lifted = -1;
    this.wire = undefined;
    this.enabled = false;
  }

  /** A car and its radio switch must both be on. Nothing to do on a steady frame. */
  setRadio(active: boolean, station: Station = 'drift') {
    const ctx = this.ctx;
    const channel = active ? station : null;
    if (!ctx || channel === (this.radio?.station ?? null) || (active && !this.running)) return;
    const radio = this.radio ?? (this.radio = new CarRadio(ctx, this.master));
    radio.tune(channel);
    // The engine and impacts are dry and right here. The world returns much
    // more slowly than the station cuts out.
    this.outside.gain.setTargetAtTime(active ? 0.15 : 1, ctx.currentTime, active ? 0.09 : 0.68);
    if (this.running) this.noise({ f: active ? [450, 4200] : [3000, 600], dur: active ? 0.075 : 0.022, gain: 0.082, attack: 0.001, send: 0 });
  }

  /** Called every frame: keeps the music written a little way ahead. */
  update() {
    // (nothing is written while the browser holds the sound back: its clock is stopped, and it would all pile up at one moment)
    if (!this.ctx || !this.enabled || !this.out) return;
    const t = this.ctx.currentTime;
    this.radio?.scheduleUntil(t + 0.7);
    if (!this.voice) return;
    this.scheduleUntil(t + 0.7);
    this.music.gain.setTargetAtTime((this.inside ? MUSIC_INSIDE : MUSIC) * this.swell, t, 1.2);
  }

  /** For voices that go on sounding (an engine, tyres on a road): the clock, where to plug in (the
   *  effects bus and the way to the reverb), and the noise to make them from. Null while sound is off:
   *  build nothing then, and let go of anything built. */
  graph(): { ctx: Ctx; out: AudioNode; send: AudioNode; white: AudioBuffer; pink: AudioBuffer } | null {
    return this.ctx && this.enabled ? { ctx: this.ctx, out: this.sfx, send: this.reverbIn, white: this.white, pink: this.pink } : null;
  }

  /** Frequency of a note `semi` semitones above the world's root. */
  hz(semi: number, octave = 0) {
    return mtof((this.spec?.root ?? 50) + semi + octave * 12);
  }

  /* ---- the mixer ---- */

  private build(ctx: Ctx) {
    this.master = ctx.createGain();
    this.master.gain.value = 0;
    const comp = ctx.createDynamicsCompressor();
    comp.threshold.value = -15;
    comp.knee.value = 18;
    comp.ratio.value = 3.5;
    comp.attack.value = 0.015;
    comp.release.value = 0.35;
    this.master.connect(comp).connect(ctx.destination);
    this.music = ctx.createGain();
    this.music.gain.value = this.inside ? MUSIC_INSIDE : MUSIC;
    this.amb = ctx.createGain();
    this.amb.gain.value = 0.9;
    this.sfx = ctx.createGain();
    this.sfx.gain.value = this.inside ? SFX_INSIDE : SFX;
    this.outside = ctx.createGain();
    this.outside.connect(this.master);
    this.music.connect(this.outside);
    this.amb.connect(this.outside);
    this.sfx.connect(this.master);
    this.reverbIn = ctx.createGain();
    this.convolver = ctx.createConvolver();
    this.wet = ctx.createGain();
    this.wet.gain.value = 0.5;
    this.reverbIn.connect(this.convolver).connect(this.wet).connect(this.outside);
    this.setReverb(5.5, 0.5);
    // tape wobble: two slow oscillators that every pitched voice listens to
    this.wowGain = ctx.createGain();
    this.wowGain.gain.value = 5;
    for (const [rate, depth] of [[0.13, 1], [0.71, 0.3]] as const) {
      const lfo = ctx.createOscillator();
      lfo.frequency.value = rate;
      const g = ctx.createGain();
      g.gain.value = depth;
      lfo.connect(g).connect(this.wowGain);
      lfo.start();
    }
    const n = Math.floor(ctx.sampleRate * 3);
    this.white = ctx.createBuffer(1, n, ctx.sampleRate);
    this.pink = ctx.createBuffer(1, n, ctx.sampleRate);
    const w = this.white.getChannelData(0);
    const p = this.pink.getChannelData(0);
    const r = rng(271828);
    let [b0, b1, b2, b3, b4, b5, b6] = [0, 0, 0, 0, 0, 0, 0];
    for (let i = 0; i < n; i++) {
      const x = r() * 2 - 1;
      w[i] = x;
      b0 = 0.99886 * b0 + x * 0.0555179;
      b1 = 0.99332 * b1 + x * 0.0750759;
      b2 = 0.969 * b2 + x * 0.153852;
      b3 = 0.8665 * b3 + x * 0.3104856;
      b4 = 0.55 * b4 + x * 0.5329522;
      b5 = -0.7616 * b5 - x * 0.016898;
      p[i] = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + x * 0.5362) * 0.11;
      b6 = x * 0.115926;
    }
  }

  /** A room to put everything in: decaying noise that darkens as it fades. */
  private setReverb(seconds: number, wet: number) {
    const ctx = this.ctx;
    if (!ctx) return;
    this.wet.gain.value = wet;
    if (Math.abs(seconds - this.irSeconds) < 0.05) return;
    this.irSeconds = seconds;
    const n = Math.floor(ctx.sampleRate * seconds);
    const ir = ctx.createBuffer(2, n, ctx.sampleRate);
    const r = rng(1618);
    const pre = Math.floor(ctx.sampleRate * 0.018);
    for (let c = 0; c < 2; c++) {
      const d = ir.getChannelData(c);
      let lp = 0;
      for (let i = pre; i < n; i++) {
        const t = (i - pre) / n;
        const env = Math.pow(1 - t, 2.2) * Math.exp(-t * 4.2);
        const k = 0.45 - 0.37 * t;                        // the tail loses its top end
        lp += k * ((r() * 2 - 1) - lp);
        d[i] = lp * env * 0.9;
      }
    }
    this.convolver.buffer = ir;
  }

  private noiseSource(pink: boolean, t: number) {
    const ctx = this.ctx as Ctx;
    const s = ctx.createBufferSource();
    s.buffer = pink ? this.pink : this.white;
    s.loop = true;
    s.loopStart = 0;
    s.start(t, this.r() * 2.5);
    return s;
  }

  /* ---- a world's sound ---- */

  private stopVoice(fade: number) {
    const v = this.voice;
    const ctx = this.ctx;
    this.voice = null;
    if (!v || !ctx) return;
    const t = ctx.currentTime;
    for (const g of [v.out, v.mus, v.send]) {
      g.gain.cancelScheduledValues(t);
      g.gain.setValueAtTime(g.gain.value, t);
      g.gain.linearRampToValueAtTime(0, t + fade);
    }
    const stop = () => v.stoppers.forEach((f) => f());
    if ('setTimeout' in globalThis && fade > 0) globalThis.setTimeout(stop, fade * 1000 + 200);
    else stop();
  }

  private startVoice(fadeOut: number, fadeIn: number) {
    const ctx = this.ctx;
    const spec = this.spec;
    if (!ctx || !spec) return;
    this.stopVoice(fadeOut);
    this.setReverb(spec.reverb?.seconds ?? 5.5, spec.reverb?.wet ?? 0.5);
    this.wowGain.gain.value = spec.wow ?? 5;
    const t = ctx.currentTime + 0.05;
    const out = ctx.createGain();
    const musOut = ctx.createGain();
    const send = ctx.createGain();
    for (const g of [out, musOut, send]) {
      g.gain.setValueAtTime(0, t);
      g.gain.linearRampToValueAtTime(1, t + fadeIn);
    }
    out.connect(this.amb);
    musOut.connect(this.music);
    send.connect(this.reverbIn);
    const v: Voice = { out, mus: musOut, send, stoppers: [], schedulers: [], nextBar: t + 0.3, bar: 0, nextBell: t + 4 + this.r() * 4, lastBell: -99, padIn: out, bellIn: out };
    v.stoppers.push(() => {
      out.disconnect();
      musOut.disconnect();
      send.disconnect();
    });
    // pads go through a slow-breathing low-pass
    const padF = ctx.createBiquadFilter();
    padF.type = 'lowpass';
    padF.frequency.value = spec.pad?.cutoff ?? 1200;
    padF.Q.value = 0.5;
    const padLfo = ctx.createOscillator();
    padLfo.frequency.value = 0.043;
    const padLfoG = ctx.createGain();
    padLfoG.gain.value = (spec.pad?.cutoff ?? 1200) * 0.35;
    padLfo.connect(padLfoG).connect(padF.frequency);
    padLfo.start(t);
    const padSend = ctx.createGain();
    padSend.gain.value = 0.7;
    padF.connect(musOut);
    padF.connect(padSend).connect(send);
    v.padIn = padF;
    // bells go to a long, dull echo as well as the room
    const bellBus = ctx.createGain();
    const delay = ctx.createDelay(2);
    delay.delayTime.value = Math.min(2, (spec.bar / 16) * 3);
    const fb = ctx.createGain();
    fb.gain.value = 0.42;
    const fbF = ctx.createBiquadFilter();
    fbF.type = 'lowpass';
    fbF.frequency.value = 1900;
    bellBus.connect(delay).connect(fbF).connect(fb).connect(delay);
    const echo = ctx.createGain();
    echo.gain.value = 0.5;
    fbF.connect(echo);
    echo.connect(musOut);
    echo.connect(send);
    bellBus.connect(musOut);
    const bellSend = ctx.createGain();
    bellSend.gain.value = 0.85;
    bellBus.connect(bellSend).connect(send);
    v.bellIn = bellBus;
    v.stoppers.push(() => {
      padLfo.stop();
      fb.disconnect();
    });

    this.voice = v;
    this.buildDrone(v, musOut, t);
    for (const a of spec.ambience) this.buildAmbience(v, a, t);
  }

  private osc(type: OscillatorType, freq: number, detune: number, t: number) {
    const ctx = this.ctx as Ctx;
    const o = ctx.createOscillator();
    o.type = type;
    o.frequency.value = freq;
    o.detune.value = detune;
    this.wowGain.connect(o.detune);
    o.start(t);
    return o;
  }

  private buildDrone(v: Voice, dest: AudioNode, t: number) {
    const ctx = this.ctx as Ctx;
    const spec = this.spec as AudioSpec;
    const gain = spec.drone?.gain ?? 0.045;
    if (gain <= 0) return;
    const f = mtof(spec.root + 12 * (spec.drone?.octave ?? -1));
    const g = ctx.createGain();
    g.gain.value = gain;
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = 520;
    const trem = ctx.createOscillator();
    trem.frequency.value = 0.061;
    const tremG = ctx.createGain();
    tremG.gain.value = gain * 0.3;
    trem.connect(tremG).connect(g.gain);
    trem.start(t);
    // the fundamental is too low for small speakers, so most of the drone is in its octave and fifth
    const parts: [OscillatorType, number, number, number][] = [['sine', f, 0, 0.7], ['sine', f, 7, 0.55], ['sine', f * 2, -5, 0.6], ['triangle', f * 2, 6, 0.3], ['sine', f * 3, 3, 0.2], ['sine', f * 4, -4, 0.1]];
    const oscs = parts.map(([type, freq, det, level]) => {
      const o = this.osc(type, freq, det, t);
      const og = ctx.createGain();
      og.gain.value = level;
      o.connect(og).connect(lp);
      return o;
    });
    lp.connect(g);
    g.connect(dest);
    const s = ctx.createGain();
    s.gain.value = 0.35;
    g.connect(s).connect(v.send);
    v.stoppers.push(() => {
      oscs.forEach((o) => o.stop());
      trem.stop();
    });
  }

  /** One held chord: every note is two oscillators a few cents apart. */
  private pad(v: Voice, t0: number, notes: number[]) {
    const ctx = this.ctx as Ctx;
    const spec = this.spec as AudioSpec;
    const gain = (spec.pad?.gain ?? 0.1) / Math.sqrt(notes.length);
    const det = spec.pad?.detune ?? 7;
    const attack = spec.bar * 0.36;
    const release = spec.bar * 0.55;
    notes.forEach((semi, i) => {
      const f = mtof(spec.root + semi);
      const level = gain * (i === 0 ? 1.15 : 1) * (0.8 + this.r() * 0.4);
      // two soft oscillators a few cents apart, a thread of sawtooth for warmth, and a faint octave above
      const voices: [OscillatorType, number, number, number][] = [[spec.pad?.wave ?? 'triangle', f, -det, 0.6], ['sine', f, det, 0.6], ['sawtooth', f, det * 0.4, 0.13], ['sine', f * 2, -det * 0.7, i > 0 ? 0.16 : 0]];
      for (const [type, freq, d, k] of voices) {
        if (k <= 0) continue;
        const o = this.osc(type, freq, d + (this.r() - 0.5) * 4, t0);
        const g = ctx.createGain();
        g.gain.setValueAtTime(0, t0);
        g.gain.linearRampToValueAtTime(level * k, t0 + attack);
        g.gain.setValueAtTime(level * k, t0 + spec.bar);
        g.gain.linearRampToValueAtTime(0, t0 + spec.bar + release);
        o.connect(g).connect(v.padIn);
        o.stop(t0 + spec.bar + release + 0.1);
      }
    });
  }

  /** A struck, glassy note: one sine bending another, dying away slowly. */
  private bell(dest: AudioNode, t0: number, freq: number, vel: number, decay: number, ratio: number, index: number) {
    const ctx = this.ctx as Ctx;
    const car = this.osc('sine', freq, (this.r() - 0.5) * 8, t0);
    const mod = ctx.createOscillator();
    mod.frequency.value = freq * ratio;
    const mg = ctx.createGain();
    mg.gain.setValueAtTime(index * freq, t0);
    mg.gain.setTargetAtTime(0, t0, decay * 0.12);
    mod.connect(mg).connect(car.frequency);
    mod.start(t0);
    const amp = ctx.createGain();
    amp.gain.setValueAtTime(0, t0);
    amp.gain.linearRampToValueAtTime(vel, t0 + 0.006);
    amp.gain.setTargetAtTime(0, t0 + 0.006, decay * 0.22);
    car.connect(amp).connect(dest);
    car.stop(t0 + decay * 1.6);
    mod.stop(t0 + decay * 1.6);
  }

  private scheduleUntil(tEnd: number) {
    const v = this.voice;
    const spec = this.spec;
    const ctx = this.ctx;
    if (!v || !spec || !ctx) return;
    const r = this.r;
    if (v.nextBar < ctx.currentTime - 0.2) v.nextBar = ctx.currentTime + 0.1;        // woke from sleep
    if (v.nextBell < ctx.currentTime - 0.2) v.nextBell = ctx.currentTime + 1 + r() * 3;
    const b = spec.bell ?? {};
    const beat = spec.bar / 16;
    const oct = 12 * (b.octave ?? 1);
    while (v.nextBar < tEnd) {
      const chord = spec.chords[v.bar % spec.chords.length];
      // now and then, leave a note out or lift one an octave: never the same twice
      const notes = chord.filter((_, i) => i < 2 || r() > 0.16).map((n, i, a) => (i === a.length - 1 && r() < 0.22 ? n + 12 : n));
      this.pad(v, v.nextBar, notes);
      if (spec.motif && v.bar % 4 === 1 && r() < 0.75) {
        let mt = v.nextBar + beat * 2;
        for (const [semi, len] of spec.motif) {
          this.bell(v.bellIn, mt, mtof(spec.root + oct + semi), (b.gain ?? 0.13) * 0.9, (b.decay ?? 3.4) * 1.1, b.ratio ?? 3.5, (b.index ?? 1.4) * 0.7);
          mt += beat * len;
        }
        v.nextBell = Math.max(v.nextBell, mt + beat * 6);
      }
      v.bar++;
      v.nextBar += spec.bar;
    }
    while (v.nextBell < tEnd) {
      const chord = spec.chords[Math.max(0, v.bar - 1) % spec.chords.length];
      let semi = r() < 0.62 ? ((chord[Math.floor(r() * chord.length)] % 12) + 12) % 12 : spec.scale[Math.floor(r() * spec.scale.length)];
      if (semi === v.lastBell) semi = spec.scale[Math.floor(r() * spec.scale.length)];
      v.lastBell = semi;
      const up = r() < 0.3 ? 12 : 0;
      const when = Math.ceil(v.nextBell / beat) * beat;                          // loosely on the pulse
      const vel = (b.gain ?? 0.13) * (0.55 + r() * 0.5);
      this.bell(v.bellIn, when, mtof(spec.root + oct + semi + up), vel, b.decay ?? 3.4, b.ratio ?? 3.5, b.index ?? 1.4);
      if (r() < 0.3) {
        const i = spec.scale.indexOf(semi);
        const next = spec.scale[(i + (r() < 0.5 ? 1 : spec.scale.length - 1)) % spec.scale.length] ?? semi;
        this.bell(v.bellIn, when + beat * (r() < 0.5 ? 2 : 3), mtof(spec.root + oct + next + up), vel * 0.7, b.decay ?? 3.4, b.ratio ?? 3.5, b.index ?? 1.4);
      }
      v.nextBell = when + (b.every ?? 7) * (0.45 + r() * 1.3);
    }
    for (const s of v.schedulers) s(Math.max(ctx.currentTime, v.schedAt ?? 0), tEnd);
    v.schedAt = tEnd;
  }

  /* ---- ambience ---- */

  private buildAmbience(v: Voice, a: Amb, t: number) {
    const ctx = this.ctx as Ctx;
    const r = this.r;
    const out = ctx.createGain();
    out.gain.value = a.gain;
    out.connect(v.out);
    const stop: (() => void)[] = [];
    const lfo = (rate: number, depth: number, param: AudioParam) => {
      const o = ctx.createOscillator();
      o.frequency.value = rate;
      const g = ctx.createGain();
      g.gain.value = depth;
      o.connect(g).connect(param);
      o.start(t);
      stop.push(() => o.stop());
    };
    const filt = (type: BiquadFilterType, f: number, q = 0.7) => {
      const b = ctx.createBiquadFilter();
      b.type = type;
      b.frequency.value = f;
      b.Q.value = q;
      return b;
    };
    const noise = (pink: boolean) => {
      const s = this.noiseSource(pink, t);
      stop.push(() => s.stop());
      return s;
    };
    const burst = (when: number, dur: number, gain: number, type: BiquadFilterType, f: number, q: number, pan = 0, send = 0) => {
      const s = ctx.createBufferSource();
      s.buffer = this.white;
      const b = filt(type, f, q);
      const g = ctx.createGain();
      g.gain.setValueAtTime(gain, when);
      g.gain.setTargetAtTime(0, when, dur * 0.3);
      let node: AudioNode = s.connect(b).connect(g);
      if (pan && ctx.createStereoPanner) {
        const p = ctx.createStereoPanner();
        p.pan.value = pan;
        node = node.connect(p);
      }
      node.connect(out);
      if (send) {
        const sg = ctx.createGain();
        sg.gain.value = send * a.gain;
        node.connect(sg).connect(v.send);
      }
      s.start(when, r() * 2.5, dur * 2 + 0.05);
    };
    const pip = (when: number, f0: number, f1: number, dur: number, gain: number, pan = 0, send = 0) => {
      const o = ctx.createOscillator();
      o.frequency.setValueAtTime(f0, when);
      o.frequency.exponentialRampToValueAtTime(Math.max(20, f1), when + dur);
      const g = ctx.createGain();
      g.gain.setValueAtTime(0, when);
      g.gain.linearRampToValueAtTime(gain, when + 0.004);
      g.gain.setTargetAtTime(0, when + 0.004, dur * 0.3);
      let node: AudioNode = o.connect(g);
      if (pan && ctx.createStereoPanner) {
        const p = ctx.createStereoPanner();
        p.pan.value = pan;
        node = node.connect(p);
      }
      node.connect(out);
      if (send) {
        const sg = ctx.createGain();
        sg.gain.value = send * a.gain;
        node.connect(sg).connect(v.send);
      }
      o.start(when);
      o.stop(when + dur * 2.5 + 0.05);
    };
    const every = (mean: number, fn: (when: number) => void) => {
      let next = t + r() * mean;
      v.schedulers.push((t0, t1) => {
        if (next < t0 - 0.5) next = t0 + r() * mean;
        while (next < t1) {
          fn(next);
          next += mean * (0.3 + r() * 1.4);
        }
      });
    };

    switch (a.kind) {
      case 'wind': {
        const pitch = a.pitch ?? 420;
        const bp = filt('bandpass', pitch, 0.9);
        const g = ctx.createGain();
        g.gain.value = 0.6;
        noise(true).connect(bp).connect(g).connect(out);
        lfo(0.071, pitch * 0.45, bp.frequency);
        lfo(0.113, pitch * 0.2, bp.frequency);
        lfo(0.097, 0.4 * (a.gust ?? 1), g.gain);
        const hi = filt('bandpass', pitch * 3.1, 2.2);
        const hg = ctx.createGain();
        hg.gain.value = 0.08;
        noise(true).connect(hi).connect(hg).connect(out);
        lfo(0.053, 0.07 * (a.gust ?? 1), hg.gain);
        break;
      }
      case 'sea': {
        const period = a.period ?? 9;
        const low = filt('lowpass', 520, 0.5);
        const lg = ctx.createGain();
        lg.gain.value = 0.55;
        noise(true).connect(low).connect(lg).connect(out);
        lfo(1 / period, 0.3, lg.gain);
        const hiss = filt('highpass', 2400, 0.5);
        const hg = ctx.createGain();
        hg.gain.value = 0.05;
        noise(false).connect(hiss).connect(hg).connect(out);
        lfo(1 / period, 0.04, hg.gain);
        lfo(1 / (period * 2.7), 0.12, lg.gain);
        break;
      }
      case 'fire': {
        const roar = filt('lowpass', 260, 0.6);
        const rg = ctx.createGain();
        rg.gain.value = 0.5;
        noise(true).connect(roar).connect(rg).connect(out);
        lfo(0.31, 0.12, rg.gain);
        every(1 / (a.rate ?? 7), (when) => {
          const pop = r() < 0.08;
          burst(when, pop ? 0.05 : 0.012 + r() * 0.02, pop ? 0.7 : 0.12 + r() * 0.3, 'bandpass', pop ? 700 + r() * 500 : 1800 + r() * 4200, 1.5 + r() * 3, (r() - 0.5) * 0.5);
        });
        break;
      }
      case 'rain': {
        const hp = filt('highpass', 900, 0.5);
        const lp = filt('lowpass', 7200, 0.5);
        const g = ctx.createGain();
        g.gain.value = 0.32;
        noise(false).connect(hp).connect(lp).connect(g).connect(out);
        lfo(0.09, 0.07, g.gain);
        const low = filt('lowpass', 380, 0.5);
        const lg = ctx.createGain();
        lg.gain.value = 0.4;
        noise(true).connect(low).connect(lg).connect(out);
        every(0.07, (when) => burst(when, 0.01, 0.05 + r() * 0.14, 'bandpass', 2500 + r() * 5000, 4, r() * 2 - 1));
        break;
      }
      case 'insects': {
        const base = a.pitch ?? 4300;
        const voices = [
          { f: base, pan: -0.6, gap: 1.5 },
          { f: base * 1.09, pan: 0.5, gap: 2.3 },
          { f: base * 0.84, pan: 0.1, gap: 3.4 },
        ];
        for (const cv of voices) {
          every(cv.gap, (when) => {
            const pulses = 3 + Math.floor(r() * 3);
            for (let i = 0; i < pulses; i++) pip(when + i * 0.052, cv.f, cv.f * 0.985, 0.03, 0.22, cv.pan, 0.2);
          });
        }
        break;
      }
      case 'drips': {
        every(a.every ?? 2.6, (when) => {
          const f = 800 + r() * 1300;
          const pan = r() * 1.6 - 0.8;
          pip(when, f, f * 0.55, 0.07, 0.5, pan, 1.6);
          if (r() < 0.35) pip(when + 0.09 + r() * 0.08, f * 1.4, f * 0.8, 0.05, 0.25, pan, 1.6);
        });
        break;
      }
      case 'hum': {
        const f = a.freq ?? 55;
        const g = ctx.createGain();
        g.gain.value = 0.7;
        [[1, 1], [2, 0.42], [3, 0.16], [5, 0.05]].forEach(([mult, level]) => {
          const o = ctx.createOscillator();
          o.frequency.value = f * mult;
          const og = ctx.createGain();
          og.gain.value = level;
          o.connect(og).connect(g);
          o.start(t);
          stop.push(() => o.stop());
        });
        g.connect(out);
        lfo(0.37, 0.1, g.gain);
        break;
      }
      case 'idle': {
        const lp = filt('lowpass', 170, 0.8);
        const g = ctx.createGain();
        g.gain.value = 0.7;
        for (const [type, f, level] of [['sawtooth', 41, 0.6], ['square', 82.4, 0.22], ['sawtooth', 61.6, 0.18]] as [OscillatorType, number, number][]) {
          const o = ctx.createOscillator();
          o.type = type;
          o.frequency.value = f;
          const og = ctx.createGain();
          og.gain.value = level;
          o.connect(og).connect(lp);
          o.start(t);
          stop.push(() => o.stop());
        }
        lp.connect(g).connect(out);
        lfo(13.7, 0.22, g.gain);
        lfo(0.6, 0.06, g.gain);
        const rattle = filt('bandpass', 1400, 3);
        const rgn = ctx.createGain();
        rgn.gain.value = 0.02;
        noise(false).connect(rattle).connect(rgn).connect(out);
        lfo(13.7, 0.018, rgn.gain);
        break;
      }
      case 'room': {
        const low = filt('lowpass', 130, 0.5);
        const lg = ctx.createGain();
        lg.gain.value = 0.9;
        noise(true).connect(low).connect(lg).connect(out);
        lfo(0.05, 0.3, lg.gain);
        const pitch = a.pitch ?? 196;
        for (const [mult, rate] of [[1, 0.031], [1.5, 0.047], [2.02, 0.023]] as const) {
          const res = filt('bandpass', pitch * mult, 26);
          const g = ctx.createGain();
          g.gain.value = 0.5;
          noise(true).connect(res).connect(g).connect(out);
          lfo(rate, 0.45, g.gain);
          lfo(rate * 0.7, pitch * mult * 0.012, res.frequency);
        }
        break;
      }
      case 'trickle': {
        const bp = filt('bandpass', 1700, 2.4);
        const g = ctx.createGain();
        g.gain.value = 0.14;
        noise(false).connect(bp).connect(g).connect(out);
        lfo(7.3, 0.06, g.gain);
        lfo(11.9, 0.05, g.gain);
        lfo(0.21, 500, bp.frequency);
        every(0.11, (when) => {
          const f = 700 + r() * 1900;
          pip(when, f, f * (1.1 + r() * 0.5), 0.022, 0.1 + r() * 0.12, r() - 0.5, 0.4);
        });
        break;
      }
    }
    v.stoppers.push(() => {
      stop.forEach((f) => {
        try {
          f();
        } catch {
          /* already stopped */
        }
      });
      out.disconnect();
    });
  }

  /* ---- effects ---- */

  /** A single pitched blip. */
  tone(o: ToneOptions) {
    const ctx = this.ctx;
    if (!ctx || !this.running) return;
    const t = ctx.currentTime + (o.at ?? 0) + 0.005;
    const [f0, f1] = Array.isArray(o.f) ? o.f : [o.f, o.f];
    const osc = ctx.createOscillator();
    osc.type = o.type ?? 'triangle';
    osc.frequency.setValueAtTime(f0, t);
    if (f1 !== f0) osc.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + o.dur);
    if (o.vib) {
      const l = ctx.createOscillator();
      l.frequency.value = o.vib[0];
      const lg = ctx.createGain();
      lg.gain.value = o.vib[1];
      l.connect(lg).connect(osc.detune);
      l.start(t);
      l.stop(t + o.dur * 2 + 0.1);
    }
    const g = ctx.createGain();
    const a = o.attack ?? 0.004;
    const level = o.gain ?? 0.12;
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(level, t + a);
    g.gain.setTargetAtTime(0, t + Math.max(a, o.dur * 0.35), o.dur * 0.28);
    let node: AudioNode = osc.connect(g);
    if (o.lp) {
      const f = ctx.createBiquadFilter();
      f.type = 'lowpass';
      f.frequency.value = o.lp;
      node = node.connect(f);
    }
    this.route(node, o.pan, o.send);
    osc.start(t);
    osc.stop(t + o.dur * 2.4 + 0.1);
  }

  /** A puff, hiss, thump or whoosh of filtered noise. */
  noise(o: NoiseOptions) {
    const ctx = this.ctx;
    if (!ctx || !this.running) return;
    const t = ctx.currentTime + (o.at ?? 0) + 0.005;
    const s = ctx.createBufferSource();
    s.buffer = this.white;
    s.loop = true;
    const b = ctx.createBiquadFilter();
    b.type = o.type ?? 'bandpass';
    const [f0, f1] = Array.isArray(o.f) ? o.f : [o.f ?? 1000, o.f ?? 1000];
    b.frequency.setValueAtTime(f0, t);
    if (f1 !== f0) b.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + o.dur);
    b.Q.value = o.q ?? 1;
    const g = ctx.createGain();
    const a = o.attack ?? 0.005;
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(o.gain ?? 0.2, t + a);
    g.gain.setTargetAtTime(0, t + Math.max(a, o.dur * 0.4), o.dur * 0.25);
    this.route(s.connect(b).connect(g), o.pan, o.send);
    s.start(t, this.r() * 2.5);
    s.stop(t + o.dur * 2.2 + 0.1);
  }

  /** A glassy struck note, like the music's own bell. `semi` is semitones above the world's root. */
  chime(semi: number, o: { gain?: number; at?: number; decay?: number; octave?: number } = {}) {
    const ctx = this.ctx;
    if (!ctx || !this.running) return;
    const b = this.spec?.bell ?? {};
    const dest = ctx.createGain();
    dest.connect(this.sfx);
    const s = ctx.createGain();
    s.gain.value = 0.9;
    dest.connect(s).connect(this.reverbIn);
    this.bell(dest, ctx.currentTime + (o.at ?? 0) + 0.005, this.hz(semi, o.octave ?? 1), o.gain ?? 0.14, o.decay ?? 2.6, b.ratio ?? 3.5, b.index ?? 1.4);
  }

  private route(node: AudioNode, pan = 0, send = 0.15) {
    const ctx = this.ctx as Ctx;
    if (pan && ctx.createStereoPanner) {
      const p = ctx.createStereoPanner();
      p.pan.value = Math.max(-1, Math.min(1, pan));
      node = node.connect(p);
    }
    node.connect(this.sfx);
    if (send > 0) {
      const g = ctx.createGain();
      g.gain.value = send;
      node.connect(g).connect(this.reverbIn);
    }
  }

  /** One little stepped pulse, in tune with whichever place we are in. */
  private chip(notes: number[], at: number, step: number, level: number, cutoff = 2450) {
    const ctx = this.ctx;
    if (!ctx || !this.running) return;
    const t = ctx.currentTime + 0.005 + at;
    const o = ctx.createOscillator();
    o.type = 'square';
    o.detune.setValueAtTime(64, t);
    o.detune.setTargetAtTime(0, t, 0.004);
    const lp = ctx.createBiquadFilter();
    lp.frequency.setValueAtTime(cutoff, t);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0, t);
    notes.forEach((note, i) => {
      const when = t + i * step;
      o.frequency.setValueAtTime(this.hz(note, 1), when);
      g.gain.linearRampToValueAtTime(level * 0.83 ** i, when + 0.002);
      g.gain.linearRampToValueAtTime(level * 0.28, when + step);
    });
    const end = t + step * notes.length;
    g.gain.setTargetAtTime(0, end, 0.015);
    lp.frequency.exponentialRampToValueAtTime(cutoff * 0.42, end + 0.025);
    this.route(o.connect(lp).connect(g), 0, 0.13);
    o.start(t);
    o.stop(end + 0.12);
  }

  /** The snap of a catch and the heavier part behind it. */
  private click(pitch: number, level: number, at = 0) {
    this.noise({ f: [pitch * 11, pitch * 4], dur: 0.013, attack: 0.001, gain: 0.12 * level, at, send: 0.04 });
    this.tone({ f: [pitch, pitch * 0.51], dur: 0.034, attack: 0.001, gain: 0.095 * level, at: at + 0.002, send: 0.07 });
  }

  /** Pluck a short loop of noise. Each trip down the line softens its edges. */
  private twang(rate: number, bend: number, gain: number, pan: number, after: number) {
    const ctx = this.ctx;
    if (!ctx) return;
    if (!this.wire) {
      const wire = this.wire = ctx.createBuffer(1, 12000, 24000);
      const d = wire.getChannelData(0);
      const r = rng(237);
      const period = 96;
      for (let i = 0; i < period; i++) d[i] = 0.5 * Math.sin(i * 2 * Math.PI / period) + r() - 0.5;
      for (let i = period; i < d.length; i++) d[i] = 0.484 * (d[i - period] + d[i - period + 1]);
    }
    const t = ctx.currentTime + after + 0.005;
    const s = ctx.createBufferSource();
    s.buffer = this.wire;
    s.playbackRate.setValueAtTime(rate, t);
    s.playbackRate.exponentialRampToValueAtTime(rate * bend, t + 0.081);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(gain, t + 0.002);
    g.gain.setTargetAtTime(0, t + 0.048, 0.086);
    this.route(s.connect(g), pan, 0.19);
    s.start(t);
  }

  /** Air, a spring and the different things that can happen to a length of line. */
  motion(event: MotionSound, strength = 0.75) {
    if (!this.running) return;
    // A dash or a pull also takes the feet off the ground, but isn't a jump.
    if (event === 'jump' && this.now - this.lifted < 0.07) return;
    if (event === 'dash' || event === 'catch' || event === 'spring') this.lifted = this.now;
    const k = clamp(strength);
    const g = 0.48 + 0.39 * k;
    const r = 0.93 + this.r() * 0.14;
    switch (event) {
      case 'cast':
        this.click(360 * r, 1.15 * g);
        this.tone({ f: [155, 54], dur: 0.081, gain: 0.14 * g, type: 'sine' });
        this.noise({ f: [740, 4400 * r], dur: 0.10, gain: 0.18 * g, attack: 0.006, pan: 0.24, send: 0.18 });
        // Teeth of the spool, closer and closer together.
        for (const at of [0.021, 0.048, 0.067, 0.078]) {
          this.noise({ f: 1100 + 15000 * at, dur: 0.01, attack: 0.001, gain: 0.21 * g, q: 2.7, pan: 0.36 - 5 * at, at, send: 0 });
        }
        break;
      case 'catch':
        this.click(475 * r, 1.13 * g);
        this.tone({ f: [205, 54], dur: 0.105, gain: 0.17 * g, lp: 720 });
        this.noise({ f: [2240, 430], dur: 0.081, gain: 0.18 * g, q: 0.68 });
        this.twang(1.65 - k * 0.76, 1.22, 0.14 * g, -0.28, 0.014 + 0.018 * k);
        this.chip([7, 19], 0.033, 0.026, 0.042 * g);
        break;
      case 'release':
        this.click(410 * r, 0.7 * g);
        this.twang((0.91 + 0.98 * k) * r, 0.57, 0.132 * g, -0.26, 0.008);
        this.noise({ f: [3950, 910], dur: 0.11, gain: 0.122 * g, pan: -0.21, attack: 0.013 });
        if (k > 0.4) this.noise({ f: [850, 2330], dur: 0.084, gain: 0.13 * k, pan: 0.57, attack: 0.016, at: 0.023 });
        break;
      case 'miss':
        this.noise({ f: [2700, 580], dur: 0.118, gain: 0.102 * g, q: 1.7, pan: -0.27 });
        this.chip([5, 0, -5], 0.018, 0.025, 0.031 * g, 1280);
        this.click(238 * r, 0.72 * g, 0.106);
        break;
      case 'dash':
        // A pressure front, then the air going by each ear a little apart.
        this.noise({ f: [2700, 960], dur: 0.024, gain: 0.216 * g, attack: 0.001, q: 0.76 });
        this.tone({ f: [185 * r, 42], dur: 0.132, type: 'sine', gain: 0.21 * g, attack: 0.002 });
        this.noise({ f: [1150, 140], type: 'lowpass', dur: 0.178, gain: 0.29 * g, q: 0.62 });
        for (const pan of [-0.64, 0.64]) {
          this.noise({ f: [2700 + 460 * pan, 350], dur: 0.20 + pan * 0.032, attack: 0.026, gain: 0.16 * g, q: 0.72, at: 0.019 + pan * 0.02, pan, send: 0.23 });
        }
        this.noise({ f: [360, 1220], dur: 0.139, gain: 0.096 * g, attack: 0.043, at: 0.097, send: 0.28 });
        this.chip([12, 7, 0, -12], 0.022, 0.015, 0.028 * g, 1290);
        break;
      case 'spring':
        this.click(206 * r, 1.1 * g);
        this.tone({ f: [67, 229 + 131 * k], dur: 0.119, gain: 0.151 * g, vib: [31, 64] });
        this.twang(0.73, 1.75 + 0.45 * k, 0.158 * g, 0.33, 0.019);
        this.noise({ f: [520, 3100], dur: 0.164, gain: 0.179 * g, q: 0.8, attack: 0.016, pan: -0.36 });
        this.chip(k > 0.8 ? [0, 7, 14, 19] : [0, 7, 12], 0.073, 0.032, 0.048 * g);
        break;
      case 'jump':
        // The sole unbends. No jingle on every hop.
        this.tone({ f: [82 * r, 184 * r], dur: 0.062, gain: 0.093 * g, lp: 520 });
        this.noise({ f: [400, 1760 * r], dur: 0.108, gain: 0.181 * g, q: 0.54, attack: 0.014, send: 0.08 });
        if (k > 0.5) this.noise({ f: [2340, 910], dur: 0.048, gain: 0.087 * g, pan: 0.29, at: 0.027, send: 0.1 });
        break;
    }
  }

  /** The interface's own small sounds. */
  ui(name: UiSound) {
    if (!this.running) return;
    const since = this.now - this.lastUi;
    // One touch can switch both sound and the radio on.
    if (name === 'hover' && since < 0.065) return;
    if (since < 0.035 && (name === this.lastButton || (name === 'pick' && this.lastButton === 'on'))) return;
    this.lastButton = name;
    this.lastUi = this.now;
    if (name === 'hover') {
      this.click(490 + this.r() * 55, 0.36);
      this.chip([12], 0.003, 0.019, 0.018);
      return;
    }
    switch (name) {
      case 'pick':
        this.click(292, 0.92);
        this.chip([7, 12, 19], 0.011, 0.026, 0.057);
        break;
      case 'open':
        this.click(227, 0.83);
        this.noise({ f: [720, 3100], dur: 0.067, gain: 0.078, send: 0.03 });
        this.chip([0, 7, 14], 0.014, 0.041, 0.052);
        break;
      case 'close':
        this.click(328, 0.65);
        this.chip([12, 7, 0], 0.004, 0.032, 0.044, 1800);
        this.click(183, 0.54, 0.059);
        break;
      case 'on':
        this.click(203, 1, 0.032);
        this.noise({ dur: 0.12, gain: 0.07, f: [900, 4200], q: 2 });
        this.chip([0, 7, 12, 14], 0.066, 0.048, 0.07);
        this.chime(14, { at: 0.22, gain: 0.058, decay: 1.2 });
        break;
      case 'off':
        this.chip([14, 7, 0], 0, 0.041, 0.052, 1800);
        this.click(182, 0.79, 0.088);
        break;
      case 'deny':
        this.click(130, 0.83);
        this.chip([-5, -6], 0.01, 0.063, 0.051, 790);
        this.click(135, 0.48, 0.073);
        break;
      case 'found':
        this.click(386, 0.91);
        this.chip([0, 7, 14, 19], 0.014, 0.04, 0.061);
        [7, 14, 19, 24].forEach((s, i) => this.chime(s, { at: 0.1 + i * 0.11, gain: 0.1, decay: 3.2 }));
        break;
      case 'travel':
        this.noise({ dur: 1.3, gain: 0.16, f: [220, 3600], q: 1.4, attack: 0.5, send: 0.6 });
        this.tone({ f: [this.hz(0, 0), this.hz(-12, 0)], dur: 1.2, type: 'sine', gain: 0.12, attack: 0.3, send: 0.6 });
        break;
      case 'arrive':
        this.noise({ dur: 0.9, gain: 0.1, f: [3200, 300], q: 1.2, attack: 0.05, send: 0.6 });
        [0, 7, 14].forEach((s, i) => this.chime(s, { at: 0.25 + i * 0.16, gain: 0.1 }));
        break;
    }
  }

  /* ---- for checking the sound without speakers ---- */

  /** Render `seconds` of a spec into a buffer (used by the test page only). */
  static async render(spec: AudioSpec, seconds: number, sampleRate = 32000, o: { inside?: boolean; bed?: boolean; play?: (a: AudioEngine) => void } = {}): Promise<AudioBuffer> {
    const ctx = new OfflineAudioContext(2, Math.floor(seconds * sampleRate), sampleRate);
    const a = new AudioEngine();
    a.enabled = true;
    a.offline = true;
    a.inside = !!o.inside;
    a.ctx = ctx;
    a.build(ctx);
    a.master.gain.value = 0.85;
    a.spec = spec;
    if (o.bed !== false) {
      a.startVoice(0, 3);
      a.scheduleUntil(seconds);
    }
    // effects to hear against it: give each an `at`, in seconds from the start
    o.play?.(a);
    a.radio?.scheduleUntil(seconds);
    return ctx.startRendering();
  }
}
