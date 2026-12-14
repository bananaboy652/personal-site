// The noise a vehicle makes, all of it made here: an engine whose pitch is
// its revs and whose tone is how hard it is working, tyres whose sound is the
// ground they are on, and the knocks, thumps and crunches of being driven
// badly. A Vehicle tells its Motor how things stand every frame (MotorState)
// and the Motor moves the sound to match.
//
// These are voices that go on sounding (oscillators and noise that are kept
// running and steered), not strings of separate blips. Nothing is built until
// there is something to hear and sound is on, and everything is let go again
// a moment after the thing falls silent.
import type { AudioEngine } from './audio';
import { play } from './foley';
import { clamp, rng, smooth } from './math';
import type { Surface } from './surface';

/** ('airframe' is an aeroplane on its wheels or skis: no engine of its own here, see planevoice.ts) */
export type MakeName = 'kei' | 'pickup' | 'buggy' | 'outboard' | 'skiff' | 'airframe';

/** What a vehicle tells its voice every frame. */
export interface MotorState {
  /** somebody is aboard: the engine is running */
  on: boolean;
  /** 0 at idle .. 1 at the red line */
  rpm: number;
  /** 0..1: how hard the engine is working */
  load: number;
  /** -1 reverse, 1 and up forward */
  gear: number;
  /** +1 or -1 on the frame it changes up or down, else 0 */
  shifted: number;
  /** metres a second over the ground, signed along its nose */
  speed: number;
  /** how much faster the driven wheels turn than the ground passes, m/s */
  spin: number;
  /** how near the tyres are to letting go sideways: 1 is the limit, more is a slide */
  slip: number;
  surface: Surface;
  airborne: boolean;
  /** how fast it came down, m/s, on the frame it lands (0 otherwise) */
  landed: number;
  /** how fast it ran into something, m/s, on the frame it does (0 otherwise) */
  knocked: number;
  /** the listener is sitting in it */
  inside: boolean;
  /** metres from the listener */
  far: number;
  /** rowed boats: where the oars are in their stroke, radians */
  stroke?: number;
}

/** An engine's voice. */
interface Voice {
  /** revs a minute at tick-over and at the red line */
  idle: number;
  red: number;
  /** firing strokes to a turn of the crank: this is the note */
  order: number;
  /** the wave the note is made of (a saw, unless it says otherwise: a rounder one has no buzz in it) */
  wave?: OscillatorType;
  /** a second voice under it: its pitch against the first, its wave, its level */
  sub: [number, OscillatorType, number];
  /** and a third over it: its pitch against the first, its level */
  over: [number, number];
  /** how bright: Hz at tick-over, more at the red line, more under load */
  lp: [number, number, number];
  /** what the pipe and the body ring at: Hz, dB, Q; and the rasp higher up, the same */
  body: [number, number, number];
  rasp: [number, number, number];
  /** nothing below this (Hz): a small engine has no bottom to it */
  hp: number;
  /** how hard it is driven into distortion: off the throttle, and more under load */
  drive: [number, number];
  /** hiss chopped at the firing rate (the putter): level, Hz at tick-over, more at the red line */
  hiss: [number, number, number];
  /** an uneven tick-over: how far the pitch wanders, how far the level, how many times a second */
  lope: [number, number, number];
  level: number;
  /** what its horn plays: Hz, Hz, seconds, wave */
  horn: [number, number, number, OscillatorType];
}

const VOICES: Record<MakeName, Voice | null> = {
  // The second oscillator runs at camshaft speed. Its wave holds a
  // complete firing pattern, three close beats or two banks of four.
  kei: { idle: 850, red: 6600, order: 1.5, wave: 'triangle', sub: [1 / 3, 'sine', 1.33], over: [2.022, 0.085], lp: [680, 2160, 1720], body: [311, 5.6, 1.32], rasp: [927, 3, 1.13], hp: 78, drive: [1.1, 2.42], hiss: [2.32, 712, 1630], lope: [0.029, 0.16, 1.9], level: 0.221, horn: [466, 587, 0.34, 'square'] },
  pickup: { idle: 650, red: 5200, order: 4, wave: 'triangle', sub: [1 / 8, 'sine', 1.78], over: [0.5, 0.38], lp: [472, 1390, 920], body: [137, 4.5, 0.89], rasp: [545, 4.2, 1.28], hp: 40, drive: [1.48, 2.83], hiss: [1.56, 462, 1251], lope: [0.045, 0.24, 1.15], level: 0.228, horn: [311, 392, 0.5, 'sawtooth'] },
  // one cylinder: every bang heard separately
  buggy: { idle: 1100, red: 7200, order: 0.5, wave: 'triangle', sub: [1, 'sine', 1.62], over: [2.01, 0.32], lp: [792, 1921, 1460], body: [214, 4.26, 0.9], rasp: [1250, 4, 1.35], hp: 57, drive: [1.44, 2.91], hiss: [1.8, 819, 1980], lope: [0.042, 0.21, 2.6], level: 0.219, horn: [880, 880, 0.2, 'square'] },
  // A small outboard on the transom, heard by whoever has the tiller: a soft, round putter with most
  // of it under water. (It was a rattle of square waves driven hard, with the rasp turned up: the
  // loudest and harshest thing in any of the worlds. Round waves, barely driven, behind a low filter.)
  outboard: { idle: 700, red: 5200, order: 2, wave: 'triangle', sub: [0.5, 'sine', 1.42], over: [2.024, 0.078], lp: [341, 501, 416], body: [209, 3.2, 1.54], rasp: [687, 1.9, 0.96], hp: 52, drive: [1.044, 1.27], hiss: [1.38, 368, 784], lope: [0.054, 0.199, 2.3], level: 0.334, horn: [233, 277, 0.6, 'triangle'] },
  // oars
  skiff: null,
  // (an aeroplane's engine and propeller are another voice altogether: here it is only wheels on the ground)
  airframe: null,
};

