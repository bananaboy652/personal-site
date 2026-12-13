// The sound of somebody on foot: steps that depend on what is underfoot, the
// thump of landing, the splash of going in. All of it is made from noise and
// short tones, like every other sound here.
import type { AudioEngine } from './audio';
import { type Foley, play } from './foley';
import type { Walk } from './engine';
import type { Player } from './player';
import type { Surface } from './surface';

export class Steps {
  private wasSwim = false;
  private wasGround = true;
  private fall = 0;
  private stroke = 0;
  private glide = 0;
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
    if (!pl.gliding) this.glide = 0;
    else if ((this.glide -= dt) <= 0) {
      this.glide = 0.097 + Math.random() * 0.054;
      const k = Math.min(speed / 23, 1);
      play(audio, 'edge', 0.362, m => {
        m.noise(0, 1746, 0.9, 0.36, 0.44, 0.44);
        m.noise(0, 6170, 0.72, 0.36, 0.26, 0.54);
        m.noise(0, 474, 1.79, 0.36, 0.64, 0.55);
        m.grit(0.05, 0.208, 27, 3820, 0.35, 0.011);
        m.ring(0.015, 978 + m.r() * 255, 0.081, 0.37, 0.19, 0.106);
      }, 0.028 + 0.067 * k, Math.random() * 0.45 - 0.225, 0.29, 0.81 + 0.34 * k);
    }
    if (!pl.onGround && !pl.swimming) this.fall = Math.min(this.fall, pl.vy);

    if (pl.swimming) {
      if (!this.wasSwim) {
        splash(audio, Math.min(1, 0.3 + Math.abs(this.fall) * 0.06));
        this.stroke = 0.49;
      }
      this.stroke -= dt * (0.5 + Math.min(speed, 4.4) * 0.35);
      if (speed > 0.6 && this.stroke <= 0) {
        this.stroke = jitter(0.873, 0.094);
        this.left = !this.left;
        play(audio, 'paddle', 0.623, m => {
          m.noise(0, 160, 0.961, 0.419, 0.448, 0.198);
          m.noise(0.032, 708, 0.744, 0.393, 0.136, 0.224);
          m.grit(0.09, 0.427, 74, 1627, 0.14, 0.023);
          for (let i = 0; i < 35; i++) {
            m.ring(0.032 + m.r() * 0.303, 324 + m.r() ** 2 * 1400, 0.014, 0.128, -0.601);
          }
        }, 0.084, this.left ? -0.367 : 0.367, 0.114, jitter(1, 0.107));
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
          step(audio, at(), speed > 6 ? 0.96 : this.left ? 0.395 : 0.47, this.left ? -0.23 : 0.23);
        }
        this.fall = 0;
      } else if ((this.wasGround || hop || skip) && pl.vy > 3) {
        // Fabric pulling taut, a sole peeling away and a two-cycle
        // chirrup at the top. The hop already has a landing sound.
        play(audio, 'take-off', 0.2, (m) => {
          m.noise(0, 430, 0.78, 0.094, 0.31);
          m.noise(0.021, 1460, 0.71, 0.11, 0.19, 0.43);
          m.grit(0, 0.059, 11, 2600, 0.14);
          m.ring(0.039, 398, 0.019, 0.24, -0.67);
          m.ring(0.062, 603, 0.012, 0.09, -0.35);
        }, hop ? 0.048 : 0.112, 0.09, 0.12, jitter(1, 0.04));
      }
    }
    this.wasSwim = pl.swimming;
    this.wasGround = pl.onGround;
  }
}

const jitter = (v: number, by = 0.12) => v * (1 - by + Math.random() * 2 * by);

