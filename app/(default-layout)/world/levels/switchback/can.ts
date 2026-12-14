// A selection drops into the delivery tray and out through a loose
// flap. At the front there's a small piezo speaker. The big steel
// cabinet and the full can sound much lower than the empty.
import type { Camera } from 'three';
import type { AudioEngine } from '../../engine/audio';
import { Builder, type V3 } from '../../engine/builder';
import { type Foley, play } from '../../engine/foley';
import { type Point, hearing } from '../../engine/hearing';
import type { RGB } from '../../engine/math';

export const FLAP = 0.412;

/** Lying with its axis across the slot. The white diagonal band is
 * the same one as on the cans in the lit cabinet. */
export function drinkCan(col: RGB) {
  const b = new Builder().rotateZ(Math.PI / 2);
  const silver: RGB = [0.86, 0.89, 0.98];
  b.translate(0, -0.061, 0).prism(0.028, 0.034, 0.006, 10, { color: silver, capBottom: true })
    .translate(0, 0.006, 0).prism(0.034, 0.034, 0.109, 10, { color: col })
    .translate(0, 0.109, 0).prism(0.034, 0.029, 0.005, 10, { color: col, colorTop: silver })
    .translate(0, 0.005, 0).prism(0.029, 0.029, 0.004, 10, { color: silver, capTop: true })
    .push().translate(0.006, 0.004, 0).box(0.012, 0.002, 0.007, [0.18, 0.24, 0.33]).pop()
    .translate(0, -0.059, 0);
  const point = (i: number, side: number): V3 => {
    const a = Math.PI * i / 5;
    return [0.035 * Math.cos(a), Math.cos(a) * 0.028 + side * 0.006, 0.035 * Math.sin(a)];
  };
  for (let i = 0; i < 10; i++) b.quad(point(i, -1), point(i, 1), point(i + 1, 1), point(i + 1, -1), [0, 0, 1, 1], silver);
  return b;
}

function chute(m: Foley) {
  // Coin, latch, reduction gear.
  m.noise(0, 4800, 0.7, 0.031, 0.56);
  for (const f of [3752, 5671, 8412]) m.ring(0.004, f, 0.054, 0.23);
  m.ring(0.021, 1388, 0.04, 0.28);
  m.grit(0.031, 0.065, 7, 4230, 0.31);
  m.noise(0.098, 438, 0.79, 0.047, 0.94);
  m.ring(0.104, 132, 0.042, 1.1, 0.27);
  m.ring(0.106, 313, 0.089, 0.25, -0.42, 0.027);
  for (let i = 0; i < 14; i++) m.noise(0.112 + i * 0.01, 1640, 1.3, 0.016, 0.18);
  // The side wall, the lower shelf, the flap and its return spring.
  for (const [at, f, k] of [[0.23, 332, 0.71], [0.348, 227, 0.88], [FLAP, 478, 0.67], [0.497, 613, 0.42]]) {
    m.noise(at, 660, 0.93, 0.072, k);
    m.noise(at + 0.005, 2462, 0.8, 0.03, k * 0.52);
    m.ring(at, f, 0.037, 0.76 * k, 0.14);
    m.ring(at + 0.002, f * 2.47, 0.048, 0.36 * k, 0.02);
    m.ring(at + 0.003, 114, 0.062, 0.93 * k, 0.17);
  }
}

export function vend(a: AudioEngine, index: number, ear: Camera, at: Point) {
  const { pan } = hearing(ear, at, 9);
  play(a, 'chute', 0.668, chute, 0.309, pan, 0.27);
  for (const [key, when, vol] of [[7, 0.04, 0.032], [[12, 14, 19][index], 0.101, 0.05]]) {
    a.tone({ f: a.hz(key, 2), type: 'square', dur: 0.063, gain: vol, at: when, lp: 3100, attack: 0.002, pan, send: 0.13 });
  }
  play(a, 'settle', 0.446, m => {
    m.noise(0, 190, 0.83, 0.123, 0.98);
    m.grit(0, 0.18, 19, 1532, 0.38, 0.021);
    m.ring(0.018, 438, 0.029, 0.79, 0.4);
    m.noise(0.08, 610, 1.7, 0.296, 0.31, 0.29);
  }, 0.23, pan * 0.84, 0.11, 1, FLAP + 0.145);
}

export function empty(a: AudioEngine, ear: Camera, at: Point, speed: number) {
  const h = hearing(ear, at, 6);
  if (h.gain < 0.008) return;
  play(a, 'tin', 0.32, m => {
    m.noise(0, 2322, 0.68, 0.027, 0.51);
    m.noise(0, 388, 1.01, 0.085, 0.64);
    for (const f of [621, 1582, 2971, 4331]) m.ring(m.r() * 0.005, f, 0.021 + m.r() * 0.029, 0.61, 0.015);
    m.grit(0.03, 0.063, 4, 4200, 0.22);
  }, h.gain * Math.min(0.203, 0.029 * speed), h.pan, 0.32, 0.91 + Math.random() * 0.17);
}

export function sip(a: AudioEngine) {
  play(a, 'pull', 0.33, m => {
    m.noise(0, 3982, 2.6, 0.035, 0.65);
    m.ring(0, 1673, 0.021, 0.58);
    m.ring(0.032, 380, 0.024, 0.92, 0.51);
    m.ring(0.032, 1264, 0.024, 0.76, 0.17);
    m.noise(0.033, 6493, 0.64, 0.291, 0.19, 0.011);
    m.grit(0.036, 0.172, 41, 4365, 0.23, 0.009);
  }, 0.263, 0.14, 0.084);
  for (let i = 0; i < 3; i++) {
    play(a, 'gulp', 0.21, m => {
      m.ring(0, 131, 0.04, 0.7, 1.18, 0.016);
      m.noise(0, 354, 1.72, 0.141, 0.48, 0.22);
      m.ring(0.042, 801 + m.r() * 144, 0.015, 0.35, -0.52);
      m.ring(0.074, 441, 0.021, 0.29, -0.65);
    }, 0.119, 0, 0.029, 1.13 - i * 0.12, 0.164 + i * 0.153);
  }
  a.tone({ f: a.hz(7, 1), dur: 0.055, gain: 0.06, at: 0.58, send: 0.23 });
  a.tone({ f: a.hz(14, 1), dur: 0.112, gain: 0.071, at: 0.635, send: 0.44 });
}
