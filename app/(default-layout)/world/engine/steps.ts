// The sound of somebody on foot: steps that depend on what is underfoot, the
// thump of landing, the splash of going in. All of it is made from noise and
// short tones, like every other sound here.
import type { AudioEngine } from './audio';
import type { Walk } from './engine';
import type { Player } from './player';
import type { Surface } from './surface';

export class Steps {
  private wasSwim = false;
  private wasGround = true;
  private fall = 0;
  private stroke = 0;
  private wake = 0;
  private left = false;
  /** how fast they were going up at the last look */
  private vy = 0;

  /** Call every frame while somebody is on foot (not while they are driving). `on` is what they are
   *  stood on where that is not the level's to say: the boards of a boat, the wing of an aeroplane.
   *  `jump`: the jump key is down (a landing with it held is one bounce of many). */
  update(dt: number, pl: Player, walk: Walk, audio: AudioEngine, on?: Surface, jump = false) {
    const rose = pl.vy - this.vy;
    this.vy = pl.vy;
    if (!audio.running || pl.flying) {
      this.wasSwim = pl.swimming;
      this.wasGround = pl.onGround;
      return;
    }
    const speed = Math.hypot(pl.vx, pl.vz);
    const at = (): Surface => on ?? walk.surface?.(pl.x, pl.z, pl.y) ?? 'dirt';
    if (!pl.onGround && !pl.swimming) this.fall = Math.min(this.fall, pl.vy);

    // Wind across the ear on a fast swing. Leave the downward rush to Fall.
    this.wake -= dt;
    if (speed > 17 && !pl.swimming && pl.vy > -14 && this.wake <= 0) {
      const k = Math.min(1, (speed - 17) / 23);
      const yaw = pl.yaw * Math.PI / 180;
      const pan = (pl.vx * Math.cos(yaw) + pl.vz * Math.sin(yaw)) / speed;
      this.wake = jitter(0.36, 0.3);
      audio.noise({ f: [jitter(1060 + 640 * k), 380], dur: 0.31, gain: 0.093 * k, attack: 0.088, q: 0.5, pan: 0.65 * pan, send: 0.04 });
    }

    if (pl.swimming) {
      if (!this.wasSwim) splash(audio, Math.min(1, 0.3 + Math.abs(this.fall) * 0.06));
      this.stroke -= dt * (0.5 + speed * 0.35);
      if (speed > 0.6 && this.stroke <= 0) {
        this.stroke = 0.62;
        this.left = !this.left;
        audio.noise({ dur: 0.28, gain: 0.1, type: 'bandpass', f: [900, 420], q: 0.8, attack: 0.06, pan: this.left ? -0.25 : 0.25, send: 0.2 });
      }
      this.fall = 0;
    } else {
      // Coming down is heard every time. Somebody with the jump key held lands and is off the ground
      // again inside one frame, so their feet are never found on it: this goes by the landing itself
      // (Player.landed), not by where they are now. A bounce like that is a touch lighter than a
      // landing that stays landed.
      const hop = pl.landed > 0 && (!pl.onGround || jump);
      // (and one that came down too gently to count as a landing, and is going up again all the same)
      const skip = jump && !pl.landed && !pl.onGround && !this.wasGround && rose > 5 && pl.vy > 3;
      if (pl.landed > 0) {
        land(audio, at(), Math.min(1, pl.landed / 16), hop);
        // (a jump lands at about nine metres a second; from the top of a house, sixteen)
        if (pl.landed > 15) crash(audio, at(), Math.min(1, (pl.landed - 15) / 24));
      } else if (skip) step(audio, at(), 0.8);
      if (pl.landed > 0) this.fall = 0;
      if (pl.onGround) {
        if (pl.landed > 0) {
          // (said already)
        } else if (this.wasSwim) audio.noise({ dur: 0.3, gain: 0.1, type: 'bandpass', f: [1400, 500], q: 0.7, attack: 0.03 });
        else if (pl.footfall) {
          this.left = !this.left;
          step(audio, at(), speed > 6 ? 1 : 0.62, this.left ? -0.16 : 0.16);
        }
        this.fall = 0;
      } else if ((this.wasGround || hop || skip) && pl.vy > 3) {
        audio.motion('jump', hop || skip ? 0.2 : 0.8);
      }
    }
    this.wasSwim = pl.swimming;
    this.wasGround = pl.onGround;
  }
}

