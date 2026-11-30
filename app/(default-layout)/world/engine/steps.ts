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
      const skip = !pl.landed && !pl.onGround && !this.wasGround && rose > 5 && pl.vy > 3;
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
        // the feet leaving the ground
        audio.noise({ dur: 0.07, gain: 0.07, type: 'bandpass', f: 1500, q: 0.8 });
      }
    }
    this.wasSwim = pl.swimming;
    this.wasGround = pl.onGround;
  }
}

const jitter = (v: number, by = 0.12) => v * (1 - by + Math.random() * 2 * by);

/** One footfall. `k` is how hard it comes down, 0..1. */
export function step(a: AudioEngine, s: Surface, k: number, pan = 0) {
  // (measured against the worlds' music and weather: a walking step peaks a little over the bed)
  const g = (0.55 + 0.45 * k) * (s === 'snow' || s === 'sand' ? 2.1 : 1.7);
  const send = 0.12;
  switch (s) {
    case 'snow':
      // the squeak of dry snow packing down, then the crust giving
      a.noise({ dur: 0.13, gain: 0.085 * g, type: 'bandpass', f: [jitter(1500), jitter(720)], q: 1.3, attack: 0.012, pan, send });
      a.noise({ dur: 0.05, gain: 0.04 * g, type: 'bandpass', f: jitter(3400), q: 3.5, at: 0.02, pan, send });
      a.tone({ f: [90, 62], dur: 0.07, gain: 0.03 * g, pan });
      break;
    case 'ice':
      a.noise({ dur: 0.03, gain: 0.03 * g, type: 'bandpass', f: 4200, q: 1, pan, send });
      a.tone({ f: [jitter(980), 760], dur: 0.05, type: 'sine', gain: 0.022 * g, pan, send: 0.3 });
      break;
    case 'grass':
      a.noise({ dur: 0.1, gain: 0.07 * g, type: 'bandpass', f: [jitter(2100), jitter(1100)], q: 0.7, attack: 0.012, pan, send });
      a.tone({ f: [84, 58], dur: 0.07, gain: 0.04 * g, pan });
      break;
    case 'sand':
      a.noise({ dur: 0.14, gain: 0.075 * g, type: 'lowpass', f: [jitter(1300), 500], q: 0.5, attack: 0.02, pan, send });
      break;
    case 'gravel':
      // several small stones turning under the boot
      for (let i = 0; i < 3; i++) a.noise({ dur: 0.035, gain: 0.085 * g, type: 'bandpass', f: jitter(3000, 0.3), q: 1.8, at: i * 0.022 + Math.random() * 0.01, pan, send });
      a.tone({ f: [110, 70], dur: 0.06, gain: 0.035 * g, pan });
      break;
    case 'wood':
      // a board with air under it
      a.tone({ f: [jitter(168), 104], dur: 0.1, type: 'triangle', gain: 0.085 * g, pan, send: 0.2 });
      a.noise({ dur: 0.035, gain: 0.05 * g, type: 'bandpass', f: jitter(1100), q: 2, pan, send });
      break;
    case 'metal':
      a.tone({ f: jitter(430, 0.05), dur: 0.16, type: 'sine', gain: 0.04 * g, pan, send: 0.35 });
      a.tone({ f: jitter(1010, 0.05), dur: 0.09, type: 'sine', gain: 0.022 * g, pan, send: 0.35 });
      a.noise({ dur: 0.025, gain: 0.02 * g, type: 'bandpass', f: 3000, q: 1.2, pan, send });
      a.tone({ f: [120, 80], dur: 0.06, gain: 0.04 * g, pan });
      break;
    case 'water':
      a.noise({ dur: 0.2, gain: 0.08 * g, type: 'bandpass', f: [jitter(1700), 600], q: 0.8, attack: 0.02, pan, send: 0.2 });
      break;
    case 'rock':
    case 'road':
    case 'concrete':
      a.noise({ dur: 0.03, gain: 0.06 * g, type: 'bandpass', f: jitter(s === 'rock' ? 2200 : 1700), q: 1.2, pan, send });
      a.tone({ f: [jitter(190), 118], dur: 0.055, gain: 0.055 * g, pan });
      break;
    default:
      // earth
      a.noise({ dur: 0.07, gain: 0.06 * g, type: 'bandpass', f: [jitter(1000), 600], q: 0.8, attack: 0.008, pan, send });
      a.tone({ f: [96, 60], dur: 0.08, gain: 0.055 * g, pan });
  }
}

/** Coming down after a jump or a drop. `k` is how hard, 0..1. `light`: one bounce of a run of them,
 *  off again as soon as it is down: the same sound with a little less weight in it. */
export function land(a: AudioEngine, s: Surface, k: number, light = false) {
  const w = light ? 0.78 : 1;
  step(a, s, light ? 0.8 : 1, -0.1);
  step(a, s, light ? 0.8 : 1, 0.1);
  a.tone({ f: [120 - k * 30, 46], dur: 0.14 + k * 0.1, gain: (0.07 + k * 0.1) * w, lp: 420 });
  a.noise({ dur: (0.1 + k * 0.12) * w, gain: (0.05 + k * 0.1) * w, type: 'lowpass', f: 300 + k * 200 });
}

/** Coming down from a long way up: the thump of a body arriving, the ground giving under it, whatever
 *  was lying on it flung about, and the air it knocked out coming back off the hills. `k` is how far, 0..1. */
export function crash(a: AudioEngine, s: Surface, k: number) {
  // (measured: from as high as there is to fall from, it peaks a few decibels under full scale, and from
  // the top of a house about as far over an ordinary landing)
  const g = 0.45 + 0.55 * k;
  // the thump: felt as much as heard
  a.tone({ f: [96, 28], dur: 0.36 + 0.24 * k, type: 'sine', gain: 0.36 * g });
  a.tone({ f: [190, 44], dur: 0.14, type: 'triangle', gain: 0.18 * g, lp: 520 });
  // the ground giving
  a.noise({ dur: 0.32 + 0.3 * k, gain: 0.3 * g, type: 'lowpass', f: [760, 100], q: 0.6 });
  // the crunch: grit and stones, or boards
  const pitch = s === 'wood' ? 900 : s === 'rock' || s === 'gravel' ? 2500 : s === 'sand' || s === 'snow' ? 1100 : 1700;
  const n = 5 + Math.round(5 * k);
  for (let i = 0; i < n; i++) {
    a.noise({ dur: 0.035 + Math.random() * 0.045, gain: (0.16 - i * 0.01) * g, type: 'bandpass', f: jitter(pitch, 0.4), q: 1.7, at: 0.01 + i * 0.022 + Math.random() * 0.012, pan: (Math.random() - 0.5) * 0.7, send: 0.3 });
  }
  a.noise({ dur: 0.55, gain: 0.06 * g, type: 'bandpass', f: [520, 190], q: 0.5, attack: 0.04, at: 0.06, send: 0.9 });
}

/** Going into water. `k` is how hard, 0..1. */
export function splash(a: AudioEngine, k: number) {
  a.noise({ dur: 0.5 + k * 0.4, gain: 0.1 + k * 0.14, type: 'bandpass', f: [2600, 500], q: 0.6, attack: 0.015, send: 0.35 });
  a.noise({ dur: 0.9, gain: 0.05 + k * 0.05, type: 'highpass', f: 3200, attack: 0.12, at: 0.08, send: 0.35 });
  a.tone({ f: [150, 55], dur: 0.25, gain: 0.07 + k * 0.08, lp: 380 });
}
