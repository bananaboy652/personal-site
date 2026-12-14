// Textures that only this world needs. Like the shared ones they are drawn
// here in code, small and from short palettes, and sampled without filtering.
import { slate } from '../../engine/strata';
import type { DataTexture } from 'three';
import { fontAtlas } from '../../engine/font';
import { type RGB, clamp, fbm, hash2, hex, noise2 } from '../../engine/math';
import { charts } from '../../engine/spruce';
import { finish } from '../../engine/approach';
import { makeTexture, paintTiles, ramp } from '../../engine/textures';

type Pixel = [number, number, number, number?];
const pal = (...c: string[]) => c.map(hex);

/** Lying snow: soft drifts, a finer grain over them, a little sparkle. Averages about 0.86.
 *  (It is twice as fine as it was, and most of what was noise from one dot to the next is now grain
 *  a hand across: at 64 dots to four and a half metres of ground, each a different shade from its
 *  neighbour, the land was a coarse check that crawled at a glancing angle, and looked it beside
 *  anything better made. The drifts are the same size on the ground as they were.) */
function snow() {
  const p: RGB[] = [0.72, 0.79, 0.845, 0.9, 0.95, 1].map((k) => [k * 0.97, k * 0.985, k]);
  return makeTexture(128, 128, (x, y) => {
    const n = fbm(x / 32, y / 32, 3, 3, 4) * 0.66 + fbm(x / 8, y / 8, 17, 2, 16) * 0.24 + hash2(x, y, 9) * 0.1;
    const glint = hash2(x, y, 31) > 0.992 ? 0.5 : 0;
    return ramp(p, clamp((n - 0.2) * 1.7) + glint, x, y) as Pixel;
  });
}

/** Painted panels: the truck, the shelter. Nearly flat, with seams. */
function panel() {
  const p: RGB[] = [0.74, 0.82, 0.9, 0.96, 1].map((k) => [k, k, k]);
  return makeTexture(32, 32, (x, y) => {
    const seam = x % 16 === 0 || y % 16 === 0 ? 0.35 : 0;
    const n = fbm(x / 8, y / 8, 7, 2, 4);
    return ramp(p, 0.55 + n * 0.5 - seam, x, y) as Pixel;
  });
}

/** A cold fluorescent cabinet with three rows of samples. The
 * selections have little illuminated buttons in the rail below.
 * Shadows, price lamps and the reflection of a tube in the glass
 * are part of the one texture, even on the machines at the station. */
