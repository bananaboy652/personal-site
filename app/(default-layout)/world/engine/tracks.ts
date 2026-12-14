// Bars on both sides of the dial. The chords are voiced for the little
// speakers in the cab. Leave the low octaves to the bass and the engine.
import type { Sound } from './sampler';

export type Channel = 0 | 1 | 2;
export const FM = [88.6, 96.2] as const;
export const dial = ['Off', ...FM.map(mhz => mhz.toFixed(1))];
export const tempo = [0, 123, 151];
export type Hit = (voice: Sound, level: number, pan?: number, key?: number, length?: number, slide?: number, late?: number) => void;

const harbour = [
  [30, 57, 61, 64, 68], // F#m9
  [37, 56, 59, 63, 64],
  [38, 54, 57, 61, 64],
  [28, 56, 59, 61, 66],
  [35, 54, 57, 61, 62],
  [37, 56, 59, 63, 64],
  [38, 54, 57, 61, 66],
  [28, 54, 59, 64, 68],
];
const top = [
  [0, 0, 76, 0, 0, 73, 0, 0, 0, 69, 0, 0, 0, 0, 71, 0],
  [0, 0, 68, 0, 0, 0, 0, 0, 0, 0, 73, 0, 0, 76, 78, 0],
  [0, 0, 76, 0, 0, 73, 0, 0, 0, 78, 0, 0, 0, 0, 76, 0],
  [0, 0, 71, 0, 0, 0, 0, 0, 68, 0, 0, 69, 0, 71, 0, 0],
];

/** 88.6, Harbour. Four on the floor, a Rhodes answering the
 * downbeats and an octave of high keys coming in on the second pass. */
export function house(i: number, hit: Hit) {
  const s = i % 16, bar = Math.floor(i / 16) % 64;
  const q = bar % 8;
  const middle = bar >= 24 && bar < 32;
  const stop = (bar % 16 === 15 && s >= 10) || (q === 7 && s >= 14);
  const half = bar >= 16 && bar < 40;
  const chord = harbour[Math.floor(q / 2) + (half ? 4 : 0)];
  const bass = chord[0];
  if (!middle && !stop && s % 4 === 0) hit('kick', 0.91);
  if (bar % 16 === 7 && s === 11) hit('kick', 0.56, 0, 0.86);
  if ((!middle || q > 5) && (s === 4 || s === 12) && !stop) {
    hit('snap', 0.65, -0.1, 1, 1.8, 0, 0.009);
    hit('snare', 0.23, 0.15, 1.079);
  }
  if (s % 4 === 2 && !stop) hit('open', middle ? 0.103 : 0.283, 0.23, 0.957 + q * 0.007, 1.97);
  if (s % 2 && !middle && !stop) hit('hat', s % 4 === 1 ? 0.124 : 0.167, -0.35, 1.01 + (s % 5) * 0.034);
  if (s === 3 || s === 10 || (q % 2 === 1 && s === 15)) hit('stick', s === 10 ? 0.13 : 0.207, 0.38, 0.683 + (s % 5) * 0.018);
  if (q === 7 && s === 10) hit('air', 0.27, 0.035, 1.03);
  if (!middle && !stop) {
    if (s === 2) hit('bass', 0.623, 0, bass, 2.1);
    if (s === 5 || s === 13) hit('bass', 0.564, 0, bass + (s === 5 && bar % 2 ? 7 : 0), 1.86);
    if (s === 7 && q % 2 === 0) hit('bass', 0.341, 0, bass + 12, 0.87);
    if (s === 10 || (s === 9 && q % 2 === 1)) hit('bass', 0.554, 0, bass, 1.61);
    if (s === 15 && q % 2 && q !== 7) hit('bass', 0.417, 0, bass + 7, 0.91);
  }
  // A chord ahead of the first beat, a small answering chord played
  // late. The third and the seventh hang on through the break.
  if (s === 0 || s === 6 || (s === 11 && !middle)) {
    const bright = !middle && bar % 16 > 2 && bar < 56 && s !== 0;
    for (let j = 1; j <= 4; j++) {
      const v = (s === 0 ? 0.19 : s === 6 ? 0.141 : 0.125) * (j === 4 ? 0.73 : 1);
      hit(bright ? 'brass' : 'keys', v, (j - 2.5) * 0.237, chord[j], middle ? 12 : s === 0 ? 4.87 : 1.8, 0, 0.005 * j);
    }
    if (middle && s === 0) hit('keys', 0.23, 0.04, bass + 12, 15);
  }
  if (s === 0 && (bar % 8 < 4 || middle)) {
    hit('choir', 0.109, -0.37, chord[3] - 12, 14);
    hit('choir', 0.063, 0.42, chord[3] - 11.89, 14);
  }
  const key = top[Math.floor(q / 2)][s];
  if (key && !stop && (bar % 16 >= 4 || half) && (bar % 2 === 0 || half)) {
    hit('keys', 0.204, 0.16, key, 4.12);
    if (bar > 32 && bar < 52) hit('brass', 0.069, -0.37, key - 12, 2.31);
  }
}