/** What a rolling tyre (or a hull) sounds like on each kind of ground: a low part [Hz, level], a
 *  middle band [Hz, Q, level], a top [Hz, level]; how much it comes in grains (0 a steady hum, 1 all
 *  crunch) and how many of them to the metre; how loud; and what a slide on it sounds like
 *  [Hz, Q, level]. */
interface Ground {
  low: [number, number];
  mid: [number, number, number];
  high: [number, number];
  grain: number;
  per: number;
  level: number;
  slide: [number, number, number];
}

const GROUND: Record<Surface, Ground> = {
  road: { low: [420, 0.9], mid: [1100, 0.7, 0.25], high: [4500, 0.04], grain: 0.1, per: 3, level: 0.5, slide: [1000, 9, 0.55] },
  concrete: { low: [500, 0.8], mid: [1400, 0.8, 0.35], high: [5000, 0.06], grain: 0.2, per: 0.5, level: 0.5, slide: [1150, 9, 0.5] },
  rock: { low: [450, 0.9], mid: [1600, 0.9, 0.5], high: [4500, 0.12], grain: 0.6, per: 4, level: 0.6, slide: [1500, 1.5, 0.5] },
  wood: { low: [240, 1.2], mid: [700, 1.5, 0.5], high: [3000, 0.03], grain: 0.8, per: 3.3, level: 0.75, slide: [900, 4, 0.4] },
  metal: { low: [300, 0.5], mid: [1350, 6, 0.9], high: [5200, 0.15], grain: 0.5, per: 2, level: 0.6, slide: [2100, 12, 0.45] },
  // (most of it is in the middle: with as much again above four thousand, a tyre on grit was a hi-hat)
  gravel: { low: [350, 0.7], mid: [1400, 0.7, 0.9], high: [4200, 0.07], grain: 0.85, per: 14, level: 0.65, slide: [1800, 0.8, 0.7] },
  dirt: { low: [320, 0.8], mid: [900, 0.7, 0.5], high: [3800, 0.08], grain: 0.5, per: 6, level: 0.6, slide: [1300, 0.8, 0.6] },
  grass: { low: [280, 0.5], mid: [2400, 0.6, 0.35], high: [5200, 0.2], grain: 0.35, per: 5, level: 0.45, slide: [2000, 0.7, 0.45] },
  sand: { low: [300, 0.7], mid: [1200, 0.5, 0.6], high: [4500, 0.1], grain: 0.3, per: 8, level: 0.55, slide: [1500, 0.6, 0.55] },
  snow: { low: [260, 0.5], mid: [1500, 1.1, 0.75], high: [5200, 0.12], grain: 0.75, per: 9, level: 0.75, slide: [1700, 0.9, 0.65] },
  ice: { low: [300, 0.25], mid: [2600, 2.5, 0.3], high: [6000, 0.3], grain: 0.2, per: 2, level: 0.4, slide: [3200, 3, 0.5] },
  // (water against a hull: a low wash with a broad, quiet middle and a little hiss on top, coming and
  // going in slow laps. Its middle was once the loudest part of it, and narrow: a boat sounded like
  // a detuned radio.)
  water: { low: [270, 1.0], mid: [600, 0.35, 0.28], high: [3000, 0.045], grain: 0.6, per: 0.3, level: 0.5, slide: [900, 0.5, 0.22] },
};

/** How loud a vehicle is against everything else (the music and the weather sit around 0.1). Measured
 *  as it comes out, flat out, a truck or a boat is now about as loud as the music it drives through;
 *  it was three times that (0.47), which is what "my ears" was about. */
const LEVEL = 0.14;

type Ctx = BaseAudioContext;