const jitter = (v: number, by = 0.12) => v * (1 - by + Math.random() * 2 * by);

/** A heel, then the ground shifting under it. */
export function step(a: AudioEngine, s: Surface, k: number, pan = 0, at = 0) {
  const g = (0.55 + 0.45 * k) * (s === 'snow' || s === 'sand' ? 2.1 : 1.7);
  const heel = (hz: number, gain: number, dur = 0.058) =>
    a.tone({ f: [jitter(hz), hz * 0.59], dur, gain: gain * g, attack: 0.002, pan, at, send: 0.1 });
  const scuff = (hz: number, gain: number, dur: number, after: number, q = 0.9) =>
    a.noise({ f: [jitter(hz, 0.22), hz * 0.52], gain: gain * g, dur, attack: dur * 0.09, q, pan, at: at + after, send: 0.11 });
  const ring = (hz: number, gain: number, dur: number) =>
    a.tone({ f: jitter(hz, 0.045), dur, type: 'sine', gain: gain * g, pan, at, send: 0.33 });
  switch (s) {
    case 'snow':
      // The crust breaks, then the dry squeak of snow packing down.
      heel(101, 0.033);
      scuff(3650, 0.041, 0.028, 0, 1.6);
      scuff(1540, 0.087, 0.137, 0.013, 1.15);
      scuff(2260, 0.042, 0.049, jitter(0.083, 0.3), 2.65);
      break;
    case 'ice':
      heel(161, 0.043);
      scuff(4300, 0.038, 0.028, 0);
      ring(847, 0.014, 0.063);
      scuff(2150, 0.049, 0.084, 0.018, 3.9);
      break;
    case 'grass':
      heel(91, 0.037);
      scuff(2060, 0.071, 0.086, 0.008, 0.72);
      scuff(3900, 0.028, 0.046, jitter(0.047, 0.32));
      break;
    case 'sand':
      heel(93, 0.022);
      a.noise({ dur: 0.14, gain: 0.08 * g, type: 'lowpass', f: [jitter(1300), 500], q: 0.5, attack: 0.016, pan, at, send: 0.08 });
      scuff(2720, 0.041, 0.11, 0.028);
      break;
    case 'gravel':
      heel(119, 0.047);
      for (let i = 0; i < 3; i++) scuff(3300 - i * 560, 0.09 - i * 0.01, jitter(0.041, 0.4), i * 0.026 + Math.random() * 0.009, 1.6);
      break;
    case 'wood':
      // A board with air under it.
      heel(169, 0.069, 0.085);
      ring(363, 0.019, 0.094);
      scuff(1210, 0.081, 0.023, 0, 1.6);
      scuff(725, 0.051, 0.032, 0.036, 1.9);
      break;
    case 'metal':
      heel(136, 0.042);
      ring(417, 0.027, 0.135);
      ring(1064, 0.013, 0.075);
      scuff(3230, 0.065, 0.026, 0, 1.4);
      break;
    case 'water':
      heel(115, 0.029);
      scuff(1860, 0.078, 0.18, 0, 0.75);
      scuff(3150, 0.036, 0.087, 0.045);
      break;
    case 'rock':
    case 'road':
    case 'concrete':
      heel(s === 'road' ? 164 : 205, 0.057);
      scuff(s === 'rock' ? 2870 : 1950, 0.087, 0.022, 0, 1.2);
      scuff(s === 'concrete' ? 1010 : 1560, 0.056, 0.049, jitter(0.025, 0.32));
      break;
    default:
      heel(103, 0.054, 0.073);
      scuff(1070, 0.079, 0.075, 0.002);
      scuff(2690, 0.037, 0.044, jitter(0.026, 0.45));
  }
}