// Each sole sounds twice, heel then ball of the foot. The version of
// each step that's printed to tape keeps its timing and little noises.
function boot(m: Foley, s: Surface) {
  const toe = 0.041 + 0.057 * m.r();
  const soft = s === 'snow' || s === 'sand' || s === 'grass';
  const hard = s === 'concrete' || s === 'rock' || s === 'road' || s === 'wood' || s === 'metal';
  m.noise(0, 126, 1.25, 0.157, soft ? 0.34 : 0.41);
  m.ring(0.001, 78 + m.r() * 11, 0.027, 0.39, 0.53, 0.002);
  m.noise(toe, 183, 0.85, 0.14, 0.27);
  if (hard) {
    m.noise(0, 1420 + 430 * m.r(), 0.9, 0.032, 0.3);
    m.noise(toe, 1050, 1.4, 0.055, 0.18);
    m.grit(toe, 0.046, 8, 2980, 0.107);
  }
  switch (s) {
    case 'grass':
      m.noise(0, 386 + m.r() * 187, 0.82, 0.161, 0.24, 0.16);
      m.noise(toe, 1610, 0.81, 0.186, 0.073, 0.23);
      m.grit(0.033, 0.152, 21, 2360, 0.084, 0.024);
      m.grit(toe, 0.154, 13, 980, 0.12, 0.023);
      if (m.r() > 0.28) m.noise(toe + 0.036, 1857 + 640 * m.r(), 1.6, 0.162, 0.053, 0.34);
      break;
    case 'snow':
      // A crust that fractures, then a softer squeak as the powder packs.
      m.grit(0.008, 0.121, 61, 2220, 0.17);
      m.grit(toe, 0.171, 43, 1170, 0.19, 0.023);
      m.noise(toe + 0.012, 1365, 2.8, 0.177, 0.11, 0.58);
      m.noise(0.025, 820 + m.r() * 357, 4.2, 0.179, 0.215, 0.39);
      m.noise(toe, 716, 2, 0.129, 0.15);
      break;
    case 'ice':
      m.noise(0, 3860, 1.24, 0.07, 0.18);
      m.grit(0, 0.058, 15, 3500, 0.13);
      m.ring(0.002, 1320 + m.r() * 220, 0.032, 0.13, -0.04);
      m.ring(0.011, 560, 0.04, 0.23, 2.5);
      break;
    case 'wood':
      for (const [f, k] of [[147, 0.47], [312, 0.33], [579, 0.21], [1320, 0.15]]) {
        m.ring(0, f, 0.05, k);
        m.ring(toe, f * 0.974, 0.033, k * 0.61);
      }
      m.noise(0, 450, 2.24, 0.085, 0.34);
      m.grit(toe, 0.089, 11, 1530, 0.178);
      break;
    case 'metal':
      for (const [f, k] of [[236, 0.42], [421, 0.41], [743, 0.22], [1164, 0.18], [2610, 0.13]]) {
        m.ring(0.001, f, 0.063, k);
        m.ring(toe, f * 0.987, 0.05, k * 0.69);
      }
      m.grit(0.004, 0.061, 14, 3640, 0.24);
      break;
    case 'sand':
      m.noise(0, 594, 0.77, 0.181, 0.34, 0.22);
      m.grit(0.022, 0.148, 99, 2600, 0.12, 0.009);
      break;
    case 'gravel':
      m.grit(0.005, 0.183, 35, 2540, 0.42, 0.023);
      m.grit(0, 0.099, 23, 895, 0.38);
      m.grit(0.13, 0.126, 12, 3140, 0.12);
      break;
    case 'water':
      m.noise(0, 798, 0.75, 0.24, 0.28);
      m.noise(toe, 3200, 0.54, 0.21, 0.21);
      for (let i = 0; i < 14; i++) m.ring(0.02 + m.r() * 0.14, 560 + m.r() * 1030, 0.014, 0.12, -0.64);
      break;
    case 'road':
    case 'rock':
    case 'concrete':
      m.grit(0.002, 0.094, s === 'concrete' ? 9 : 20, s === 'rock' ? 2567 : 1650, 0.173);
      m.noise(0.002, s === 'rock' ? 520 : 340, 2.43, 0.075, 0.33);
      m.ring(0.002, 371 + m.r() * 25, 0.016, 0.21);
      break;
    default:
      m.noise(0, 640, 0.9, 0.097, 0.3);
      m.grit(0.012, 0.119, 30, 1310, 0.27);
      m.grit(toe, 0.081, 19, 2940, 0.13);
  }
}