function vending() {
  const colour = pal('#c93b34', '#f19022', '#19958b', '#f4efcb', '#223976', '#703622', '#407ec9', '#e9bd13');
  const stock = [[0, 0, 1, 3, 5, 5, 3], [6, 4, 4, 7, 2, 2, 3], [0, 2, 3, 6, 6, 1, 4]];
  const chrome: RGB = [0.59, 0.69, 0.76];
  const black: RGB = [0.043, 0.06, 0.092];
  const white: RGB = [0.927, 0.968, 1];
  const paint = (x: number, y: number): RGB => {
    const edge = Math.min(x, 95 - x);
    if (edge < 2 || y < 2 || y >= 190) return black;
    if (y < 21) {
      const peak = Math.min(7 + Math.abs(x - 38) * 0.67, 4 + Math.abs(x - 53) * 0.58);
      const ridge = y - peak;
      if (ridge > 0 && ridge < 3 || (x - 60) ** 2 + (y - 7) ** 2 < 8) return white;
      if (y > 17) return y === 18 ? white : chrome;
      return [0.89 - y * 0.009, 0.31 + x * 0.002, 0.118];
    }
    if (y < 117) {
      const row = Math.floor((y - 21) / 32), v = (y - 21) % 32;
      const col = Math.floor((x - 6) / 12), u = (x - 6) % 12;
      if (edge < 5 || v === 31) return edge === 3 ? chrome : [0.153, 0.217, 0.269];
      if (v >= 22) {
        if (v === 22) return black;
        if (v < 25) return row === 0 ? [0.98, 0.31, 0.16] : [0.11, 0.5, 1];
        if (u < 2 || u > 9) return chrome;
        if (v < 27 || v > 29 || u === 2 || u === 9) return [0.11, 0.16, 0.235];
        return v === 28 ? [0.1, 0.54, 0.4] : white;
      }
      if (u < 2 || u > 9 || col < 0 || col > 6) return v < 3 ? chrome : white;
      const kind = stock[row][col];
      const bottle = kind === 2 || kind === 6;
      const h = 21 - v;
      if (bottle) {
        if (h >= 20 || h >= 16 && (u < 4 || u > 7) || h === 15 && (u < 3 || u > 8)) return white;
        if (h === 17) return chrome;
      } else if (h > 13 + kind % 2) return white;
      if (h === 0 || !bottle && h === 13 + kind % 2) return chrome;
      const stripe = (kind + 1) % 3;
      const logo = stripe === 0 ? Math.abs(h - 6) + Math.abs(u - 5.5) < 3 : stripe === 1 ? Math.abs(h - 4 - u * 0.68) < 1 : (h === 7 || h === 9) && u > 3 && u < 9;
      const c = logo ? (kind === 3 ? colour[0] : white) : colour[kind];
      const light = u === 2 ? 0.68 : u === 4 ? 1.32 : u >= 8 ? 0.58 : 0.99;
      return [c[0] * light, c[1] * light, c[2] * light];
    }
    if (y < 143) {
      if (x > 59 && x < 85 && y > 121 && y < 135) {
        const i = x - 73, j = y - 128;
        const led = (Math.abs(i) === 6 || Math.abs(i) === 1) && Math.abs(j) <= 3 || Math.abs(j) === 3 && Math.abs(i) < 6 || i === -10 && Math.abs(j) < 4;
        return led ? [0.37, 1, 0.56] : black;
      }
      if (x > 30 && x < 55 && y > 127 && y < 131) return black;
      if ((x - 18) ** 2 + (y - 129) ** 2 < 33) return y === 129 ? black : chrome;
      return [0.219, 0.286, 0.356];
    }
    if (y < 166) {
      const ridge = Math.min(148 + Math.abs(x - 25) * 0.47, 145 + Math.abs(x - 52) * 0.77, 151 + Math.abs(x - 84) * 0.47);
      if (y - ridge > 2) return [0.095, 0.195, 0.288];
      if (y >= ridge || (x - 68) ** 2 + (y - 150) ** 2 < 15) return chrome;
      return [0.26, 0.488, 0.606];
    }
    if (x > 15 && x < 78 && y < 187 && y > 169) return y < 173 ? chrome : black;
    return [0.114, 0.178, 0.256];
  };
  return makeTexture(96, 192, (x, y) => {
    const v = 191 - y;
    const c = paint(x, v);
    const glare = v > 20 && v < 116 && (x + v * 0.28) % 46 < 4 ? 0.12 : 0;
    const k = 0.92 + 0.08 * hash2(x, v, 44);
    return [c[0] * k + glare, c[1] * k + glare, c[2] * k + glare, 1];
  }, false);
}

/** The rim of the traffic mirror: an orange ring, and nothing inside it (the
 *  glass is a real one, set behind: see engine/mirror.ts). */
function mirror() {
  return makeTexture(32, 32, (x, y) => {
    const r = Math.hypot(x - 15.5, y - 15.5);
    if (r > 15.6 || r <= 12.8) return [0, 0, 0, 0];
    return (x + y) % 7 === 0 ? [0.72, 0.36, 0.2, 1] : [0.91, 0.47, 0.25, 1];
  }, false);
}

/** Black arrows on yellow: the board that marks the bend. */
function chevron() {
  return makeTexture(32, 16, (x, y) => {
    const k = (x + Math.abs(y - 7.5) * 1.0) % 10;
    const edge = y === 0 || y === 15 || x === 0 || x === 31;
    return edge || k < 4 ? [0.05, 0.05, 0.06, 1] : [0.95, 0.74, 0.16, 1];
  }, false);
}

/** Poured concrete in formwork panels, streaked where water has run. */
function concrete() {
  const p = pal('#3d4250', '#4b5160', '#5a6070', '#6b7181', '#7c8292');
  return makeTexture(32, 32, (x, y) => {
    const seam = x % 16 === 0 || y % 16 === 0 ? 0.3 : 0;
    const streak = fbm((x / 32) * 10, (y / 32) * 1.5, 5, 3, 10, 2);
    return ramp(p, 0.3 + streak * 0.55 + hash2(x, y, 4) * 0.12 - seam, x, y) as Pixel;
  });
}