const pass = [38, 38, 36, 36, 34, 34, 33, 33];
const bells = [
  [74, 0, 0, 81, 0, 0, 77, 0, 0, 72, 0, 0, 74, 0, 0, 0],
  [0, 0, 74, 0, 0, 81, 0, 77, 0, 0, 0, 0, 0, 72, 74, 0],
  [72, 0, 0, 79, 0, 0, 76, 0, 0, 72, 0, 0, 69, 0, 0, 0],
  [0, 0, 72, 0, 0, 79, 0, 76, 0, 0, 0, 0, 0, 69, 72, 0],
  [70, 0, 0, 77, 0, 0, 74, 0, 0, 69, 0, 0, 70, 0, 0, 0],
  [0, 0, 70, 0, 0, 77, 0, 74, 0, 0, 0, 0, 0, 70, 74, 0],
  [69, 0, 0, 76, 0, 0, 73, 0, 0, 69, 0, 0, 76, 0, 0, 0],
  [0, 0, 69, 0, 0, 76, 0, 73, 0, 0, 74, 0, 0, 0, 73, 0],
];

/** 96.2, Pass. A bent sub, double-time hats and a pair of metal
 * oscillators. The backbeat changes places under the same melody. */
export function night(i: number, hit: Hit) {
  const s = i % 16, bar = Math.floor(i / 16) % 64, q = bar % 8;
  const thin = bar % 32 >= 28;
  const double = bar % 32 >= 8 && bar % 32 < 24;
  const stop = q === 7 && s >= 13;
  const kick = s === 0 || s === 6 || (s === 10 && q % 2 === 0) || (s === 11 && q % 2 === 1) || (s === 12 && q % 4 === 2);
  if (!thin && kick) {
    hit('kick', 0.89, 0, 1.18);
    const slide = s >= 10 && q % 2 === 1;
    hit('sub', 0.647, 0, pass[q] + (slide ? 12 : 0), s === 0 ? 5.9 : s === 6 ? 3.86 : s === 10 && q % 4 === 2 ? 1.9 : 3.93, slide ? -12 : 0, 0.023);
  }
  if ((double ? s % 8 === 4 : s === 8) && !stop) {
    hit('snare', 0.78, 0, double ? 1.06 : 0.96);
    hit('snap', 0.461, 0.085, 0.868, 2.64, 0, 0.017);
  }
  if (q % 2 && (s === 3 || s === 14)) hit('snare', 0.169, -0.36, 0.874);
  if (s % 2 === 0 && !thin && !stop) hit('hat', s % 4 ? 0.249 : 0.139, -0.22, 0.919 + (s % 5) * 0.024);
  if (s === 4 || (s === 10 && q % 2)) hit('open', 0.272, 0.29, 0.81, 2.4);
  if ((s === 15 || s === 7) && q % 2) {
    for (let j = 0; j < 3; j++) hit('hat', 0.115 + 0.047 * j, 0.25 - 0.24 * j, 0.97 - 0.13 * j, 0.43, 0, j * 0.032);
  }
  const key = bells[q][s];
  if (key && (bar % 16 < 12 || q % 2 === 0)) {
    const bend = bar >= 32 && s !== 0 && s !== 6 ? -12 : 0;
    hit('bell', s % 3 === 0 ? 0.231 : 0.172, 0.151, key + bend, 2.5);
    hit('keys', 0.139, -0.331, key - 12, 4.2);
  }
  if (s === 0 || s === 7 && q % 2) {
    const v = [57, 65, 55, 64, 53, 62, 52, 61][q];
    hit('choir', 0.225, -0.285, v, s === 0 ? 11.9 : 4.3);
    hit('choir', 0.181, 0.43, v + 0.136, s === 0 ? 11.9 : 3.8);
    if (thin) hit('keys', 0.233, 0.1, pass[q] + 12, 12);
  }
  if (s === 8 && q === 7) hit('air', 0.238, -0.14, 0.933);
}
