// Surfaces for the low country: the notices its companies put up, and the
// brick behind the door. Generated, small, from short palettes, like the rest.
import type { DataTexture } from 'three';
import { CELL, COLS, advance, cellXY, fontAtlas, glyphSize, shift } from '../../engine/font';
import { type RGB, fbm, hash2, hex, smooth } from '../../engine/math';
import { makeTexture, ramp } from '../../engine/textures';

interface Board {
  w: number;
  h: number;
  /** what it says. A '~' is a letter somebody has painted out. */
  lines: string[];
  ink: RGB;
  ground: RGB;
  border?: RGB;
}

const SHEET = 128;
const BOARDS = {
  // the bus company's: every row the same
  timetable: { w: 48, h: 50, lines: ['ROUTE 14', '0710', '0710', '0710', '0710'], ink: hex('#20242a'), ground: hex('#dcd9cf'), border: hex('#6b6f76') },
  // the road authority's: three places, the names painted out, the distances left
  places: { w: 72, h: 34, lines: ['~~~~~~ 7', '~~~~ 7', '~~~~~~~~ 7'], ink: hex('#ecebe4'), ground: hex('#25503a'), border: hex('#ecebe4') },
  // the telephone company's
  phone: { w: 40, h: 14, lines: ['PHONE'], ink: hex('#f0eee6'), ground: hex('#9c2a22') },
  card: { w: 52, h: 24, lines: ['LIFT AND', 'WAIT'], ink: hex('#20242a'), ground: hex('#dcd9cf'), border: hex('#6b6f76') },
  // the railway's
  lights: { w: 60, h: 32, lines: ['STOP WHEN', 'LIGHTS', 'SHOW'], ink: hex('#1a1a1c'), ground: hex('#e6e3d8'), border: hex('#a3271f') },
  // the relay company's, on a mast nobody has charted
  mast: { w: 40, h: 24, lines: ['RELAY', 'NO ~~'], ink: hex('#e8e6de'), ground: hex('#274a66'), border: hex('#e8e6de') },
  // the car park
  pay: { w: 30, h: 24, lines: ['PAY', 'HERE'], ink: hex('#f0eee6'), ground: hex('#274a66') },
  tariff: { w: 48, h: 32, lines: ['ALL DAY', 'ALL DAY', 'ALL DAY'], ink: hex('#20242a'), ground: hex('#dcd9cf'), border: hex('#6b6f76') },
  plate: { w: 34, h: 12, lines: ['RLY 7'], ink: hex('#141416'), ground: hex('#d9b93c') },
  // the door's number
  seven: { w: 12, h: 12, lines: ['7'], ink: hex('#d8c078'), ground: hex('#1c2026') },
} satisfies Record<string, Board>;

/** where each board sits on the sheet, in texels from the top left: packed along shelves */
const AT = (() => {
  const out: Record<string, [number, number]> = {};
  let x = 0, y = 0, row = 0;
  for (const [name, b] of Object.entries(BOARDS) as [string, Board][]) {
    if (x + b.w > SHEET) {
      x = 0;
      y += row + 2;
      row = 0;
    }
    out[name] = [x, y];
    x += b.w + 2;
    row = Math.max(row, b.h);
  }
  return out;
})();

const widthOf = (text: string) => text.split('').reduce((n, ch) => n + (ch === '~' ? 6 : advance(ch)), -1);

/** Write a line into a mask: 1 where there is ink, 2 where a letter has been painted out. */
function stamp(mask: Uint8Array, w: number, atlas: Uint8Array, text: string, x0: number, y0: number) {
  let cx = x0;
  for (const ch of text) {
    if (ch === '~') {
      for (let y = -1; y < 8; y++) for (let x = 0; x < 6; x++) mask[(y0 + y) * w + cx + x - 1] = 2;
      cx += 6;
      continue;
    }
    if (ch !== ' ') {
      const [gx, gy] = cellXY(ch);
      const [gw, gh] = glyphSize(ch);
      for (let y = 0; y < gh; y++) {
        for (let x = 0; x < gw; x++) {
          const tx = cx - shift(ch) + x;
          if (tx >= 0 && tx < w && atlas[((gy + y) * COLS * CELL + gx + x) * 4 + 3] > 0) mask[(y0 + y) * w + tx] = 1;
        }
      }
    }
    cx += advance(ch);
  }
}