/** Coming down after a jump or a drop. `k` is how hard, 0..1. `light`: one bounce of a run of them,
 *  off again as soon as it is down: the same sound with a little less weight in it. */
export function land(a: AudioEngine, s: Surface, k: number, light = false) {
  const w = light ? 0.78 : 1;
  step(a, s, light ? 0.8 : 1, -0.13);
  step(a, s, light ? 0.56 : 0.86, 0.13, jitter(light ? 0.016 : 0.031, 0.3));
  a.tone({ f: [138 - k * 36, 47], dur: 0.096 + k * 0.08, gain: (0.077 + k * 0.091) * w, lp: 530, at: 0.007 });
  a.noise({ dur: (0.1 + k * 0.096) * w, gain: (0.089 + k * 0.116) * w, type: 'lowpass', f: [760 + k * 330, 280] });
}

/** Coming down from a long way up: the thump of a body arriving, the ground giving under it, whatever
 *  was lying on it flung about, and the air it knocked out coming back off the hills. `k` is how far, 0..1. */
export function crash(a: AudioEngine, s: Surface, k: number) {
  const g = 0.45 + 0.55 * k;
  // The feet have landed already. The weight follows a little later.
  a.tone({ f: [92, 31], dur: 0.27 + 0.19 * k, type: 'sine', gain: 0.184 * g, attack: 0.023, at: 0.048 });
  a.tone({ f: [203, 62], dur: 0.122, type: 'triangle', gain: 0.092 * g, lp: 530, at: 0.021 });
  // the ground giving
  a.noise({ dur: 0.28 + 0.22 * k, gain: 0.238 * g, at: 0.038, type: 'lowpass', f: [760, 100], q: 0.6 });
  // the crunch: grit and stones, or boards
  const pitch = s === 'wood' ? 900 : s === 'rock' || s === 'gravel' ? 2500 : s === 'sand' || s === 'snow' ? 1100 : 1700;
  const n = 5 + Math.round(4 * k);
  for (let i = 0; i < n; i++) {
    a.noise({ dur: 0.035 + Math.random() * 0.045, gain: (0.16 - i * 0.01) * g, type: 'bandpass', f: jitter(pitch, 0.4), q: 1.7, at: 0.01 + i * 0.012 + i * i * 0.003 + Math.random() * 0.012, pan: (Math.random() - 0.5) * 1.2, send: 0.3 });
  }
  a.noise({ dur: 0.55, gain: 0.06 * g, type: 'bandpass', f: [520, 190], q: 0.5, attack: 0.04, at: 0.06, send: 0.9 });
}

/** Going into water. `k` is how hard, 0..1. */
export function splash(a: AudioEngine, k: number) {
  a.noise({ dur: 0.5 + k * 0.4, gain: 0.1 + k * 0.14, type: 'bandpass', f: [2600, 500], q: 0.6, attack: 0.015, send: 0.35 });
  a.noise({ dur: 0.9, gain: 0.05 + k * 0.05, type: 'highpass', f: 3200, attack: 0.12, at: 0.08, send: 0.35 });
  a.tone({ f: [150, 55], dur: 0.21, gain: 0.07 + k * 0.08, lp: 380 });
  // Bubbles coming up around the listener, each a little smaller.
  for (let i = 0; i < 5; i++) {
    const f = jitter(245 + i * 94, 0.32);
    a.tone({ f: [f, f * 1.56], dur: 0.041, type: 'sine', gain: (0.014 + k * 0.018) * (1 - 0.13 * i), at: 0.16 + i * 0.084 + Math.random() * 0.074, pan: (Math.random() - 0.5) * 0.9 });
  }
}
