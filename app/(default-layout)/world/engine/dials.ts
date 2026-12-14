// Instrument faces shared by the road vehicles and the keeper’s launch.
import type { Builder } from './builder';
import { type RGB, hash2 } from './math';
import { makeTexture } from './textures';

const FACE: RGB = [0.045, 0.055, 0.059];
const RED: RGB = [0.66, 0.16, 0.09];
export const SPAN = 2.16;

export function lettering(counts: number[], step: number) {
  // Three by five numerals painted inside the perimeter of the dial.
  const digits = [0x7b6f, 0x2492, 0x73e7, 0x73cf, 0x5bc9, 0x79cf, 0x79ef, 0x7249, 0x7bef, 0x7bcf];
  const width = 128 * counts.length;
  const paint = new Uint8Array(width * 128);
  for (let i = 0; i < counts.length; i++) {
    const count = counts[i];
    for (let j = 0; j <= count; j++) {
      const angle = (j / count * 2 - 1) * SPAN;
      const text = String(i ? j : j * step);
      const x = 64 + i * 128 + Math.round(Math.sin(angle) * 37) - text.length * 4;
      const y = 59 + Math.round(Math.cos(angle) * 37);
      for (let k = 0; k < text.length; k++) {
        for (let b = 0; b < 15; b++) {
          if (!(digits[Number(text[k])] & (1 << b))) continue;
          const p = x + k * 8 + (2 - b % 3) * 2 + (y + Math.floor(b / 3) * 2) * width;
          paint[p] = paint[p + 1] = paint[p + width] = paint[p + width + 1] = 1;
        }
      }
    }
  }
  return makeTexture(width, 128, (x, y) => {
    const i = x >> 7;
    const dx = (x % 128) - 63.5, dy = y - 63.5;
    const r = Math.hypot(dx, dy);
    if (r > 62) return FACE;
    if (r > 60) return [0.245, 0.247, 0.248];
    if (r > 58) return [0.028, 0.031, 0.043];
    const theta = Math.atan2(dx, dy);
    const k = (theta / SPAN + 1) / 2;
    const u = k * counts[i];
    const ink = i && k >= 0.8 ? RED : [0.87, 0.783, 0.58] as RGB;
    if (paint[y * width + x]) return ink;
    if (k >= -0.007 && k <= 1.007 && (r > 56.4 || (r > 46 && Math.abs(u - Math.round(u)) < 0.049)
      || (r > 51 && Math.abs(u * 4 - Math.round(u * 4)) < 0.094))) return ink;
    if (r < 7) return [0.166, 0.16, 0.15];
    const k0 = hash2(x, y, 7) * 0.021;
    return [0.048 + k0, 0.058 + k0, 0.062 + k0];
  }, false);
}

export function tuner(b: Builder, frequency: string) {
  // Three seven-segment digits. Origin is at the middle of the first one.
  const digits: Record<string, number> = { '8': 127, '6': 125, '9': 111, '2': 91 };
  for (let j = 0; j < 3; j++) {
    const lit = digits[frequency[j]];
    const x = j * 0.015 + (j === 2 ? 0.004 : 0);
    const ink: RGB = [0.51, 0.98, 0.77];
    for (const [i, u, v, w, h] of [
      [1, 0, 2, 0.009, 0.002], [2, 1, 1, 0.002, 0.009], [4, 1, -1, 0.002, 0.009],
      [8, 0, -2, 0.009, 0.002], [16, -1, -1, 0.002, 0.009], [32, -1, 1, 0.002, 0.009],
      [64, 0, 0, 0.009, 0.002],
    ]) {
      if (lit & i) b.push().translate(x + u * 0.005, v * 0.005 - h / 2, 0).box(w, h, 0.002, ink).pop();
    }
  }
  b.push().translate(0.023, -0.011, 0).box(0.003, 0.003, 0.002, [0.35, 0.89, 0.66]).pop();
}