/** One sheet of notices. Where each is: LOW_SIGN. */
function signs() {
  const W = SHEET;
  const font = fontAtlas();
  const atlas = (font.image as { data: Uint8Array }).data;
  const list = Object.entries(BOARDS) as [string, Board][];
  const ink = new Uint8Array(W * W);
  const which = new Int16Array(W * W).fill(-1);
  list.forEach(([name, b], n) => {
    const [bx, by] = AT[name];
    for (let y = by; y < by + b.h; y++) for (let x = bx; x < bx + b.w; x++) which[y * W + x] = n;
    const lh = 9;
    const top = by + Math.round((b.h - (b.lines.length * lh - 2)) / 2);
    b.lines.forEach((line, i) => stamp(ink, W, atlas, line, bx + Math.round((b.w - widthOf(line)) / 2), top + i * lh));
  });
  font.dispose();
  return makeTexture(W, W, (x, yy) => {
    const y = W - 1 - yy;                               // rows of the mask run top-down
    const n = which[y * W + x];
    if (n < 0) return [0, 0, 0, 0];
    const [name, b] = list[n];
    const [bx, by] = AT[name];
    const edge = x === bx || x === bx + b.w - 1 || y === by || y === by + b.h - 1;
    const worn = 0.84 + hash2(x, y, 23) * 0.16 - smooth(0.6, 0.8, fbm(x / 6, y / 6, 371, 2)) * 0.2;
    const m = ink[y * W + x];
    // (painted out with whatever was in the van: not quite the colour of the board, and brushed)
    const c: RGB = edge && b.border ? b.border : m === 2 ? [b.ground[0] * 0.55 + 0.2, b.ground[1] * 0.55 + 0.2, b.ground[2] * 0.55 + 0.2] : m === 1 && hash2(x, y, 29) > 0.06 ? b.ink : b.ground;
    const k = m === 2 ? 0.9 + hash2(x, y >> 1, 31) * 0.14 : worn;
    return [c[0] * k, c[1] * k, c[2] * k, 1];
  }, false);
}

/** Where each notice is on the sheet: [u0, v0, u1, v1]. */
export const LOW_SIGN = Object.fromEntries(
  (Object.entries(BOARDS) as [string, Board][]).map(([name, b]) => {
    const [x, y] = AT[name];
    return [name, [x / SHEET, (SHEET - y - b.h) / SHEET, (x + b.w) / SHEET, (SHEET - y) / SHEET]];
  }),
) as Record<keyof typeof BOARDS, [number, number, number, number]>;

/** Common brick in stretcher bond, soot on it: 32 texels to a little over half a metre. */
function brick() {
  const p = [hex('#4a2b25'), hex('#5e3329'), hex('#73402f'), hex('#875038'), hex('#9a6045')];
  const mortar = hex('#77736b');
  return makeTexture(32, 32, (x, y) => {
    const row = y >> 2;
    const sx = (x + (row % 2) * 6) % 32;
    const joint = y % 4 === 0 || sx % 12 === 0;
    if (joint) {
      const k = 0.8 + hash2(x, y, 3) * 0.25;
      return [mortar[0] * k, mortar[1] * k, mortar[2] * k, 1];
    }
    const which = Math.floor(sx / 12) + row * 7;
    const c = ramp(p, 0.15 + hash2(which, row, 41) * 0.6 + hash2(x, y, 5) * 0.22 - smooth(0.6, 0.85, fbm(x / 9, y / 9, 51, 2, 32 / 9)) * 0.3, x, y);
    return [c[0], c[1], c[2], 1];
  });
}

/** A carriageway, edge to edge across the texture and six metres of it along: worn tarmac, a line down
 *  each edge, a broken one down the middle, and in each gap of that a stud. */
function road() {
  const p = [hex('#34363b'), hex('#3d3f44'), hex('#47494e'), hex('#525459'), hex('#5f6166')];
  const paint = hex('#cfcdc4');
  return makeTexture(32, 64, (x, y) => {
    const worn = hash2(x, y, 9) > 0.22;
    const line = (x === 1 || x === 30) && worn;
    const dash = (x === 15 || x === 16) && y < 28 && worn;
    const stud = (x === 15 || x === 16) && (y === 45 || y === 46);
    if (stud) return [0.62, 0.64, 0.6, 1];
    if (line || dash) return [paint[0], paint[1], paint[2], 1];
    const patch = smooth(0.58, 0.62, fbm(x / 16, y / 16, 23, 2, 2, 4)) * 0.2;
    const c = ramp(p, 0.3 + hash2(x, y, 7) * 0.5 + fbm(x / 6, y / 6, 13, 2, 16 / 3, 32 / 3) * 0.25 - patch, x, y);
    return [c[0], c[1], c[2], 1];
  });
}

/** One bay of a car park: tarmac with a painted line down its left edge and across its head. */
function bay() {
  const p = [hex('#3b3d42'), hex('#46484d'), hex('#515359'), hex('#5e6066')];
  const paint = hex('#cfcdc4');
  return makeTexture(32, 32, (x, y) => {
    if ((x < 2 || y > 29) && hash2(x, y, 9) > 0.25) return [paint[0], paint[1], paint[2], 1];
    const c = ramp(p, 0.3 + hash2(x, y, 7) * 0.5 + fbm(x / 6, y / 6, 13, 2, 16 / 3) * 0.25, x, y);
    return [c[0], c[1], c[2], 1];
  }, false);
}

export function lowTextures() {
  return { signs: signs(), brick: brick(), road: road(), bay: bay() };
}
export type LowTextures = Record<keyof ReturnType<typeof lowTextures>, DataTexture>;