export function step(a: AudioEngine, s: Surface, k: number, pan = 0, at = 0) {
  const wet = s === 'metal' || s === 'concrete' || s === 'wood' ? 0.24 : 0.14;
  const level = s === 'snow' ? 0.83 : s === 'grass' || s === 'sand' || s === 'metal' ? 0.88 : 1;
  play(a, 'heel.' + s, 0.37, (m) => boot(m, s), (0.045 + 0.099 * k) * level * jitter(1, 0.13),
    pan, wet, jitter(0.82 + 0.21 * k, 0.1), at);
}

export function land(a: AudioEngine, s: Surface, k: number, light = false) {
  // Stepping off the running board is a third of a hop.
  // Save the full weight of both boots for a real drop.
  const w = (light ? 0.72 : 1) * Math.min(1, 0.24 + k * 1.32);
  step(a, s, 0.93 * w, -0.175);
  step(a, s, 0.81 * w, 0.175, jitter(0.031));
  play(a, 'weight', 0.37, (m) => {
    m.ring(0, 58, 0.065, 0.86, 0.91);
    m.ring(0.005, 137, 0.028, 0.31, 0.38);
    m.noise(0, 107, 0.76, 0.236, 0.54);
    m.noise(0.013, 476, 0.74, 0.129, 0.26);
    m.grit(0.025, 0.126, 25, 2760, 0.11);
  }, (0.087 + k * 0.186) * w, 0, 0.24, jitter(1.1 - k * 0.25, 0.04));
}

export function crash(a: AudioEngine, s: Surface, k: number) {
  const pitch = s === 'wood' ? 900 : s === 'rock' || s === 'gravel' ? 2500 : s === 'sand' || s === 'snow' ? 1100 : 1700;
  play(a, 'hard.' + pitch, 0.76, (m) => {
    m.noise(0, 108, 0.71, 0.55, 0.52);
    m.ring(0.01, 38, 0.122, 1.31, 1.32);
    m.ring(0.021, 97, 0.067, 0.44, 0.41);
    m.noise(0.01, 520, 1.36, 0.239, 0.44);
    m.grit(0.012, 0.16, 26, pitch, 0.36, 0.04);
    m.grit(0.096, 0.47, 36, pitch * 1.66, 0.27, 0.026);
  }, 0.153 + k * 0.151, 0, 0.49, 1.07 - 0.16 * k, 0.024);
  a.noise({ dur: 0.58, gain: 0.049, type: 'bandpass', f: [520, 190], q: 0.5, attack: 0.04, at: 0.082, send: 0.88 });
}

/** Going into water. `k` is how hard, 0..1. */
export function splash(a: AudioEngine, k: number) {
  play(a, 'plunge', 1.445, m => {
    m.noise(0, 251, 0.817, 0.241, 0.752);
    m.ring(0.007, 52, 0.124, 0.83, 2.376);
    m.noise(0.037, 1221, 0.664, 0.521, 0.353, 0.136);
    m.noise(0.146, 217, 0.582, 0.713, 0.406, 0.243);
    m.grit(0.016, 0.492, 169, 2537, 0.384, 0.036);
    for (let i = 0; i < 118; i++) {
      const t = m.r() ** 2;
      m.ring(0.049 + t, 132 + m.r() ** 3 * 961, 0.017 + m.r() * 0.018, 0.179 * (1 - t * 0.82), -0.497);
    }
    m.grit(0.398, 0.88, 207, 5911, 0.128, 0.029);
  }, 0.127 + k * 0.191, 0, 0.283, jitter(1.127 - 0.238 * k, 0.055));
}