// A pulse out of each exhaust port, a smaller inverted reflection
// from the collector. The strength and delay are slightly different
// down each runner. Stronger variations on the pickup's near bank.
// Sum partials once. Web Audio band-limits them as the engine revs.
function exhaust(ctx: Ctx, make: MakeName) {
  const single = make === 'buggy', small = make === 'kei', twin = make === 'outboard';
  const pulse = single ? [1] : twin ? [1, 0.776] : small ? [1, 0.79, 0.89] : [1, 0.64, 0.96, 0.49, 0.57, 0.91, 0.61, 0.99];
  const delay = single ? [0] : twin ? [0, -0.04] : small ? [0, 0.027, -0.046] : [0, -0.069, 0.06, 0.03, -0.024, -0.055, 0.064, -0.015];
  const r = new Float32Array(129), q = new Float32Array(129);
  for (let i = 1; i < r.length; i++) {
    const order = i / pulse.length;
    // A single short pipe with a much wider gap between firings.
    const k = 1 / (1 + (single ? 0.016 : twin ? 0.163 : 0.076) * order * order);
    const a = order * 2 * Math.PI;
    for (let j = 0; j < pulse.length; j++) {
      const p = (j + delay[j]) * a;
      const back = p + a * ((single ? 0.133 : 0.26) + delay[j]);
      r[i] += pulse[j] * k * (Math.cos(p) - Math.cos(back) * 0.41);
      q[i] += pulse[j] * k * (Math.sin(p) - Math.sin(back) * 0.41);
    }
  }
  return ctx.createPeriodicWave(r, q);
}

interface Nodes {
  ctx: Ctx;
  white: AudioBuffer;
  /** everything goes into `bus`, through the cab's walls, and out at a level set by distance */
  bus: GainNode;
  cab: BiquadFilterNode;
  out: GainNode;
  // the engine
  a: OscillatorNode | null;
  b: OscillatorNode | null;
  c: OscillatorNode | null;
  pre: GainNode | null;
  lp: BiquadFilterNode | null;
  hissBand: BiquadFilterNode | null;
  hissGain: GainNode | null;
  eng: GainNode | null;
  // tyres or hull
  low: BiquadFilterNode;
  lowG: GainNode;
  mid: BiquadFilterNode;
  midG: GainNode;
  high: BiquadFilterNode;
  highG: GainNode;
  grain: GainNode;
  grainDepth: GainNode;
  grainSrc: AudioBufferSourceNode;
  roll: GainNode;
  // a slide, wheels spinning free
  slideBand: BiquadFilterNode;
  slide: GainNode;
  whine: OscillatorNode;
  whineG: GainNode;
  stop: (() => void)[];
}

export class Motor {
  private n: Nodes | null = null;
  private quiet = 0;
  /** the engine: 0 stopped .. 1 running, and what is going on with it */
  private run = 0;
  private wasOn = false;
  private crank = 0;
  private flare = 0;
  private bog = 0;
  private clock = 0;
  private pop = 0;
  private beep = 0;
  private slap = 0;
  private lastStroke = 0;
  private r = rng(4242);

  constructor(private audio: AudioEngine, readonly make: MakeName) {}