/** The pressed-steel beam of a guard rail: two bright ridges with a shadowed
 *  groove between, and a bolt where it meets each post. */
function rail() {
  const rows = [0.55, 0.9, 1.0, 0.7, 0.42, 0.7, 1.0, 0.6];
  return makeTexture(16, 8, (x, y) => {
    const k = rows[y] * (x === 0 && (y === 3 || y === 4) ? 0.5 : 1) * (0.96 + hash2(x, y, 6) * 0.08);
    return [k * 0.62, k * 0.67, k * 0.78, 1];
  });
}

/** Weatherboard with a window in every other bay. Alpha 0 marks the glass,
 *  which the material lights from inside. */
function house() {
  const p = pal('#2b2a33', '#383641', '#46434f', '#55515d');
  return makeTexture(32, 32, (x, y) => {
    const fy = 31 - y;
    const board = fy % 4 === 0 ? -0.35 : 0;
    const n = hash2(x >> 1, fy >> 2, 77) * 0.5 + hash2(x, y, 5) * 0.2;
    const bx = x % 16;
    const frame = bx >= 4 && bx <= 11 && fy >= 9 && fy <= 21;
    const glass = bx >= 5 && bx <= 10 && fy >= 10 && fy <= 20 && bx !== 8 && fy !== 15;
    if (glass && x < 16) return [1, 1, 1, 0];
    if (frame && x < 16) return [0.16, 0.15, 0.17, 1];
    const c = ramp(p, 0.3 + n + board, x, y);
    return [c[0], c[1], c[2], 1];
  });
}

/* ---- the town, the station and the train (town.ts, station.ts, train.ts) ---- */

/** Lacquered panelling: a dark board framed by a moulding, the grain only just showing. Drawn pale, so
 *  that the colour laid on it (deep red-brown inside the train, blue outside it) is what is seen. */
function lacquer() {
  return makeTexture(32, 32, (x, y) => {
    const edge = Math.min(x, 31 - x, y, 31 - y);
    const grain = fbm(x / 32 * 2, y / 32 * 9, 55, 2, 2, 9) * 0.16;
    // the rail and stile round the panel, a bright bead where the moulding turns in, the sunk field
    const k = edge < 2 ? 0.74 : edge === 2 ? 1 : edge === 3 ? 0.62 : 0.84;
    const v = k + grain - (hash2(x, y, 3) > 0.96 ? 0.06 : 0);
    return [v, v, v, 1];
  });
}

/** Woven cloth with a small figure in it: seats, carpets, a curtain. Pale, to be coloured. */
function cloth() {
  return makeTexture(16, 16, (x, y) => {
    const weave = ((x + y) & 1) * 0.07;
    const fig = (x % 8 === 3 && y % 8 === 3) || (x % 8 === 7 && y % 8 === 7) ? 0.2 : (x + y) % 8 === 0 || (x - y + 16) % 8 === 0 ? 0.07 : 0;
    const v = 0.78 + weave + fig + hash2(x, y, 12) * 0.05;
    return [v, v, v, 1];
  });
}

/** A paper screen in its lattice. The paper is marked with alpha 0, which the material lights from
 *  behind; the lattice stays dark against it. */
function shoji() {
  return makeTexture(16, 16, (x, y) => {
    const bar = x % 8 === 0 || y % 8 === 0 || x === 15 || y === 15;
    if (bar) return [0.2, 0.15, 0.13, 1];
    const v = 0.9 + hash2(x, y, 8) * 0.1;
    return [v, v * 0.93, v * 0.8, 0];
  });
}

/** Ploughed snow with a thin layer of slush between the wheel marks.
 *  There is one pair of tracks in each lane. They wander slightly. */