  /** Every frame. `when` is the moment on the sound's own clock that this state belongs to (leave it
   *  out for "now"); it is there so that a drive can be written out ahead of time and rendered. */
  update(s: MotorState, dt: number, when?: number) {
    const g = this.audio.graph();
    const moving = Math.abs(s.speed) > 0.4 || s.spin > 0.5;
    const wanted = (s.on || moving || this.run > 0.02) && s.far < 140;
    if (!g) {
      this.drop();
      this.wasOn = s.on;
      this.run = s.on ? 1 : 0;
      return;
    }
    if (!wanted) {
      // nothing to hear: after a moment, let go of everything
      this.quiet += dt;
      if (this.quiet > 1.2) this.drop();
      this.wasOn = s.on;
      if (!this.n) return;
    } else this.quiet = 0;
    const t = (when ?? g.ctx.currentTime) + 0.01;
    const n = this.n ?? (this.n = this.build(g));
    const v = VOICES[this.make];
    this.clock += dt;
    const speed = Math.abs(s.speed);
    const ground = GROUND[s.surface] ?? GROUND.dirt;
    const boat = this.make === 'outboard' || this.make === 'skiff';

    // -- getting in and out: the door, the starter, the engine catching; the engine running down
    if (s.on !== this.wasOn) {
      this.wasOn = s.on;
      if (!boat) {
        if (this.make === 'kei' || this.make === 'pickup') {
          // First the lock, then the hollow steel of the door and
          // the small sound of the glass in its slides.
          play(this.audio, 'cab', 0.326, (m) => {
            m.noise(0, 2700, 2.8, 0.023, 0.29);
            m.ring(0, 1583, 0.008, 0.176);
            m.noise(0.041, 255, 0.86, 0.065, 0.92);
            m.ring(0.043, 82, 0.052, 0.74, 0.93);
            m.ring(0.046, 168, 0.036, 0.38);
            m.grit(0.069, 0.147, 13, 2460, 0.185);
            m.ring(0.089, 824, 0.018, 0.141);
          }, 0.151, s.on ? 0.41 : -0.33, 0.12, this.make === 'kei' ? 1.09 : 0.84);
        } else {
          this.burst(n, t, 'lowpass', 320, 180, 0.7, 0.09, 0.3);
          this.burst(n, t + 0.02, 'bandpass', 1900, 1900, 3, 0.03, 0.1);
        }
      }
      if (s.on && v && boat) {
        this.crank = 0.5;
        // The pawl, two pulls on the cord and the first two wet
        // exhaust beats as the flywheel comes up to speed.
        play(this.audio, 'transom', 0.813, m => {
          m.ring(0.006, 632, 0.022, 0.233);
          m.noise(0, 1983, 2.14, 0.036, 0.221);
          for (let i = 0; i < 2; i++) {
            const at = 0.06 + i * 0.204;
            m.noise(at, 499 + i * 236, 1.57, 0.14, 0.177, 0.414);
            m.grit(at, 0.108, 18, 1286, 0.116);
            m.ring(at + 0.096, 121, 0.065, 0.496, 0.683);
            m.ring(at + 0.13, 87, 0.035, 0.314, 0.313);
            m.noise(at + 0.146, 306, 0.749, 0.101, 0.215);
          }
          m.noise(0.47, 689, 1.34, 0.294, 0.082);
        }, 0.168, -0.074, 0.226);
      } else if (s.on && v) {
        this.crank = 0.5;
        // the starter: a few quick heaves
        for (let i = 0; i < 4; i++) {
          this.tone(n, t + 0.06 + i * 0.105, 78 + i * 7, 112 + i * 6, 0.085, 0.13, 'sawtooth', 620);
          this.burst(n, t + 0.06 + i * 0.105, 'bandpass', 1500, 1900, 2, 0.06, 0.035);
        }
      } else if (!s.on && v && !boat) this.burst(n, t + 0.45, 'bandpass', 3100, 2600, 9, 0.04, 0.05);     // and a tick as it cools
    }
    if (this.crank > 0) {
      this.crank -= dt;
      if (this.crank <= 0) this.flare = 1;              // it catches with a little rev
    } else this.run += ((s.on ? 1 : 0) - this.run) * (1 - Math.exp(-dt / (s.on ? 0.12 : 0.28)));
    this.flare *= Math.exp(-dt * 3.2);
    this.bog *= Math.exp(-dt * 5.5);

    // -- the engine
    if (v && n.a && n.b && n.c && n.pre && n.lp && n.hissBand && n.hissGain && n.eng) {
      const still = 1 - smooth(0.04, 0.3, s.rpm);       // ticking over
      const lope = (Math.sin(this.clock * 6.283 * v.lope[2]) * 0.6 + Math.sin(this.clock * 6.283 * v.lope[2] * 2.37 + 1) * 0.4) * still;
      const rpm = clamp(s.rpm + this.flare * 0.22, 0, 1.05);
      // (running down, the note falls away with it; bogged on landing, it sags)
      const revs = (v.idle + (v.red - v.idle) * rpm) * (0.4 + 0.6 * Math.min(1, this.run * 1.2)) * (1 - 0.2 * this.bog) * (1 + v.lope[0] * lope);
      const f = (revs / 60) * v.order;
      const load = clamp(s.load + this.bog * 0.6);
      n.a.frequency.setTargetAtTime(f, t, 0.03);
      n.b.frequency.setTargetAtTime(f * v.sub[0], t, 0.03);
      n.c.frequency.setTargetAtTime(f * v.over[0], t, 0.03);
      n.pre.gain.setTargetAtTime(v.drive[0] + v.drive[1] * load, t, 0.05);
      n.lp.frequency.setTargetAtTime((v.lp[0] + v.lp[1] * rpm + v.lp[2] * load) * (1 - 0.35 * this.bog), t, 0.05);
      n.hissBand.frequency.setTargetAtTime(v.hiss[1] + v.hiss[2] * rpm, t, 0.05);
      n.hissGain.gain.setTargetAtTime(v.hiss[0] * (0.5 + 0.5 * load), t, 0.05);
      // (ticking over, most of the note is too low to hear: what is left of it is brought up)
      const level = v.level * this.run * (0.5 + 0.5 * load) * (0.75 + 0.25 * rpm) * (1 + 1.5 * still) * (1 + v.lope[1] * lope) * (s.inside ? 1.25 : 1);
      n.eng.gain.setTargetAtTime(level, t, 0.04);

      // lifting off at speed, it pops and burbles down the pipe
      this.pop -= dt;
      if (!boat && s.on && s.load < 0.08 && s.rpm > 0.38 && this.pop <= 0) {
        this.pop = 0.05 + this.r() * 0.26;
        const k = 0.5 + this.r() * 0.5;
        this.burst(n, t, 'lowpass', 500 + this.r() * 700, 300, 0.8, 0.035, 0.11 * k * smooth(0.38, 0.7, s.rpm));
        this.tone(n, t, 120, 70, 0.04, 0.05 * k, 'triangle');
      }
      // a change of gear: the clunk of it (the revs falling is the engine's own doing)
      if (s.shifted && !boat) {
        this.tone(n, t, 160, 85, 0.05, 0.1, 'triangle');
        this.burst(n, t + 0.01, 'bandpass', 2300, 2300, 4, 0.02, 0.07);
      }
      // a small truck going backwards says so
      if (this.make === 'kei' && s.on && s.gear < 0 && (speed > 0.3 || s.load > 0.1)) {
        this.beep -= dt;
        if (this.beep <= 0) {
          this.beep = 0.62;
          this.tone(n, t, 1245, 1245, 0.16, 0.035, 'square', 2600);
        }
      } else this.beep = 0.15;
    }

    // -- rowing: the creak of the pull and the oars going in
    if (this.make === 'skiff' && s.stroke !== undefined) {
      const ph = Math.sin(s.stroke), was = Math.sin(this.lastStroke);
      if (s.load > 0.05 && was <= 0.2 && ph > 0.2) {
        this.burst(n, t, 'bandpass', 520, 640, 2.5, 0.22, 0.14, 0.03);
        this.burst(n, t + 0.05, 'lowpass', 700, 380, 0.7, 0.3, 0.4, 0.04);
        this.burst(n, t + 0.08, 'bandpass', 1700, 1200, 0.6, 0.3, 0.08, 0.06);
      }
      this.lastStroke = s.stroke;
    }

    // -- tyres on the ground (or a hull through the water)
    const going = Math.pow(Math.min(1, speed / 22), 0.7);
    const sliding = clamp((s.slip - 0.85) / 1.3) * smooth(1.5, 6, speed + s.spin) + clamp(s.spin / 7) * 0.8;
    n.low.frequency.setTargetAtTime(ground.low[0], t, 0.08);
    n.lowG.gain.setTargetAtTime(ground.low[1], t, 0.08);
    n.mid.frequency.setTargetAtTime(ground.mid[0], t, 0.08);
    n.mid.Q.setTargetAtTime(ground.mid[1], t, 0.08);
    n.midG.gain.setTargetAtTime(ground.mid[2], t, 0.08);
    n.high.frequency.setTargetAtTime(ground.high[0], t, 0.08);
    n.highG.gain.setTargetAtTime(ground.high[1], t, 0.08);
    // Grains are heard one by one only while they come slowly. (The pattern holds eight of them a second
    // at its own speed.) It was once played up to six times as fast: on a gritted road that was
    // forty-eight sharp ticks a second from walking pace upward, round and round the same sixteen, and
    // what that sounds like is a tin of nails, or tappets. So it is never played faster than twice its
    // speed, and the faster the ground is passing, the more the grains run together into one steady rush.
    const grains = (ground.per * Math.max(speed, s.spin)) / 8;
    const grain = ground.grain * (1 - 0.8 * smooth(1.2, 5, grains));
    n.grain.gain.setTargetAtTime(1 - grain * 0.85, t, 0.08);
    n.grainDepth.gain.setTargetAtTime(grain * 1.9, t, 0.08);
    n.grainSrc.playbackRate.setTargetAtTime(clamp(grains, 0.12, 2), t, 0.1);
    // (run together, they are no louder than they were apart)
    const even = (1 - 0.375 * ground.grain) / (1 - 0.375 * grain);
    n.roll.gain.setTargetAtTime(s.airborne ? 0 : ground.level * (boat ? Math.pow(Math.min(1, speed / 9), 0.8) * 1.5 : going) * (1 + sliding * 0.8) * 0.9 * even, t, s.airborne ? 0.03 : 0.07);
    // a slide: a squeal on a hard road, a scrub on a loose one. And wheels in the air, spinning up with nothing to grip
    const wheel = speed + s.spin;
    if (s.airborne && !boat) {
      n.slideBand.frequency.setTargetAtTime(900 + wheel * 150, t, 0.06);
      n.slideBand.Q.setTargetAtTime(5, t, 0.05);
      n.slide.gain.setTargetAtTime(0.16 * clamp(wheel / 14), t, 0.05);
      n.whine.frequency.setTargetAtTime(260 + wheel * 62, t, 0.05);
      n.whineG.gain.setTargetAtTime(0.045 * clamp(wheel / 10) * this.run, t, 0.05);
    } else {
      n.slideBand.frequency.setTargetAtTime(ground.slide[0] * (1 + 0.25 * clamp(sliding)), t, 0.06);
      n.slideBand.Q.setTargetAtTime(ground.slide[1], t, 0.06);
      n.slide.gain.setTargetAtTime(ground.slide[2] * clamp(sliding) * 0.5, t, 0.06);
      // going backwards the gears whine
      n.whine.frequency.setTargetAtTime(330 + speed * 95, t, 0.05);
      n.whineG.gain.setTargetAtTime(!boat && s.on && s.gear < 0 ? 0.03 * clamp(speed / 3) : 0, t, 0.08);
    }

    // -- coming down
    if (s.landed > 1.5 && boat) {
      // (a hull coming down off a wave: a soft thump and the water it throws)
      const k = Math.pow(clamp(s.landed / 13), 0.8);
      this.burst(n, t, 'lowpass', 220, 110, 0.7, 0.24, 0.5 * k, 0.012);
      this.burst(n, t + 0.03, 'bandpass', 1300, 700, 0.5, 0.4, 0.1 * k, 0.07);
    } else if (s.landed > 1.5) {
      const k = Math.pow(clamp(s.landed / 13), 0.8);
      const heavy = this.make === 'pickup' ? 0.82 : this.make === 'buggy' ? 1.25 : 1;
      this.tone(n, t, 88 * heavy, 40 * heavy, 0.24, 0.5 * k, 'sine');                          // the body
      this.burst(n, t, 'lowpass', 240, 120, 0.7, 0.2, 0.55 * k);
      this.burst(n, t + 0.04, 'bandpass', 2400, 2000, 6, 0.05, 0.1 * k);                          // the springs
      this.burst(n, t + 0.15, 'bandpass', 2100, 1700, 6, 0.06, 0.07 * k);
      this.tone(n, t + 0.02, 540, 470, 0.07, 0.08 * k, 'triangle');
      // and the tyres: a crunch on anything loose, a chirp on a hard road
      if (ground.grain > 0.4) this.burst(n, t + 0.01, 'bandpass', ground.mid[0], ground.mid[0] * 0.7, 0.7, 0.24, 0.5 * k);
      else this.burst(n, t + 0.01, 'bandpass', 1500, 950, 8, 0.11, 0.22 * k);
      if (s.landed > 4) this.bog = 1;
    }

    // -- running into things
    if (s.knocked > 0.7) {
      const k = Math.pow(clamp(s.knocked / 11), 0.8);
      if (boat) {
        // (wood on something: two dull thumps of noise, one inside the other)
        this.burst(n, t, 'lowpass', 190, 100, 0.7, 0.2, 0.5 * k, 0.008);
        this.burst(n, t, 'lowpass', 420, 200, 0.7, 0.18, 0.3 * k, 0.01);
      } else {
        this.burst(n, t, 'lowpass', 780, 220, 0.8, 0.17, 0.7 * k);
        this.tone(n, t, 190, 110, 0.13, 0.32 * k, 'triangle');
        for (let i = 0; i < 3; i++) this.burst(n, t + 0.03 + i * 0.045, 'bandpass', 2600 + i * 500, 2200, 3, 0.035, 0.12 * k * (1 - i * 0.25));
        if (k > 0.55) for (let i = 0; i < 4; i++) this.tone(n, t + 0.05 + this.r() * 0.2, 3000 + this.r() * 2600, 2800, 0.05, 0.03 * k, 'sine');
      }
    }

    // -- a hull at speed slaps the water
    if (boat && speed > 2.5) {
      this.slap -= dt;
      if (this.slap <= 0) {
        this.slap = 2.4 / speed + this.r() * 0.6;
        // (a lap against the bows: it swells and goes, with no edge to it and a breath of spray after)
        const k = clamp(speed / 10);
        this.burst(n, t, 'lowpass', 250, 150, 0.6, 0.26, 0.17 * k, 0.06);
        this.burst(n, t + 0.05, 'bandpass', 1400, 850, 0.45, 0.34, 0.035 * k, 0.09);
      }
    }

    // -- from where it is heard
    n.cab.frequency.setTargetAtTime(s.inside ? 1500 : 16000, t, 0.1);
    const near = 1 / (1 + Math.pow(Math.max(0, s.far - 9) / 16, 2));
    // (Told nothing for half a second, it has been forgotten: its world was left with the engine running.
    // It dies away by itself rather than hold its last note for ever. Each telling puts that off again.)
    n.out.gain.cancelScheduledValues(t);
    n.out.gain.setTargetAtTime(LEVEL * near, t, 0.1);
    n.out.gain.setTargetAtTime(0, t + 0.6, 0.15);
  }

  /** Sound the horn (each make has its own). */
  horn() {
    const g = this.audio.graph();
    const v = VOICES[this.make];
    if (!g) return;
    const n = this.n ?? (this.n = this.build(g));
    this.quiet = 0;
    const t = g.ctx.currentTime + 0.01;
    if (!v) {
      // a rowing boat has a bell
      this.tone(n, t, 1320, 1310, 0.5, 0.12, 'triangle');
      this.tone(n, t, 2650, 2640, 0.3, 0.05, 'sine');
      return;
    }
    const [f0, f1, dur, wave] = v.horn;
    this.tone(n, t, f0, f0, dur, 0.13, wave, 2400);
    if (f1 !== f0) this.tone(n, t, f1, f1, dur, 0.11, wave, 2400);
  }

  dispose() {
    this.drop();
  }

  /* ---- the works ---- */

  private drop() {
    const n = this.n;
    if (!n) return;
    this.n = null;
    for (const stop of n.stop) stop();
  }

  private build(g: { ctx: Ctx; out: AudioNode; send: AudioNode; white: AudioBuffer; pink: AudioBuffer }): Nodes {
    const ctx = g.ctx;
    const t = ctx.currentTime;
    const stop: (() => void)[] = [];
    const gain = (v: number) => {
      const x = ctx.createGain();
      x.gain.value = v;
      return x;
    };
    const filter = (type: BiquadFilterType, f: number, q = 0.7) => {
      const x = ctx.createBiquadFilter();
      x.type = type;
      x.frequency.value = f;
      x.Q.value = q;
      return x;
    };
    const osc = (type: OscillatorType, f: number, cents = 0) => {
      const x = ctx.createOscillator();
      x.type = type;
      x.frequency.value = f;
      x.detune.value = cents;
      x.start(t);
      stop.push(() => {
        try {
          x.stop();
        } catch {
          /* never started */
        }
        x.disconnect();
      });
      return x;
    };
    const loop = (buffer: AudioBuffer, at: number) => {
      const x = ctx.createBufferSource();
      x.buffer = buffer;
      x.loop = true;
      x.start(t, at);
      stop.push(() => {
        try {
          x.stop();
        } catch {
          /* never started */
        }
        x.disconnect();
      });
      return x;
    };

    const bus = gain(1);
    const cab = filter('lowpass', 16000, 0.5);
    const out = gain(0);
    bus.connect(cab).connect(out);
    out.connect(g.out);
    const send = gain(0.07);
    out.connect(send).connect(g.send);
    stop.push(() => {
      out.disconnect();
      send.disconnect();
    });

    // the engine: three oscillators locked to the firing rate, driven into a soft clip, then through
    // a low-pass that opens with revs and load and a fixed resonance (the pipe); and hiss chopped by
    // the firing pulse (the putter of the exhaust)
    const v = VOICES[this.make];
    let a: OscillatorNode | null = null, b: OscillatorNode | null = null, c: OscillatorNode | null = null;
    let pre: GainNode | null = null, lp: BiquadFilterNode | null = null, hissBand: BiquadFilterNode | null = null, hissGain: GainNode | null = null, eng: GainNode | null = null;
    if (v) {
      a = osc(v.wave ?? 'sawtooth', 30);
      const pipe = this.make === 'kei' || this.make === 'pickup' || this.make === 'buggy' || this.make === 'outboard';
      b = osc(v.sub[1], 30 * v.sub[0], pipe ? 0 : -6);
      if (pipe) b.setPeriodicWave(exhaust(ctx, this.make));
      c = osc(v.wave ?? 'sawtooth', 30 * v.over[0], 9);
      pre = gain(1.5);
      const ga = gain(pipe ? 0.157 : 0.5), gb = gain(0.5 * v.sub[2]), gc = gain(0.5 * v.over[1]);
      a.connect(ga).connect(pre);
      b.connect(gb).connect(pre);
      c.connect(gc).connect(pre);
      const shaper = ctx.createWaveShaper();
      const curve = new Float32Array(257);
      for (let i = 0; i < 257; i++) {
        const x = (i / 128 - 1) * 2.2;
        curve[i] = Math.tanh(x) * 0.9 + Math.tanh(x * 3 - 1.2) * 0.06;
      }
      shaper.curve = curve;
      lp = filter('lowpass', v.lp[0], 0.9);
      const body = filter('peaking', v.body[0], v.body[2]);
      body.gain.value = v.body[1];
      const rasp = filter('peaking', v.rasp[0], v.rasp[2]);
      rasp.gain.value = v.rasp[1];
      eng = gain(0);
      pre.connect(shaper).connect(filter('highpass', v.hp, 0.7)).connect(filter('highpass', v.hp, 0.7)).connect(lp).connect(body).connect(rasp).connect(eng);
      const hiss = loop(g.pink, this.r() * 2);
      hissBand = filter('bandpass', v.hiss[1], 0.9);
      if (pipe) {
        // A little unevenness in combustion. Keep the whole cycle
        // together, including the mechanical sound on top.
        const wobble = gain(125);
        hiss.connect(filter('lowpass', 36)).connect(wobble);
        for (const x of [a, b, c]) wobble.connect(x.detune);
      }
      const chop = gain(pipe ? 0.59 : 0.35);
      const depth = gain(0.65);
      (pipe ? b : a).connect(depth).connect(chop.gain);
      hissGain = gain(v.hiss[0] * 0.3);
      hiss.connect(hissBand).connect(chop).connect(hissGain).connect(eng);
      eng.connect(bus);
    }

    // tyres: one noise through three bands, in grains or steady as the ground has it
    const noise = loop(g.white, this.r() * 2);
    const low = filter('lowpass', 400, 0.6), mid = filter('bandpass', 1200, 0.8), high = filter('highpass', 4500, 0.6);
    const lowG = gain(0.5), midG = gain(0.3), highG = gain(0.05);
    const grain = gain(1);
    noise.connect(low).connect(lowG).connect(grain);
    noise.connect(mid).connect(midG).connect(grain);
    noise.connect(high).connect(highG).connect(grain);
    // the pattern of grains: sixteen of them in two seconds, each a quick rise and a slower fall.
    // (Under a hull they are laps of water, not grit: each swells slowly and is as slow to go, and
    // they run into one another.)
    const afloat = this.make === 'outboard' || this.make === 'skiff';
    const len = Math.floor(ctx.sampleRate * 2);
    const pattern = ctx.createBuffer(1, len, ctx.sampleRate);
    const d = pattern.getChannelData(0);
    const r = rng(77);
    const rise = ctx.sampleRate * (afloat ? 0.045 : 0.003);
    for (let k = 0; k < 16; k++) {
      const at = Math.floor(((k + r() * 0.7) / 16) * len);
      const size = 0.45 + r() * 0.55;
      const fall = ctx.sampleRate * (afloat ? 0.09 + r() * 0.08 : 0.02 + r() * 0.05);
      for (let i = 0; i < fall * 5 && at + i < len; i++) d[at + i] = Math.max(d[at + i], size * Math.exp(-i / fall) * Math.min(1, i / rise));
    }
    const grainSrc = loop(pattern, 0);
    const grainDepth = gain(0);
    grainSrc.connect(grainDepth).connect(grain.gain);
    const roll = gain(0);
    grain.connect(roll).connect(bus);
    const slideBand = filter('bandpass', 1000, 6);
    const slide = gain(0);
    noise.connect(slideBand).connect(slide).connect(bus);
    const whine = osc('triangle', 400);
    const whineG = gain(0);
    whine.connect(whineG).connect(bus);
    return { ctx, white: g.white, bus, cab, out, a, b, c, pre, lp, hissBand, hissGain, eng, low, lowG, mid, midG, high, highG, grain, grainDepth, grainSrc, roll, slideBand, slide, whine, whineG, stop };
  }