function grit() {
  const p = pal('#333339', '#44444b', '#585862', '#707380', '#848995', '#a1a4ac', '#c1c6cd');
  return makeTexture(128, 128, (x, y) => {
    const u = (x + 0.5) / 128;
    const v = y / 128;
    const salt = hash2(x, y, 31);
    const melt = fbm(11 * u, 4 * v, 71, 3, 11, 4);
    const offset = (fbm(4 * u, 2 * v, 3, 2, 4, 2) - 0.5) * 0.054;
    const wheel = Math.abs(Math.abs(Math.abs(u - 0.5 + offset) - 0.23) - 0.099);
    const rut = clamp(1 - wheel * 18 + (salt - 0.5) * 0.52);
    const verge = clamp((Math.abs(u - 0.5) + (melt - 0.5) * 0.09 - 0.32) * 6);
    const stripe = fbm(43 * u, 3 * v, 501, 3, 43, 3);
    const h = 0.25 + 0.35 * melt + 0.14 * stripe + 0.23 * (salt - 0.5) + 0.41 * verge - 0.39 * rut;
    return ramp(p, h, x, y) as Pixel;
  });
}

/** Cedar siding. Nails in alternating boards, streaks under the laps
 *  and under the heads of the nails. Tint comes from the building. */
function siding() {
  return makeTexture(64, 64, (x, y) => {
    const i = y >> 2;
    const grain = fbm(2 * x / 64, y / 4, 19, 3, 2, 16);
    const nail = (x + (i % 2)) % 16 === 3;
    const fleck = hash2(x, y, 271);
    const damp = clamp((fbm(x / 4, y / 32, 21, 2, 16, 2) - 0.42) * 2);
    let s = 0.25 + hash2(1, i, 49) * 0.17 + grain * 0.32 + fleck * 0.15 - damp * 0.18;
    s *= (y & 3) === 0 ? 0.54 : (y & 3) === 3 ? 1.13 : 1;
    if (nail && (y & 3) === 2) s *= 0.54;
    return [s, s * 0.93, s * 0.89, 1];
  });
}

/** A soft contact shadow. The alpha at the edge is exactly zero. */
function foot() {
  return makeTexture(32, 32, (x, y) => {
    const edge = Math.max(Math.abs(15.5 - x), Math.abs(15.5 - y));
    return [0.026, 0.036, 0.064, Math.pow(clamp((15.5 - edge) / 6), 1.5)];
  }, false);
}

/** Painted railway steel. Dirt catches at the joints, then runs down
 *  from the fasteners. Deliberately faint on the pale upper paint. */
function enamel() {
  return makeTexture(64, 64, (x, y) => {
    const fleck = hash2(x, y, 111);
    const streak = fbm(x / 2, y / 32, 42, 3, 32, 2);
    const dirt = clamp(streak * 1.7 + fleck * 0.36 - 0.93);
    const joint = x === 0 ? 0.82 : x === 1 ? 1.05 : 1;
    const chip = fleck > 0.961 && streak > 0.6;
    const v = (0.98 - 0.28 * dirt + 0.043 * (fleck - 0.5)) * joint;
    return chip ? [0.48, 0.41, 0.37, 1] : [v, v * (1 - dirt * 0.11), v * (1 - dirt * 0.2), 1];
  });
}

/** A corrugated shutter pulled down over a shop front. */
function shutter() {
  return makeTexture(8, 8, (_x, y) => {
    const v = [0.62, 0.8, 0.94, 0.8, 0.62, 0.5, 0.44, 0.5][y];
    return [v, v, v * 1.03, 1];
  });
}

/** Windows in a wall that somebody has papered or frosted: a row of lit panes (alpha 0) between dark posts. */
function panes() {
  return makeTexture(16, 16, (x, y) => {
    const frame = x % 8 === 0 || x % 8 === 7 || y < 2 || y > 13 || y === 8;
    if (frame) return [0.2, 0.16, 0.14, 1];
    const v = 0.85 + hash2(x >> 1, y >> 1, 4) * 0.15;
    return [v, v * 0.9, v * 0.72, 0];
  });
}

export function* paintLocal() {
  const local = yield* paintTiles({
    snow, slate, siding, enamel, foot, grit, panel, vending, mirror, chevron, concrete,
    rail, house, lacquer, cloth, shoji, shutter, panes, font: fontAtlas,
  });
  return { ...local, ...charts(true) };
}

export function createLocalTextures() {
  return finish(paintLocal());
}
export type LocalTextures = { [K in keyof ReturnType<typeof createLocalTextures>]: DataTexture };