  /** A pitched knock or note, into this vehicle's own bus. */
  private tone(n: Nodes, t: number, f0: number, f1: number, dur: number, level: number, type: OscillatorType, lp = 0) {
    const ctx = n.ctx;
    const o = ctx.createOscillator();
    o.type = type;
    o.frequency.setValueAtTime(f0, t);
    if (f1 !== f0) o.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + dur);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(level, t + 0.004);
    g.gain.setTargetAtTime(0, t + Math.max(0.004, dur * 0.4), dur * 0.3);
    let node: AudioNode = o.connect(g);
    if (lp) {
      const f = ctx.createBiquadFilter();
      f.type = 'lowpass';
      f.frequency.value = lp;
      node = node.connect(f);
    }
    node.connect(n.bus);
    o.start(t);
    o.stop(t + dur * 2.6 + 0.1);
  }

  /** A puff, thump or crunch of filtered noise, into this vehicle's own bus. `attack`: how long it
   *  takes to come up, seconds (a few thousandths is a knock; a few hundredths has no edge at all). */
  private burst(n: Nodes, t: number, type: BiquadFilterType, f0: number, f1: number, q: number, dur: number, level: number, attack = 0.004) {
    const ctx = n.ctx;
    const s = ctx.createBufferSource();
    s.buffer = n.white;
    s.loop = true;
    const b = ctx.createBiquadFilter();
    b.type = type;
    b.frequency.setValueAtTime(f0, t);
    if (f1 !== f0) b.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + dur);
    b.Q.value = q;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(level, t + attack);
    g.gain.setTargetAtTime(0, t + Math.max(attack, dur * 0.4), dur * 0.28);
    s.connect(b).connect(g).connect(n.bus);
    s.start(t, this.r() * 2.5);
    s.stop(t + dur * 2.4 + 0.1);
  }
}
